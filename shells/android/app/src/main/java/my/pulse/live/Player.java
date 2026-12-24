package my.pulse.live;

import android.app.Activity;
import android.graphics.Color;
import android.media.MediaPlayer;
import android.net.Uri;
import android.os.Bundle;
import android.view.Gravity;
import android.view.WindowManager;
import android.widget.FrameLayout;
import android.widget.MediaController;
import android.widget.Toast;
import android.widget.VideoView;

/** The device's own media player, offered when the built-in player cannot open a stream. */
public class Player extends Activity {
    @Override protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        Uri uri = getIntent().getData();
        if (uri == null || !"https".equalsIgnoreCase(uri.getScheme())) { finish(); return; }
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        FrameLayout box = new FrameLayout(this);
        box.setBackgroundColor(Color.BLACK);
        VideoView video = new VideoView(this);
        video.setMediaController(new MediaController(this));
        video.setOnErrorListener(new MediaPlayer.OnErrorListener() {
            @Override public boolean onError(MediaPlayer p, int what, int extra) { Toast.makeText(Player.this, "This stream could not be played.", Toast.LENGTH_LONG).show(); finish(); return true; }
        });
        box.addView(video, new FrameLayout.LayoutParams(-1, -1, Gravity.CENTER));
        setContentView(box);
        video.setVideoURI(uri);
        video.start();
    }
}
