package my.pulse.live;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.media.MediaMetadata;
import android.media.session.MediaSession;
import android.media.session.PlaybackState;
import android.os.Build;
import android.os.IBinder;
import org.json.JSONException;
import org.json.JSONObject;

/** Keeps audio alive in the background and shows system media controls. The page still owns playback. */
public class PlaybackService extends Service {
    private static final int NOTE = 7;
    private static PlaybackService running;
    private static JSONObject latest = new JSONObject();
    private MediaSession session;

    static void update(Context c, JSONObject now) {
        latest = now;
        if (now.optBoolean("stopped")) { stop(c); return; }
        if (running != null) running.show();
        else if (now.optBoolean("playing")) {
            // Refused only when the app is not visible. Playback then continues without controls.
            try { c.startForegroundService(new Intent(c, PlaybackService.class)); } catch (RuntimeException ignored) { }
        }
    }
    static void stop(Context c) { c.stopService(new Intent(c, PlaybackService.class)); }

    @Override public void onCreate() {
        super.onCreate();
        running = this;
        getSystemService(NotificationManager.class).createNotificationChannel(new NotificationChannel("playback", "Playback", NotificationManager.IMPORTANCE_LOW));
        session = new MediaSession(this, "PulseTV");
        session.setCallback(new MediaSession.Callback() {
            @Override public void onPlay() { act("play", 0); }
            @Override public void onPause() { act("pause", 0); }
            @Override public void onStop() { act("stop", 0); }
            @Override public void onSkipToNext() { act("next", 0); }
            @Override public void onSkipToPrevious() { act("previous", 0); }
            @Override public void onSeekTo(long ms) { act("seek", ms / 1000.0); }
        });
        session.setActive(true);
        show();
    }
    private static void act(String action, double value) { try { Home.sendToPage("media", new JSONObject().put("action", action).put("value", value)); } catch (JSONException ignored) { } }

    @Override public int onStartCommand(Intent i, int flags, int id) {
        if (i != null && i.getAction() != null) act(i.getAction(), 0);
        show();
        return START_NOT_STICKY;
    }

    private Notification.Action button(int icon, String label, String action) {
        PendingIntent p = PendingIntent.getService(this, action.hashCode(), new Intent(this, PlaybackService.class).setAction(action), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        return new Notification.Action.Builder(android.graphics.drawable.Icon.createWithResource("android", icon), label, p).build();
    }

    private void show() {
        JSONObject m = latest;
        boolean playing = m.optBoolean("playing"), live = m.optBoolean("live");
        long length = live ? -1 : (long) (m.optDouble("duration", 0) * 1000);
        session.setMetadata(new MediaMetadata.Builder().putString(MediaMetadata.METADATA_KEY_TITLE, m.optString("title")).putString(MediaMetadata.METADATA_KEY_ARTIST, m.optString("artist")).putLong(MediaMetadata.METADATA_KEY_DURATION, length).build());
        long actions = PlaybackState.ACTION_PLAY | PlaybackState.ACTION_PAUSE | PlaybackState.ACTION_PLAY_PAUSE | PlaybackState.ACTION_STOP | PlaybackState.ACTION_SKIP_TO_NEXT | PlaybackState.ACTION_SKIP_TO_PREVIOUS | (live ? 0 : PlaybackState.ACTION_SEEK_TO);
        session.setPlaybackState(new PlaybackState.Builder().setActions(actions).setState(playing ? PlaybackState.STATE_PLAYING : PlaybackState.STATE_PAUSED, (long) (m.optDouble("position", 0) * 1000), playing ? 1 : 0).build());
        Intent open = new Intent(this, Home.class).setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP);
        Notification n = new Notification.Builder(this, "playback").setSmallIcon(android.R.drawable.ic_media_play).setContentTitle(m.optString("title", "PulseTV")).setContentText(m.optString("artist"))
            .setContentIntent(PendingIntent.getActivity(this, 0, open, PendingIntent.FLAG_IMMUTABLE)).setVisibility(Notification.VISIBILITY_PUBLIC).setOngoing(playing).setShowWhen(false)
            .addAction(button(android.R.drawable.ic_media_previous, "Previous", "previous"))
            .addAction(playing ? button(android.R.drawable.ic_media_pause, "Pause", "pause") : button(android.R.drawable.ic_media_play, "Play", "play"))
            .addAction(button(android.R.drawable.ic_media_next, "Next", "next"))
            .setStyle(new Notification.MediaStyle().setMediaSession(session.getSessionToken()).setShowActionsInCompactView(0, 1, 2)).build();
        if (Build.VERSION.SDK_INT >= 29) startForeground(NOTE, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK); else startForeground(NOTE, n);
        if (!playing) stopForeground(false);
    }

    @Override public void onDestroy() { running = null; session.release(); super.onDestroy(); }
    @Override public void onTaskRemoved(Intent i) { stopSelf(); }
    @Override public IBinder onBind(Intent i) { return null; }
}
