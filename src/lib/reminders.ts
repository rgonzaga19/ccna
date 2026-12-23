export const DEFAULT_REMINDER_TIME = '19:00';

export const REMINDER_TITLE = 'CCNA Reviewer';
export const REMINDER_BODY = 'Time for your daily review. Open CCNA Reviewer and clear your due cards.';

/** True when this browser can show local notifications. */
export function notificationsSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export type PermissionState = NotificationPermission | 'unsupported';

export function reminderPermission(): PermissionState {
  if (!notificationsSupported()) return 'unsupported';
  return Notification.permission;
}

const PERMISSION_TIMEOUT_MS = 10_000;

export async function requestReminderPermission(): Promise<PermissionState> {
  if (!notificationsSupported()) return 'unsupported';
  // Do not call requestPermission again when the browser already has an answer.
  if (Notification.permission === 'granted' || Notification.permission === 'denied') return Notification.permission;
  try {
    return await Promise.race([
      Notification.requestPermission(),
      new Promise<NotificationPermission>((resolve) => {
        window.setTimeout(() => resolve('default'), PERMISSION_TIMEOUT_MS);
      }),
    ]);
  } catch {
    return 'denied';
  }
}

/** Reads "HH:MM". Bad values fall back to 19:00. */
export function parseReminderTime(time: string): { hours: number; minutes: number } {
  const match = /^(\d{1,2}):(\d{2})$/.exec(time.trim());
  if (!match) return { hours: 19, minutes: 0 };
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return { hours: 19, minutes: 0 };
  return { hours, minutes };
}

/** Next local date and time for the daily reminder. If today's time has passed, use tomorrow. */
export function nextReminderAt(now: Date, time: string): Date {
  const { hours, minutes } = parseReminderTime(time);
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hours, minutes, 0, 0);
  if (next.getTime() <= now.getTime()) next.setDate(next.getDate() + 1);
  return next;
}

export interface ReminderHandle {
  cancel: () => void;
}

/** Calls onFire at the chosen local time each day while the app stays open. */
export function scheduleDailyReminder(
  time: string,
  onFire: () => void,
  now: () => Date = () => new Date(),
): ReminderHandle {
  let timer: number | undefined;
  let cancelled = false;
  const arm = () => {
    if (cancelled) return;
    const current = now();
    const delay = Math.max(1000, nextReminderAt(current, time).getTime() - current.getTime());
    timer = window.setTimeout(() => {
      if (cancelled) return;
      onFire();
      arm();
    }, Math.min(delay, 2_147_000_000));
  };
  arm();
  return {
    cancel: () => {
      cancelled = true;
      if (timer !== undefined) window.clearTimeout(timer);
    },
  };
}

export function showReviewReminder(): void {
  if (!notificationsSupported() || Notification.permission !== 'granted') return;
  try {
    new Notification(REMINDER_TITLE, { body: REMINDER_BODY, tag: 'ccna-daily-review' });
  } catch {
    // Some browsers block the constructor outside a service worker. The reminder is skipped.
  }
}
