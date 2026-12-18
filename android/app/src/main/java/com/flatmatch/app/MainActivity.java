package com.flatmatch.app;

import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.webkit.WebSettings;
import android.webkit.WebView;
import androidx.activity.EdgeToEdge;
import androidx.activity.OnBackPressedCallback;
import androidx.activity.SystemBarStyle;
import androidx.appcompat.app.AppCompatDelegate;
import androidx.core.content.ContextCompat;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebViewClient;

public class MainActivity extends BridgeActivity {

    // The web UI has no dark theme. This must run before attachBaseContext so Capacitor's
    // SystemBars resolves its DEFAULT style to dark icons even when the phone is in dark mode.
    static {
        AppCompatDelegate.setDefaultNightMode(AppCompatDelegate.MODE_NIGHT_NO);
    }

    // Large accessibility font scales (up to 200%) break fixed-height cards and the tab bar.
    private static final int MAX_TEXT_ZOOM_PERCENT = 130;

    private static final int NAV_BAR_LIGHT_SCRIM = 0xE6F7FAF8;
    private static final int NAV_BAR_DARK_SCRIM = 0x801B1B1B;

    private OnBackPressedCallback webHistoryBack;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        if (bridge == null) {
            return;
        }

        EdgeToEdge.enable(
            this,
            SystemBarStyle.light(Color.TRANSPARENT, Color.TRANSPARENT),
            SystemBarStyle.auto(NAV_BAR_LIGHT_SCRIM, NAV_BAR_DARK_SCRIM)
        );

        WebView webView = bridge.getWebView();
        configureWebView(webView);
        routeBackThroughWebHistory(webView);
    }

    private void configureWebView(WebView webView) {
        webView.setBackgroundColor(ContextCompat.getColor(this, R.color.flatmatch_paper));

        // API 31+ has the platform stretch effect; the older edge glow looks out of place.
        webView.setOverScrollMode(
            Build.VERSION.SDK_INT >= Build.VERSION_CODES.S ? View.OVER_SCROLL_IF_CONTENT_SCROLLS : View.OVER_SCROLL_NEVER
        );

        WebSettings settings = webView.getSettings();
        settings.setTextZoom(Math.min(settings.getTextZoom(), MAX_TEXT_ZOOM_PERCENT));
    }

    private void routeBackThroughWebHistory(WebView webView) {
        // Only enabled while there is router history, so at the root the system back gesture
        // (and its predictive back-to-home animation) leaves the app instead of trapping the user.
        webHistoryBack = new OnBackPressedCallback(false) {
            @Override
            public void handleOnBackPressed() {
                if (webView.canGoBack()) {
                    webView.goBack();
                } else {
                    setEnabled(false);
                    getOnBackPressedDispatcher().onBackPressed();
                }
            }
        };
        getOnBackPressedDispatcher().addCallback(this, webHistoryBack);

        bridge.setWebViewClient(
            new BridgeWebViewClient(bridge) {
                @Override
                public void doUpdateVisitedHistory(WebView view, String url, boolean isReload) {
                    super.doUpdateVisitedHistory(view, url, isReload);
                    webHistoryBack.setEnabled(view.canGoBack());
                }
            }
        );
    }
}
