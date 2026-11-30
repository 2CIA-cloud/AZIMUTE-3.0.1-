package br.com.azimute.app;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(AzimuteNativePlugin.class);
        super.onCreate(savedInstanceState);
    }
}
