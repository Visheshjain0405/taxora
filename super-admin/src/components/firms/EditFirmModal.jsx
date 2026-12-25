import { useEffect, useState } from 'react';
import { AlertCircle, X } from 'lucide-react';
import { Button } from '../common/Button';
import { Input } from '../common/Input';
import { superAdminFirmsService } from '../../services/superAdminFirmsService';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function EditFirmModal({ firm, onClose, onSaved }) {
  const [form, setForm] = useState({
    firmName: '',
    email: '',
    phone: '',
    address: '',
    frnNumber: '',
    gstin: '',
    storageQuotaGB: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!firm) return;
    setError('');
    setForm({
      firmName: firm.firmName || '',
      email: firm.email || '',
      phone: firm.phone || '',
      address: firm.address || '',
      frnNumber: firm.frnNumber || '',
      gstin: firm.gstin || '',
      storageQuotaGB:
        firm.storageQuotaBytes !== null && firm.storageQuotaBytes !== undefined
          ? String(Number((firm.storageQuotaBytes / (1024 * 1024 * 1024)).toFixed(2)))
          : '',
    });
  }, [firm]);

  if (!firm) return null;

  const updateField = (key) => (e) => {
    setForm((prev) => ({ ...prev, [key]: e.target.value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (form.firmName.trim().length < 2) {
      setError('Firm name must be at least 2 characters.');
      return;
    }
    if (!EMAIL_REGEX.test(form.email.trim())) {
      setError('Please enter a valid firm email address.');
      return;
    }

    let storageQuotaBytes = null;
    if (form.storageQuotaGB.trim() !== '') {
      const gb = Number(form.storageQuotaGB);
      if (!Number.isFinite(gb) || gb < 0) {
        setError('Storage quota (GB) must be a non-negative number.');
        return;
      }
      storageQuotaBytes = Math.round(gb * 1024 * 1024 * 1024);
    }

    setSubmitting(true);
    try {
      const res = await superAdminFirmsService.updateFirm(firm.id, {
        firmName: form.firmName.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
        address: form.address.trim(),
        frnNumber: form.frnNumber.trim(),
        gstin: form.gstin.trim(),
        storageQuotaBytes,
      });
      onSaved(res.firm);
    } catch (err) {
      setError(err.message || 'Failed to update firm profile.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[55] flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-firm-title"
    >
      <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <div>
            <p className="font-mono text-xs font-semibold text-slate-400">{firm.firmCode}</p>
            <h3 id="edit-firm-title" className="font-display text-base font-bold text-slate-900">
              Edit Firm Profile
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Close edit modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-6">
          {error && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-800"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <span>{error}</span>
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              id="edit-firm-name"
              label="Firm Name *"
              value={form.firmName}
              onChange={updateField('firmName')}
              required
            />
            <Input
              id="edit-firm-email"
              label="Firm Email *"
              type="email"
              value={form.email}
              onChange={updateField('email')}
              required
            />
            <Input
              id="edit-firm-phone"
              label="Phone"
              value={form.phone}
              onChange={updateField('phone')}
            />
            <Input
              id="edit-firm-frn"
              label="FRN Number"
              value={form.frnNumber}
              onChange={updateField('frnNumber')}
            />
            <Input
              id="edit-firm-gstin"
              label="GSTIN"
              value={form.gstin}
              onChange={updateField('gstin')}
            />
            <Input
              id="edit-firm-quota"
              label="Storage Quota (GB)"
              type="number"
              min="0"
              step="0.5"
              placeholder="Unset"
              value={form.storageQuotaGB}
              onChange={updateField('storageQuotaGB')}
            />
            <Input
              id="edit-firm-address"
              label="Address"
              value={form.address}
              onChange={updateField('address')}
              className="sm:col-span-2"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 pt-4">
            <Button variant="secondary" onClick={onClose} disabled={submitting}>
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? 'Saving...' : 'Save Changes'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
