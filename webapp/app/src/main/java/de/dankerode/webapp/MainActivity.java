package de.dankerode.webapp;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.net.Uri;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.webkit.GeolocationPermissions;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;

public class MainActivity extends Activity {

    private static final String START_URL =
            "https://heimatnetz-regional.astralwesennummer3.chatgpt.site/#/profil";

    private WebView webView;
    private LinearLayout errorLayout;
    private String injectScript;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        // Standort-Berechtigung fuer den "Mein Standort"-Button der Karte
        if (checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION)
                != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[]{
                    Manifest.permission.ACCESS_FINE_LOCATION,
                    Manifest.permission.ACCESS_COARSE_LOCATION}, 1);
        }

        FrameLayout root = new FrameLayout(this);

        webView = new WebView(this);
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setGeolocationEnabled(true);
        settings.setLoadWithOverviewMode(true);
        settings.setUseWideViewPort(true);
        settings.setSupportZoom(true);
        settings.setBuiltInZoomControls(true);
        settings.setDisplayZoomControls(false);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setUserAgentString(
                "Mozilla/5.0 (Linux; Android 14; Mobile) "
                        + "AppleWebKit/537.36 (KHTML, like Gecko) "
                        + "Chrome/120.0.6099.230 Mobile Safari/537.36");

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onGeolocationPermissionsShowPrompt(
                    String origin, GeolocationPermissions.Callback callback) {
                callback.invoke(origin, true, false);
            }
        });

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return handleUrl(request.getUrl());
            }

            @SuppressWarnings("deprecation")
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, String url) {
                return handleUrl(Uri.parse(url));
            }

            @Override
            public void onPageStarted(WebView view, String url, Bitmap favicon) {
                errorLayout.setVisibility(View.GONE);
                webView.setVisibility(View.VISIBLE);
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                injectMap(view);
            }

            @Override
            public void doUpdateVisitedHistory(WebView view, String url, boolean isReload) {
                // SPA-Navigation (Hash-Wechsel): Injektion erneut pruefen,
                // das Skript selbst verhindert doppeltes Einfuegen.
                injectMap(view);
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request,
                                        WebResourceError error) {
                if (request.isForMainFrame()) {
                    showError();
                }
            }

            @SuppressWarnings("deprecation")
            @Override
            public void onReceivedError(WebView view, int errorCode,
                                        String description, String failingUrl) {
                showError();
            }
        });

        root.addView(webView, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT));

        errorLayout = new LinearLayout(this);
        errorLayout.setOrientation(LinearLayout.VERTICAL);
        errorLayout.setGravity(Gravity.CENTER);
        int pad = (int) (24 * getResources().getDisplayMetrics().density);
        errorLayout.setPadding(pad, pad, pad, pad);
        errorLayout.setVisibility(View.GONE);

        TextView errorText = new TextView(this);
        errorText.setText("Die Seite konnte nicht geladen werden.\n\n"
                + "Bitte prüfe deine Internetverbindung und versuche es erneut.");
        errorText.setGravity(Gravity.CENTER);
        errorText.setTextSize(17);
        errorLayout.addView(errorText, new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT,
                LinearLayout.LayoutParams.WRAP_CONTENT));

        Button reloadButton = new Button(this);
        reloadButton.setText("Neu laden");
        reloadButton.setOnClickListener(v -> {
            errorLayout.setVisibility(View.GONE);
            webView.setVisibility(View.VISIBLE);
            webView.loadUrl(START_URL);
        });
        LinearLayout.LayoutParams buttonParams = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT,
                LinearLayout.LayoutParams.WRAP_CONTENT);
        buttonParams.topMargin = pad;
        errorLayout.addView(reloadButton, buttonParams);

        root.addView(errorLayout, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT));

        setContentView(root);

        if (savedInstanceState != null) {
            webView.restoreState(savedInstanceState);
        } else {
            webView.loadUrl(START_URL);
        }
    }

    /* Karten-Overlay (Snap-Map-/Google-Maps-Design) in die Seite injizieren.
       Leaflet kommt vom CDN, map.css/map.js aus den App-Assets. */
    private void injectMap(WebView view) {
        String script = buildInjectScript();
        if (script != null) {
            view.evaluateJavascript(script, null);
        }
    }

    private String buildInjectScript() {
        if (injectScript != null) {
            return injectScript;
        }
        try {
            String css = readAsset("map.css");
            String js = readAsset("map.js");
            injectScript =
                    "(function(){"
                    + "if(document.getElementById('dk-map-fab'))return;"
                    + "var css=" + JSONObject.quote(css) + ";"
                    + "var code=" + JSONObject.quote(js) + ";"
                    + "if(!document.getElementById('dk-map-style')){"
                    + "var st=document.createElement('style');st.id='dk-map-style';"
                    + "st.textContent=css;document.head.appendChild(st);}"
                    + "if(!document.getElementById('dk-leaflet-css')){"
                    + "var lk=document.createElement('link');lk.id='dk-leaflet-css';"
                    + "lk.rel='stylesheet';"
                    + "lk.href='https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';"
                    + "document.head.appendChild(lk);}"
                    + "function run(){(0,eval)(code);}"
                    + "if(window.L){run();}"
                    + "else{var sc=document.createElement('script');"
                    + "sc.src='https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';"
                    + "sc.onload=run;document.head.appendChild(sc);}"
                    + "})()";
        } catch (Exception e) {
            injectScript = null;
        }
        return injectScript;
    }

    private String readAsset(String name) throws Exception {
        try (InputStream in = getAssets().open(name);
             ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            byte[] buf = new byte[8192];
            int n;
            while ((n = in.read(buf)) != -1) {
                out.write(buf, 0, n);
            }
            return out.toString(StandardCharsets.UTF_8.name());
        }
    }

    private boolean handleUrl(Uri uri) {
        String scheme = uri.getScheme();
        if (scheme == null) {
            return false;
        }
        if (scheme.equals("http") || scheme.equals("https")) {
            return false; // in der WebView laden
        }
        // mailto:, tel:, sms:, geo:, intent: usw. an andere Apps übergeben
        try {
            Intent intent = new Intent(Intent.ACTION_VIEW, uri);
            startActivity(intent);
        } catch (Exception ignored) {
            // Keine passende App installiert: nichts tun
        }
        return true;
    }

    private void showError() {
        webView.setVisibility(View.GONE);
        errorLayout.setVisibility(View.VISIBLE);
    }

    @Override
    public void onBackPressed() {
        if (webView == null) {
            super.onBackPressed();
            return;
        }
        // Erst die Karte schließen, dann in der WebView zurück
        webView.evaluateJavascript(
                "(function(){if(window.__dkMapIsOpen&&window.__dkMapIsOpen())"
                        + "{window.__dkCloseMap();return 'closed';}return 'open';})()",
                value -> {
                    if (value != null && value.contains("closed")) {
                        return;
                    }
                    if (webView.canGoBack()) {
                        webView.goBack();
                    } else {
                        finish();
                    }
                });
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        if (webView != null) {
            webView.saveState(outState);
        }
    }

    @Override
    protected void onDestroy() {
        if (webView != null) {
            webView.destroy();
        }
        super.onDestroy();
    }
}
