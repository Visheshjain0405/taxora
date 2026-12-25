import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, Building2, Save, X } from 'lucide-react';
import { Button } from '../common/Button';
import { Dropdown } from '../common/Dropdown';
import { LoadingState } from '../common/LoadingState';
import { StatusBadge } from '../common/StatusBadge';
import { ConfirmationModal } from '../common/ConfirmationModal';
import { superAdminFeedbackService } from '../../services/superAdminFeedbackService';
import { useToast } from '../../contexts/ToastContext';
import { formatDate } from '../../utils/formatters';

const STATUS_OPTIONS = [
  { value: 'NEW', label: 'New' },
  { value: 'UNDER_REVIEW', label: 'Under Review' },
  { value: 'PLANNED', label: 'Planned' },
  { value: 'IN_PROGRESS', label: 'In Progress' },
  { value: 'COMPLETED', label: 'Completed' },
  { value: 'DECLINED', label: 'Declined' },
];

const PRIORITY_OPTIONS = [
  { value: 'LOW', label: 'Low' },
  { value: 'MEDIUM', label: 'Medium' },
  { value: 'HIGH', label: 'High' },
  { value: 'CRITICAL', label: 'Critical' },
];

export function FeedbackDetailsModal({ feedbackId, onClose, onUpdated }) {
  const { showToast } = useToast();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState(null);

  const [status, setStatus] = useState('NEW');
  const [priority, setPriority] = useState('MEDIUM');
  const [adminResponse, setAdminResponse] = useState('');
  const [internalNotes, setInternalNotes] = useState('');

  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [confirmOpen, setConfirmOpen] = useState(false);

  const loadDetails = useCallback(async () => {
    if (!feedbackId) return;
    setLoading(true);
    setError('');
    try {
      const res = await superAdminFeedbackService.getFeedbackById(feedbackId);
      const fb = res.feedback;
      setFeedback(fb);
      setStatus(fb.status);
      setPriority(fb.priority);
      setAdminResponse(fb.adminResponse || '');
      setInternalNotes(fb.internalNotes || '');
    } catch (err) {
      setError(err.message || 'Unable to load feedback details.');
    } finally {
      setLoading(false);
    }
  }, [feedbackId]);

  useEffect(() => {
    if (feedbackId) {
      loadDetails();
    } else {
      setFeedback(null);
      setError('');
      setSaveError('');
    }
  }, [feedbackId, loadDetails]);

  if (!feedbackId) return null;

  const executeSave = async () => {
    if (!feedback || saving) return;
    setSaving(true);
    setSaveError('');
    try {
      const res = await superAdminFeedbackService.updateFeedback(feedback.id, {
        status,
        priority,
        adminResponse,
        internalNotes,
      });
      setFeedback(res.feedback);
      setConfirmOpen(false);
      showToast('Feedback updated successfully.');
      onUpdated?.(res.feedback);
    } catch (err) {
      setSaveError(err.message || 'Unable to update feedback.');
      setConfirmOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!feedback || saving) return;
    if (status !== feedback.status) {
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
        aria-labelledby="sa-feedback-modal-title"
      >
        <div className="flex max-h-[90vh] w-full max-w-2xl flex-col rounded-2xl border border-slate-200 bg-white shadow-xl">
          <div className="flex items-start justify-between gap-4 border-b border-slate-100 px-6 py-4">
            <div>
              <h2
                id="sa-feedback-modal-title"
                className="font-display text-base font-bold text-slate-900"
              >
                {feedback ? feedback.title : 'Feedback Details'}
              </h2>
              {feedback && (
                <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <Building2 className="h-3.5 w-3.5 text-slate-400" />
                  <span className="font-semibold text-slate-700">
                    {feedback.firm?.firmName || 'Unknown Firm'}
                  </span>
                  {feedback.firm?.firmCode && (
                    <span className="font-mono text-[11px] text-slate-500">
                      ({feedback.firm.firmCode})
                    </span>
                  )}
                  <StatusBadge status={feedback.status} />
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

          <div className="flex-1 overflow-y-auto px-6 py-5">
            {loading ? (
              <LoadingState message="Loading feedback details..." rows={4} />
            ) : error ? (
              <div className="flex flex-col items-center justify-center rounded-xl border border-rose-200 bg-rose-50/70 p-6 text-center">
                <AlertCircle className="h-7 w-7 text-rose-500" />
                <p className="mt-2 text-sm font-semibold text-slate-900">{error}</p>
                <Button variant="secondary" size="sm" className="mt-4" onClick={loadDetails}>
                  Retry
                </Button>
              </div>
            ) : feedback ? (
              <form id="sa-feedback-form" onSubmit={handleSubmit} className="space-y-4">
                {saveError && (
                  <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{saveError}</span>
                  </div>
                )}

                <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-4 text-sm whitespace-pre-wrap text-slate-800">
                  {feedback.description}
                </div>

                <div className="grid grid-cols-1 gap-2 rounded-xl border border-slate-100 bg-slate-50/50 px-4 py-2.5 text-xs text-slate-600 sm:grid-cols-3">
                  <div>
                    <span className="text-slate-400">Category:</span>{' '}
                    <span className="font-semibold text-slate-800">{feedback.category}</span>
                  </div>
                  <div>
                    <span className="text-slate-400">Submitted By:</span>{' '}
                    <span className="font-semibold text-slate-800">
                      {feedback.submittedBy?.name || 'CA Admin'}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400">Submitted:</span>{' '}
                    <span className="font-semibold text-slate-800">
                      {formatDate(feedback.createdAt)}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="sa-fb-status"
                      className="mb-1.5 block text-xs font-semibold text-slate-700"
                    >
                      Status
                    </label>
                    <Dropdown
                      id="sa-fb-status"
                      value={status}
                      onChange={setStatus}
                      options={STATUS_OPTIONS}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="sa-fb-priority"
                      className="mb-1.5 block text-xs font-semibold text-slate-700"
                    >
                      Priority
                    </label>
                    <Dropdown
                      id="sa-fb-priority"
                      value={priority}
                      onChange={setPriority}
                      options={PRIORITY_OPTIONS}
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="sa-fb-response"
                    className="mb-1.5 block text-xs font-semibold text-slate-700"
                  >
                    Response to CA Firm (Visible to submitting firm)
                  </label>
                  <textarea
                    id="sa-fb-response"
                    rows={3}
                    value={adminResponse}
                    onChange={(e) => setAdminResponse(e.target.value)}
                    placeholder="Share a status update, workaround, or release note with the firm..."
                    disabled={saving}
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/15"
                  />
                </div>

                <div>
                  <label
                    htmlFor="sa-fb-notes"
                    className="mb-1.5 block text-xs font-semibold text-slate-700"
                  >
                    Internal Notes (Super Admin Only — never shown to firms)
                  </label>
                  <textarea
                    id="sa-fb-notes"
                    rows={2}
                    value={internalNotes}
                    onChange={(e) => setInternalNotes(e.target.value)}
                    placeholder="Internal triage notes, engineering links, or prioritization context..."
                    disabled={saving}
                    className="w-full rounded-xl border border-slate-200 bg-amber-50/30 px-3.5 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/15"
                  />
                </div>
              </form>
            ) : null}
          </div>

          {feedback && !loading && !error && (
            <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 px-6 py-4">
              <Button variant="secondary" size="sm" onClick={onClose} disabled={saving}>
                Cancel
              </Button>
              <Button
                type="submit"
                form="sa-feedback-form"
                variant="primary"
                size="sm"
                disabled={saving}
              >
                <Save className="h-3.5 w-3.5" />
                {saving ? 'Saving...' : 'Save Update'}
              </Button>
            </div>
          )}
        </div>
      </div>

      <ConfirmationModal
        open={confirmOpen}
        title={`Change feedback status to ${status}?`}
        description={`This updates "${feedback?.title}" from ${feedback?.status} to ${status}. The submitting firm will see the updated status.`}
        confirmLabel="Confirm Update"
        confirmVariant="primary"
        loading={saving}
        onConfirm={executeSave}
        onCancel={() => setConfirmOpen(false)}
      />
    </>
  );
}

