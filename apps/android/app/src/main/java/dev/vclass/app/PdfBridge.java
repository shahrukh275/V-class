package dev.vclass.app;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.graphics.pdf.PdfRenderer;
import android.os.ParcelFileDescriptor;
import android.util.Base64;
import android.webkit.JavascriptInterface;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;

/**
 * Renders PDF pages with the platform PdfRenderer. The WebView on Android 11 and below is too old
 * for PDF.js to decode every page (ASCII85 + Flate pages came back empty), while the platform
 * renderer handles the same files. It returns JPEG data URLs, exactly what the board stores.
 */
final class PdfBridge {
    private static final int MAX_WIDTH = 1200;

    private final Context context;

    PdfBridge(Context context) {
        this.context = context.getApplicationContext();
    }

    @JavascriptInterface
    public String renderPages(String base64, int maxPages) {
        JSONObject result = new JSONObject();
        File file = null;
        ParcelFileDescriptor descriptor = null;
        PdfRenderer renderer = null;
        try {
            byte[] bytes = Base64.decode(base64, Base64.DEFAULT);
            file = File.createTempFile("vclass-pdf-", ".pdf", context.getCacheDir());
            try (FileOutputStream output = new FileOutputStream(file)) {
                output.write(bytes);
            }
            descriptor = ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_ONLY);
            renderer = new PdfRenderer(descriptor);
            int limit = Math.max(1, Math.min(Math.min(maxPages, 40), renderer.getPageCount()));
            JSONArray pages = new JSONArray();
            for (int index = 0; index < limit; index += 1) {
                PdfRenderer.Page page = renderer.openPage(index);
                try {
                    int width = Math.min(MAX_WIDTH, Math.max(1, page.getWidth()));
                    int height = Math.max(1, Math.round(width * (page.getHeight() / (float) page.getWidth())));
                    Bitmap bitmap = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888);
                    bitmap.eraseColor(Color.WHITE);
                    page.render(bitmap, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY);
                    ByteArrayOutputStream jpeg = new ByteArrayOutputStream();
                    bitmap.compress(Bitmap.CompressFormat.JPEG, 85, jpeg);
                    bitmap.recycle();
                    pages.put(Base64.encodeToString(jpeg.toByteArray(), Base64.NO_WRAP));
                } finally {
                    page.close();
                }
            }
            result.put("pages", pages);
        } catch (Throwable error) {
            try {
                result.put("error", error.getMessage() == null ? error.getClass().getSimpleName() : error.getMessage());
            } catch (Exception ignored) {
                return "{\"error\":\"could not render the PDF\"}";
            }
        } finally {
            if (renderer != null) renderer.close();
            if (descriptor != null) {
                try {
                    descriptor.close();
                } catch (Exception ignored) {
                }
            }
            if (file != null) file.delete();
        }
        return result.toString();
    }
}
