package de.heimatnetz.mvp;

import android.Manifest;
import android.app.Activity;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.MimeTypeMap;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.GeolocationPermissions;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.Collections;

public class MainActivity extends Activity {

    private WebView webView;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        webView = new WebView(this);
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setGeolocationEnabled(true);
        settings.setLoadWithOverviewMode(true);
        settings.setUseWideViewPort(true);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
        // Normaler mobiler Chrome-User-Agent ohne "wv"-Marker, damit
        // Backend-Anfragen wie aus einem Browser behandelt werden.
        settings.setUserAgentString(
                "Mozilla/5.0 (Linux; Android 14; Mobile) AppleWebKit/537.36 "
                        + "(KHTML, like Gecko) Chrome/120.0.6099.230 Mobile Safari/537.36");

        // Web-Assets wie bei Capacitor unter https://localhost ausliefern,
        // damit Origin, localStorage und API-Aufrufe wie in der echten App laufen.
        webView.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (!"localhost".equals(uri.getHost())) {
                    return null;
                }
                String path = uri.getPath();
                if (path == null || path.equals("/") || path.isEmpty()) {
                    path = "/index.html";
                }
                String assetPath = path.substring(1);
                try {
                    InputStream input = getAssets().open(assetPath);
                    return new WebResourceResponse(mimeType(assetPath), "utf-8", input);
                } catch (IOException e) {
                    // SPA-Fallback: Routen ohne Dateiendung auf index.html
                    if (!assetPath.contains(".")) {
                        try {
                            InputStream input = getAssets().open("index.html");
                            return new WebResourceResponse("text/html", "utf-8", input);
                        } catch (IOException ignored) {
                            // unten 404
                        }
                    }
                    return new WebResourceResponse(
                            "text/plain", "utf-8", 404, "Not Found",
                            Collections.emptyMap(),
                            new ByteArrayInputStream("Not Found".getBytes(StandardCharsets.UTF_8)));
                }
            }
        });
        // Standort fuer die Kartenansicht ("Mein Standort") erlauben;
        // die Android-Berechtigung wird beim Start angefragt.
        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onGeolocationPermissionsShowPrompt(String origin, GeolocationPermissions.Callback callback) {
                callback.invoke(origin, true, false);
            }
        });
        if (checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[]{
                    Manifest.permission.ACCESS_FINE_LOCATION,
                    Manifest.permission.ACCESS_COARSE_LOCATION}, 6);
        }
        setContentView(webView);
        webView.loadUrl("https://localhost/index.html");
    }

    private String mimeType(String path) {
        String ext = MimeTypeMap.getFileExtensionFromUrl(path);
        if (ext != null) {
            String mime = MimeTypeMap.getSingleton().getMimeTypeFromExtension(ext.toLowerCase());
            if (mime != null) {
                return mime;
            }
            switch (ext.toLowerCase()) {
                case "js":
                    return "application/javascript";
                case "css":
                    return "text/css";
                case "svg":
                    return "image/svg+xml";
                case "webmanifest":
                    return "application/manifest+json";
                case "json":
                    return "application/json";
                default:
                    break;
            }
        }
        return "application/octet-stream";
    }

    @Override
    public void onBackPressed() {
        if (webView != null && webView.canGoBack()) {
            webView.goBack();
        } else {
            super.onBackPressed();
        }
    }
}
