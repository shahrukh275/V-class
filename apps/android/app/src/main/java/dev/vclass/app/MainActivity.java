package dev.vclass.app;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.ContentValues;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.res.Configuration;
import android.content.pm.ActivityInfo;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.os.Bundle;
import android.print.PrintAttributes;
import android.print.PrintManager;
import android.text.InputType;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.util.Base64;
import android.provider.MediaStore;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebView;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

import java.io.BufferedReader;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * One classroom app with two roles.
 *
 * The school runs the classroom itself (its own server, its own domain); this app is the shell a
 * teacher or a student installs once. The teacher opens the teacher view with the licence token it
 * was given for the month; the student opens the share link from the teacher. Nothing here talks to
 * any service of its own — there is no account, no telemetry and no Google Play Services.
 */
public class MainActivity extends Activity {

    private static final String PREFS = "vclass";
    private static final String KEY_SERVER = "server";
    private static final String KEY_TOKEN = "token";
    private static final String KEY_LINK = "link";
    private static final int ASK_PERMISSIONS = 41;

    private SharedPreferences prefs;
    private WebView web;
    private PermissionRequest pendingRequest;
    private ValueCallback<Uri[]> filePathCallback;
    private static final int REQUEST_FILE = 41;
    private String trustedHost;
    private String currentHost;
    private final ExecutorService worker = Executors.newSingleThreadExecutor();

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        prefs = getSharedPreferences(PREFS, MODE_PRIVATE);
        String last = prefs.getString(KEY_LINK, "");
        if (state == null && last != null && !last.isEmpty()) {
            openClass(last);
        } else {
            showChooser();
        }
        applyImmersive();
    }

    @Override
    protected void onResume() {
        super.onResume();
        applyImmersive();
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) applyImmersive();
    }

    @Override
    public void onConfigurationChanged(Configuration configuration) {
        super.onConfigurationChanged(configuration);
        applyImmersive();
    }

    /**
     * The device is the board: hide the status and navigation bars, draw behind the cutout, and keep
     * the screen awake. A swipe still reveals the bars for a moment, so the phone is never trapped.
     */
    private void applyImmersive() {
        Window window = getWindow();
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        if (Build.VERSION.SDK_INT >= 28) {
            WindowManager.LayoutParams attrs = window.getAttributes();
            attrs.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            window.setAttributes(attrs);
        }
        if (Build.VERSION.SDK_INT >= 30) {
            window.setDecorFitsSystemWindows(false);
            WindowInsetsController controller = window.getInsetsController();
            if (controller != null) {
                controller.hide(WindowInsets.Type.statusBars() | WindowInsets.Type.navigationBars());
                controller.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            }
        } else {
            window.getDecorView().setSystemUiVisibility(
                    View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                            | View.SYSTEM_UI_FLAG_FULLSCREEN
                            | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                            | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                            | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                            | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
        }
    }

    @Override
    public void onBackPressed() {
        if (web != null && web.canGoBack()) {
            web.goBack();
        } else if (web != null) {
            showChooser();
        } else {
            super.onBackPressed();
        }
    }

    /** The first screen: which side of the class is this device on. */
    private void showChooser() {
        detachWeb();
        // The chooser is a normal phone screen; the classroom rotates itself to a board.
        setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_PORTRAIT);
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setPadding(dp(24), dp(32), dp(24), dp(24));
        root.setBackgroundColor(Color.WHITE);

        TextView title = new TextView(this);
        title.setText(getString(R.string.choose_role));
        title.setTextSize(22);
        title.setTextColor(Color.rgb(17, 24, 39));
        root.addView(title);

        TextView hint = new TextView(this);
        hint.setText(getString(R.string.choose_role_hint));
        hint.setTextSize(14);
        hint.setTextColor(Color.rgb(75, 85, 99));
        hint.setPadding(0, dp(8), 0, dp(24));
        root.addView(hint);

        root.addView(roleButton(R.string.offline_role, R.string.offline_role_hint, this::openOffline));
        root.addView(roleButton(R.string.teacher_role, R.string.teacher_role_hint, this::showTeacherForm));
        root.addView(roleButton(R.string.student_role, R.string.student_role_hint, this::showStudentForm));
        root.addView(roleButton(R.string.check_device, R.string.check_device_hint, this::showDeviceCheck));

        TextView about = new TextView(this);
        about.setText(getString(R.string.about_line, BuildConfig.VERSION_NAME));
        about.setTextSize(12);
        about.setTextColor(Color.rgb(107, 114, 128));
        about.setPadding(0, dp(8), 0, 0);
        root.addView(about);

        setContentView(root);
    }

    private Button roleButton(int label, int hint, Runnable action) {
        Button button = new Button(this);
        button.setText(label);
        button.setAllCaps(false);
        button.setTextSize(18);
        button.setOnClickListener(view -> action.run());
        LinearLayout.LayoutParams params =
                new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(64));
        params.setMargins(0, 0, 0, dp(12));
        button.setLayoutParams(params);
        return button;
    }

    /**
     * The classroom that is packed inside the APK: no address, no token, no network. A school with no
     * server, or a class with no internet, still gets the full teacher board — and the same touch code
     * that the online copy runs.
     */
    private void openOffline() {
        openClass(OfflineAssets.START);
    }

    /** Teacher: the school's address and the monthly licence token. */
    private void showTeacherForm() {
        LinearLayout root = form(getString(R.string.teacher_role), getString(R.string.teacher_form_hint));
        EditText server = field(getString(R.string.server_hint), prefs.getString(KEY_SERVER, ""),
                InputType.TYPE_TEXT_VARIATION_URI);
        EditText token = field(getString(R.string.token_hint), prefs.getString(KEY_TOKEN, ""),
                InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_PASSWORD);
        root.addView(server);
        root.addView(token);

        TextView status = statusLine();
        Button test = primary(getString(R.string.test_connection));
        test.setOnClickListener(view -> testConnection(normaliseServer(server.getText().toString()), status));
        root.addView(test);
        root.addView(status);

        Button open = primary(getString(R.string.open_class));
        open.setOnClickListener(view -> {
            String base = normaliseServer(server.getText().toString());
            String key = token.getText().toString().trim();
            if (base.isEmpty()) {
                toast(R.string.need_server);
                return;
            }
            if (!looksLikeHost(base)) {
                toast(R.string.bad_server);
                return;
            }
            if (key.isEmpty()) {
                toast(R.string.need_token);
                return;
            }
            prefs.edit().putString(KEY_SERVER, base).putString(KEY_TOKEN, key).apply();
            // the token travels in the fragment: it is read by the classroom and never leaves the device
            openClass(base + "/#token=" + key);
        });
        root.addView(open);

        Button offline = primary(getString(R.string.open_offline));
        offline.setOnClickListener(view -> openOffline());
        root.addView(offline);
        setContentView(scroll(root));
    }

    /** Student: the share link the teacher sent. */
    private void showStudentForm() {
        LinearLayout root = form(getString(R.string.student_role), getString(R.string.student_form_hint));
        EditText link = field(getString(R.string.link_hint), prefs.getString(KEY_LINK, ""),
                InputType.TYPE_TEXT_VARIATION_URI);
        link.setMinLines(3);
        root.addView(link);

        Button open = primary(getString(R.string.join_class));
        open.setOnClickListener(view -> {
            String value = link.getText().toString().trim();
            if (!value.startsWith("https://")) {
                toast(R.string.need_link);
                return;
            }
            openClass(value);
        });
        root.addView(open);
        setContentView(scroll(root));
    }

    private TextView statusLine() {
        TextView view = new TextView(this);
        view.setTextSize(14);
        view.setPadding(dp(4), dp(4), dp(4), dp(12));
        return view;
    }

    /**
     * Asks the school server whether it is there before the teacher opens a class: a wrong address, a
     * server that is off, or a network that blocks it all look identical inside the WebView, and a school
     * debugging its own install needs the difference.
     */
    private void testConnection(String base, TextView status) {
        if (base.isEmpty()) {
            toast(R.string.need_server);
            return;
        }
        if (!looksLikeHost(base)) {
            toast(R.string.bad_server);
            return;
        }
        status.setTextColor(Color.rgb(75, 85, 99));
        status.setText(getString(R.string.testing));
        worker.execute(() -> {
            String answer;
            boolean ok = false;
            try {
                HttpURLConnection link = (HttpURLConnection) new URL(base + "/api/health").openConnection();
                link.setConnectTimeout(6000);
                link.setReadTimeout(6000);
                link.setRequestMethod("GET");
                int code = link.getResponseCode();
                StringBuilder body = new StringBuilder();
                try (BufferedReader reader = new BufferedReader(
                        new InputStreamReader(code >= 400 ? link.getErrorStream() : link.getInputStream(),
                                StandardCharsets.UTF_8))) {
                    String line;
                    while ((line = reader.readLine()) != null && body.length() < 4000) {
                        body.append(line);
                    }
                }
                ok = code == 200 && body.toString().contains("\"ok\":true");
                answer = ok
                        ? getString(R.string.connection_ok, body.toString().replaceAll("\\s+", " "))
                        : getString(R.string.connection_failed, "HTTP " + code + " " + body.toString().replaceAll("\\s+", " "));
            } catch (Exception error) {
                answer = getString(R.string.connection_failed, error.getClass().getSimpleName() + ": " + error.getMessage());
            }
            final String message = answer;
            final boolean good = ok;
            runOnUiThread(() -> {
                status.setTextColor(good ? Color.rgb(21, 128, 61) : Color.rgb(185, 28, 28));
                status.setText(message);
            });
        });
    }

    /**
     * "এই যন্ত্রে কী কাজ করে?" — opens the classroom's own probe page on the school server, so the answer
     * is about this phone's WebView and not about a marketing table.
     */
    private void showDeviceCheck() {
        String saved = prefs.getString(KEY_SERVER, "");
        if (saved != null && !saved.isEmpty()) {
            openClass(saved + "/?view=device");
            return;
        }
        LinearLayout root = form(getString(R.string.check_device), getString(R.string.check_device_hint));
        EditText server = field(getString(R.string.server_hint), "", InputType.TYPE_TEXT_VARIATION_URI);
        root.addView(server);
        Button open = primary(getString(R.string.open_class));
        open.setOnClickListener(view -> {
            String base = normaliseServer(server.getText().toString());
            if (base.isEmpty()) {
                toast(R.string.need_server);
                return;
            }
            prefs.edit().putString(KEY_SERVER, base).apply();
            openClass(base + "/?view=device");
        });
        root.addView(open);
        setContentView(scroll(root));
    }

    private LinearLayout form(String title, String hint) {
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setPadding(dp(24), dp(32), dp(24), dp(24));
        root.setBackgroundColor(Color.WHITE);

        TextView heading = new TextView(this);
        heading.setText(title);
        heading.setTextSize(22);
        heading.setTextColor(Color.rgb(17, 24, 39));
        root.addView(heading);

        TextView note = new TextView(this);
        note.setText(hint);
        note.setTextSize(14);
        note.setTextColor(Color.rgb(75, 85, 99));
        note.setPadding(0, dp(8), 0, dp(16));
        root.addView(note);
        return root;
    }

    private ScrollView scroll(View content) {
        ScrollView view = new ScrollView(this);
        view.setBackgroundColor(Color.WHITE);
        view.addView(content, new ScrollView.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        return view;
    }

    private EditText field(String hint, String value, int type) {
        EditText edit = new EditText(this);
        edit.setHint(hint);
        edit.setText(value);
        edit.setInputType(type);
        edit.setTextSize(16);
        edit.setSingleLine(false);
        edit.setLayoutParams(new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        return edit;
    }

    private Button primary(String label) {
        Button button = new Button(this);
        button.setText(label);
        button.setAllCaps(false);
        button.setTextSize(18);
        button.setLayoutParams(new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, dp(56)));
        return button;
    }

    private void openClass(String url) {
        prefs.edit().putString(KEY_LINK, url).apply();
        trustedHost = Uri.parse(url).getHost();
        // A board is landscape: the page, the tools and the taskbar get the whole screen.
        setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE);
        web = new WebView(this);
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true); // the classroom keeps its session and board state here
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setCacheMode(WebSettings.LOAD_DEFAULT);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        // A finger on the board is a stroke. Pinch-zoom, double-tap zoom and the text-selection popup
        // all steal that gesture, so none of them is allowed in the classroom WebView.
        settings.setSupportZoom(false);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        settings.setTextZoom(100);
        web.addJavascriptInterface(new HostBridge(), "VClassHost");
        web.addJavascriptInterface(new PdfBridge(this), "VClassPdf");
        web.setLongClickable(false);
        web.setOnLongClickListener(view -> true);

        final OfflineAssets offline = new OfflineAssets(getAssets());
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                // Keep the JavaScript save/print bridge on the classroom origin; a stray external
                // link must not inherit it.
                Uri target = request.getUrl();
                return target.getHost() == null || !target.getHost().equalsIgnoreCase(trustedHost);
            }

            @Override
            public void doUpdateVisitedHistory(WebView view, String url, boolean isReload) {
                Uri current = Uri.parse(url == null ? "" : url);
                currentHost = current.getHost();
            }

            @Override
            public android.webkit.WebResourceResponse shouldInterceptRequest(
                    WebView view, WebResourceRequest request) {
                // the copy packed inside the APK answers https://vclass.local; anything else goes out
                return offline.shouldInterceptRequest(view, request);
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (filePathCallback != null) filePathCallback.onReceiveValue(null);
                filePathCallback = callback;
                try {
                    startActivityForResult(params.createIntent(), REQUEST_FILE);
                    return true;
                } catch (Exception error) {
                    filePathCallback = null;
                    callback.onReceiveValue(null);
                    toast("ফাইল খোলা যায়নি · could not open the file picker");
                    return false;
                }
            }

            @Override
            public void onPermissionRequest(PermissionRequest request) {
                runOnUiThread(() -> {
                    boolean wantsVideo = grants(request, PermissionRequest.RESOURCE_VIDEO_CAPTURE);
                    boolean wantsAudio = grants(request, PermissionRequest.RESOURCE_AUDIO_CAPTURE);
                    if (!wantsVideo && !wantsAudio) {
                        request.deny();
                        return;
                    }
                    pendingRequest = request;
                    askAndroidPermission(wantsVideo, wantsAudio);
                });
            }
        });

        if (BuildConfig.DEBUG) {
            // lets a school debug its own install with chrome://inspect; never on in a release build
            WebView.setWebContentsDebuggingEnabled(true);
        }
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        setContentView(web);
        web.loadUrl(url);
        web.postDelayed(this::applyImmersive, 600);
    }

    /**
     * The offline APK has no browser download shelf and no print dialog. The page hands a finished
     * board, lesson, CSV or recording here; Android writes it to Downloads/V-Class. Only the page the
     * classroom was opened on may call this bridge.
     */
    private final class HostBridge {
        @JavascriptInterface
        public void saveData(String name, String mime, String base64) {
            if (!trustedPage()) return;
            String safe = safeFileName(name);
            try {
                byte[] bytes = Base64.decode(base64, Base64.DEFAULT);
                if (Build.VERSION.SDK_INT >= 29) {
                    saveToDownloads(safe, mime, bytes);
                } else {
                    saveToAppDownloads(safe, bytes);
                }
                toast("সংরক্ষিত · saved: Downloads/V-Class/" + safe);
            } catch (Exception error) {
                toast("সংরক্ষণ ব্যর্থ · could not save " + safe);
            }
        }

        @JavascriptInterface
        public void printPage() {
            if (!trustedPage()) return;
            runOnUiThread(() -> {
                if (web == null) return;
                PrintManager manager = (PrintManager) getSystemService(PRINT_SERVICE);
                if (manager == null) {
                    toast("প্রিন্ট নেই · this device has no print service");
                    return;
                }
                String job = getString(R.string.app_name) + " board";
                manager.print(job, web.createPrintDocumentAdapter(job), new PrintAttributes.Builder().build());
            });
        }
    }

    private boolean trustedPage() {
        return trustedHost != null && trustedHost.equalsIgnoreCase(currentHost);
    }

    private static String safeFileName(String name) {
        String safe = name == null ? "" : name.replaceAll("[\\\\/:*?\"<>|\\p{Cntrl}]", "_").trim();
        if (safe.isEmpty()) safe = "vclass-file";
        return safe.length() > 120 ? safe.substring(0, 120) : safe;
    }

    private void saveToDownloads(String name, String mime, byte[] bytes) throws IOException {
        ContentValues values = new ContentValues();
        values.put(MediaStore.Downloads.DISPLAY_NAME, name);
        values.put(MediaStore.Downloads.MIME_TYPE, mime == null || mime.isEmpty() ? "application/octet-stream" : mime);
        values.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/V-Class");
        values.put(MediaStore.Downloads.IS_PENDING, 1);
        Uri item = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
        if (item == null) throw new IOException("no Downloads collection");
        try (OutputStream out = getContentResolver().openOutputStream(item)) {
            if (out == null) throw new IOException("no output stream");
            out.write(bytes);
        } catch (IOException error) {
            getContentResolver().delete(item, null, null);
            throw error;
        }
        values.clear();
        values.put(MediaStore.Downloads.IS_PENDING, 0);
        getContentResolver().update(item, values, null, null);
    }

    private void saveToAppDownloads(String name, byte[] bytes) throws IOException {
        File base = getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
        if (base == null) base = getFilesDir();
        File dir = new File(base, "V-Class");
        if (!dir.exists() && !dir.mkdirs()) throw new IOException("cannot create download folder");
        try (FileOutputStream out = new FileOutputStream(new File(dir, name))) {
            out.write(bytes);
        }
    }

    private void toast(String message) {
        runOnUiThread(() -> Toast.makeText(this, message, Toast.LENGTH_LONG).show());
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        if (requestCode == REQUEST_FILE) {
            if (filePathCallback == null) return;
            Uri[] result = null;
            if (resultCode == RESULT_OK && data != null) {
                if (data.getClipData() != null) {
                    int count = data.getClipData().getItemCount();
                    result = new Uri[count];
                    for (int i = 0; i < count; i++) result[i] = data.getClipData().getItemAt(i).getUri();
                } else if (data.getData() != null) {
                    result = new Uri[]{data.getData()};
                }
            }
            filePathCallback.onReceiveValue(result);
            filePathCallback = null;
            return;
        }
        super.onActivityResult(requestCode, resultCode, data);
    }

    private static boolean grants(PermissionRequest request, String resource) {
        for (String wanted : request.getResources()) {
            if (wanted.equals(resource)) {
                return true;
            }
        }
        return false;
    }

    /** The WebView needs the Android runtime permission before it may use the camera. */
    private void askAndroidPermission(boolean video, boolean audio) {
        java.util.List<String> wanted = new java.util.ArrayList<>();
        if (video && checkSelfPermission(Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) {
            wanted.add(Manifest.permission.CAMERA);
        }
        if (audio && checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            wanted.add(Manifest.permission.RECORD_AUDIO);
        }
        if (wanted.isEmpty()) {
            answerPendingRequest();
            return;
        }
        requestPermissions(wanted.toArray(new String[0]), ASK_PERMISSIONS);
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(code, permissions, results);
        if (code == ASK_PERMISSIONS) {
            answerPendingRequest();
        }
    }

    private void answerPendingRequest() {
        if (pendingRequest == null) {
            return;
        }
        boolean camera = checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED;
        boolean mic = checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED;
        java.util.List<String> allowed = new java.util.ArrayList<>();
        for (String resource : pendingRequest.getResources()) {
            if (resource.equals(PermissionRequest.RESOURCE_VIDEO_CAPTURE) && camera) {
                allowed.add(resource);
            }
            if (resource.equals(PermissionRequest.RESOURCE_AUDIO_CAPTURE) && mic) {
                allowed.add(resource);
            }
        }
        if (allowed.isEmpty()) {
            pendingRequest.deny();
            toast(R.string.need_camera);
        } else {
            pendingRequest.grant(allowed.toArray(new String[0]));
        }
        pendingRequest = null;
    }

    private void detachWeb() {
        if (web != null) {
            web.loadUrl("about:blank");
            web.destroy();
            web = null;
        }
        getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    }

    /** "class.example.com/" and "https://class.example.com" both become an https origin. */
    /**
     * A host needs a dot (or be localhost). "Shahrukh" normalises to https://Shahrukh, which cannot
     * resolve, and the teacher then sees an empty page and reports "the board does not draw" — the
     * failure is the address, so it is refused here with a message that says what to type.
     */
    static boolean looksLikeHost(String base) {
        if (base.isEmpty()) {
            return false;
        }
        String host = base.replaceFirst("^https?://", "");
        int slash = host.indexOf('/');
        if (slash >= 0) {
            host = host.substring(0, slash);
        }
        int colon = host.indexOf(':');
        if (colon >= 0) {
            host = host.substring(0, colon);
        }
        return host.equals("localhost") || host.contains(".");
    }

    static String normaliseServer(String raw) {
        String value = raw.trim();
        if (value.isEmpty()) {
            return "";
        }
        if (!value.startsWith("http://") && !value.startsWith("https://")) {
            value = "https://" + value;
        }
        while (value.endsWith("/")) {
            value = value.substring(0, value.length() - 1);
        }
        return value;
    }

    private void toast(int message) {
        Toast.makeText(this, message, Toast.LENGTH_LONG).show();
    }

    private int dp(int value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }
}
