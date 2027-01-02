package com.jeanlimo.app;

import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;
import android.view.Gravity;
import android.view.View;
import android.view.WindowInsets;
import android.widget.Button;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;
import androidx.browser.trusted.TrustedWebActivityIntentBuilder;
import com.google.androidbrowserhelper.trusted.TwaLauncher;
import java.util.LinkedHashSet;
import java.util.Set;

/** A visible launch screen survives a failed handoff to the device's web browser. */
public final class MainActivity extends Activity {
    private static final String TAG = "JeanLimoLauncher";
    private static final Uri HOME = Uri.parse("https://jeanlimo.com/app");
    private static final String CHROME = "com.android.chrome";
    private static final int GOLD = Color.rgb(222, 189, 113);
    private final Handler handler = new Handler(Looper.getMainLooper());
    private Uri url = HOME;
    private TwaLauncher launcher;
    private boolean resumed, attempted, browserHandoff;
    private int generation;
    private TextView status;
    private Button launchButton, browserButton;
    private Runnable deadline;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        url = safeUrl(getIntent());
        attempted = state != null && state.getBoolean("attempted");
        showLaunchScreen();
    }

    @Override protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        url = safeUrl(intent);
        attempted = false;
        handler.post(() -> { if (resumed && !attempted) openTrusted(); });
    }

    // Only the explicitly supported Jean Limo app URL may enter the trusted web activity.
    private static Uri safeUrl(Intent intent) {
        Uri data = intent == null ? null : intent.getData();
        if (data == null || !"https".equalsIgnoreCase(data.getScheme()) ||
                !"jeanlimo.com".equalsIgnoreCase(data.getHost()) ||
                data.getUserInfo() != null || (data.getPort() != -1 && data.getPort() != 443)) return HOME;
        String path = data.getPath();
        return path != null && (path.equals("/app") || path.startsWith("/app/")) ? data : HOME;
    }

    private int dp(int n) { return Math.round(n * getResources().getDisplayMetrics().density); }
    private void showLaunchScreen() {
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setGravity(Gravity.CENTER);
        root.setBackgroundColor(Color.rgb(15, 20, 25));
        root.setPadding(dp(24), dp(32), dp(24), dp(32));
        root.setOnApplyWindowInsetsListener((v, insets) -> {
            int top = insets.getSystemWindowInsetTop(), bottom = insets.getSystemWindowInsetBottom();
            v.setPadding(dp(24) + insets.getSystemWindowInsetLeft(), dp(32) + top,
                    dp(24) + insets.getSystemWindowInsetRight(), dp(32) + bottom);
            return insets;
        });
        ImageView mark = new ImageView(this);
        mark.setImageResource(R.drawable.jl_icon);
        mark.setContentDescription("Jean Limo");
        root.addView(mark, new LinearLayout.LayoutParams(dp(104), dp(104)));
        TextView title = new TextView(this);
        title.setText("JEAN LIMO");
        title.setTextColor(GOLD); title.setTextSize(28); title.setGravity(Gravity.CENTER);
        root.addView(title);
        status = new TextView(this);
        status.setText("Open Jean Limo to book or manage your ride.");
        status.setTextColor(Color.WHITE); status.setTextSize(16); status.setGravity(Gravity.CENTER);
        status.setPadding(0, dp(20), 0, dp(20));
        root.addView(status, new LinearLayout.LayoutParams(-1, -2));
        launchButton = new Button(this);
        launchButton.setText("Open Jean Limo");
        launchButton.setTextColor(Color.BLACK); launchButton.setBackgroundTintList(android.content.res.ColorStateList.valueOf(GOLD));
        launchButton.setOnClickListener(v -> openTrusted());
        root.addView(launchButton, new LinearLayout.LayoutParams(-1, -2));
        browserButton = new Button(this);
        browserButton.setText("Open in browser");
        browserButton.setOnClickListener(v -> openBrowser());
        root.addView(browserButton, new LinearLayout.LayoutParams(-1, -2));
        setContentView(root);
    }

    @Override protected void onResume() {
        super.onResume();
        resumed = true;
        if (browserHandoff) {
            browserHandoff = false;
            status.setText("Open Jean Limo to continue.");
            launchButton.setEnabled(true);
        }
        if (!attempted) handler.post(() -> { if (resumed && !attempted) openTrusted(); });
    }

    @Override protected void onPause() {
        resumed = false;
        clearDeadline();
        if (attempted) browserHandoff = true;
        super.onPause();
    }

    @Override protected void onSaveInstanceState(Bundle out) {
        out.putBoolean("attempted", attempted);
        super.onSaveInstanceState(out);
    }

    private void clearDeadline() {
        if (deadline != null) handler.removeCallbacks(deadline);
        deadline = null;
    }

    private void stopLauncher() {
        clearDeadline();
        generation++;
        if (launcher != null) {
            try { launcher.destroy(); }
            catch (RuntimeException e) { Log.w(TAG, "Could not release browser connection", e); }
            launcher = null;
        }
    }

    private boolean canOpen(String pkg) {
        Intent general = new Intent(Intent.ACTION_VIEW, Uri.parse("https://example.com/"))
                .addCategory(Intent.CATEGORY_BROWSABLE).setPackage(pkg);
        return general.resolveActivity(getPackageManager()) != null;
    }

    private Set<String> browserPackages() {
        Set<String> packages = new LinkedHashSet<>();
        PackageManager pm = getPackageManager();
        Intent generic = new Intent(Intent.ACTION_VIEW, Uri.parse("https://example.com/"))
                .addCategory(Intent.CATEGORY_BROWSABLE);
        // Chrome is a known TWA provider; retain the installed default/other browsers as fallback.
        if (canOpen(CHROME)) packages.add(CHROME);
        ResolveInfo def = pm.resolveActivity(generic, PackageManager.MATCH_DEFAULT_ONLY);
        if (def != null && def.activityInfo != null &&
                !getPackageName().equals(def.activityInfo.packageName) &&
                !"android".equals(def.activityInfo.packageName)) packages.add(def.activityInfo.packageName);
        for (ResolveInfo info : pm.queryIntentActivities(generic, PackageManager.MATCH_DEFAULT_ONLY)) {
            if (info.activityInfo != null && !getPackageName().equals(info.activityInfo.packageName))
                packages.add(info.activityInfo.packageName);
        }
        return packages;
    }

    private void openTrusted() {
        if (!resumed || isFinishing() || isDestroyed()) return;
        attempted = true;
        stopLauncher();
        status.setText("Opening Jean Limo…");
        launchButton.setEnabled(false);
        final int token = generation;
        try {
            String provider = canOpen(CHROME) ? CHROME : null;
            launcher = provider == null ? new TwaLauncher(this) : new TwaLauncher(this, provider);
            TrustedWebActivityIntentBuilder builder = new TrustedWebActivityIntentBuilder(url);
            // A visible, bounded wait prevents a silent browser handoff failure.
            deadline = () -> {
                if (resumed && token == generation && !isFinishing()) {
                    Log.w(TAG, "No foreground browser handoff; trying browser fallback");
                    openBrowser();
                }
            };
            handler.postDelayed(deadline, 5000L);
            launcher.launch(builder, null, null, () -> {
                // Do not finish this activity or clear the watchdog: onPause confirms the handoff.
                Log.d(TAG, "Trusted browser launch requested");
            }, (context, request, packageName, completion) -> {
                handler.post(() -> { if (resumed && token == generation && !isFinishing()) openBrowser(); });
            });
        } catch (RuntimeException e) {
            Log.w(TAG, "Trusted browser handoff failed", e);
            openBrowser();
        }
    }

    private void openBrowser() {
        if (!resumed || isFinishing() || isDestroyed()) return;
        attempted = true;
        stopLauncher();
        launchButton.setEnabled(true);
        status.setText("Opening Jean Limo in your browser…");
        try {
            for (String pkg : browserPackages()) {
                try {
                    // Explicit package prevents Android App Links from reopening this activity.
                    Intent browser = new Intent(Intent.ACTION_VIEW, url).addCategory(Intent.CATEGORY_BROWSABLE).setPackage(pkg);
                    startActivity(browser);
                    return;
                } catch (RuntimeException e) { Log.w(TAG, "Browser unavailable: " + pkg, e); }
            }
        } catch (RuntimeException e) { Log.w(TAG, "Could not find a browser", e); }
        status.setText("No compatible browser could be opened. Enable or update Chrome, then try again. Visit jeanlimo.com/app in your browser.");
        launchButton.setEnabled(true);
    }

    @Override protected void onDestroy() {
        stopLauncher();
        handler.removeCallbacksAndMessages(null);
        super.onDestroy();
    }
}
