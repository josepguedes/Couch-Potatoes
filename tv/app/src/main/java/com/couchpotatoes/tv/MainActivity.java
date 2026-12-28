package com.couchpotatoes.tv;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.View;
import android.view.WindowManager;
import android.view.inputmethod.InputMethodManager;
import android.webkit.ConsoleMessage;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;

import androidx.annotation.NonNull;
import androidx.annotation.OptIn;
import androidx.media3.common.AudioAttributes;
import androidx.media3.common.C;
import androidx.media3.common.MediaItem;
import androidx.media3.common.PlaybackException;
import androidx.media3.common.Player;
import androidx.media3.common.TrackSelectionOverride;
import androidx.media3.common.Tracks;
import androidx.media3.common.util.UnstableApi;
import androidx.media3.datasource.DefaultDataSource;
import androidx.media3.datasource.DefaultHttpDataSource;
import androidx.media3.exoplayer.DefaultLoadControl;
import androidx.media3.exoplayer.DefaultRenderersFactory;
import androidx.media3.exoplayer.ExoPlayer;
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory;
import androidx.media3.ui.AspectRatioFrameLayout;
import androidx.media3.ui.PlayerView;

import org.json.JSONException;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;

/**
 * Couch Potatoes on a television: the site, which lays itself out for a remote when it sees this
 * app (src/features/cast/TvApp.tsx), over Android's own player, which opens the files a page
 * can't (MKV, HEVC, Dolby). The page asks for films through window.CouchTV and hears how they are
 * going through window.cpNative (both in public/tv.js).
 */
@OptIn(markerClass = UnstableApi.class)
public class MainActivity extends Activity {
    static final String TAG = "CouchTV";
    /** Longer than this without a page: most likely its browser is too old for it. */
    private static final long READY_MS = 40_000;
    private static final int BUFFER_BYTES = 80 * 1024 * 1024;

    private final Handler main = new Handler(Looper.getMainLooper());
    private FrameLayout root;
    private PlayerView picture;
    private WebView web;
    private View splash;
    private View problem;
    private ExoPlayer player;
    private Updater updater;

    /** A film was asked for and not stopped yet. */
    private boolean film;
    /** The audio wanted, by its place in the file; -1 for the file's own choice. */
    private int wantedAudio;
    private boolean tracksChecked;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        root = new FrameLayout(this);
        root.setBackgroundColor(Color.BLACK);
        setContentView(root);

        picture = new PlayerView(this);
        picture.setUseController(false);
        picture.setFocusable(false);
        picture.setVisibility(View.INVISIBLE);
        root.addView(picture, full());
        makePlayer();

        updater = new Updater(this);
        openSite();
    }

    private static FrameLayout.LayoutParams full() {
        return new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT);
    }

    private int dp(int n) {
        return Math.round(n * getResources().getDisplayMetrics().density);
    }

    // ── The site ──

    private final Runnable tooLong = () -> showProblem(R.string.old_webview);

    private void openSite() {
        if (problem != null) root.removeView(problem);
        problem = null;
        if (web != null) {
            root.removeView(web);
            web.destroy();
        }
        web = new WebView(this);
        // The film shows through the page.
        web.setBackgroundColor(Color.TRANSPARENT);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setTextZoom(100);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setUserAgentString(
                s.getUserAgentString() + " CouchPotatoesTV/" + BuildConfig.VERSION_NAME);
        web.addJavascriptInterface(new Bridge(), "CouchTV");
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onConsoleMessage(ConsoleMessage m) {
                if (BuildConfig.DEBUG) Log.i(TAG, "page: " + m.message());
                return true;
            }

            @Override
            public Bitmap getDefaultVideoPoster() {
                return Bitmap.createBitmap(1, 1, Bitmap.Config.ARGB_8888);
            }
        });
        web.setWebViewClient(new Site());
        root.addView(web, full());

        if (splash == null) {
            ImageView logo = new ImageView(this);
            logo.setImageResource(R.mipmap.ic_launcher);
            FrameLayout cover = new FrameLayout(this);
            cover.setBackgroundColor(Color.rgb(12, 10, 9));
            cover.addView(logo, new FrameLayout.LayoutParams(dp(96), dp(96), Gravity.CENTER));
            splash = cover;
            root.addView(splash, full());
        }
        splash.bringToFront();
        splash.animate().cancel();
        splash.setAlpha(1f);
        splash.setVisibility(View.VISIBLE);
        web.requestFocus();
        web.loadUrl(BuildConfig.SITE);
        main.removeCallbacks(tooLong);
        main.postDelayed(tooLong, READY_MS);
    }

    private static boolean ours(Uri uri) {
        Uri site = Uri.parse(BuildConfig.SITE);
        return site.getScheme().equals(uri.getScheme()) && site.getHost().equals(uri.getHost());
    }

    private class Site extends WebViewClient {
        /** The page can start films and open the keyboard: no other site gets to be that page. */
        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            return !ours(request.getUrl());
        }

        @Override
        public void onReceivedError(
                WebView view, WebResourceRequest request, WebResourceError error) {
            if (request.isForMainFrame()) showProblem(R.string.offline);
        }

        @Override
        public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
            // The television ran out of memory, or the page's process was updated.
            stopFilm();
            openSite();
            return true;
        }
    }

    private void showProblem(int text) {
        main.removeCallbacks(tooLong);
        if (problem != null) root.removeView(problem);
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setGravity(Gravity.CENTER);
        box.setBackgroundColor(Color.rgb(12, 10, 9));
        TextView words = new TextView(this);
        words.setText(text);
        words.setTextColor(Color.rgb(247, 242, 234));
        words.setTextSize(20);
        words.setGravity(Gravity.CENTER);
        words.setPadding(dp(120), 0, dp(120), dp(28));
        Button again = new Button(this);
        again.setText(R.string.retry);
        again.setOnClickListener(v -> openSite());
        box.addView(words);
        box.addView(again, new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT));
        problem = box;
        root.addView(problem, full());
        again.requestFocus();
    }

    /** What the page can ask for. These come on another thread. */
    private class Bridge {
        /** The page is drawn. */
        @JavascriptInterface
        public void ready() {
            main.post(() -> {
                Log.i(TAG, "ready");
                main.removeCallbacks(tooLong);
                splash.animate().alpha(0f).setDuration(350).withEndAction(() -> {
                    splash.setVisibility(View.GONE);
                    splash.setAlpha(1f);
                });
                if (problem != null) root.removeView(problem);
                problem = null;
                web.requestFocus();
            });
        }

        @JavascriptInterface
        public void keyboard() {
            main.post(() -> {
                web.requestFocus();
                InputMethodManager keys =
                        (InputMethodManager) getSystemService(Context.INPUT_METHOD_SERVICE);
                keys.showSoftInput(web, 0);
            });
        }

        @JavascriptInterface
        public void load(String url, double startMs, int audio) {
            main.post(() -> loadFilm(url, (long) startMs, audio));
        }

        @JavascriptInterface
        public void play() {
            main.post(() -> {
                if (player.getPlaybackState() == Player.STATE_ENDED) player.seekTo(0);
                player.play();
            });
        }

        @JavascriptInterface
        public void pause() {
            main.post(player::pause);
        }

        @JavascriptInterface
        public void seek(double ms) {
            main.post(() -> player.seekTo(Math.max(0, (long) ms)));
        }

        /** How the picture takes the screen: "fit", "fill" (cropped) or "stretch". */
        @JavascriptInterface
        public void fit(String how) {
            main.post(() -> picture.setResizeMode(
                    "fill".equals(how) ? AspectRatioFrameLayout.RESIZE_MODE_ZOOM
                            : "stretch".equals(how) ? AspectRatioFrameLayout.RESIZE_MODE_FILL
                            : AspectRatioFrameLayout.RESIZE_MODE_FIT));
        }

        @JavascriptInterface
        public void stop() {
            main.post(MainActivity.this::stopFilm);
        }
    }

    // ── The film ──

    private void makePlayer() {
        DefaultHttpDataSource.Factory http = new DefaultHttpDataSource.Factory()
                .setAllowCrossProtocolRedirects(true)
                .setConnectTimeoutMs(15_000)
                .setReadTimeoutMs(20_000);
        player = new ExoPlayer.Builder(this)
                .setRenderersFactory(
                        new DefaultRenderersFactory(this).setEnableDecoderFallback(true))
                .setMediaSourceFactory(new DefaultMediaSourceFactory(
                        new DefaultDataSource.Factory(this, http)))
                // A television gives an app little memory, and films can be very heavy.
                .setLoadControl(new DefaultLoadControl.Builder()
                        .setTargetBufferBytes(BUFFER_BYTES)
                        .setPrioritizeTimeOverSizeThresholds(false)
                        .build())
                .setAudioAttributes(
                        new AudioAttributes.Builder()
                                .setUsage(C.USAGE_MEDIA)
                                .setContentType(C.AUDIO_CONTENT_TYPE_MOVIE)
                                .build(),
                        true)
                .build();
        player.addListener(new Player.Listener() {
            @Override
            public void onIsPlayingChanged(boolean playing) {
                if (playing) say("playing");
            }

            @Override
            public void onPlaybackStateChanged(int state) {
                if (state == Player.STATE_BUFFERING) say("waiting");
                else if (state == Player.STATE_ENDED) say("ended");
                keepAwake();
            }

            @Override
            public void onPlayWhenReadyChanged(boolean wanted, int reason) {
                if (!wanted) say("pause");
                keepAwake();
            }

            @Override
            public void onPositionDiscontinuity(
                    @NonNull Player.PositionInfo from,
                    @NonNull Player.PositionInfo to,
                    int reason) {
                if (reason == Player.DISCONTINUITY_REASON_SEEK) say("seeked");
            }

            @Override
            public void onTracksChanged(@NonNull Tracks tracks) {
                checkTracks(tracks);
            }

            @Override
            public void onPlayerError(@NonNull PlaybackException error) {
                Log.w(TAG, "film: " + error.getErrorCodeName());
                fail();
            }
        });
        picture.setPlayer(player);
    }

    private void loadFilm(String url, long startMs, int audio) {
        Uri uri = Uri.parse(url);
        if (!"https".equals(uri.getScheme()) && !"http".equals(uri.getScheme())) return;
        player.stop();
        film = true;
        wantedAudio = audio;
        tracksChecked = false;
        player.setTrackSelectionParameters(player.getTrackSelectionParameters()
                .buildUpon()
                .clearOverrides()
                // The page draws the subtitles, with the viewer's choice and timing.
                .setTrackTypeDisabled(C.TRACK_TYPE_TEXT, true)
                .build());
        player.setMediaItem(MediaItem.fromUri(uri), Math.max(0, startMs));
        player.setPlayWhenReady(true);
        player.prepare();
        picture.setVisibility(View.VISIBLE);
        main.removeCallbacks(tick);
        main.post(tick);
        keepAwake();
    }

    /** Picks the audio asked for; a film without picture or sound here counts as not opening. */
    private void checkTracks(Tracks tracks) {
        if (!film || tracksChecked || tracks.isEmpty()) return;
        tracksChecked = true;
        List<Tracks.Group> audios = new ArrayList<>();
        boolean video = false;
        boolean videoPlays = false;
        for (Tracks.Group g : tracks.getGroups()) {
            if (g.getType() == C.TRACK_TYPE_AUDIO) audios.add(g);
            if (g.getType() == C.TRACK_TYPE_VIDEO) {
                video = true;
                videoPlays |= g.isSupported();
            }
        }
        boolean chosen = wantedAudio >= 0 && wantedAudio < audios.size() && audios.size() > 1;
        boolean sound = audios.isEmpty();
        if (chosen) sound = audios.get(wantedAudio).isSupported();
        else for (Tracks.Group g : audios) sound |= g.isSupported();
        if ((video && !videoPlays) || !sound) {
            Log.w(TAG, "film: this television can't decode it");
            player.stop();
            fail();
            return;
        }
        if (chosen)
            player.setTrackSelectionParameters(player.getTrackSelectionParameters()
                    .buildUpon()
                    .setOverrideForType(new TrackSelectionOverride(
                            audios.get(wantedAudio).getMediaTrackGroup(), 0))
                    .build());
    }

    private void fail() {
        say("error");
    }

    private void stopFilm() {
        film = false;
        main.removeCallbacks(tick);
        player.stop();
        player.clearMediaItems();
        picture.setVisibility(View.INVISIBLE);
        keepAwake();
    }

    private final Runnable tick = new Runnable() {
        @Override
        public void run() {
            say(null);
            main.postDelayed(this, 500);
        }
    };

    /** How the film is going, and what just happened to it, if anything. */
    private void say(String event) {
        if (!film) return;
        long length = player.getDuration();
        JSONObject state = new JSONObject();
        try {
            if (event != null) state.put("event", event);
            state.put("time", player.getCurrentPosition() / 1000.0);
            state.put("duration", length == C.TIME_UNSET ? 0 : length / 1000.0);
            state.put("paused", !player.getPlayWhenReady());
            state.put("ended", player.getPlaybackState() == Player.STATE_ENDED);
            state.put("moving", player.isPlaying());
        } catch (JSONException e) {
            return;
        }
        web.evaluateJavascript("window.cpNative&&cpNative(" + state + ")", null);
    }

    private void keepAwake() {
        int state = player.getPlaybackState();
        boolean on = film && player.getPlayWhenReady()
                && (state == Player.STATE_READY || state == Player.STATE_BUFFERING);
        if (on) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    }

    // ── The remote ──

    @Override
    public boolean dispatchKeyEvent(KeyEvent e) {
        boolean down = e.getAction() == KeyEvent.ACTION_DOWN;
        switch (e.getKeyCode()) {
            case KeyEvent.KEYCODE_BACK:
                if (down) return true;
                if (problem != null) moveTaskToBack(true);
                else web.evaluateJavascript("window.cpKey?cpKey('back'):false", used -> {
                    if (!"true".equals(used)) moveTaskToBack(true);
                });
                return true;
            case KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE:
            case KeyEvent.KEYCODE_MEDIA_PLAY:
            case KeyEvent.KEYCODE_MEDIA_PAUSE:
                if (down && e.getRepeatCount() == 0) press("play");
                return true;
            case KeyEvent.KEYCODE_MEDIA_REWIND:
                if (down) press("rewind");
                return true;
            case KeyEvent.KEYCODE_MEDIA_FAST_FORWARD:
                if (down) press("forward");
                return true;
            case KeyEvent.KEYCODE_DPAD_CENTER:
            case KeyEvent.KEYCODE_NUMPAD_ENTER:
            case KeyEvent.KEYCODE_BUTTON_A:
                // OK reaches the page as Enter, on every remote.
                if (problem == null)
                    return super.dispatchKeyEvent(new KeyEvent(
                            e.getDownTime(), e.getEventTime(), e.getAction(),
                            KeyEvent.KEYCODE_ENTER, e.getRepeatCount()));
                return super.dispatchKeyEvent(e);
            default:
                return super.dispatchKeyEvent(e);
        }
    }

    private void press(String key) {
        web.evaluateJavascript("window.cpKey&&cpKey('" + key + "')", null);
    }

    // ── Coming and going ──

    @Override
    protected void onStart() {
        super.onStart();
        updater.opened();
    }

    @Override
    protected void onStop() {
        super.onStop();
        player.pause();
        updater.left();
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
    }

    @Override
    protected void onDestroy() {
        main.removeCallbacksAndMessages(null);
        updater.close();
        player.release();
        web.destroy();
        super.onDestroy();
    }
}
