import { useEffect } from 'react';
import { useSettings } from '../lib/settingsStore';
import { reminderPermission, scheduleDailyReminder, showReviewReminder } from '../lib/reminders';

/**
 * Sends the opt-in daily review reminder at the chosen local time while the app is open.
 * There is no backend and no push service, so a closed app cannot send reminders in this build.
 */
export function ReminderHost() {
  const enabled = useSettings((s) => s.reminderEnabled);
  const time = useSettings((s) => s.reminderTime);

  useEffect(() => {
    if (!enabled || reminderPermission() !== 'granted') return;
    const handle = scheduleDailyReminder(time, () => showReviewReminder());
    return () => handle.cancel();
  }, [enabled, time]);

  return null;
}
