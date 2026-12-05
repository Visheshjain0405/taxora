import { useEffect, useState } from 'react';
import { AlertCircle } from 'lucide-react';
import { Modal } from '../ui/Modal';
import { validatePAN, validatePinCode } from '../../utils/formatters';

const CLIENT_TYPE_OPTIONS = [
  { value: 'INDIVIDUAL', label: 'Individual' },
  { value: 'BUSINESS', label: 'Business' },
];

const EMPTY_FORM = {
  fullName: '',
  email: '',
  phone: '',
  companyName: '',
  clientType: 'BUSINESS',
  address: '',
  city: '',
  state: '',
  pinCode: '',
  panNumber: '',
  notes: '',
};

export function ClientFormModal({ isOpen, onClose, initialData = null, onSubmit }) {
  const [form, setForm] = useState(EMPTY_FORM);
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  const [saving, setSaving] = useState(false);

  const isEdit = Boolean(initialData);

  useEffect(() => {
    if (isOpen) {
      setForm(
        initialData
          ? {
              fullName: initialData.fullName || '',
              email: initialData.email || '',
              phone: initialData.phone || '',
              companyName: initialData.companyName || '',
              clientType: initialData.clientType || 'BUSINESS',
              address: initialData.address || '',
              city: initialData.city || '',
              state: initialData.state || '',
              pinCode: initialData.pinCode || '',
              panNumber: initialData.panNumber || '',
              notes: initialData.notes || '',
            }
          : EMPTY_FORM
      );
      setErrors({});
      setSubmitError('');
    }
  }, [isOpen, initialData]);

  const handleChange = (field, value) => {
    const nextValue = field === 'panNumber' ? value.toUpperCase() : value;
    setForm((prev) => ({ ...prev, [field]: nextValue }));
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: '' }));
    }
    if (submitError) setSubmitError('');
  };

  const validate = () => {
    const nextErrors = {};
    if (!form.fullName.trim() || form.fullName.trim().length < 2) {
      nextErrors.fullName = 'Full name must be at least 2 characters.';
    }
    if (!form.email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) {
      nextErrors.email = 'Valid email address is required.';
    }
    if (!form.phone.trim() || form.phone.trim().length < 7) {
      nextErrors.phone = 'Valid mobile number is required.';
    }
    if (form.clientType === 'BUSINESS' && !form.companyName.trim()) {
      nextErrors.companyName = 'Company name is required for Business clients.';
    }
    if (!form.address.trim()) nextErrors.address = 'Address is required.';
    if (!form.city.trim()) nextErrors.city = 'City is required.';
    if (!form.state.trim()) nextErrors.state = 'State is required.';
    if (!validatePinCode(form.pinCode)) nextErrors.pinCode = 'Enter a valid 6-digit PIN code.';
    if (form.panNumber.trim() && !validatePAN(form.panNumber)) {
      nextErrors.panNumber = 'PAN must follow ABCDE1234F format.';
    }
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validate()) return;
    setSaving(true);
    setSubmitError('');
    try {
      await onSubmit({
        ...form,
        fullName: form.fullName.trim(),
        email: form.email.trim().toLowerCase(),
        phone: form.phone.trim(),
        companyName: form.companyName.trim(),
        address: form.address.trim(),
        city: form.city.trim(),
        state: form.state.trim(),
        pinCode: form.pinCode.trim(),
        panNumber: form.panNumber.trim().toUpperCase(),
        notes: form.notes.trim(),
      });
      onClose();
    } catch (err) {
      setSubmitError(err.message || 'Unable to save client.');
    } finally {
      setSaving(false);
    }
  };

  const inputClass = (field) =>
    `mt-1 w-full rounded-xl border px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 ${
      errors[field]
        ? 'border-rose-300 focus:border-rose-500 focus:ring-rose-500/20'
        : 'border-slate-200 focus:border-blue-500 focus:ring-blue-500/20'
    }`;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={isEdit ? 'Edit Client Profile' : 'Add New Client'}
      subtitle={
        isEdit
          ? `Updating records for ${initialData.fullName}`
          : 'Onboard a new client entity to your Taxora practice.'
      }
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            form="client-form"
            disabled={saving}
            className="rounded-xl bg-blue-600 px-5 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-blue-700 disabled:opacity-60"
          >
            {saving ? 'Saving...' : isEdit ? 'Save Changes' : 'Create Client'}
          </button>
        </>
      }
    >
      <form id="client-form" onSubmit={handleSubmit} className="space-y-4">
        {submitError && (
          <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-700">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
            <span>{submitError}</span>
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Full Name <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={form.fullName}
              onChange={(e) => handleChange('fullName', e.target.value)}
              placeholder="e.g. Aarav Mehta"
              className={inputClass('fullName')}
            />
            {errors.fullName && <p className="mt-1 text-xs text-rose-600">{errors.fullName}</p>}
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Email Address <span className="text-rose-500">*</span>
            </label>
            <input
              type="email"
              value={form.email}
              onChange={(e) => handleChange('email', e.target.value)}
              placeholder="e.g. aarav@company.in"
              className={inputClass('email')}
            />
            {errors.email && <p className="mt-1 text-xs text-rose-600">{errors.email}</p>}
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Mobile Number <span className="text-rose-500">*</span>
            </label>
            <input
              type="tel"
              value={form.phone}
              onChange={(e) => handleChange('phone', e.target.value)}
              placeholder="e.g. +91 98201 44512"
              className={inputClass('phone')}
            />
            {errors.phone && <p className="mt-1 text-xs text-rose-600">{errors.phone}</p>}
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Client Type <span className="text-rose-500">*</span>
            </label>
            <select
              value={form.clientType}
              onChange={(e) => handleChange('clientType', e.target.value)}
              className={inputClass('clientType')}
            >
              {CLIENT_TYPE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Company Name{' '}
              {form.clientType === 'BUSINESS' ? (
                <span className="text-rose-500">*</span>
              ) : (
                <span className="font-normal text-slate-400">(Optional)</span>
              )}
            </label>
            <input
              type="text"
              value={form.companyName}
              onChange={(e) => handleChange('companyName', e.target.value)}
              placeholder="e.g. Apex Infra Pvt. Ltd."
              className={inputClass('companyName')}
            />
            {errors.companyName && (
              <p className="mt-1 text-xs text-rose-600">{errors.companyName}</p>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              PAN Number <span className="font-normal text-slate-400">(Optional)</span>
            </label>
            <input
              type="text"
              maxLength={10}
              value={form.panNumber}
              onChange={(e) => handleChange('panNumber', e.target.value)}
              placeholder="e.g. AABCA4821K"
              className={`${inputClass('panNumber')} font-mono uppercase`}
            />
            {errors.panNumber && <p className="mt-1 text-xs text-rose-600">{errors.panNumber}</p>}
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700">
            Address <span className="text-rose-500">*</span>
          </label>
          <input
            type="text"
            value={form.address}
            onChange={(e) => handleChange('address', e.target.value)}
            placeholder="Building, street, locality"
            className={inputClass('address')}
          />
          {errors.address && <p className="mt-1 text-xs text-rose-600">{errors.address}</p>}
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700">
              City <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={form.city}
              onChange={(e) => handleChange('city', e.target.value)}
              placeholder="Mumbai"
              className={inputClass('city')}
            />
            {errors.city && <p className="mt-1 text-xs text-rose-600">{errors.city}</p>}
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              State <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={form.state}
              onChange={(e) => handleChange('state', e.target.value)}
              placeholder="Maharashtra"
              className={inputClass('state')}
            />
            {errors.state && <p className="mt-1 text-xs text-rose-600">{errors.state}</p>}
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              PIN Code <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              maxLength={6}
              value={form.pinCode}
              onChange={(e) => handleChange('pinCode', e.target.value.replace(/\D/g, ''))}
              placeholder="400051"
              className={inputClass('pinCode')}
            />
            {errors.pinCode && <p className="mt-1 text-xs text-rose-600">{errors.pinCode}</p>}
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700">
            Notes <span className="font-normal text-slate-400">(Optional)</span>
          </label>
          <textarea
            rows={3}
            value={form.notes}
            onChange={(e) => handleChange('notes', e.target.value)}
            placeholder="Retainer scope, audit applicability, GST frequency, or special remarks..."
            className={inputClass('notes')}
          />
        </div>
      </form>
    </Modal>
  );
}
