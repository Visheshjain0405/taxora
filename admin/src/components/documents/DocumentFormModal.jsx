import { useEffect, useState } from 'react';
import { AlertCircle, Info } from 'lucide-react';
import { Modal } from '../ui/Modal';
import { FinancialYearSelect } from './FinancialYearSelect';
import { AssessmentYearSelect } from './AssessmentYearSelect';
import { DOCUMENT_CATEGORIES } from '../../services/documentService';
import { clientService } from '../../services/clientService';
import {
  calculateAssessmentYear,
  getCurrentIndianFinancialYear,
} from '../../utils/financialYear';

const YEAR_REGEX = /^\d{4}-\d{2}$/;

const EMPTY_FORM = {
  clientId: '',
  title: '',
  category: 'ITR',
  financialYear: getCurrentIndianFinancialYear(),
  assessmentYear: calculateAssessmentYear(getCurrentIndianFinancialYear()),
  description: '',
};

export function DocumentFormModal({
  isOpen,
  onClose,
  initialData = null,
  preselectedClientId = '',
  onSubmit,
}) {
  const [form, setForm] = useState(EMPTY_FORM);
  const [isAyManual, setIsAyManual] = useState(false);
  const [clients, setClients] = useState([]);
  const [loadingClients, setLoadingClients] = useState(false);
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  const [saving, setSaving] = useState(false);

  const isEdit = Boolean(initialData);

  useEffect(() => {
    if (!isOpen) return;

    setErrors({});
    setSubmitError('');

    if (initialData) {
      const fy = initialData.financialYear || '';
      const ay = initialData.assessmentYear || '';
      setIsAyManual(Boolean(fy && ay !== calculateAssessmentYear(fy)));
      setForm({
        clientId: initialData.clientId || initialData.client?.id || '',
        title: initialData.title || '',
        category: initialData.category || 'ITR',
        financialYear: fy,
        assessmentYear: ay,
        description: initialData.description || '',
      });
    } else {
      setIsAyManual(false);
      setForm({
        ...EMPTY_FORM,
        clientId: preselectedClientId || '',
      });
    }

    if (!isEdit) {
      setLoadingClients(true);
      clientService
        .getClients({ page: 1, limit: 50, status: 'ACTIVE' })
        .then((res) => setClients(res.clients || []))
        .catch(() => setClients([]))
        .finally(() => setLoadingClients(false));
    }
  }, [isOpen, initialData, preselectedClientId, isEdit]);

  const handleChange = (field, value) => {
    if (field === 'financialYear') {
      setForm((prev) => ({
        ...prev,
        financialYear: value,
        assessmentYear: isAyManual ? prev.assessmentYear : calculateAssessmentYear(value),
      }));
    } else if (field === 'assessmentYear') {
      setForm((prev) => {
        const expected = calculateAssessmentYear(prev.financialYear);
        setIsAyManual(value !== expected);
        return { ...prev, assessmentYear: value };
      });
    } else {
      setForm((prev) => ({ ...prev, [field]: value }));
    }
    if (errors[field]) setErrors((prev) => ({ ...prev, [field]: '' }));
    if (submitError) setSubmitError('');
  };

  const validate = () => {
    const nextErrors = {};
    if (!isEdit && !form.clientId) {
      nextErrors.clientId = 'Please select an active client.';
    }
    if (!form.title.trim() || form.title.trim().length < 2) {
      nextErrors.title = 'Document title must be at least 2 characters.';
    }
    if (!form.category) {
      nextErrors.category = 'Please select a category.';
    }
    if (form.financialYear.trim() && !YEAR_REGEX.test(form.financialYear.trim())) {
      nextErrors.financialYear = 'Use YYYY-YY format (e.g. 2025-26).';
    }
    if (form.assessmentYear.trim() && !YEAR_REGEX.test(form.assessmentYear.trim())) {
      nextErrors.assessmentYear = 'Use YYYY-YY format (e.g. 2026-27).';
    }
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (saving || !validate()) return;

    setSaving(true);
    setSubmitError('');
    try {
      const payload = {
        title: form.title.trim(),
        category: form.category,
        financialYear: form.financialYear.trim(),
        assessmentYear: form.assessmentYear.trim(),
        description: form.description.trim(),
      };
      if (!isEdit) {
        payload.clientId = form.clientId;
      }
      await onSubmit(payload);
      onClose();
    } catch (err) {
      setSubmitError(err.message || 'Unable to save document metadata.');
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
      title={isEdit ? 'Edit Document Metadata' : 'Create Document Record'}
      subtitle={
        isEdit
          ? `Updating metadata for ${initialData.documentId}`
          : 'Register a new client document record in Taxora.'
      }
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            form="document-form"
            disabled={saving}
            className="rounded-xl bg-blue-600 px-5 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {saving ? 'Saving...' : isEdit ? 'Save Metadata' : 'Create Record'}
          </button>
        </>
      }
    >
      <form id="document-form" onSubmit={handleSubmit} className="space-y-4">
        <div className="flex items-start gap-2.5 rounded-xl border border-blue-100 bg-blue-50/70 p-3 text-xs text-blue-900">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
          <span>
            This creates a document metadata record only. File upload and storage will be available
            in Phase 5.
          </span>
        </div>

        {submitError && (
          <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-700">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
            <span>{submitError}</span>
          </div>
        )}

        {!isEdit && (
          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Client <span className="text-rose-500">*</span>
            </label>
            <select
              value={form.clientId}
              disabled={loadingClients || Boolean(preselectedClientId)}
              onChange={(e) => handleChange('clientId', e.target.value)}
              className={inputClass('clientId')}
            >
              <option value="">
                {loadingClients ? 'Loading active clients...' : 'Select an active client...'}
              </option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.fullName} ({c.clientId})
                  {c.companyName ? ` — ${c.companyName}` : ''}
                </option>
              ))}
            </select>
            {errors.clientId && <p className="mt-1 text-xs text-rose-600">{errors.clientId}</p>}
          </div>
        )}

        <div>
          <label className="block text-xs font-semibold text-slate-700">
            Document Title <span className="text-rose-500">*</span>
          </label>
          <input
            type="text"
            value={form.title}
            onChange={(e) => handleChange('title', e.target.value)}
            placeholder="e.g. ITR-6 Return Acknowledgement"
            className={inputClass('title')}
          />
          {errors.title && <p className="mt-1 text-xs text-rose-600">{errors.title}</p>}
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Category <span className="text-rose-500">*</span>
            </label>
            <select
              value={form.category}
              onChange={(e) => handleChange('category', e.target.value)}
              className={inputClass('category')}
            >
              {DOCUMENT_CATEGORIES.map((cat) => (
                <option key={cat.value} value={cat.value}>
                  {cat.label}
                </option>
              ))}
            </select>
            {errors.category && <p className="mt-1 text-xs text-rose-600">{errors.category}</p>}
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Financial Year <span className="text-rose-500">*</span>
            </label>
            <div className="mt-1">
              <FinancialYearSelect
                value={form.financialYear}
                error={errors.financialYear}
                onChange={(val) => handleChange('financialYear', val)}
              />
            </div>
            {errors.financialYear && (
              <p className="mt-1 text-xs text-rose-600">{errors.financialYear}</p>
            )}
          </div>

          <div>
            <div className="flex items-center justify-between gap-1">
              <label className="block text-xs font-semibold text-slate-700">
                Assessment Year
              </label>
              {isAyManual ? (
                <button
                  type="button"
                  onClick={() => {
                    setIsAyManual(false);
                    setForm((prev) => ({
                      ...prev,
                      assessmentYear: calculateAssessmentYear(prev.financialYear),
                    }));
                  }}
                  className="text-[11px] font-semibold text-blue-600 hover:underline"
                >
                  Manual · Reset
                </button>
              ) : (
                <span className="rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-semibold text-blue-700">
                  Auto
                </span>
              )}
            </div>
            <div className="mt-1">
              <AssessmentYearSelect
                value={form.assessmentYear}
                error={errors.assessmentYear}
                onChange={(val) => handleChange('assessmentYear', val)}
              />
            </div>
            {errors.assessmentYear && (
              <p className="mt-1 text-xs text-rose-600">{errors.assessmentYear}</p>
            )}
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700">
            Description <span className="font-normal text-slate-400">(Optional)</span>
          </label>
          <textarea
            rows={3}
            value={form.description}
            onChange={(e) => handleChange('description', e.target.value)}
            placeholder="Filing notes, acknowledgement reference, or remarks..."
            className={inputClass('description')}
          />
        </div>
      </form>
    </Modal>
  );
}
