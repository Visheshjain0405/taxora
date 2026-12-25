import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, Edit3, Mail, RefreshCw, ShieldAlert, X } from 'lucide-react';
import { Button } from '../common/Button';
import { Dropdown } from '../common/Dropdown';
import { StatusBadge } from '../common/StatusBadge';
import { LoadingState } from '../common/LoadingState';
import { ConfirmationModal } from '../common/ConfirmationModal';
import { superAdminFirmsService } from '../../services/superAdminFirmsService';
import { useToast } from '../../contexts/ToastContext';
import { formatDate } from '../../utils/formatters';

const STATUS_OPTIONS = [
  { value: 'ACTIVE', label: 'ACTIVE' },
  { value: 'TRIAL', label: 'TRIAL' },
  { value: 'SUSPENDED', label: 'SUSPENDED' },
  { value: 'DISABLED', label: 'DISABLED' },
];

const STATUS_IMPACT_TEXT = {
  ACTIVE: 'Restores full CA Admin, Staff, and Client Portal access for this firm.',
  TRIAL: 'Sets this firm to trial access; CA Admin and Client Portal remain accessible.',
  SUSPENDED:
    'Immediately blocks all CA Admin, Staff, and Client Portal logins and API requests for this firm, and pauses automated reminders.',
  DISABLED:
    'Administratively disables this firm and blocks all CA Admin, Staff, and Client Portal access until re-enabled.',
};

export function FirmDetailsModal({ firmId, onClose, onEditFirm, onFirmUpdated }) {
  const { showToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [details, setDetails] = useState(null);
  const [usage, setUsage] = useState(null);

  const [pendingStatus, setPendingStatus] = useState('');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [statusReason, setStatusReason] = useState('');
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [resendingInvite, setResendingInvite] = useState(false);

  const loadFirm = useCallback(async () => {
    if (!firmId) return;
    setLoading(true);
    setError('');
    try {
      const [detRes, usageRes] = await Promise.all([
        superAdminFirmsService.getFirmDetails(firmId),
        superAdminFirmsService.getFirmUsage(firmId),
      ]);
      setDetails(detRes);
      setUsage(usageRes?.usage || null);
      setPendingStatus(detRes?.firm?.status || 'ACTIVE');
    } catch (err) {
      setError(err.message || 'Unable to load firm details.');
    } finally {
      setLoading(false);
    }
  }, [firmId]);

  useEffect(() => {
    if (firmId) {
      loadFirm();
    }
  }, [firmId, loadFirm]);

  if (!firmId) return null;

  const firm = details?.firm;
  const initialAdmin = details?.initialAdmin;

  const handleConfirmStatusChange = async () => {
    if (!firm || !pendingStatus) return;
    setUpdatingStatus(true);
    try {
      const res = await superAdminFirmsService.updateFirmStatus(firm.id, {
        status: pendingStatus,
        reason: statusReason,
      });
      showToast(`Firm ${firm.firmCode} status updated to ${res.firm.status}.`);
      setConfirmOpen(false);
      setStatusReason('');
      await loadFirm();
      onFirmUpdated();
    } catch (err) {
      showToast(err.message || 'Failed to update firm status.', 'error');
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleResendInvite = async () => {
    if (!firm) return;
    setResendingInvite(true);
    try {
      const res = await superAdminFirmsService.resendAdminInvite(firm.id);
      const emailStatus = res?.invitation?.emailStatus || 'NOT_CONFIGURED';
      if (emailStatus === 'SENT') {
        showToast('Administrator invitation email sent successfully.');
      } else if (emailStatus === 'FAILED') {
        showToast('Invitation regenerated, but email delivery failed.', 'error');
      } else {
        showToast('Invitation regenerated (email transport not configured).', 'info');
      }
      await loadFirm();
    } catch (err) {
      showToast(err.message || 'Unable to resend administrator invitation.', 'error');
    } finally {
      setResendingInvite(false);
    }
  };

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-xs"
        role="dialog"
        aria-modal="true"
        aria-labelledby="firm-modal-title"
      >
        <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-xl">
          <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
            <div>
              <p className="font-mono text-xs font-semibold text-slate-400">
                {firm?.firmCode || 'Loading...'}
              </p>
              <h3 id="firm-modal-title" className="font-display text-base font-bold text-slate-900">
                {firm?.firmName || 'Firm Details'}
              </h3>
            </div>
            <div className="flex items-center gap-2">
              {firm && (
                <Button variant="secondary" size="sm" onClick={() => onEditFirm(firm)}>
                  <Edit3 className="h-3.5 w-3.5" />
                  <span>Edit Profile</span>
                </Button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                aria-label="Close firm details"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>

          <div className="space-y-5 p-6">
            {loading ? (
              <LoadingState rows={5} />
            ) : error ? (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-800">
                <div className="flex items-center gap-2">
                  <AlertCircle className="h-4 w-4 text-rose-600" />
                  <span>{error}</span>
                </div>
                <Button variant="secondary" size="sm" onClick={loadFirm}>
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>Retry</span>
                </Button>
              </div>
            ) : (
              <>
                {/* Profile & Status */}
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  <div className="rounded-xl bg-slate-50/80 p-3.5">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                      Status
                    </p>
                    <div className="mt-1.5">
                      <StatusBadge status={firm.status} />
                    </div>
                  </div>
                  <div className="rounded-xl bg-slate-50/80 p-3.5">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                      Firm Email
                    </p>
                    <p className="mt-1 truncate text-sm font-medium text-slate-800">{firm.email}</p>
                  </div>
                  <div className="rounded-xl bg-slate-50/80 p-3.5">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                      Created Date
                    </p>
                    <p className="mt-1 text-sm font-medium text-slate-800">
                      {formatDate(firm.createdAt)}
                    </p>
                  </div>
                  <div className="rounded-xl bg-slate-50/80 p-3.5">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                      Phone
                    </p>
                    <p className="mt-1 text-sm text-slate-700">{firm.phone || '—'}</p>
                  </div>
                  <div className="rounded-xl bg-slate-50/80 p-3.5">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                      FRN / GSTIN
                    </p>
                    <p className="mt-1 text-sm text-slate-700">
                      {[firm.frnNumber, firm.gstin].filter(Boolean).join(' · ') || '—'}
                    </p>
                  </div>
                  <div className="rounded-xl bg-slate-50/80 p-3.5">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                      Address
                    </p>
                    <p className="mt-1 truncate text-sm text-slate-700" title={firm.address}>
                      {firm.address || '—'}
                    </p>
                  </div>
                </div>

                {/* Usage Metadata */}
                <div className="rounded-2xl border border-slate-200/80 p-4">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h4 className="font-display text-xs font-bold uppercase tracking-wider text-slate-700">
                        Usage &amp; Storage Summary
                      </h4>
                      <p className="text-[11px] text-slate-500">
                        Source: Database Metadata (not live Backblaze B2 bucket inventory)
                      </p>
                    </div>
                    {usage?.aggregatedAt && (
                      <span className="text-[11px] text-slate-400">
                        Updated {formatDate(usage.aggregatedAt)}
                      </span>
                    )}
                  </div>

                  <div className="grid gap-3 sm:grid-cols-4">
                    <div className="rounded-xl bg-slate-50 p-3">
                      <p className="text-[11px] text-slate-500">Clients</p>
                      <p className="mt-1 font-display text-lg font-bold text-slate-900">
                        {usage?.totalClients ?? details?.metrics?.clientCount ?? 0}
                      </p>
                    </div>
                    <div className="rounded-xl bg-slate-50 p-3">
                      <p className="text-[11px] text-slate-500">Uploaded Docs</p>
                      <p className="mt-1 font-display text-lg font-bold text-slate-900">
                        {usage?.totalUploadedDocuments ?? details?.metrics?.documentCount ?? 0}
                      </p>
                    </div>
                    <div className="rounded-xl bg-slate-50 p-3">
                      <p className="text-[11px] text-slate-500">Storage Used</p>
                      <p className="mt-1 font-display text-lg font-bold text-slate-900">
                        {usage?.totalStorageGB ?? details?.metrics?.uploadedStorageGB ?? 0} GB
                      </p>
                    </div>
                    <div className="rounded-xl bg-slate-50 p-3">
                      <p className="text-[11px] text-slate-500">Active Portals</p>
                      <p className="mt-1 font-display text-lg font-bold text-slate-900">
                        {usage?.activeClientPortalAccounts ?? 0}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Initial Admin & Resend Invitation */}
                <div className="rounded-2xl border border-slate-200/80 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h4 className="font-display text-xs font-bold uppercase tracking-wider text-slate-700">
                        Initial CA Administrator
                      </h4>
                      {initialAdmin ? (
                        <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-slate-700">
                          <span className="font-semibold text-slate-900">{initialAdmin.name}</span>
                          <span>·</span>
                          <span>{initialAdmin.email}</span>
                          <StatusBadge status={initialAdmin.accountStatus} />
                        </div>
                      ) : (
                        <p className="mt-1 text-xs text-slate-500">No initial administrator found.</p>
                      )}
                    </div>

                    {initialAdmin?.accountStatus === 'INVITED' && (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={handleResendInvite}
                        disabled={resendingInvite}
                      >
                        <Mail className="h-3.5 w-3.5" />
                        <span>{resendingInvite ? 'Sending...' : 'Resend Invitation'}</span>
                      </Button>
                    )}
                  </div>
                </div>

                {/* Latest Firm Activity */}
                <div className="rounded-2xl border border-slate-200/80 p-4">
                  <h4 className="font-display text-xs font-bold uppercase tracking-wider text-slate-700">
                    Latest Firm Activity
                  </h4>
                  {details?.lastActivity ? (
                    <p className="mt-1.5 text-xs text-slate-600">
                      <span className="font-semibold text-slate-800">
                        {details.lastActivity.action}
                      </span>{' '}
                      by {details.lastActivity.actorName} ·{' '}
                      {formatDate(details.lastActivity.createdAt)}
                    </p>
                  ) : (
                    <p className="mt-1.5 text-xs text-slate-500">No firm activity recorded yet.</p>
                  )}
                </div>

                {/* Status Transition Control */}
                <div className="flex flex-wrap items-end justify-between gap-3 rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4">
                  <div className="flex items-center gap-2.5">
                    <ShieldAlert className="h-4.5 w-4.5 text-slate-500" />
                    <div>
                      <p className="text-xs font-semibold text-slate-900">Firm Access Status</p>
                      <p className="text-[11px] text-slate-500">
                        Suspend or disable firm access immediately across all firm users.
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Dropdown
                      id="firm-status-select"
                      value={pendingStatus}
                      onChange={(e) => setPendingStatus(e.target.value)}
                      options={STATUS_OPTIONS}
                      aria-label="Select firm status"
                    />
                    <Button
                      size="sm"
                      disabled={!pendingStatus || pendingStatus === firm.status}
                      onClick={() => setConfirmOpen(true)}
                    >
                      Update Status
                    </Button>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      <ConfirmationModal
        open={confirmOpen}
        title={`Change ${firm?.firmCode || 'Firm'} status to ${pendingStatus}?`}
        description={STATUS_IMPACT_TEXT[pendingStatus]}
        confirmLabel={`Set ${pendingStatus}`}
        confirmVariant={pendingStatus === 'SUSPENDED' || pendingStatus === 'DISABLED' ? 'danger' : 'primary'}
        loading={updatingStatus}
        onCancel={() => {
          setConfirmOpen(false);
          setStatusReason('');
        }}
        onConfirm={handleConfirmStatusChange}
      >
        <div>
          <label
            htmlFor="status-change-reason"
            className="mb-1 block text-xs font-semibold text-slate-700"
          >
            Reason (optional, logged to platform audit)
          </label>
          <input
            id="status-change-reason"
            type="text"
            value={statusReason}
            onChange={(e) => setStatusReason(e.target.value)}
            placeholder="e.g. Pending manual invoice reconciliation"
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-800 focus:border-blue-500 focus:outline-none"
          />
        </div>
      </ConfirmationModal>
    </>
  );
}
