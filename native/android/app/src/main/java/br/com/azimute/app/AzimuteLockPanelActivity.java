package br.com.azimute.app;

import android.app.Activity;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.MotionEvent;
import android.view.View;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;

public class AzimuteLockPanelActivity extends Activity {
    private static final long HOLD_MS = 650L;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private Runnable tickRunnable;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
            setShowWhenLocked(true);
            setTurnScreenOn(true);
        } else {
            getWindow().addFlags(
                WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED
                    | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON
            );
        }
        setContentView(R.layout.az_lock_panel);

        AzimuteShortcutsConfig cfg = AzimuteShortcutsConfig.load(this);
        bindHoldSlot(
            findViewById(R.id.azPanelSlot1),
            findViewById(R.id.azPanelLbl1),
            findViewById(R.id.azPanelProg1),
            cfg.lockBtn1Enabled ? cfg.lockBtn1 : "none"
        );
        bindHoldSlot(
            findViewById(R.id.azPanelSlot2),
            findViewById(R.id.azPanelLbl2),
            findViewById(R.id.azPanelProg2),
            cfg.lockBtn2Enabled ? cfg.lockBtn2 : "none"
        );
        bindHoldSlot(
            findViewById(R.id.azPanelSlot3),
            findViewById(R.id.azPanelLbl3),
            findViewById(R.id.azPanelProg3),
            cfg.lockBtn3Enabled ? cfg.lockBtn3 : "empty"
        );
        bindHoldSlot(
            findViewById(R.id.azPanelSlot4),
            findViewById(R.id.azPanelLbl4),
            findViewById(R.id.azPanelProg4),
            cfg.lockBtn4Enabled ? cfg.lockBtn4 : "empty"
        );

        Button closeBtn = findViewById(R.id.azPanelCloseBtn);
        if (closeBtn != null) {
            closeBtn.setOnClickListener(v -> finish());
        }
    }

    private void bindHoldSlot(LinearLayout slot, TextView lbl, ProgressBar prog, final String actionId) {
        if (slot == null || lbl == null || prog == null) return;
        if ("empty".equals(actionId)) {
            slot.setVisibility(View.GONE);
            return;
        }
        slot.setVisibility(View.VISIBLE);
        lbl.setText(AzimuteShortcutsConfig.actionLabel(actionId));
        if ("none".equals(actionId)) {
            slot.setAlpha(0.4f);
            return;
        }
        slot.setOnTouchListener((v, event) -> {
            int act = event.getActionMasked();
            if (act == MotionEvent.ACTION_DOWN) {
                startHold(prog, actionId);
                return true;
            } else if (act == MotionEvent.ACTION_UP || act == MotionEvent.ACTION_CANCEL) {
                cancelHold(prog);
                return true;
            }
            return false;
        });
    }

    private void startHold(final ProgressBar prog, final String actionId) {
        cancelHold(prog);
        final long startMs = System.currentTimeMillis();
        tickRunnable = new Runnable() {
            @Override
            public void run() {
                long elapsed = System.currentTimeMillis() - startMs;
                int pct = (int) Math.min(100, (elapsed * 100L) / HOLD_MS);
                prog.setProgress(pct);
                if (elapsed >= HOLD_MS) {
                    AzimuteShortcutsConfig.dispatchAction(getApplicationContext(), actionId, "lock_panel");
                    finish();
                } else {
                    handler.postDelayed(this, 25L);
                }
            }
        };
        handler.post(tickRunnable);
    }

    private void cancelHold(ProgressBar prog) {
        if (tickRunnable != null) {
            handler.removeCallbacks(tickRunnable);
            tickRunnable = null;
        }
        if (prog != null) prog.setProgress(0);
    }

    @Override
    protected void onDestroy() {
        if (tickRunnable != null) handler.removeCallbacks(tickRunnable);
        super.onDestroy();
    }
}
