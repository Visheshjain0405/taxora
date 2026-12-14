import { useEffect, useState } from 'react';
import { Bell, CheckCircle2, AlertCircle, Save, Mail } from 'lucide-react';
import { settingsService } from '../../services/settingsService';
import { Badge } from '../ui/Badge';
import { formatDateTime } from '../../utils/formatters';
import { DocumentRequestRemindersCard } from './DocumentRequestRemindersCard';

const PREFERENCE_OPTIONS = [
  {
    key: 'emailOnDocumentUploaded',
    label: 'New Document Uploaded',
    description: 'Send an email when a new document file is uploaded for a client.',
  },
  {
    key: 'emailOnDocumentUpdated',
    label: 'Document Updated',
    description: 'Send an email when document metadata (title, category, or year) is updated.',
  },
  {
    key: 'emailOnDocumentArchived',
    label: 'Document Archived',
    description: 'Send an email when an administrator archives a client document.',
  },
  {
    key: 'emailOnDocumentRestored',
    label: 'Document Restored',
    description: 'Send an email when an archived document is restored and available again.',
  },
];

function getDeliveryBadge(status) {
  switch (status) {
    case 'SENT':
      return { variant: 'emerald', label: 'Sent' };
    case 'FAILED':
      return { variant: 'rose', label: 'Failed' };
    case 'NOT_CONFIGURED':
      return { variant: 'amber', label: 'SMTP Not Configured' };
    case 'DISABLED':
      return { variant: 'slate', label: 'Email Disabled' };
    default:
      return { variant: 'blue', label: 'Pending' };
  }
}

export function NotificationPreferencesCard() {
  const [preferences, setPreferences] = useState(null);
  const [deliveries, setDeliveries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([
      settingsService.getNotificationPreferences(),
      settingsService.getNotificationDeliveries(15),
    ])
      .then(([prefRes, delRes]) => {
        if (!active) return;
        setPreferences(prefRes?.preferences || {});
        setDeliveries(delRes?.deliveries || []);
      })
      .catch((err) => {
        if (active) setError(err.message || 'Unable to load notification settings.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleToggle = (key) => {
    setSuccess('');
    setPreferences((prev) => ({ ...prev, [key]: !prev?.[key] }));
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    setSuccess('');
    try {
      const res = await settingsService.updateNotificationPreferences(preferences);
      setPreferences(res?.preferences || preferences);
      setSuccess('Notification preferences saved.');
    } catch (err) {
      setError(err.message || 'Failed to save notification preferences.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="h-64 animate-pulse rounded-2xl border border-slate-200 bg-white" />;
  }

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleSave}
        className="space-y-5 rounded-2xl border border-slate-200/90 bg-white p-6 shadow-xs"
      >
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
            <Bell className="h-5 w-5" />
          </div>
          <div>
            <h3 className="font-display text-base font-bold text-slate-900">
              Client Email Notification Preferences
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Control which document events trigger outgoing email notifications. In-app client portal
              notifications always remain enabled so clients never miss updates.
            </p>
          </div>
        </div>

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

        <div className="space-y-3">
          {PREFERENCE_OPTIONS.map((opt) => (
            <label
              key={opt.key}
              className="flex cursor-pointer items-center justify-between gap-4 rounded-xl border border-slate-200 p-4 transition hover:bg-slate-50/70"
            >
              <div>
                <p className="text-sm font-semibold text-slate-900">{opt.label}</p>
                <p className="text-xs text-slate-500">{opt.description}</p>
              </div>
              <input
                type="checkbox"
                checked={Boolean(preferences?.[opt.key])}
                onChange={() => handleToggle(opt.key)}
                className="h-4.5 w-4.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
              />
            </label>
          ))}
        </div>

        <div className="flex justify-end border-t border-slate-100 pt-4">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
          >
            <Save className="h-4 w-4" />
            {saving ? 'Saving...' : 'Save Preferences'}
          </button>
        </div>
      </form>

      <DocumentRequestRemindersCard />

      <div className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-xs">
        <div className="mb-4 flex items-center gap-2.5">
          <Mail className="h-4.5 w-4.5 text-slate-600" />
          <h3 className="font-display text-base font-bold text-slate-900">
            Recent Notification Email Deliveries
          </h3>
        </div>

        {deliveries.length === 0 ? (
          <p className="text-xs text-slate-500">No client notification deliveries recorded yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-100 text-slate-500">
                  <th className="py-2 pr-4 font-semibold">Client</th>
                  <th className="py-2 pr-4 font-semibold">Event</th>
                  <th className="py-2 pr-4 font-semibold">Document</th>
                  <th className="py-2 pr-4 font-semibold">Email Status</th>
                  <th className="py-2 font-semibold">Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {deliveries.map((d) => {
                  const badge = getDeliveryBadge(d.emailStatus);
                  return (
                    <tr key={d.id}>
                      <td className="py-2.5 pr-4 font-medium text-slate-900">
                        {d.clientName}
                      </td>
                      <td className="py-2.5 pr-4 text-slate-600">{d.title}</td>
                      <td className="py-2.5 pr-4 text-slate-600">{d.documentTitle || '—'}</td>
                      <td className="py-2.5 pr-4">
                        <Badge variant={badge.variant}>{badge.label}</Badge>
                        {d.emailError && (
                          <p className="mt-1 max-w-xs truncate text-[11px] text-rose-600" title={d.emailError}>
                            {d.emailError}
                          </p>
                        )}
                      </td>
                      <td className="py-2.5 text-slate-500">{formatDateTime(d.createdAt)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
