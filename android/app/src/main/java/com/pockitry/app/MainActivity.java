package com.pockitry.app;

import android.content.res.Configuration;
import android.os.Bundle;
import android.view.View;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(PockitryBarsPlugin.class);
        super.onCreate(savedInstanceState);

        int nightFlags = getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK;
        View webView = getBridge() != null ? getBridge().getWebView() : null;
        PockitryBarsPlugin.applyBars(this, webView, nightFlags == Configuration.UI_MODE_NIGHT_YES);
    }
}
