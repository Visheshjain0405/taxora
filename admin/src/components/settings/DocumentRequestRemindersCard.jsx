import { useEffect, useState } from 'react';
import { Clock, Save, CheckCircle2, AlertCircle } from 'lucide-react';
import { settingsService } from '../../services/settingsService';
import { Badge } from '../ui/Badge';

export function DocumentRequestRemindersCard() {
  const [prefs, setPrefs] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    settingsService
      .getReminderPreferences()
      .then((res) => {
        if (active) setPrefs(res.reminderPreferences || {});
      })
      .catch((err) => {
        if (active) setError(err.message || 'Unable to load reminder preferences.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSave = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setSaving(true);
    try {
      const res = await settingsService.updateReminderPreferences({
        enabled: Boolean(prefs.enabled),
        preDueDays: Number(prefs.preDueDays),
        dueDateReminderEnabled: Boolean(prefs.dueDateReminderEnabled),
        overdueRemindersEnabled: Boolean(prefs.overdueRemindersEnabled),
        overdueIntervalDays: Number(prefs.overdueIntervalDays),
        maxOverdueReminders: Number(prefs.maxOverdueReminders),
        emailEnabled: Boolean(prefs.emailEnabled),
        inAppEnabled: Boolean(prefs.inAppEnabled),
      });
      setPrefs(res.reminderPreferences);
      setSuccess('Document request reminder settings saved.');
    } catch (err) {
      setError(err.message || 'Failed to save reminder settings.');
    } finally {
      setSaving(false);
    }
  };

  if (loading || !prefs) {
    return <div className="h-56 animate-pulse rounded-2xl border border-slate-200 bg-white" />;
  }

  const isEnabled = Boolean(prefs.enabled);

  return (
    <form
      onSubmit={handleSave}
      className="space-y-5 rounded-2xl border border-slate-200/90 bg-white p-6 shadow-xs"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
            <Clock className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="font-display text-base font-bold text-slate-900">
                Document Request Reminders
              </h3>
              <Badge variant={isEnabled ? 'emerald' : 'slate'}>
                {isEnabled ? 'Automation ON' : 'Automation OFF'}
              </Badge>
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              Configure automatic reminder schedules (evaluated in Asia/Kolkata IST) and delivery channels for pending client document requests.
            </p>
          </div>
        </div>
      </div>

      {!isEnabled && (
        <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600">
          When automatic reminders are disabled, Taxora will not send scheduled document request reminders. You can still send reminders manually.
        </div>
      )}

      {error && (
        <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs font-medium text-rose-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
          <span>{error}</span>
        </div>
      )}

      {success && (
        <div className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs font-medium text-emerald-800">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
          <span>{success}</span>
        </div>
      )}

      {/* Master Control */}
      <label className="flex cursor-pointer items-center justify-between gap-4 rounded-xl border border-slate-200 p-4 transition hover:bg-slate-50/70">
        <div>
          <p className="text-sm font-semibold text-slate-900">Enable Automatic Reminders</p>
          <p className="text-xs text-slate-500">
            Automatically send upcoming, due-today, and overdue reminders to clients with pending requests.
          </p>
        </div>
        <input
          type="checkbox"
          checked={isEnabled}
          onChange={(e) => {
            setSuccess('');
            setPrefs({ ...prefs, enabled: e.target.checked });
          }}
          className="h-4.5 w-4.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
        />
      </label>

      {/* Schedule Settings */}
      <div className={`space-y-4 rounded-xl border border-slate-200 p-4 ${!isEnabled ? 'opacity-60' : ''}`}>
        <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
          Reminder Schedule
        </h4>

        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Pre-due Reminder (days before)
            </label>
            <input
              type="number"
              min={1}
              max={30}
              disabled={!isEnabled}
              value={prefs.preDueDays}
              onChange={(e) => setPrefs({ ...prefs, preDueDays: e.target.value })}
              className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-100"
            />
            <p className="mt-1 text-[11px] text-slate-400">1–30 days</p>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Overdue Interval (days)
            </label>
            <input
              type="number"
              min={1}
              max={30}
              disabled={!isEnabled || !prefs.overdueRemindersEnabled}
              value={prefs.overdueIntervalDays}
              onChange={(e) => setPrefs({ ...prefs, overdueIntervalDays: e.target.value })}
              className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-100"
            />
            <p className="mt-1 text-[11px] text-slate-400">1–30 days</p>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Max Overdue Reminders
            </label>
            <input
              type="number"
              min={1}
              max={10}
              disabled={!isEnabled || !prefs.overdueRemindersEnabled}
              value={prefs.maxOverdueReminders}
              onChange={(e) => setPrefs({ ...prefs, maxOverdueReminders: e.target.value })}
              className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-100"
            />
            <p className="mt-1 text-[11px] text-slate-400">1–10 reminders</p>
          </div>
        </div>

        <div className="flex flex-wrap gap-6 pt-1">
          <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              disabled={!isEnabled}
              checked={Boolean(prefs.dueDateReminderEnabled)}
              onChange={(e) => setPrefs({ ...prefs, dueDateReminderEnabled: e.target.checked })}
              className="rounded border-slate-300 text-blue-600"
            />
            Send Due-Today Reminder
          </label>

          <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              disabled={!isEnabled}
              checked={Boolean(prefs.overdueRemindersEnabled)}
              onChange={(e) => setPrefs({ ...prefs, overdueRemindersEnabled: e.target.checked })}
              className="rounded border-slate-300 text-blue-600"
            />
            Send Overdue Reminders
          </label>
        </div>
      </div>

      {/* Delivery Preferences */}
      <div className="space-y-3 rounded-xl border border-slate-200 p-4">
        <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
          Reminder Delivery Channels
        </h4>
        <div className="flex flex-wrap gap-6">
          <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(prefs.emailEnabled)}
              onChange={(e) => setPrefs({ ...prefs, emailEnabled: e.target.checked })}
              className="rounded border-slate-300 text-blue-600"
            />
            Email Reminders
          </label>
          <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(prefs.inAppEnabled)}
              onChange={(e) => setPrefs({ ...prefs, inAppEnabled: e.target.checked })}
              className="rounded border-slate-300 text-blue-600"
            />
            In-App Notifications
          </label>
        </div>
      </div>

      <div className="flex justify-end border-t border-slate-100 pt-4">
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
        >
          <Save className="h-4 w-4" />
          {saving ? 'Saving...' : 'Save Reminder Settings'}
        </button>
      </div>
    </form>
  );
}
