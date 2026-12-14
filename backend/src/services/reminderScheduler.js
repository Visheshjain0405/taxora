import { runReminderCycle } from './reminderService.js';

let schedulerTimer = null;
let isRunning = false;

export function startReminderScheduler() {
  if (process.env.REMINDER_SCHEDULER_ENABLED === 'false') {
    console.log('[ReminderScheduler] Disabled via REMINDER_SCHEDULER_ENABLED=false');
    return null;
  }

  if (schedulerTimer) {
    return schedulerTimer;
  }

  const intervalMs = Math.max(
    60 * 1000,
    Number.parseInt(process.env.REMINDER_SCHEDULER_INTERVAL_MS || '', 10) || 15 * 60 * 1000
  );

  const tick = async () => {
    if (isRunning) return;
    isRunning = true;
    try {
      await runReminderCycle();
    } catch (err) {
      console.error('[ReminderScheduler Error]', err?.message || err);
    } finally {
      isRunning = false;
    }
  };

  schedulerTimer = setInterval(tick, intervalMs);
  if (typeof schedulerTimer.unref === 'function') {
    schedulerTimer.unref();
  }

  // Run an initial check shortly after startup without blocking boot
  setTimeout(tick, 10 * 1000).unref?.();
  console.log(`[ReminderScheduler] Started (interval: ${Math.round(intervalMs / 60000)}m)`);
  return schedulerTimer;
}

export function stopReminderScheduler() {
  if (schedulerTimer) {
    clearInterval(schedulerTimer);
    schedulerTimer = null;
  }
}
