package com.sadia.ai;

import android.Manifest;
import android.app.AlarmManager;
import android.app.NotificationManager;
import android.bluetooth.BluetoothAdapter;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.IntentFilter;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.database.Cursor;
import android.hardware.camera2.CameraAccessException;
import android.hardware.camera2.CameraCharacteristics;
import android.hardware.camera2.CameraManager;
import android.media.AudioManager;
import android.media.MediaMetadata;
import android.media.session.MediaController;
import android.media.session.MediaSessionManager;
import android.net.wifi.WifiManager;
import android.os.BatteryManager;
import android.os.Environment;
import android.os.StatFs;
import android.telecom.TelecomManager;
import android.view.KeyEvent;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;
import android.provider.AlarmClock;
import android.provider.CalendarContract;
import android.provider.ContactsContract;
import android.provider.Settings;
import android.telephony.SmsManager;
import android.util.DisplayMetrics;
import androidx.core.app.ActivityCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.ContextCompat;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

@CapacitorPlugin(
    name = "VXDevice",
    permissions = {
        @Permission(strings = {Manifest.permission.RECORD_AUDIO}, alias = "mic"),
        @Permission(strings = {Manifest.permission.CAMERA}, alias = "camera"),
        @Permission(strings = {Manifest.permission.READ_CONTACTS}, alias = "contacts"),
        @Permission(strings = {Manifest.permission.CALL_PHONE, Manifest.permission.ANSWER_PHONE_CALLS}, alias = "phone"),
        @Permission(strings = {Manifest.permission.SEND_SMS}, alias = "sms"),
        @Permission(strings = {Manifest.permission.READ_CALENDAR, Manifest.permission.WRITE_CALENDAR}, alias = "calendar"),
        @Permission(strings = {Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION}, alias = "location")
    }
)
public class VXDevicePlugin extends Plugin {

    private static final Map<String, String> ALIAS = new HashMap<>();
    static {
        ALIAS.put("ইউটিউব", "youtube"); ALIAS.put("হোয়াটসঅ্যাপ", "whatsapp"); ALIAS.put("ফেসবুক", "facebook");
        ALIAS.put("ক্যামেরা", "camera"); ALIAS.put("গ্যালারি", "gallery"); ALIAS.put("ক্রোম", "chrome");
        ALIAS.put("গুগল", "google"); ALIAS.put("ম্যাপ", "maps"); ALIAS.put("জিমেইল", "gmail");
        ALIAS.put("ক্যালকুলেটর", "calculator"); ALIAS.put("মেসেজ", "messages"); ALIAS.put("ফোন", "phone");
        ALIAS.put("সেটিংস", "settings"); ALIAS.put("টেলিগ্রাম", "telegram"); ALIAS.put("মেসেঞ্জার", "messenger");
        ALIAS.put("ইনস্টাগ্রাম", "instagram"); ALIAS.put("টিকটক", "tiktok"); ALIAS.put("বিকাশ", "bkash"); ALIAS.put("নগদ", "nagad");
    }

    private Context ctx() {
        return getContext();
    }

    private boolean granted(String p) {
        return ContextCompat.checkSelfPermission(ctx(), p) == PackageManager.PERMISSION_GRANTED;
    }

    private JSObject ok() {
        JSObject o = new JSObject();
        o.put("ok", true);
        return o;
    }

    private void startAct(Intent i) {
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        ctx().startActivity(i);
    }

    /* ---------- permissions ---------- */

    private JSObject status() {
        JSObject s = new JSObject();
        Context c = ctx();
        s.put("mic", granted(Manifest.permission.RECORD_AUDIO));
        s.put("camera", granted(Manifest.permission.CAMERA));
        s.put("contacts", granted(Manifest.permission.READ_CONTACTS));
        s.put("phone", granted(Manifest.permission.CALL_PHONE));
        s.put("sms", granted(Manifest.permission.SEND_SMS));
        s.put("calendar", granted(Manifest.permission.READ_CALENDAR) && granted(Manifest.permission.WRITE_CALENDAR));
        s.put("location", granted(Manifest.permission.ACCESS_FINE_LOCATION) || granted(Manifest.permission.ACCESS_COARSE_LOCATION));
        s.put("notifications", Build.VERSION.SDK_INT < 33 || granted(Manifest.permission.POST_NOTIFICATIONS));
        s.put("a11y", VXAccessibilityService.isEnabled(c));
        boolean notif = false;
        try {
            notif = NotificationManagerCompat.getEnabledListenerPackages(c).contains(c.getPackageName());
        } catch (Exception ignored) {
        }
        s.put("notif", notif);
        PowerManager pm = (PowerManager) c.getSystemService(Context.POWER_SERVICE);
        s.put("battery", pm != null && pm.isIgnoringBatteryOptimizations(c.getPackageName()));
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        s.put("alarm", Build.VERSION.SDK_INT < 31 || (am != null && am.canScheduleExactAlarms()));
        s.put("install", Build.VERSION.SDK_INT < 26 || c.getPackageManager().canRequestPackageInstalls());
        s.put("write", Settings.System.canWrite(c));
        NotificationManager nmx = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        s.put("dnd", nmx != null && nmx.isNotificationPolicyAccessGranted());
        return s;
    }

    @PluginMethod
    public void permStatus(PluginCall call) {
        call.resolve(status());
    }

    @PluginMethod
    public void requestAll(PluginCall call) {
        requestPermissionForAliases(new String[]{"mic", "camera", "contacts", "phone", "sms", "calendar", "location"}, call, "allDone");
    }

    @PermissionCallback
    private void allDone(PluginCall call) {
        if (Build.VERSION.SDK_INT >= 33 && !granted(Manifest.permission.POST_NOTIFICATIONS) && getActivity() != null) {
            ActivityCompat.requestPermissions(getActivity(), new String[]{Manifest.permission.POST_NOTIFICATIONS}, 7001);
        }
        call.resolve(status());
    }

    @PluginMethod
    public void openSpecial(PluginCall call) {
        String w = call.getString("which", "");
        String pkg = ctx().getPackageName();
        Intent i;
        switch (w) {
            case "a11y": i = new Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS); break;
            case "notif": i = new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS); break;
            case "write": i = new Intent(Settings.ACTION_MANAGE_WRITE_SETTINGS, Uri.parse("package:" + pkg)); break;
            case "dnd": i = new Intent(Settings.ACTION_NOTIFICATION_POLICY_ACCESS_SETTINGS); break;
            case "battery":
                i = new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:" + pkg));
                break;
            case "alarm":
                i = Build.VERSION.SDK_INT >= 31
                        ? new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, Uri.parse("package:" + pkg))
                        : new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + pkg));
                break;
            case "install":
                i = Build.VERSION.SDK_INT >= 26
                        ? new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + pkg))
                        : new Intent(Settings.ACTION_SECURITY_SETTINGS);
                break;
            default: i = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + pkg));
        }
        try {
            startAct(i);
            call.resolve(ok());
        } catch (Exception e) {
            call.reject("সেটিংস খোলা যায়নি: " + e.getMessage());
        }
    }

    /* ---------- everyday actions ---------- */

    private String norm(String s) {
        String t = s == null ? "" : s.trim().toLowerCase(Locale.ROOT);
        String a = ALIAS.get(t);
        return a != null ? a : t;
    }

    @PluginMethod
    public void launchApp(PluginCall call) {
        String name = norm(call.getString("name", ""));
        PackageManager pm = ctx().getPackageManager();
        Intent main = new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER);
        List<ResolveInfo> list = pm.queryIntentActivities(main, 0);
        ResolveInfo best = null;
        for (ResolveInfo r : list) {
            String label = String.valueOf(r.loadLabel(pm)).toLowerCase(Locale.ROOT);
            if (label.equals(name)) { best = r; break; }
            if (best == null && !name.isEmpty() && (label.contains(name) || r.activityInfo.packageName.toLowerCase(Locale.ROOT).contains(name))) best = r;
        }
        JSObject o = new JSObject();
        if (best == null) {
            o.put("ok", false);
            call.resolve(o);
            return;
        }
        Intent li = pm.getLaunchIntentForPackage(best.activityInfo.packageName);
        if (li == null) {
            o.put("ok", false);
            call.resolve(o);
            return;
        }
        startAct(li);
        o.put("ok", true);
        o.put("label", String.valueOf(best.loadLabel(pm)));
        call.resolve(o);
    }

    @PluginMethod
    public void flashlight(PluginCall call) {
        boolean on = call.getBoolean("on", true);
        try {
            CameraManager cm = (CameraManager) ctx().getSystemService(Context.CAMERA_SERVICE);
            for (String id : cm.getCameraIdList()) {
                CameraCharacteristics c = cm.getCameraCharacteristics(id);
                Boolean f = c.get(CameraCharacteristics.FLASH_INFO_AVAILABLE);
                if (f != null && f) {
                    cm.setTorchMode(id, on);
                    call.resolve(ok());
                    return;
                }
            }
            call.reject("ফ্ল্যাশ পাইনি");
        } catch (CameraAccessException e) {
            call.reject("ফ্ল্যাশ চালানো যায়নি: " + e.getMessage());
        }
    }

    @PluginMethod
    public void volume(PluginCall call) {
        int level = call.getInt("level", 50);
        AudioManager am = (AudioManager) ctx().getSystemService(Context.AUDIO_SERVICE);
        int max = am.getStreamMaxVolume(AudioManager.STREAM_MUSIC);
        int idx = Math.round(Math.max(0, Math.min(100, level)) / 100f * max);
        am.setStreamVolume(AudioManager.STREAM_MUSIC, idx, AudioManager.FLAG_SHOW_UI);
        call.resolve(ok());
    }

    @PluginMethod
    public void settings(PluginCall call) {
        String p = call.getString("page", "");
        String a;
        switch (p) {
            case "wifi": a = Settings.ACTION_WIFI_SETTINGS; break;
            case "bluetooth": a = Settings.ACTION_BLUETOOTH_SETTINGS; break;
            case "display": a = Settings.ACTION_DISPLAY_SETTINGS; break;
            case "sound": a = Settings.ACTION_SOUND_SETTINGS; break;
            case "battery": a = Settings.ACTION_BATTERY_SAVER_SETTINGS; break;
            case "location": a = Settings.ACTION_LOCATION_SOURCE_SETTINGS; break;
            case "airplane": a = Settings.ACTION_AIRPLANE_MODE_SETTINGS; break;
            case "apps": a = Settings.ACTION_APPLICATION_SETTINGS; break;
            default: a = Settings.ACTION_SETTINGS;
        }
        try {
            startAct(new Intent(a));
            call.resolve(ok());
        } catch (Exception e) {
            call.reject("সেটিংস খোলা যায়নি");
        }
    }

    @PluginMethod
    public void dial(PluginCall call) {
        try {
            startAct(new Intent(Intent.ACTION_DIAL, Uri.parse("tel:" + Uri.encode(call.getString("number", "")))));
            call.resolve(ok());
        } catch (Exception e) {
            call.reject("ডায়াল করা যায়নি");
        }
    }

    @PluginMethod
    public void callNow(PluginCall call) {
        String n = call.getString("number", "");
        try {
            String action = granted(Manifest.permission.CALL_PHONE) ? Intent.ACTION_CALL : Intent.ACTION_DIAL;
            startAct(new Intent(action, Uri.parse("tel:" + Uri.encode(n))));
            call.resolve(ok());
        } catch (Exception e) {
            call.reject("কল করা যায়নি: " + e.getMessage());
        }
    }

    @PluginMethod
    public void findContact(PluginCall call) {
        String name = call.getString("name", "");
        JSObject o = new JSObject();
        if (!granted(Manifest.permission.READ_CONTACTS)) {
            call.reject("কন্টাক্টের অনুমতি নেই");
            return;
        }
        Cursor c = null;
        try {
            c = ctx().getContentResolver().query(
                    ContactsContract.CommonDataKinds.Phone.CONTENT_URI,
                    new String[]{ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME, ContactsContract.CommonDataKinds.Phone.NUMBER},
                    ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME + " LIKE ?",
                    new String[]{"%" + name + "%"}, null);
            if (c != null && c.moveToFirst()) {
                o.put("name", c.getString(0));
                o.put("number", c.getString(1));
            }
        } catch (Exception e) {
            call.reject("কন্টাক্ট পড়া যায়নি");
            return;
        } finally {
            if (c != null) c.close();
        }
        call.resolve(o);
    }

    @PluginMethod
    public void sendSms(PluginCall call) {
        String num = call.getString("number", "");
        String text = call.getString("text", "");
        if (!granted(Manifest.permission.SEND_SMS)) {
            call.reject("এসএমএসের অনুমতি নেই");
            return;
        }
        try {
            SmsManager sm = Build.VERSION.SDK_INT >= 31 ? ctx().getSystemService(SmsManager.class) : SmsManager.getDefault();
            ArrayList<String> parts = sm.divideMessage(text);
            sm.sendMultipartTextMessage(num, null, parts, null, null);
            call.resolve(ok());
        } catch (Exception e) {
            call.reject("এসএমএস পাঠানো যায়নি: " + e.getMessage());
        }
    }

    @PluginMethod
    public void openWhatsApp(PluginCall call) {
        String num = call.getString("number", "").replaceAll("[^0-9]", "");
        String text = call.getString("text", "");
        if (num.length() == 11 && num.startsWith("01")) num = "88" + num;
        else if (num.length() == 10 && num.startsWith("1")) num = "880" + num;
        Uri u = Uri.parse("https://wa.me/" + num + "?text=" + Uri.encode(text));
        boolean auto = !text.isEmpty() && VXAccessibilityService.instance != null;
        try {
            if (auto) VXAccessibilityService.armAutoSend();
            Intent i = new Intent(Intent.ACTION_VIEW, u);
            i.setPackage("com.whatsapp");
            try {
                startAct(i);
            } catch (Exception e1) {
                startAct(new Intent(Intent.ACTION_VIEW, u));
            }
            JSObject o = ok();
            o.put("auto", auto);
            call.resolve(o);
        } catch (Exception e) {
            call.reject("হোয়াটসঅ্যাপ খোলা যায়নি");
        }
    }

    @PluginMethod
    public void setAlarm(PluginCall call) {
        try {
            Intent i = new Intent(AlarmClock.ACTION_SET_ALARM);
            i.putExtra(AlarmClock.EXTRA_HOUR, call.getInt("hour", 7));
            i.putExtra(AlarmClock.EXTRA_MINUTES, call.getInt("minute", 0));
            i.putExtra(AlarmClock.EXTRA_MESSAGE, call.getString("message", "সাদিয়া"));
            i.putExtra(AlarmClock.EXTRA_SKIP_UI, true);
            startAct(i);
            call.resolve(ok());
        } catch (Exception e) {
            call.reject("অ্যালার্ম সেট করা যায়নি");
        }
    }

    @PluginMethod
    public void setTimer(PluginCall call) {
        try {
            Intent i = new Intent(AlarmClock.ACTION_SET_TIMER);
            i.putExtra(AlarmClock.EXTRA_LENGTH, call.getInt("seconds", 60));
            i.putExtra(AlarmClock.EXTRA_MESSAGE, call.getString("message", "টাইমার"));
            i.putExtra(AlarmClock.EXTRA_SKIP_UI, true);
            startAct(i);
            call.resolve(ok());
        } catch (Exception e) {
            call.reject("টাইমার সেট করা যায়নি");
        }
    }

    @PluginMethod
    public void scheduleReminder(PluginCall call) {
        long at = System.currentTimeMillis() + call.getInt("seconds", 60) * 1000L;
        VXReminderReceiver.schedule(ctx(), at, call.getString("message", "মনে করিয়ে দিচ্ছি"), false, 0, 0);
        call.resolve(ok());
    }

    @PluginMethod
    public void scheduleDaily(PluginCall call) {
        int h = call.getInt("hour", 7), m = call.getInt("minute", 0);
        Calendar cal = Calendar.getInstance();
        cal.set(Calendar.HOUR_OF_DAY, h);
        cal.set(Calendar.MINUTE, m);
        cal.set(Calendar.SECOND, 0);
        if (cal.getTimeInMillis() <= System.currentTimeMillis()) cal.add(Calendar.DAY_OF_YEAR, 1);
        VXReminderReceiver.schedule(ctx(), cal.getTimeInMillis(), call.getString("message", "সুপ্রভাত"), true, h, m);
        call.resolve(ok());
    }

    @PluginMethod
    public void addEvent(PluginCall call) {
        try {
            long start = call.getData().optLong("startMillis", System.currentTimeMillis());
            Intent i = new Intent(Intent.ACTION_INSERT).setData(CalendarContract.Events.CONTENT_URI);
            i.putExtra(CalendarContract.Events.TITLE, call.getString("title", "ইভেন্ট"));
            i.putExtra(CalendarContract.EXTRA_EVENT_BEGIN_TIME, start);
            i.putExtra(CalendarContract.EXTRA_EVENT_END_TIME, start + 3600000L);
            startAct(i);
            call.resolve(ok());
        } catch (Exception e) {
            call.reject("ক্যালেন্ডার খোলা যায়নি");
        }
    }

    @PluginMethod
    public void readNotifications(PluginCall call) {
        JSArray arr = new JSArray();
        for (String s : VXNotificationListener.recent(ctx())) arr.put(s);
        JSObject o = new JSObject();
        o.put("items", arr);
        call.resolve(o);
    }

    @PluginMethod
    public void keepAlive(PluginCall call) {
        boolean on = call.getBoolean("on", true);
        try {
            Intent i = new Intent(ctx(), VXKeepAliveService.class);
            if (on) ContextCompat.startForegroundService(ctx(), i);
            else ctx().stopService(i);
            call.resolve(ok());
        } catch (Exception e) {
            call.resolve(ok());
        }
    }

    /* ---------- phone control (Accessibility) ---------- */

    private VXAccessibilityService svcAny(PluginCall call) {
        VXAccessibilityService s = VXAccessibilityService.instance;
        if (s == null) call.reject("Accessibility চালু নেই");
        return s;
    }

    /** Same as svcAny, but refuses to act inside banking, payment and system-permission apps. */
    private VXAccessibilityService svc(PluginCall call) {
        VXAccessibilityService s = svcAny(call);
        if (s == null) return null;
        if (s.blocked()) {
            call.reject("নিরাপত্তার জন্য এই অ্যাপে নিয়ন্ত্রণ বন্ধ (ব্যাংক, পেমেন্ট বা সিস্টেম অনুমতি)");
            return null;
        }
        return s;
    }

    private JSObject res(boolean v) {
        JSObject o = new JSObject();
        o.put("ok", v);
        return o;
    }

    @PluginMethod
    public void a11yGlobal(PluginCall call) {
        VXAccessibilityService s = svcAny(call);
        if (s != null) call.resolve(res(s.global(call.getString("action", ""))));
    }

    @PluginMethod
    public void a11yTap(PluginCall call) {
        VXAccessibilityService s = svc(call);
        if (s != null) call.resolve(res(s.tap(call.getFloat("x", 0.5f), call.getFloat("y", 0.5f))));
    }

    @PluginMethod
    public void a11ySwipe(PluginCall call) {
        VXAccessibilityService s = svc(call);
        if (s != null) {
            call.resolve(res(s.swipe(call.getFloat("x1", 0.5f), call.getFloat("y1", 0.7f), call.getFloat("x2", 0.5f), call.getFloat("y2", 0.3f), call.getInt("ms", 350))));
        }
    }

    @PluginMethod
    public void a11yType(PluginCall call) {
        VXAccessibilityService s = svc(call);
        if (s != null) call.resolve(res(s.type(call.getString("text", ""))));
    }

    @PluginMethod
    public void a11yClick(PluginCall call) {
        VXAccessibilityService s = svc(call);
        if (s == null) return;
        String t = call.getString("text", "").trim();
        if (t.startsWith("#")) {
            try {
                call.resolve(res(s.clickIndex(Integer.parseInt(t.substring(1).trim()))));
            } catch (NumberFormatException e) {
                call.resolve(res(false));
            }
            return;
        }
        call.resolve(res(s.clickText(t)));
    }

    @PluginMethod
    public void a11yScroll(PluginCall call) {
        VXAccessibilityService s = svc(call);
        if (s != null) call.resolve(res(s.scroll(call.getString("dir", "down"))));
    }

    @PluginMethod
    public void a11yRead(PluginCall call) {
        VXAccessibilityService s = svc(call);
        if (s != null) {
            JSObject o = new JSObject();
            o.put("text", s.read());
            call.resolve(o);
        }
    }

    @PluginMethod
    public void screenSize(PluginCall call) {
        DisplayMetrics dm = ctx().getResources().getDisplayMetrics();
        JSObject o = new JSObject();
        o.put("w", dm.widthPixels);
        o.put("h", dm.heightPixels);
        call.resolve(o);
    }

    @PluginMethod
    public void a11yWhere(PluginCall call) {
        VXAccessibilityService s = svcAny(call);
        if (s == null) return;
        JSObject o = new JSObject();
        o.put("pkg", s.pkg());
        o.put("blocked", s.blocked());
        call.resolve(o);
    }

    @PluginMethod
    public void a11yShot(final PluginCall call) {
        VXAccessibilityService s = svc(call);
        if (s == null) return;
        s.shot(new VXAccessibilityService.ShotCb() {
            @Override
            public void done(String b64, String err) {
                if (err != null || b64 == null) {
                    call.reject(err == null ? "ছবি পাইনি" : err);
                } else {
                    JSObject o = new JSObject();
                    o.put("image", b64);
                    call.resolve(o);
                }
            }
        });
    }

    @PluginMethod
    public void openUrl(PluginCall call) {
        String u = call.getString("url", "");
        String low = u.toLowerCase(Locale.ROOT);
        boolean okScheme = low.startsWith("https://") || low.startsWith("http://") || low.startsWith("geo:") || low.startsWith("google.navigation:") || low.startsWith("tel:") || low.startsWith("mailto:") || low.startsWith("sms:");
        if (!okScheme) {
            call.reject("এই ধরনের লিংক খোলা যাবে না");
            return;
        }
        try {
            startAct(new Intent(Intent.ACTION_VIEW, Uri.parse(u)));
            call.resolve(ok());
        } catch (Exception e) {
            call.reject("লিংক খোলা যায়নি");
        }
    }

    @PluginMethod
    public void ringer(PluginCall call) {
        String m = call.getString("mode", "normal");
        AudioManager am = (AudioManager) ctx().getSystemService(Context.AUDIO_SERVICE);
        try {
            if ("silent".equals(m)) {
                NotificationManager nm = (NotificationManager) ctx().getSystemService(Context.NOTIFICATION_SERVICE);
                if (!nm.isNotificationPolicyAccessGranted()) {
                    startAct(new Intent(Settings.ACTION_NOTIFICATION_POLICY_ACCESS_SETTINGS));
                    call.reject("সাইলেন্ট করতে \"বিরক্ত করবে না\" অ্যাক্সেস চালু করুন");
                    return;
                }
                am.setRingerMode(AudioManager.RINGER_MODE_SILENT);
            } else if ("vibrate".equals(m)) {
                am.setRingerMode(AudioManager.RINGER_MODE_VIBRATE);
            } else {
                am.setRingerMode(AudioManager.RINGER_MODE_NORMAL);
            }
            call.resolve(ok());
        } catch (SecurityException e) {
            call.reject("এই মোড চালু করার অনুমতি নেই");
        }
    }

    /* ---------- more phone control ---------- */

    private String nz(String s) {
        return s == null ? "" : s;
    }

    @PluginMethod
    public void media(PluginCall call) {
        String a = call.getString("action", "playpause");
        int code;
        switch (a) {
            case "play": code = KeyEvent.KEYCODE_MEDIA_PLAY; break;
            case "pause": code = KeyEvent.KEYCODE_MEDIA_PAUSE; break;
            case "next": code = KeyEvent.KEYCODE_MEDIA_NEXT; break;
            case "prev": code = KeyEvent.KEYCODE_MEDIA_PREVIOUS; break;
            case "stop": code = KeyEvent.KEYCODE_MEDIA_STOP; break;
            default: code = KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE;
        }
        AudioManager am = (AudioManager) ctx().getSystemService(Context.AUDIO_SERVICE);
        am.dispatchMediaKeyEvent(new KeyEvent(KeyEvent.ACTION_DOWN, code));
        am.dispatchMediaKeyEvent(new KeyEvent(KeyEvent.ACTION_UP, code));
        call.resolve(ok());
    }

    @PluginMethod
    public void nowPlaying(PluginCall call) {
        try {
            MediaSessionManager msm = (MediaSessionManager) ctx().getSystemService(Context.MEDIA_SESSION_SERVICE);
            List<MediaController> l = msm.getActiveSessions(new ComponentName(ctx(), VXNotificationListener.class));
            JSObject o = new JSObject();
            if (l != null && !l.isEmpty()) {
                MediaController mc = l.get(0);
                MediaMetadata md = mc.getMetadata();
                o.put("app", nz(mc.getPackageName()));
                if (md != null) {
                    o.put("title", nz(md.getString(MediaMetadata.METADATA_KEY_TITLE)));
                    o.put("artist", nz(md.getString(MediaMetadata.METADATA_KEY_ARTIST)));
                }
                android.media.session.PlaybackState ps = mc.getPlaybackState();
                o.put("playing", ps != null && ps.getState() == android.media.session.PlaybackState.STATE_PLAYING);
            }
            call.resolve(o);
        } catch (SecurityException e) {
            call.reject("নোটিফিকেশন পড়ার অনুমতি চালু করুন");
        }
    }

    @PluginMethod
    public void dnd(PluginCall call) {
        String m = call.getString("mode", "off");
        NotificationManager nm = (NotificationManager) ctx().getSystemService(Context.NOTIFICATION_SERVICE);
        if (!nm.isNotificationPolicyAccessGranted()) {
            try {
                startAct(new Intent(Settings.ACTION_NOTIFICATION_POLICY_ACCESS_SETTINGS));
            } catch (Exception ignored) {
            }
            call.reject("\"বিরক্ত করবে না\" অ্যাক্সেস চালু করুন");
            return;
        }
        int f = "on".equals(m) ? NotificationManager.INTERRUPTION_FILTER_NONE : "priority".equals(m) ? NotificationManager.INTERRUPTION_FILTER_PRIORITY : NotificationManager.INTERRUPTION_FILTER_ALL;
        nm.setInterruptionFilter(f);
        call.resolve(ok());
    }

    private boolean needWrite(PluginCall call) {
        if (Settings.System.canWrite(ctx())) return false;
        try {
            startAct(new Intent(Settings.ACTION_MANAGE_WRITE_SETTINGS, Uri.parse("package:" + ctx().getPackageName())));
        } catch (Exception ignored) {
        }
        call.reject("\"সিস্টেম সেটিংস বদলানো\" অনুমতি চালু করুন");
        return true;
    }

    @PluginMethod
    public void brightness(PluginCall call) {
        if (needWrite(call)) return;
        int level = Math.max(1, Math.min(100, call.getInt("level", 50)));
        Settings.System.putInt(ctx().getContentResolver(), Settings.System.SCREEN_BRIGHTNESS_MODE, Settings.System.SCREEN_BRIGHTNESS_MODE_MANUAL);
        Settings.System.putInt(ctx().getContentResolver(), Settings.System.SCREEN_BRIGHTNESS, Math.round(level * 2.55f));
        call.resolve(ok());
    }

    @PluginMethod
    public void rotate(PluginCall call) {
        if (needWrite(call)) return;
        Settings.System.putInt(ctx().getContentResolver(), Settings.System.ACCELEROMETER_ROTATION, call.getBoolean("on", true) ? 1 : 0);
        call.resolve(ok());
    }

    @PluginMethod
    public void screenTimeout(PluginCall call) {
        if (needWrite(call)) return;
        Settings.System.putInt(ctx().getContentResolver(), Settings.System.SCREEN_OFF_TIMEOUT, Math.max(5, call.getInt("seconds", 60)) * 1000);
        call.resolve(ok());
    }

    @PluginMethod
    public void deviceState(PluginCall call) {
        JSObject o = new JSObject();
        Context c = ctx();
        Intent b = c.registerReceiver(null, new IntentFilter(Intent.ACTION_BATTERY_CHANGED));
        if (b != null) {
            int lv = b.getIntExtra(BatteryManager.EXTRA_LEVEL, -1), sc = b.getIntExtra(BatteryManager.EXTRA_SCALE, 100);
            int st = b.getIntExtra(BatteryManager.EXTRA_STATUS, -1);
            o.put("battery", lv * 100 / Math.max(1, sc));
            o.put("charging", st == BatteryManager.BATTERY_STATUS_CHARGING || st == BatteryManager.BATTERY_STATUS_FULL);
        }
        try {
            WifiManager wm = (WifiManager) c.getApplicationContext().getSystemService(Context.WIFI_SERVICE);
            if (wm != null) o.put("wifi", wm.isWifiEnabled());
        } catch (Exception ignored) {
        }
        try {
            BluetoothAdapter ba = BluetoothAdapter.getDefaultAdapter();
            if (ba != null) o.put("bluetooth", ba.isEnabled());
        } catch (Exception ignored) {
        }
        o.put("airplane", Settings.Global.getInt(c.getContentResolver(), Settings.Global.AIRPLANE_MODE_ON, 0) == 1);
        AudioManager am = (AudioManager) c.getSystemService(Context.AUDIO_SERVICE);
        int rm = am.getRingerMode();
        o.put("ringer", rm == AudioManager.RINGER_MODE_SILENT ? "silent" : rm == AudioManager.RINGER_MODE_VIBRATE ? "vibrate" : "normal");
        o.put("volume", am.getStreamVolume(AudioManager.STREAM_MUSIC) * 100 / Math.max(1, am.getStreamMaxVolume(AudioManager.STREAM_MUSIC)));
        o.put("musicActive", am.isMusicActive());
        try {
            o.put("brightness", Math.round(Settings.System.getInt(c.getContentResolver(), Settings.System.SCREEN_BRIGHTNESS) / 2.55f));
        } catch (Exception ignored) {
        }
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null) o.put("dnd", nm.getCurrentInterruptionFilter() != NotificationManager.INTERRUPTION_FILTER_ALL);
        o.put("rotation", Settings.System.getInt(c.getContentResolver(), Settings.System.ACCELEROMETER_ROTATION, 0) == 1);
        try {
            StatFs sf = new StatFs(Environment.getDataDirectory().getPath());
            o.put("freeGb", Math.round(sf.getAvailableBytes() / 1.0737e8) / 10.0);
        } catch (Exception ignored) {
        }
        PowerManager pm = (PowerManager) c.getSystemService(Context.POWER_SERVICE);
        if (pm != null) o.put("screenOn", pm.isInteractive());
        call.resolve(o);
    }

    @PluginMethod
    public void answerCall(PluginCall call) {
        try {
            TelecomManager tm = (TelecomManager) ctx().getSystemService(Context.TELECOM_SERVICE);
            tm.acceptRingingCall();
            call.resolve(ok());
        } catch (SecurityException e) {
            call.reject("কল ধরার অনুমতি নেই");
        }
    }

    @PluginMethod
    public void hangUp(PluginCall call) {
        if (Build.VERSION.SDK_INT < 28) {
            call.reject("কল কাটতে Android ৯ বা তার বেশি লাগে");
            return;
        }
        try {
            TelecomManager tm = (TelecomManager) ctx().getSystemService(Context.TELECOM_SERVICE);
            call.resolve(res(tm.endCall()));
        } catch (SecurityException e) {
            call.reject("কল কাটার অনুমতি নেই");
        }
    }

    @PluginMethod
    public void speaker(PluginCall call) {
        AudioManager am = (AudioManager) ctx().getSystemService(Context.AUDIO_SERVICE);
        am.setSpeakerphoneOn(call.getBoolean("on", true));
        call.resolve(ok());
    }

    @PluginMethod
    public void clipGet(PluginCall call) {
        ClipboardManager cm = (ClipboardManager) ctx().getSystemService(Context.CLIPBOARD_SERVICE);
        ClipData d = cm.getPrimaryClip();
        String t = "";
        if (d != null && d.getItemCount() > 0) {
            CharSequence cs = d.getItemAt(0).coerceToText(ctx());
            if (cs != null) t = cs.toString();
        }
        JSObject o = new JSObject();
        o.put("text", t.length() > 1500 ? t.substring(0, 1500) : t);
        call.resolve(o);
    }

    @PluginMethod
    public void clipSet(PluginCall call) {
        ClipboardManager cm = (ClipboardManager) ctx().getSystemService(Context.CLIPBOARD_SERVICE);
        cm.setPrimaryClip(ClipData.newPlainText("sadia", call.getString("text", "")));
        call.resolve(ok());
    }

    @PluginMethod
    public void shareText(PluginCall call) {
        try {
            Intent i = new Intent(Intent.ACTION_SEND);
            i.setType("text/plain");
            i.putExtra(Intent.EXTRA_TEXT, call.getString("text", ""));
            startAct(Intent.createChooser(i, "শেয়ার করুন"));
            call.resolve(ok());
        } catch (Exception e) {
            call.reject("শেয়ার করা যায়নি");
        }
    }

    @PluginMethod
    public void listApps(PluginCall call) {
        PackageManager pm = ctx().getPackageManager();
        List<ResolveInfo> list = pm.queryIntentActivities(new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER), 0);
        ArrayList<String> names = new ArrayList<>();
        for (ResolveInfo r : list) names.add(String.valueOf(r.loadLabel(pm)));
        java.util.Collections.sort(names, String.CASE_INSENSITIVE_ORDER);
        StringBuilder sb = new StringBuilder();
        for (String n : names) {
            if (sb.length() > 1800) break;
            if (sb.length() > 0) sb.append(", ");
            sb.append(n);
        }
        JSObject o = new JSObject();
        o.put("apps", sb.toString());
        call.resolve(o);
    }

    @PluginMethod
    public void alarmsShow(PluginCall call) {
        try {
            startAct(new Intent(AlarmClock.ACTION_SHOW_ALARMS));
            call.resolve(ok());
        } catch (Exception e) {
            call.reject("অ্যালার্ম তালিকা খোলা যায়নি");
        }
    }

    @PluginMethod
    public void alarmDismiss(PluginCall call) {
        try {
            Intent i = new Intent(AlarmClock.ACTION_DISMISS_ALARM);
            i.putExtra(AlarmClock.EXTRA_ALARM_SEARCH_MODE, AlarmClock.ALARM_SEARCH_MODE_NEXT);
            startAct(i);
            call.resolve(ok());
        } catch (Exception e) {
            call.reject("অ্যালার্ম বন্ধ করা যায়নি");
        }
    }

    @PluginMethod
    public void notifReply(PluginCall call) {
        boolean r = VXNotificationListener.reply(ctx(), call.getInt("index", 0), call.getString("text", ""));
        call.resolve(res(r));
    }

    @PluginMethod
    public void notifOpen(PluginCall call) {
        call.resolve(res(VXNotificationListener.open(ctx(), call.getInt("index", 0))));
    }

    @PluginMethod
    public void notifDismiss(PluginCall call) {
        call.resolve(res(VXNotificationListener.dismiss(ctx(), call.getInt("index", 0))));
    }

    @PluginMethod
    public void a11yEdit(PluginCall call) {
        VXAccessibilityService s = svc(call);
        if (s != null) call.resolve(res(s.edit(call.getString("action", ""))));
    }

    /* ---------- in-app update ---------- */

    @PluginMethod
    public void appInfo(PluginCall call) {
        try {
            PackageInfo pi = ctx().getPackageManager().getPackageInfo(ctx().getPackageName(), 0);
            JSObject o = new JSObject();
            o.put("versionName", pi.versionName);
            call.resolve(o);
        } catch (Exception e) {
            call.reject("সংস্করণ পড়া যায়নি");
        }
    }

    @PluginMethod
    public void downloadAndInstall(final PluginCall call) {
        final String url = call.getString("url");
        if (url == null || url.isEmpty()) {
            call.reject("url নেই");
            return;
        }
        if (Build.VERSION.SDK_INT >= 26 && !ctx().getPackageManager().canRequestPackageInstalls()) {
            try {
                startAct(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + ctx().getPackageName())));
            } catch (Exception ignored) {
            }
            call.reject("আগে \"অ্যাপ ইনস্টল\" অনুমতি চালু করুন, তারপর আবার চাপুন");
            return;
        }
        new Thread(new Runnable() {
            @Override
            public void run() {
                try {
                    File dir = new File(ctx().getCacheDir(), "apk");
                    dir.mkdirs();
                    File f = new File(dir, "update.apk");
                    HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
                    c.setInstanceFollowRedirects(true);
                    c.setConnectTimeout(15000);
                    c.setReadTimeout(60000);
                    InputStream in = c.getInputStream();
                    FileOutputStream out = new FileOutputStream(f);
                    byte[] buf = new byte[16384];
                    int n;
                    while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
                    out.close();
                    in.close();
                    Uri uri = FileProvider.getUriForFile(ctx(), ctx().getPackageName() + ".vxprovider", f);
                    Intent i = new Intent(Intent.ACTION_VIEW);
                    i.setDataAndType(uri, "application/vnd.android.package-archive");
                    i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_GRANT_READ_URI_PERMISSION);
                    ctx().startActivity(i);
                    call.resolve(ok());
                } catch (Exception e) {
                    call.reject("নামানো যায়নি: " + e.getMessage());
                }
            }
        }).start();
    }
}
