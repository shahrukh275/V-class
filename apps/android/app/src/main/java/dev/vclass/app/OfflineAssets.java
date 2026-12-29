package dev.vclass.app;

import android.content.res.AssetManager;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;

/**
 * Serves the classroom that is packed inside the APK (`assets/web`, built by `npm run build --base=./`)
 * from a private https origin, so the app opens with no school server and no internet at all.
 *
 * <p>Written by hand instead of `WebViewAssetLoader` because this app deliberately carries no AndroidX.
 * A https origin matters: `file://` pages get no working localStorage in WebView, and the classroom
 * keeps the lesson and the board in it.
 */
final class OfflineAssets extends WebViewClient {

    static final String ORIGIN = "https://vclass.local";
    static final String START = ORIGIN + "/index.html";

    private static final Map<String, String> TYPES = new HashMap<>();

    static {
        TYPES.put("html", "text/html");
        TYPES.put("js", "text/javascript");
        TYPES.put("mjs", "text/javascript");
        TYPES.put("css", "text/css");
        TYPES.put("json", "application/json");
        TYPES.put("webmanifest", "application/manifest+json");
        TYPES.put("png", "image/png");
        TYPES.put("jpg", "image/jpeg");
        TYPES.put("jpeg", "image/jpeg");
        TYPES.put("webp", "image/webp");
        TYPES.put("svg", "image/svg+xml");
        TYPES.put("ico", "image/x-icon");
        TYPES.put("woff2", "font/woff2");
        TYPES.put("woff", "font/woff");
        TYPES.put("map", "application/json");
        TYPES.put("txt", "text/plain");
        TYPES.put("wasm", "application/wasm");
    }

    private final AssetManager assets;

    OfflineAssets(AssetManager assets) {
        this.assets = assets;
    }

    @Override
    public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
        String url = request.getUrl().toString();
        if (!url.startsWith(ORIGIN)) {
            return null;
        }
        String path = request.getUrl().getPath();
        if (path == null || path.isEmpty() || path.equals("/")) {
            path = "/index.html";
        }
        // an API call has no local answer: returning null lets it fail like any unreachable server, and
        // the classroom's static-host fallback keeps teaching without it
        if (path.startsWith("/api/")) {
            return null;
        }
        try {
            InputStream stream = assets.open("web" + path);
            String type = TYPES.getOrDefault(extension(path), "application/octet-stream");
            Map<String, String> headers = new HashMap<>();
            headers.put("Cache-Control", "no-cache");
            return new WebResourceResponse(type, "utf-8", 200, "OK", headers, stream);
        } catch (IOException missing) {
            // a missing asset is a real 404, not a silent blank page
            return new WebResourceResponse(
                    "text/plain",
                    "utf-8",
                    404,
                    "Not Found",
                    new HashMap<>(),
                    new ByteArrayInputStream(("missing " + path).getBytes()));
        }
    }

    private static String extension(String path) {
        int dot = path.lastIndexOf('.');
        int slash = path.lastIndexOf('/');
        if (dot <= slash || dot == path.length() - 1) {
            return "";
        }
        return path.substring(dot + 1).toLowerCase(Locale.ROOT);
    }
}
