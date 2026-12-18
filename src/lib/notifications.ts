import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import type { AlertMode, ChimeId } from '../types';

export const NOTIFICATION_CHANNELS = {
  /** Silent audio file + vibration: Silent / Vibrate Only mode. */
  silent: 'rotorwatch_alerts_silent',
  /** No sound override: Android plays the system default notification tone. */
  system: 'rotorwatch_alerts_system',
  /** Silent audio file, no vibration: shade entry while the app plays its own chime. */
  quiet: 'rotorwatch_alerts_quiet',
} as const;

export interface NotificationSetupResult {
  ok: boolean;
  message: string;
}

let setupPromise: Promise<NotificationSetupResult> | null = null;
let notificationId = 1000;

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function isNativePlatform(): boolean {
  return Capacitor.isNativePlatform();
}

/**
 * Create the Android notification channels and request permission.
 * - silent: silent.wav + vibration
 * - system: no sound override, so Android uses the default notification tone
 * - quiet: silent.wav, no vibration (used while the app plays a WebAudio chime)
 */
export async function setupNotifications(): Promise<NotificationSetupResult> {
  if (setupPromise) return setupPromise;

  setupPromise = (async (): Promise<NotificationSetupResult> => {
    if (Capacitor.isNativePlatform()) {
      try {
        let permission = await LocalNotifications.checkPermissions();
        if (permission.display !== 'granted') {
          permission = await LocalNotifications.requestPermissions();
        }
        if (permission.display !== 'granted') {
          return {
            ok: false,
            message: 'Notification permission denied. In-app alerts still work.',
          };
        }

        await LocalNotifications.createChannel({
          id: NOTIFICATION_CHANNELS.silent,
          name: 'RotorWatch · Silent / Vibrate',
          description: 'Proximity alerts that vibrate only.',
          importance: 4,
          vibration: true,
          lights: true,
          lightColor: '#FFB020',
          sound: 'silent.wav',
        });
        await LocalNotifications.createChannel({
          id: NOTIFICATION_CHANNELS.system,
          name: 'RotorWatch · System Tone',
          description: 'Proximity alerts with the Android default notification tone.',
          importance: 4,
          vibration: true,
          lights: true,
          lightColor: '#FFB020',
        });
        await LocalNotifications.createChannel({
          id: NOTIFICATION_CHANNELS.quiet,
          name: 'RotorWatch · In-App Audio',
          description: 'Notification shade entry while RotorWatch plays its own chime.',
          importance: 3,
          vibration: false,
          lights: true,
          lightColor: '#FFB020',
          sound: 'silent.wav',
        });

        return { ok: true, message: 'Android notification channels ready.' };
      } catch (error) {
        return { ok: false, message: `Notification setup failed: ${errorMessage(error)}` };
      }
    }

    if (typeof Notification === 'undefined') {
      return { ok: false, message: 'System notifications are not supported in this browser.' };
    }
    if (Notification.permission === 'granted') {
      return { ok: true, message: 'Browser notifications ready.' };
    }
    if (Notification.permission === 'denied') {
      return { ok: false, message: 'Browser notification permission is blocked.' };
    }
    try {
      const result = await Notification.requestPermission();
      return result === 'granted'
        ? { ok: true, message: 'Browser notifications ready.' }
        : { ok: false, message: 'Notification permission denied.' };
    } catch {
      return { ok: false, message: 'Notification permission request failed.' };
    }
  })();

  try {
    return await setupPromise;
  } finally {
    setupPromise = null;
  }
}

export interface AlertNotificationOptions {
  title: string;
  body: string;
  mode: AlertMode;
  chime: ChimeId;
}

export async function sendAlertNotification(options: AlertNotificationOptions): Promise<boolean> {
  const { title, body, mode, chime } = options;

  if (Capacitor.isNativePlatform()) {
    const channelId =
      mode === 'silent'
        ? NOTIFICATION_CHANNELS.silent
        : chime === 'system'
          ? NOTIFICATION_CHANNELS.system
          : NOTIFICATION_CHANNELS.quiet;

    try {
      notificationId = (notificationId + 1) % 2_000_000_000;
      await LocalNotifications.schedule({
        notifications: [
          {
            id: notificationId,
            title,
            body,
            channelId,
            smallIcon: 'ic_stat_rotorwatch',
            iconColor: '#FFB020',
            autoCancel: true,
            ongoing: false,
          },
        ],
      });
      return true;
    } catch {
      return false;
    }
  }

  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return false;
  try {
    new Notification(title, { body, icon: '/icon-192.png', tag: 'rotorwatch-alert' });
    return true;
  } catch {
    return false;
  }
}
