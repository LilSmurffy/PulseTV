// Decides what to do after a stream stalls or fails. Pure, so it can be tested without media.
export class Recovery {
  constructor({ maxRetries = 3, healthyMs = 15000 } = {}) {
    this.maxRetries = maxRetries;
    this.healthyMs = healthyMs;
    this.reset();
  }

  reset() { this.attempts = 0; this.playingSince = 0; }

  playing(now) { this.playingSince ||= now; }

  /** @returns {{action:'wait-online'|'retry'|'alternate'|'fail', delay?:number}} */
  next({ online, hadPlayed, alternates, fatal, now }) {
    if (!online) return { action: 'wait-online' };
    if (this.playingSince && now - this.playingSince > this.healthyMs) this.attempts = 0;
    this.playingSince = 0;
    // A refused or missing address will not improve by asking again.
    const limit = fatal ? 0 : hadPlayed ? this.maxRetries : 1;
    if (this.attempts < limit) return { action: 'retry', delay: 600 * 2 ** this.attempts++ };
    if (alternates > 0) { this.attempts = 0; return { action: 'alternate' }; }
    return { action: 'fail' };
  }
}

export function explain({ online = true, status, type, code } = {}) {
  if (!online || code === 'offline') return { code: 'offline', title: 'You are offline', hint: 'Playback continues when the connection returns.' };
  if (code === 'local-only') return { code, title: 'Local-only mode is on', hint: 'Turn it off in Settings to play online sources.' };
  if ([401, 403, 451].includes(status)) return { code: 'restricted', title: 'The broadcaster refused access', hint: 'It may be limited to another country or need a sign-in.' };
  if ([404, 410].includes(status)) return { code: 'gone', title: 'This address no longer works', hint: 'Try another source or refresh the list.' };
  if (type === 'media') return { code: 'unsupported', title: 'This device cannot play the format', hint: 'Try another quality or another file.' };
  if (type === 'timeout') return { code: 'timeout', title: 'The stream is not responding', hint: 'It may be off air. Try again or choose another channel.' };
  return { code: 'network', title: 'Could not reach the stream', hint: 'It may be off air or blocking in-app players.' };
}
