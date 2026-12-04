package com.pockitry.app;

import android.app.Activity;
import android.content.res.Configuration;
import android.graphics.Color;
import android.graphics.drawable.ColorDrawable;
import android.os.Build;
import android.view.View;
import android.view.ViewParent;
import android.view.Window;
import android.view.WindowManager;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "PockitryBars")
public class PockitryBarsPlugin extends Plugin {

    private static Boolean lastIsDark = null;

    @Override
    protected void handleOnResume() {
        super.handleOnResume();
        reapplyIfSet();
    }

    @Override
    protected void handleOnConfigurationChanged(Configuration newConfig) {
        super.handleOnConfigurationChanged(newConfig);
        reapplyIfSet();
        JSObject data = new JSObject();
        data.put("isDark", (newConfig.uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES);
        notifyListeners("systemThemeChanged", data);
    }

    @PluginMethod
    public void getSystemDark(PluginCall call) {
        int nightFlags = getContext().getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK;
        JSObject ret = new JSObject();
        ret.put("isDark", nightFlags == Configuration.UI_MODE_NIGHT_YES);
        call.resolve(ret);
    }

    private void reapplyIfSet() {
        Activity activity = getActivity();
        if (activity != null && lastIsDark != null) {
            boolean dark = lastIsDark;
            activity.runOnUiThread(() -> {
                View webView = getBridge() != null ? getBridge().getWebView() : null;
                applyBars(activity, webView, dark);
            });
        }
    }

    @PluginMethod
    public void setDarkBars(PluginCall call) {
        boolean isDark = Boolean.TRUE.equals(call.getBoolean("isDark", false));
        lastIsDark = isDark;
        Activity activity = getActivity();
        if (activity != null) {
            activity.runOnUiThread(() -> {
                View webView = getBridge() != null ? getBridge().getWebView() : null;
                applyBars(activity, webView, isDark);
                call.resolve();
            });
        } else {
            call.resolve();
        }
    }

    public static void applyBars(Activity activity, View webView, boolean isDark) {
        Window window = activity.getWindow();
        if (window == null) return;

        int bgColor = Color.parseColor(isDark ? "#090D16" : "#F6F8F7");

        window.clearFlags(WindowManager.LayoutParams.FLAG_TRANSLUCENT_STATUS | WindowManager.LayoutParams.FLAG_TRANSLUCENT_NAVIGATION);
        window.addFlags(WindowManager.LayoutParams.FLAG_DRAWS_SYSTEM_BAR_BACKGROUNDS);

        window.setBackgroundDrawable(new ColorDrawable(bgColor));
        View decor = window.getDecorView();
        decor.setBackgroundColor(bgColor);

        View content = activity.findViewById(android.R.id.content);
        if (content != null) {
            content.setBackgroundColor(bgColor);
        }

        if (webView != null) {
            webView.setBackgroundColor(bgColor);
            ViewParent parent = webView.getParent();
            while (parent instanceof View) {
                ((View) parent).setBackgroundColor(bgColor);
                parent = parent.getParent();
            }
        }

        // Disable Android 10-16 forced white translucent scrim on 3-button nav & status bar
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            window.setStatusBarContrastEnforced(false);
            window.setNavigationBarContrastEnforced(false);
        }

        window.setStatusBarColor(Color.TRANSPARENT);
        window.setNavigationBarColor(Color.TRANSPARENT);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            window.setNavigationBarDividerColor(Color.TRANSPARENT);
        }

        WindowInsetsControllerCompat controller = WindowCompat.getInsetsController(window, decor);
        if (controller != null) {
            controller.setAppearanceLightStatusBars(!isDark);
            controller.setAppearanceLightNavigationBars(!isDark);
        }
    }
}
