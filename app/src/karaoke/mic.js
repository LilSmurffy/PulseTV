// Microphone access for one stage session. Audio is analysed in memory and dropped.
import { detectPitch, hzToMidi } from './pitch.js';

export class Mic {
  constructor() { this.stream = null; this.ctx = null; this.recorder = null; }
  get open() { return !!this.stream?.getAudioTracks().some((x) => x.readyState === 'live'); }

  async start(deviceId) {
    if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(Error('No microphone support'), { name: 'NotSupportedError' });
    const ticket = this.ticket = {};
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { deviceId: deviceId ? { exact: deviceId } : undefined, echoCancellation: false, noiseSuppression: false, autoGainControl: false }, video: false });
    // Leaving the stage while the permission prompt is open must still close the microphone.
    if (ticket !== this.ticket) { stream.getTracks().forEach((x) => x.stop()); throw Object.assign(Error('Cancelled'), { name: 'AbortError' }); }
    this.stream = stream;
    this.ctx = new AudioContext();
    await this.ctx.resume().catch(() => {});
    this.node = this.ctx.createAnalyser();
    this.node.fftSize = 2048;
    this.ctx.createMediaStreamSource(stream).connect(this.node);   // never connected to the speakers
    this.buffer = new Float32Array(2048);
  }

  /** Pitch now, or null for silence. `age` is how old the middle of the window is, in seconds. */
  read() {
    if (!this.open) return null;
    this.node.getFloatTimeDomainData(this.buffer);
    const p = detectPitch(this.buffer, this.ctx.sampleRate);
    return p && { midi: hzToMidi(p.hz), hz: p.hz, level: p.level };
  }
  get age() { return this.ctx ? 1024 / this.ctx.sampleRate : 0; }

  record() {
    if (!this.open || typeof MediaRecorder === 'undefined') return false;
    const parts = [];
    this.recorder = new MediaRecorder(this.stream);
    this.recorder.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); };
    this.recording = new Promise((resolve) => { this.recorder.onstop = () => resolve(new Blob(parts, { type: this.recorder.mimeType })); });
    this.recorder.start(1000);
    return true;
  }
  async endRecording() { if (!this.recorder || this.recorder.state === 'inactive') return null; this.recorder.stop(); return this.recording; }

  stop() {
    this.ticket = null;
    if (this.recorder?.state === 'recording') this.recorder.stop();
    this.stream?.getTracks().forEach((x) => x.stop());
    this.ctx?.close().catch(() => {});
    this.stream = null; this.ctx = null; this.node = null;
  }
}
