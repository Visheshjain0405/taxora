import { useState } from 'react';
import { AlertCircle, X } from 'lucide-react';
import { Button } from '../common/Button';
import { Input } from '../common/Input';
import { superAdminFirmsService } from '../../services/superAdminFirmsService';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const INITIAL_FORM = {
  firmName: '',
  email: '',
  phone: '',
  address: '',
  frnNumber: '',
  gstin: '',
  storageQuotaGB: '',
  adminName: '',
  adminEmail: '',
  adminPhone: '',
};

export function CreateFirmModal({ open, onClose, onCreated }) {
  const [form, setForm] = useState(INITIAL_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  if (!open) return null;

  const updateField = (key) => (e) => {
    setForm((prev) => ({ ...prev, [key]: e.target.value }));
  };

  const handleClose = () => {
    if (submitting) return;
    setError('');
    setForm(INITIAL_FORM);
    onClose();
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
    if (form.adminName.trim().length < 2) {
      setError('Initial administrator name must be at least 2 characters.');
      return;
    }
    if (!EMAIL_REGEX.test(form.adminEmail.trim())) {
      setError('Please enter a valid administrator email address.');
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
      const res = await superAdminFirmsService.createFirm({
        firmName: form.firmName.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
        address: form.address.trim(),
        frnNumber: form.frnNumber.trim(),
        gstin: form.gstin.trim(),
        storageQuotaBytes,
        adminName: form.adminName.trim(),
        adminEmail: form.adminEmail.trim(),
        adminPhone: form.adminPhone.trim(),
      });
      setForm(INITIAL_FORM);
      onCreated(res);
    } catch (err) {
      setError(err.message || 'Unable to create CA firm.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-firm-title"
    >
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <div>
            <h3 id="create-firm-title" className="font-display text-base font-bold text-slate-900">
              Provision New CA Firm
            </h3>
            <p className="text-xs text-slate-500">
              Generates a unique firm code and sends an activation invite to the initial firm administrator.
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            disabled={submitting}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Close modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5 p-6">
          {error && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-800"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-400">
              Firm Details
            </p>
            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                id="create-firm-name"
                label="Firm Name *"
                placeholder="e.g. Sharma & Associates"
                value={form.firmName}
                onChange={updateField('firmName')}
                required
              />
              <Input
                id="create-firm-email"
                label="Firm Email *"
                type="email"
                placeholder="office@sharmaca.in"
                value={form.email}
                onChange={updateField('email')}
                required
              />
              <Input
                id="create-firm-phone"
                label="Phone"
                placeholder="+91 98765 43210"
                value={form.phone}
                onChange={updateField('phone')}
              />
              <Input
                id="create-firm-frn"
                label="FRN Number"
                placeholder="123456W"
                value={form.frnNumber}
                onChange={updateField('frnNumber')}
              />
              <Input
                id="create-firm-gstin"
                label="GSTIN"
                placeholder="27AABCS1234A1Z5"
                value={form.gstin}
                onChange={updateField('gstin')}
              />
              <Input
                id="create-firm-quota"
                label="Storage Quota (GB, optional)"
                type="number"
                min="0"
                step="0.5"
                placeholder="Leave blank for unset"
                value={form.storageQuotaGB}
                onChange={updateField('storageQuotaGB')}
              />
              <Input
                id="create-firm-address"
                label="Address"
                placeholder="Registered office address"
                value={form.address}
                onChange={updateField('address')}
                className="sm:col-span-2"
              />
            </div>
          </div>

          <div className="border-t border-slate-100 pt-4">
            <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-400">
              Initial CA Administrator
            </p>
            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                id="create-admin-name"
                label="Admin Full Name *"
                placeholder="e.g. CA Rajesh Sharma"
                value={form.adminName}
                onChange={updateField('adminName')}
                required
              />
              <Input
                id="create-admin-email"
                label="Admin Email *"
                type="email"
                placeholder="rajesh@sharmaca.in"
                value={form.adminEmail}
                onChange={updateField('adminEmail')}
                required
              />
              <Input
                id="create-admin-phone"
                label="Admin Phone"
                placeholder="+91 98765 43210"
                value={form.adminPhone}
                onChange={updateField('adminPhone')}
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 pt-4">
            <Button variant="secondary" onClick={handleClose} disabled={submitting}>
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? 'Provisioning...' : 'Create Firm'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
