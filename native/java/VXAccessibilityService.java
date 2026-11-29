package com.sadia.ai;

import android.accessibilityservice.AccessibilityService;
import android.accessibilityservice.GestureDescription;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Path;
import android.graphics.Rect;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.util.Base64;
import android.util.DisplayMetrics;
import android.view.Display;
import android.view.accessibility.AccessibilityEvent;
import android.view.accessibility.AccessibilityNodeInfo;
import java.io.ByteArrayOutputStream;
import java.util.List;
import java.util.Locale;

/** Lets Sadia press, type, scroll, read and see the screen when the user switches this service on. */
public class VXAccessibilityService extends AccessibilityService {
    public static volatile VXAccessibilityService instance;
    private static volatile boolean armed = false;
    private static volatile long armedAt = 0;

    /** Apps where Sadia must never act (money, system permission dialogs). */
    private static final String[] BLOCK = {"bkash", "nagad", "rocket", "bank", "wallet", "upay", "paypal", "binance",
            "payoneer", "paytm", "phonepe", "packageinstaller", "permissioncontroller"};

    public interface ShotCb {
        void done(String b64, String err);
    }

    public static void armAutoSend() {
        armed = true;
        armedAt = System.currentTimeMillis();
    }

    public static boolean isEnabled(Context c) {
        try {
            String s = Settings.Secure.getString(c.getContentResolver(), Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES);
            if (s == null) return false;
            ComponentName cn = new ComponentName(c, VXAccessibilityService.class);
            return s.contains(cn.flattenToString()) || s.contains(cn.flattenToShortString());
        } catch (Exception e) {
            return false;
        }
    }

    @Override
    protected void onServiceConnected() {
        instance = this;
    }

    @Override
    public boolean onUnbind(Intent intent) {
        instance = null;
        return super.onUnbind(intent);
    }

    @Override
    public void onDestroy() {
        instance = null;
        super.onDestroy();
    }

    @Override
    public void onInterrupt() {
    }

    /* ---------- where am I / safety ---------- */

    public String pkg() {
        try {
            AccessibilityNodeInfo r = getRootInActiveWindow();
            return r == null || r.getPackageName() == null ? "" : r.getPackageName().toString();
        } catch (Exception e) {
            return "";
        }
    }

    public boolean blocked() {
        String p = pkg().toLowerCase(Locale.ROOT);
        if (p.isEmpty() || p.equals(getPackageName())) return false;
        for (String b : BLOCK) if (p.contains(b)) return true;
        return false;
    }

    /* ---------- WhatsApp auto-send ---------- */

    @Override
    public void onAccessibilityEvent(AccessibilityEvent e) {
        try {
            if (!armed || e == null || e.getPackageName() == null) return;
            if (System.currentTimeMillis() - armedAt > 15000) {
                armed = false;
                return;
            }
            if (!"com.whatsapp".contentEquals(e.getPackageName()) && !"com.whatsapp.w4b".contentEquals(e.getPackageName())) return;
            AccessibilityNodeInfo root = getRootInActiveWindow();
            if (root == null) return;
            AccessibilityNodeInfo target = null;
            List<AccessibilityNodeInfo> byId = root.findAccessibilityNodeInfosByViewId(e.getPackageName() + ":id/send");
            if (byId != null && !byId.isEmpty()) target = byId.get(0);
            if (target == null) {
                for (String label : new String[]{"Send", "পাঠান"}) {
                    List<AccessibilityNodeInfo> l = root.findAccessibilityNodeInfosByText(label);
                    if (l != null && !l.isEmpty()) {
                        target = l.get(0);
                        break;
                    }
                }
            }
            if (target != null && clickUp(target)) armed = false;
        } catch (Exception ignored) {
        }
    }

    private boolean clickUp(AccessibilityNodeInfo n) {
        AccessibilityNodeInfo cur = n;
        int depth = 0;
        while (cur != null && depth < 6) {
            if (cur.isClickable() && cur.performAction(AccessibilityNodeInfo.ACTION_CLICK)) return true;
            cur = cur.getParent();
            depth++;
        }
        return false;
    }

    /* ---------- gestures and global actions ---------- */

    public boolean global(String action) {
        int a;
        switch (action == null ? "" : action) {
            case "back": a = GLOBAL_ACTION_BACK; break;
            case "home": a = GLOBAL_ACTION_HOME; break;
            case "recents": a = GLOBAL_ACTION_RECENTS; break;
            case "notifications": a = GLOBAL_ACTION_NOTIFICATIONS; break;
            case "quicksettings": a = GLOBAL_ACTION_QUICK_SETTINGS; break;
            case "lock":
                if (Build.VERSION.SDK_INT < 28) return false;
                a = GLOBAL_ACTION_LOCK_SCREEN;
                break;
            case "screenshot":
                if (Build.VERSION.SDK_INT < 28) return false;
                a = GLOBAL_ACTION_TAKE_SCREENSHOT;
                break;
            default: return false;
        }
        return performGlobalAction(a);
    }

    private float px(float v, int size) {
        return v <= 1f ? v * size : v;
    }

    public boolean tap(float x, float y) {
        DisplayMetrics dm = getResources().getDisplayMetrics();
        Path p = new Path();
        p.moveTo(px(x, dm.widthPixels), px(y, dm.heightPixels));
        GestureDescription.Builder b = new GestureDescription.Builder();
        b.addStroke(new GestureDescription.StrokeDescription(p, 0, 60));
        return dispatchGesture(b.build(), null, null);
    }

    public boolean swipe(float x1, float y1, float x2, float y2, long ms) {
        DisplayMetrics dm = getResources().getDisplayMetrics();
        Path p = new Path();
        p.moveTo(px(x1, dm.widthPixels), px(y1, dm.heightPixels));
        p.lineTo(px(x2, dm.widthPixels), px(y2, dm.heightPixels));
        GestureDescription.Builder b = new GestureDescription.Builder();
        b.addStroke(new GestureDescription.StrokeDescription(p, 0, Math.max(100, ms)));
        return dispatchGesture(b.build(), null, null);
    }

    /* ---------- typing, clicking, scrolling ---------- */

    private AccessibilityNodeInfo findEditable(AccessibilityNodeInfo n, int depth) {
        if (n == null || depth > 25) return null;
        if (n.isEditable()) return n;
        for (int i = 0; i < n.getChildCount(); i++) {
            AccessibilityNodeInfo r = findEditable(n.getChild(i), depth + 1);
            if (r != null) return r;
        }
        return null;
    }

    public boolean type(String text) {
        AccessibilityNodeInfo root = getRootInActiveWindow();
        if (root == null) return false;
        AccessibilityNodeInfo f = root.findFocus(AccessibilityNodeInfo.FOCUS_INPUT);
        if (f == null) f = findEditable(root, 0);
        if (f == null) return false;
        Bundle a = new Bundle();
        a.putCharSequence(AccessibilityNodeInfo.ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE, text);
        return f.performAction(AccessibilityNodeInfo.ACTION_SET_TEXT, a);
    }

    public boolean clickText(String text) {
        AccessibilityNodeInfo root = getRootInActiveWindow();
        if (root == null || text == null) return false;
        List<AccessibilityNodeInfo> l = root.findAccessibilityNodeInfosByText(text);
        if (l == null) return false;
        for (AccessibilityNodeInfo n : l) {
            if (clickUp(n)) return true;
        }
        return false;
    }

    public boolean edit(String act) {
        AccessibilityNodeInfo root = getRootInActiveWindow();
        if (root == null) return false;
        AccessibilityNodeInfo f = root.findFocus(AccessibilityNodeInfo.FOCUS_INPUT);
        if (f == null) f = findEditable(root, 0);
        if (f == null) return false;
        if ("paste".equals(act)) return f.performAction(AccessibilityNodeInfo.ACTION_PASTE);
        if ("copy".equals(act)) return f.performAction(AccessibilityNodeInfo.ACTION_COPY);
        if ("cut".equals(act)) return f.performAction(AccessibilityNodeInfo.ACTION_CUT);
        if ("selectall".equals(act)) {
            Bundle b = new Bundle();
            CharSequence t = f.getText();
            b.putInt(AccessibilityNodeInfo.ACTION_ARGUMENT_SELECTION_START_INT, 0);
            b.putInt(AccessibilityNodeInfo.ACTION_ARGUMENT_SELECTION_END_INT, t == null ? 0 : t.length());
            return f.performAction(AccessibilityNodeInfo.ACTION_SET_SELECTION, b);
        }
        return false;
    }

    private AccessibilityNodeInfo findScrollable(AccessibilityNodeInfo n, int depth) {
        if (n == null || depth > 25) return null;
        if (n.isScrollable()) return n;
        for (int i = 0; i < n.getChildCount(); i++) {
            AccessibilityNodeInfo r = findScrollable(n.getChild(i), depth + 1);
            if (r != null) return r;
        }
        return null;
    }

    public boolean scroll(String dir) {
        AccessibilityNodeInfo root = getRootInActiveWindow();
        AccessibilityNodeInfo s = findScrollable(root, 0);
        if (s == null) return false;
        int act = "up".equals(dir) ? AccessibilityNodeInfo.ACTION_SCROLL_BACKWARD : AccessibilityNodeInfo.ACTION_SCROLL_FORWARD;
        return s.performAction(act);
    }

    /* ---------- reading the screen as a numbered list ---------- */

    private String labelOf(AccessibilityNodeInfo n) {
        CharSequence t = n.getText();
        CharSequence d = n.getContentDescription();
        if (t != null && t.length() > 0) return t.toString();
        if (d != null && d.length() > 0) return d.toString();
        return "";
    }

    private boolean qualifies(AccessibilityNodeInfo n) {
        if (!n.isVisibleToUser() || n.isPassword()) return false;
        return !labelOf(n).isEmpty() || n.isEditable() || n.isScrollable();
    }

    private boolean clickableNear(AccessibilityNodeInfo n) {
        AccessibilityNodeInfo cur = n;
        for (int i = 0; i < 4 && cur != null; i++) {
            if (cur.isClickable()) return true;
            cur = cur.getParent();
        }
        return false;
    }

    private void collect(AccessibilityNodeInfo n, StringBuilder sb, int depth, int[] counter, DisplayMetrics dm) {
        if (n == null || depth > 30 || sb.length() > 3800) return;
        if (qualifies(n)) {
            counter[0]++;
            Rect r = new Rect();
            n.getBoundsInScreen(r);
            String label = labelOf(n);
            if (label.length() > 60) label = label.substring(0, 60);
            sb.append('[').append(counter[0]).append("] ").append(label);
            if (n.isEditable()) sb.append(" (লেখার ঘর)");
            else if (clickableNear(n)) sb.append(" (বাটন)");
            if (n.isScrollable()) sb.append(" (স্ক্রল)");
            sb.append(" @").append(String.format(Locale.US, "%.2f,%.2f", r.centerX() / (float) dm.widthPixels, r.centerY() / (float) dm.heightPixels)).append('\n');
        }
        for (int i = 0; i < n.getChildCount(); i++) collect(n.getChild(i), sb, depth + 1, counter, dm);
    }

    public String read() {
        AccessibilityNodeInfo root = getRootInActiveWindow();
        if (root == null) return "";
        StringBuilder sb = new StringBuilder("অ্যাপ: " + pkg() + "\n");
        collect(root, sb, 0, new int[]{0}, getResources().getDisplayMetrics());
        return sb.toString();
    }

    private AccessibilityNodeInfo nth(AccessibilityNodeInfo n, int depth, int[] counter, int target) {
        if (n == null || depth > 30) return null;
        if (qualifies(n)) {
            counter[0]++;
            if (counter[0] == target) return n;
        }
        for (int i = 0; i < n.getChildCount(); i++) {
            AccessibilityNodeInfo r = nth(n.getChild(i), depth + 1, counter, target);
            if (r != null) return r;
        }
        return null;
    }

    public boolean clickIndex(int idx) {
        AccessibilityNodeInfo root = getRootInActiveWindow();
        if (root == null) return false;
        AccessibilityNodeInfo n = nth(root, 0, new int[]{0}, idx);
        if (n == null) return false;
        if (clickUp(n)) return true;
        Rect r = new Rect();
        n.getBoundsInScreen(r);
        return tap(r.centerX(), r.centerY());
    }

    /* ---------- screenshot (Android 11+) ---------- */

    public void shot(final ShotCb cb) {
        if (Build.VERSION.SDK_INT < 30) {
            cb.done(null, "স্ক্রিনের ছবি তুলতে Android ১১ বা তার বেশি লাগে");
            return;
        }
        takeScreenshot(Display.DEFAULT_DISPLAY, getMainExecutor(), new AccessibilityService.TakeScreenshotCallback() {
            @Override
            public void onSuccess(AccessibilityService.ScreenshotResult r) {
                try {
                    Bitmap hw = Bitmap.wrapHardwareBuffer(r.getHardwareBuffer(), r.getColorSpace());
                    Bitmap sw = hw.copy(Bitmap.Config.ARGB_8888, false);
                    r.getHardwareBuffer().close();
                    int w = 720;
                    int h = Math.round(sw.getHeight() * (w / (float) sw.getWidth()));
                    Bitmap sc = Bitmap.createScaledBitmap(sw, w, h, true);
                    ByteArrayOutputStream bo = new ByteArrayOutputStream();
                    sc.compress(Bitmap.CompressFormat.JPEG, 60, bo);
                    cb.done(Base64.encodeToString(bo.toByteArray(), Base64.NO_WRAP), null);
                } catch (Exception ex) {
                    cb.done(null, "ছবি বানানো যায়নি: " + ex.getMessage());
                }
            }

            @Override
            public void onFailure(int code) {
                cb.done(null, "স্ক্রিনশট নেওয়া যায়নি (কোড " + code + ")");
            }
        });
    }
}
