import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';

export type NotificationPermissionState = 'granted' | 'denied' | 'default' | 'unsupported';
export type RuntimePlatform = 'android_native' | 'pwa_standalone' | 'web_browser';

export interface AlarmScheduleEntry {
  id: number;
  hour: number;
  minute: number;
  title: string;
  body: string;
}

const ANDROID_CHANNEL_ID = 'beautyt_routine_alarm';
const ANDROID_ALARM_ID_BASE = 40000;

export function getRuntimePlatform(): RuntimePlatform {
  if (typeof window === 'undefined') return 'web_browser';
  if (Capacitor.isNativePlatform()) {
    return 'android_native';
  }
  const isStandalone =
    window.matchMedia?.('(display-mode: standalone)')?.matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true;
  return isStandalone ? 'pwa_standalone' : 'web_browser';
}

export async function getNotificationPermissionStatus(): Promise<NotificationPermissionState> {
  if (typeof window === 'undefined') return 'unsupported';
  try {
    if (Capacitor.isNativePlatform()) {
      const status = await LocalNotifications.checkPermissions();
      if (status.display === 'granted') return 'granted';
      if (status.display === 'denied') return 'denied';
      return 'default';
    }
    if (!('Notification' in window)) return 'unsupported';
    return Notification.permission as NotificationPermissionState;
  } catch {
    return 'Notification' in window
      ? (Notification.permission as NotificationPermissionState)
      : 'unsupported';
  }
}

async function ensureAndroidAlarmChannel(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    await LocalNotifications.createChannel({
      id: ANDROID_CHANNEL_ID,
      name: 'Cafe Beauty Routine Alarms',
      description: 'Daily skincare routine countdown alarms and step instructions',
      importance: 5,
      visibility: 1,
      sound: 'default',
      vibration: true,
      lights: true,
    });
  } catch {
    // Channel creation can be a no-op on non-Android platforms
  }
}

export async function requestSkincareNotificationPermission(): Promise<NotificationPermissionState> {
  if (typeof window === 'undefined') return 'unsupported';
  try {
    if (Capacitor.isNativePlatform()) {
      const res = await LocalNotifications.requestPermissions();
      if (res.display === 'granted') {
        await ensureAndroidAlarmChannel();
        return 'granted';
      }
      return res.display === 'denied' ? 'denied' : 'default';
    }
    if (!('Notification' in window)) return 'unsupported';
    const perm = await Notification.requestPermission();
    return perm as NotificationPermissionState;
  } catch {
    return 'denied';
  }
}

export async function dispatchSkincareNotification(opts: {
  title: string;
  body: string;
  tag?: string;
  requireInteraction?: boolean;
}): Promise<boolean> {
  if (typeof window === 'undefined') return false;

  if (Capacitor.isNativePlatform()) {
    try {
      const perm = await getNotificationPermissionStatus();
      if (perm !== 'granted') return false;
      await ensureAndroidAlarmChannel();
      await LocalNotifications.schedule({
        notifications: [
          {
            id: Math.floor(Date.now() % 100000) + 50000,
            title: opts.title,
            body: opts.body,
            channelId: ANDROID_CHANNEL_ID,
            schedule: { at: new Date(Date.now() + 300), allowWhileIdle: true },
            extra: { route: '/routine' },
          },
        ],
      });
      return true;
    } catch {
      return false;
    }
  }

  if (!('Notification' in window) || Notification.permission !== 'granted') {
    return false;
  }

  const notifOptions: NotificationOptions & { vibrate?: number[] } = {
    body: opts.body,
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    tag: opts.tag || 'beautyt-routine-alarm',
    requireInteraction: Boolean(opts.requireInteraction),
    vibrate: [240, 120, 240],
    dir: 'auto',
  };

  try {
    if ('serviceWorker' in navigator) {
      const reg = await Promise.race([
        navigator.serviceWorker.ready,
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 1200)),
      ]);
      if (reg && 'showNotification' in reg) {
        await reg.showNotification(opts.title, notifOptions);
        return true;
      }
    }
    new Notification(opts.title, notifOptions);
    return true;
  } catch {
    try {
      new Notification(opts.title, {
        body: opts.body,
        icon: '/pwa-192x192.png',
        tag: opts.tag || 'beautyt-routine-alarm',
      });
      return true;
    } catch {
      return false;
    }
  }
}

export async function syncNativeRoutineAlarms(
  entries: AlarmScheduleEntry[],
  enabled: boolean
): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    const perm = await getNotificationPermissionStatus();
    if (perm !== 'granted') return;

    await ensureAndroidAlarmChannel();
    const pending = await LocalNotifications.getPending();
    const toCancel = pending.notifications
      .filter((n) => n.id >= ANDROID_ALARM_ID_BASE && n.id < ANDROID_ALARM_ID_BASE + 1000)
      .map((n) => ({ id: n.id }));

    if (toCancel.length > 0) {
      await LocalNotifications.cancel({ notifications: toCancel });
    }

    if (!enabled || entries.length === 0) return;

    await LocalNotifications.schedule({
      notifications: entries.slice(0, 24).map((entry, idx) => ({
        id: ANDROID_ALARM_ID_BASE + idx + 1,
        title: entry.title,
        body: entry.body,
        channelId: ANDROID_CHANNEL_ID,
        schedule: {
          on: { hour: entry.hour, minute: entry.minute },
          allowWhileIdle: true,
        },
        extra: { route: '/routine', entryId: entry.id },
      })),
    });
  } catch {
    // Graceful no-op when native LocalNotifications bridge is unavailable
  }
}

export function playAlarmChime(): void {
  if (typeof window === 'undefined') return;
  try {
    if ('vibrate' in navigator) {
      navigator.vibrate?.([220, 110, 220]);
    }
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = idx % 2 === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(freq, ctx.currentTime + idx * 0.16);
      gain.gain.setValueAtTime(0.001, ctx.currentTime + idx * 0.16);
      gain.gain.exponentialRampToValueAtTime(0.14, ctx.currentTime + idx * 0.16 + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + idx * 0.16 + 0.52);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + idx * 0.16);
      osc.stop(ctx.currentTime + idx * 0.16 + 0.55);
    });
    setTimeout(() => {
      ctx.close().catch(() => {});
    }, 1800);
  } catch {
    // Browser autoplay policies can mute AudioContext before user gesture
  }
}
