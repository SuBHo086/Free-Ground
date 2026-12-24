package com.freeground.app;

import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(AllFilesPlugin.class); // must come before super.onCreate
        registerPlugin(JobNoticePlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        // Phones scroll by touch: no scroll bar drawn over the page.
        getBridge().getWebView().setVerticalScrollBarEnabled(false);
        getBridge().getWebView().setHorizontalScrollBarEnabled(false);
    }
}
