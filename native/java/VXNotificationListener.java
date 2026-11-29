package com.sadia.ai;

import android.app.Notification;
import android.app.PendingIntent;
import android.app.RemoteInput;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Bundle;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;
import java.util.ArrayList;
import java.util.Iterator;
import java.util.LinkedList;
import java.util.List;

/** Remembers the latest notifications so Sadia can read, open, dismiss and reply to them. */
public class VXNotificationListener extends NotificationListenerService {
    private static final LinkedList<StatusBarNotification> RECENT = new LinkedList<>();
    private static volatile VXNotificationListener inst;

    @Override
    public void onListenerConnected() {
        inst = this;
    }

    @Override
    public void onListenerDisconnected() {
        inst = null;
    }

    private static String appLabel(Context c, String pkg) {
        try {
            PackageManager pm = c.getPackageManager();
            return String.valueOf(pm.getApplicationLabel(pm.getApplicationInfo(pkg, 0)));
        } catch (Exception e) {
            return pkg;
        }
    }

    private static String lineOf(Context c, StatusBarNotification s) {
        Bundle ex = s.getNotification().extras;
        if (ex == null) return null;
        CharSequence title = ex.getCharSequence(Notification.EXTRA_TITLE);
        CharSequence text = ex.getCharSequence(Notification.EXTRA_TEXT);
        if (title == null && text == null) return null;
        boolean canReply = false;
        Notification.Action[] acts = s.getNotification().actions;
        if (acts != null) {
            for (Notification.Action a : acts) {
                if (a.getRemoteInputs() != null && a.getRemoteInputs().length > 0) canReply = true;
            }
        }
        return appLabel(c, s.getPackageName()) + ": " + (title == null ? "" : title) + (text == null ? "" : " - " + text) + (canReply ? " (উত্তর দেওয়া যায়)" : "");
    }

    public static List<String> recent(Context c) {
        synchronized (RECENT) {
            List<String> out = new ArrayList<>();
            int i = 1;
            for (StatusBarNotification s : RECENT) {
                String l = lineOf(c, s);
                if (l != null) out.add("[" + (i++) + "] " + l);
            }
            return out;
        }
    }

    private static StatusBarNotification at(Context c, int idx) {
        synchronized (RECENT) {
            int i = 1;
            for (StatusBarNotification s : RECENT) {
                if (lineOf(c, s) == null) continue;
                if (i == idx) return s;
                i++;
            }
            return null;
        }
    }

    /** Sends a quick reply through the notification's own reply action (WhatsApp, SMS, Messenger, ...). */
    public static boolean reply(Context c, int idx, String text) {
        StatusBarNotification s = at(c, idx);
        if (s == null) return false;
        Notification.Action[] acts = s.getNotification().actions;
        if (acts == null) return false;
        for (Notification.Action a : acts) {
            RemoteInput[] ris = a.getRemoteInputs();
            if (ris == null || ris.length == 0) continue;
            Intent it = new Intent();
            Bundle b = new Bundle();
            for (RemoteInput ri : ris) b.putCharSequence(ri.getResultKey(), text);
            RemoteInput.addResultsToIntent(ris, it, b);
            try {
                a.actionIntent.send(c, 0, it);
                return true;
            } catch (PendingIntent.CanceledException e) {
                return false;
            }
        }
        return false;
    }

    public static boolean open(Context c, int idx) {
        StatusBarNotification s = at(c, idx);
        if (s == null || s.getNotification().contentIntent == null) return false;
        try {
            s.getNotification().contentIntent.send();
            return true;
        } catch (PendingIntent.CanceledException e) {
            return false;
        }
    }

    public static boolean dismiss(Context c, int idx) {
        StatusBarNotification s = at(c, idx);
        VXNotificationListener me = inst;
        if (s == null || me == null) return false;
        try {
            me.cancelNotification(s.getKey());
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    @Override
    public void onNotificationPosted(StatusBarNotification sbn) {
        try {
            if (sbn == null || getPackageName().equals(sbn.getPackageName())) return;
            Notification n = sbn.getNotification();
            if (n == null || n.extras == null) return;
            if ((n.flags & Notification.FLAG_ONGOING_EVENT) != 0 || (n.flags & Notification.FLAG_GROUP_SUMMARY) != 0) return;
            if (lineOf(this, sbn) == null) return;
            synchronized (RECENT) {
                Iterator<StatusBarNotification> it = RECENT.iterator();
                while (it.hasNext()) if (it.next().getKey().equals(sbn.getKey())) it.remove();
                RECENT.addFirst(sbn);
                while (RECENT.size() > 30) RECENT.removeLast();
            }
        } catch (Exception ignored) {
        }
    }

    @Override
    public void onNotificationRemoved(StatusBarNotification sbn) {
        try {
            if (sbn == null) return;
            synchronized (RECENT) {
                Iterator<StatusBarNotification> it = RECENT.iterator();
                while (it.hasNext()) if (it.next().getKey().equals(sbn.getKey())) it.remove();
            }
        } catch (Exception ignored) {
        }
    }
}
