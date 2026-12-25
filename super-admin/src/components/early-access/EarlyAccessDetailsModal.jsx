import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, Building2, Mail, MapPin, Phone, Save, Users, X } from 'lucide-react';
import { Button } from '../common/Button';
import { Dropdown } from '../common/Dropdown';
import { LoadingState } from '../common/LoadingState';
import { StatusBadge } from '../common/StatusBadge';
import { ConfirmationModal } from '../common/ConfirmationModal';
import { superAdminEarlyAccessService } from '../../services/superAdminEarlyAccessService';
import { useToast } from '../../contexts/ToastContext';
import { formatDate } from '../../utils/formatters';

const STATUS_OPTIONS = [
  { value: 'NEW', label: 'NEW' },
  { value: 'CONTACTED', label: 'CONTACTED' },
  { value: 'APPROVED', label: 'APPROVED' },
  { value: 'DECLINED', label: 'DECLINED' },
];

export function EarlyAccessDetailsModal({ enquiryId, onClose, onUpdated }) {
  const { showToast } = useToast();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [enquiry, setEnquiry] = useState(null);

  const [status, setStatus] = useState('NEW');
  const [internalNotes, setInternalNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [confirmOpen, setConfirmOpen] = useState(false);

  const loadDetails = useCallback(async () => {
    if (!enquiryId) return;
    setLoading(true);
    setError('');
    try {
      const res = await superAdminEarlyAccessService.getEnquiryById(enquiryId);
      const item = res.enquiry;
      setEnquiry(item);
      setStatus(item.status);
      setInternalNotes(item.internalNotes || '');
    } catch (err) {
      setError(err.message || 'Unable to load enquiry details.');
    } finally {
      setLoading(false);
    }
  }, [enquiryId]);

  useEffect(() => {
    if (enquiryId) {
      loadDetails();
    } else {
      setEnquiry(null);
      setError('');
      setSaveError('');
    }
  }, [enquiryId, loadDetails]);

  if (!enquiryId) return null;

  const executeSave = async () => {
    if (!enquiry || saving) return;
    setSaving(true);
    setSaveError('');
    try {
      const res = await superAdminEarlyAccessService.updateEnquiry(enquiry.id, {
        status,
        internalNotes,
        expectedUpdatedAt: enquiry.updatedAt,
      });
      setEnquiry(res.enquiry);
      setConfirmOpen(false);
      showToast(`Enquiry for ${res.enquiry.firmName} updated.`);
      onUpdated?.(res.enquiry);
    } catch (err) {
      setSaveError(err.message || 'Unable to update enquiry.');
      setConfirmOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!enquiry || saving) return;
    if (status !== enquiry.status) {
      setConfirmOpen(true);
    } else {
      executeSave();
    }
  };

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-xs"
        role="dialog"
        aria-modal="true"
        aria-labelledby="ea-detail-modal-title"
      >
        <div className="flex max-h-[90vh] w-full max-w-2xl flex-col rounded-2xl border border-slate-200 bg-white shadow-xl">
          <div className="flex items-start justify-between gap-4 border-b border-slate-100 px-6 py-4">
            <div>
              <h2
                id="ea-detail-modal-title"
                className="font-display text-base font-bold text-slate-900"
              >
                {enquiry ? enquiry.firmName : 'Early Access Enquiry'}
              </h2>
              {enquiry && (
                <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <span>Submitted {formatDate(enquiry.createdAt)}</span>
                  <StatusBadge status={enquiry.status} />
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              aria-label="Close modal"
            >
              <X className="h-4.5 w-4.5" />
            </button>
          </div>

          <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
            {loading ? (
              <LoadingState message="Loading enquiry details..." rows={4} />
            ) : error ? (
              <div className="flex flex-col items-center justify-center rounded-xl border border-rose-200 bg-rose-50/70 p-6 text-center">
                <AlertCircle className="h-7 w-7 text-rose-500" />
                <p className="mt-2 text-sm font-semibold text-slate-900">{error}</p>
                <Button variant="secondary" size="sm" className="mt-4" onClick={loadDetails}>
                  Retry
                </Button>
              </div>
            ) : enquiry ? (
              <>
                {/* Contact Information */}
                <div className="rounded-2xl border border-slate-200/80 bg-slate-50/60 p-4">
                  <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-500">
                    Contact Information
                  </h3>
                  <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
                    <div className="flex items-center gap-2 text-slate-700">
                      <Building2 className="h-3.5 w-3.5 text-slate-400" />
                      <span>
                        <strong className="text-slate-900">{enquiry.firmName}</strong> (
                        {enquiry.contactPerson})
                      </span>
                    </div>
                    <div className="flex items-center gap-2 text-slate-700">
                      <Mail className="h-3.5 w-3.5 text-slate-400" />
                      <span>{enquiry.email}</span>
                    </div>
                    <div className="flex items-center gap-2 text-slate-700">
                      <Phone className="h-3.5 w-3.5 text-slate-400" />
                      <span>{enquiry.phone}</span>
                    </div>
                    <div className="flex items-center gap-2 text-slate-700">
                      <MapPin className="h-3.5 w-3.5 text-slate-400" />
                      <span>{enquiry.city}</span>
                    </div>
                    <div className="flex items-center gap-2 text-slate-700">
                      <Users className="h-3.5 w-3.5 text-slate-400" />
                      <span>
                        Team Size:{' '}
                        <strong>
                          {enquiry.teamSize !== null && enquiry.teamSize !== undefined
                            ? enquiry.teamSize
                            : 'Not specified'}
                        </strong>
                      </span>
                    </div>
                  </div>
                </div>

                {/* Enquiry Message */}
                <div className="rounded-2xl border border-slate-200/80 p-4">
                  <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                    Enquiry Message
                  </h3>
                  <p className="text-sm whitespace-pre-wrap text-slate-700">
                    {enquiry.message || 'No additional message provided.'}
                  </p>
                </div>

                {/* Management Form */}
                <form id="ea-manage-form" onSubmit={handleSubmit} className="space-y-4">
                  {saveError && (
                    <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                      <span>{saveError}</span>
                    </div>
                  )}

                  <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="ea-manage-status"
                        className="mb-1.5 block text-xs font-semibold text-slate-700"
                      >
                        Enquiry Status
                      </label>
                      <Dropdown
                        id="ea-manage-status"
                        value={status}
                        onChange={setStatus}
                        options={STATUS_OPTIONS}
                      />
                    </div>
                    <div className="flex items-end pb-1 text-xs text-slate-500">
                      <span>
                        Last updated:{' '}
                        <strong className="text-slate-700">{formatDate(enquiry.updatedAt)}</strong>
                      </span>
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="ea-internal-notes"
                      className="mb-1.5 block text-xs font-semibold text-slate-700"
                    >
                      Internal Notes (Super Admin Only)
                    </label>
                    <textarea
                      id="ea-internal-notes"
                      rows={3}
                      value={internalNotes}
                      onChange={(e) => setInternalNotes(e.target.value)}
                      placeholder="Call notes, onboarding follow-up, or review comments..."
                      disabled={saving}
                      className="w-full rounded-xl border border-slate-200 bg-amber-50/25 px-3.5 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/15"
                    />
                  </div>
                </form>
              </>
            ) : null}
          </div>

          {enquiry && !loading && !error && (
            <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 px-6 py-4">
              <Button variant="secondary" size="sm" onClick={onClose} disabled={saving}>
                Cancel
              </Button>
              <Button
                type="submit"
                form="ea-manage-form"
                variant="primary"
                size="sm"
                disabled={saving}
              >
                <Save className="h-3.5 w-3.5" />
                {saving ? 'Saving...' : 'Save Changes'}
              </Button>
            </div>
          )}
        </div>
      </div>

      <ConfirmationModal
        open={confirmOpen}
        title={`Update status to ${status}?`}
        description={
          status === 'APPROVED'
            ? `This marks "${enquiry?.firmName}" as APPROVED for manual onboarding. No CA firm or user account is created automatically — use the Firms page to provision the firm when ready.`
            : `Update the enquiry status for "${enquiry?.firmName}" from ${enquiry?.status} to ${status}?`
        }
        confirmLabel="Confirm Status Update"
        confirmVariant="primary"
        loading={saving}
        onConfirm={executeSave}
        onCancel={() => setConfirmOpen(false)}
      />
    </>
  );
}
