import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Loader2,
  RefreshCw,
  RotateCcw,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { aiProcessingService } from '../services/aiProcessingService';
import { clientService } from '../services/clientService';
import { DOCUMENT_CATEGORIES, getCategoryMeta } from '../services/documentService';
import { useTaxora } from '../context/TaxoraContext';
import { PageHeader } from '../components/ui/PageHeader';
import { Badge } from '../components/ui/Badge';
import { SearchableClientSelect } from '../components/clients/SearchableClientSelect';
import { FinancialYearSelect } from '../components/documents/FinancialYearSelect';
import { AssessmentYearSelect } from '../components/documents/AssessmentYearSelect';

function formatConfidence(val) {
  if (val === null || val === undefined || !Number.isFinite(Number(val))) return '—';
  return `${Math.round(Number(val) * 100)}%`;
}

function StatusPill({ status }) {
  if (status === 'APPROVED') return <Badge variant="emerald" dot>Approved</Badge>;
  if (status === 'COMPLETED') return <Badge variant="blue" dot>Ready for Review</Badge>;
  if (status === 'PROCESSING') return <Badge variant="indigo" dot>Processing</Badge>;
  if (status === 'FAILED') return <Badge variant="rose" dot>Failed</Badge>;
  if (status === 'REJECTED') return <Badge variant="slate" dot>Rejected</Badge>;
  return <Badge variant="amber" dot>Pending</Badge>;
}

export function AiBatchReviewPage() {
  const { batchId } = useParams();
  const { showToast } = useTaxora();

  const [job, setJob] = useState(null);
  const [clients, setClients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyDocId, setBusyDocId] = useState('');
  const [approving, setApproving] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const [summaryRes, clientsRes] = await Promise.all([
        aiProcessingService.getBatchSummary(batchId),
        clientService.getClients({ page: 1, limit: 500, status: 'ACTIVE' }),
      ]);
      setJob(summaryRes.latestJob || null);
      setClients(clientsRes.items || []);
      setError('');
    } catch (err) {
      setError(err.message || 'Failed to load AI processing results.');
    } finally {
      setLoading(false);
    }
  }, [batchId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Poll job status while PENDING or RUNNING
  useEffect(() => {
    if (!job || (job.status !== 'PENDING' && job.status !== 'RUNNING')) return undefined;
    const timer = setInterval(async () => {
      try {
        const res = await aiProcessingService.getJobStatus(job.jobId);
        if (res.job) setJob(res.job);
      } catch {
        // Ignore transient poll errors
      }
    }, 2500);
    return () => clearInterval(timer);
  }, [job]);

  const clientMap = useMemo(() => {
    const map = new Map();
    for (const c of clients) map.set(c.id, c);
    return map;
  }, [clients]);

  const handleCancelJob = async () => {
    if (!job) return;
    try {
      const res = await aiProcessingService.cancelJob(job.jobId);
      setJob(res.job);
      showToast('AI processing job cancelled.', 'info');
    } catch (err) {
      showToast(err.message || 'Failed to cancel job.', 'error');
    }
  };

  const handleRetry = async (documentId) => {
    setBusyDocId(documentId);
    try {
      const res = await aiProcessingService.retryDocument(documentId);
      setJob(res.job);
      showToast('Document retried.', 'success');
    } catch (err) {
      showToast(err.message || 'Retry failed.', 'error');
    } finally {
      setBusyDocId('');
    }
  };

  const handleReprocess = async (documentId) => {
    setBusyDocId(documentId);
    try {
      const res = await aiProcessingService.reprocessDocument(documentId);
      setJob(res.job);
      showToast('Document reprocessed.', 'success');
    } catch (err) {
      showToast(err.message || 'Reprocess failed.', 'error');
    } finally {
      setBusyDocId('');
    }
  };

  const handleReviewChange = async (documentId, payload) => {
    setBusyDocId(documentId);
    try {
      const res = await aiProcessingService.reviewDocument(documentId, payload);
      setJob(res.job);
    } catch (err) {
      showToast(err.message || 'Failed to save review decision.', 'error');
    } finally {
      setBusyDocId('');
    }
  };

  const handleApproveAllReviewed = async () => {
    setApproving(true);
    try {
      const res = await aiProcessingService.approveBatchResults(batchId);
      setJob(res.job);
      showToast(`Approved ${res.approvedCount} document(s). Metadata updated.`, 'success');
    } catch (err) {
      showToast(err.message || 'Failed to approve results.', 'error');
    } finally {
      setApproving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20 text-sm text-slate-500">
        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
        Loading AI processing results...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={`AI Processing Review · ${batchId}`}
        subtitle="Review Gemini suggestions, verify client matches, and explicitly approve metadata updates. Documents are never auto-published."
        actions={
          <Link
            to="/documents"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <ArrowLeft className="h-4 w-4" />
            Documents
          </Link>
        }
      />

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {!job ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">
          No AI processing job has been started for batch <strong>{batchId}</strong> yet.
        </div>
      ) : (
        <>
          {/* Job Progress Summary */}
          <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-blue-600" />
                  <h2 className="font-display text-base font-bold text-slate-900">
                    Job {job.jobId} · {job.modelId}
                  </h2>
                  <Badge
                    variant={
                      job.status === 'COMPLETED'
                        ? 'emerald'
                        : job.status === 'RUNNING' || job.status === 'PENDING'
                          ? 'blue'
                          : 'amber'
                    }
                  >
                    {job.status}
                  </Badge>
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  Completed: {job.completedCount}/{job.totalDocuments} · Approved: {job.approvedCount} · Failed: {job.failedCount} · Pending: {job.pendingCount}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {(job.status === 'PENDING' || job.status === 'RUNNING') && (
                  <button
                    type="button"
                    onClick={handleCancelJob}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                  >
                    <XCircle className="h-4 w-4" />
                    Cancel Job
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleApproveAllReviewed}
                  disabled={approving || job.completedCount === 0}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-emerald-700 disabled:opacity-50"
                >
                  {approving ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <CheckCircle2 className="h-4 w-4" />
                  )}
                  Approve Reviewed Results
                </button>
              </div>
            </div>
          </div>

          {/* Document Results */}
          <div className="space-y-4">
            {job.items.map((item) => {
              const manualClient = item.manualAssignment?.clientId
                ? clientMap.get(item.manualAssignment.clientId)
                : null;
              const isBusy = busyDocId === item.documentId;
              const isApproved = item.status === 'APPROVED';

              return (
                <div
                  key={item.documentId}
                  className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs space-y-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-display text-sm font-bold text-slate-900">
                          {item.fileName || item.documentCode}
                        </span>
                        <StatusPill status={item.status} />
                      </div>
                      <p className="mt-1 text-xs text-slate-500">
                        Manual Assignment:{' '}
                        <strong>
                          {manualClient ? `${manualClient.fullName} (${manualClient.clientId})` : 'None'}
                        </strong>{' '}
                        · {getCategoryMeta(item.manualAssignment?.category).label} · FY{' '}
                        {item.manualAssignment?.financialYear || '—'}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {item.status === 'FAILED' && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleRetry(item.documentId)}
                          className="inline-flex items-center gap-1 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
                          Retry
                        </button>
                      )}
                      {(item.status === 'COMPLETED' || item.status === 'APPROVED') && !isApproved && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleReprocess(item.documentId)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          Reprocess
                        </button>
                      )}
                    </div>
                  </div>

                  {item.status === 'FAILED' && (
                    <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
                      <strong>{item.errorCategory || 'ERROR'}:</strong> {item.errorMessage}
                    </div>
                  )}

                  {(item.status === 'COMPLETED' || item.status === 'APPROVED') && (
                    <div className="grid gap-4 lg:grid-cols-2">
                      {/* AI Suggestions */}
                      <div className="rounded-xl border border-blue-100 bg-blue-50/40 p-3.5 text-xs space-y-1.5">
                        <p className="font-bold text-blue-900">Gemini AI Suggestion</p>
                        <p>
                          <span className="text-slate-500">Category:</span>{' '}
                          <strong>{getCategoryMeta(item.extracted?.category).label}</strong> (
                          {formatConfidence(item.extracted?.classificationConfidence)} confidence)
                        </p>
                        <p>
                          <span className="text-slate-500">Extracted Name:</span>{' '}
                          <strong>{item.extracted?.extractedClientName || 'Not detected'}</strong>
                        </p>
                        <p>
                          <span className="text-slate-500">Matched Client:</span>{' '}
                          <strong>
                            {item.clientMatch?.suggestedClientName
                              ? `${item.clientMatch.suggestedClientName} (${item.clientMatch.suggestedClientCode})`
                              : item.clientMatch?.matchStatus || 'UNMATCHED'}
                          </strong>{' '}
                          ({formatConfidence(item.clientMatch?.confidence)})
                        </p>
                        <p>
                          <span className="text-slate-500">FY / AY:</span>{' '}
                          {item.extracted?.financialYear || '—'} /{' '}
                          {item.extracted?.assessmentYear || '—'}
                        </p>
                        {item.extracted?.explanation && (
                          <p className="pt-1 text-[11px] text-slate-600">
                            {item.extracted.explanation}
                          </p>
                        )}
                      </div>

                      {/* CA Admin Review Controls */}
                      <div className="space-y-3 rounded-xl border border-slate-200/80 bg-slate-50/60 p-3.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-bold text-slate-800">
                            Final Review Selection ({item.review?.decision})
                          </span>
                          {!isApproved && (
                            <div className="flex gap-1.5">
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() =>
                                  handleReviewChange(item.documentId, {
                                    decision: 'ACCEPTED_AI',
                                    finalClientId:
                                      item.clientMatch?.suggestedClientId ||
                                      item.manualAssignment?.clientId ||
                                      null,
                                    finalCategory:
                                      item.extracted?.category ||
                                      item.manualAssignment?.category,
                                    finalFinancialYear:
                                      item.extracted?.financialYear ||
                                      item.manualAssignment?.financialYear ||
                                      '',
                                    finalAssessmentYear:
                                      item.extracted?.assessmentYear ||
                                      item.manualAssignment?.assessmentYear ||
                                      '',
                                  })
                                }
                                className="rounded-lg bg-blue-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-blue-700"
                              >
                                Accept AI
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() =>
                                  handleReviewChange(item.documentId, {
                                    decision: 'KEEP_MANUAL',
                                    finalClientId: item.manualAssignment?.clientId || null,
                                    finalCategory: item.manualAssignment?.category || null,
                                    finalFinancialYear:
                                      item.manualAssignment?.financialYear || '',
                                    finalAssessmentYear:
                                      item.manualAssignment?.assessmentYear || '',
                                  })
                                }
                                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                              >
                                Keep Manual
                              </button>
                            </div>
                          )}
                        </div>

                        <div className="grid gap-2.5 sm:grid-cols-2">
                          <SearchableClientSelect
                            clients={clients}
                            value={item.review?.finalClientId || ''}
                            onChange={(val) =>
                              handleReviewChange(item.documentId, {
                                decision: 'CUSTOM',
                                finalClientId: val || null,
                              })
                            }
                            disabled={isApproved || isBusy}
                            placeholder="Leave unmatched or select client..."
                          />
                          <select
                            value={item.review?.finalCategory || ''}
                            disabled={isApproved || isBusy}
                            onChange={(e) =>
                              handleReviewChange(item.documentId, {
                                decision: 'CUSTOM',
                                finalCategory: e.target.value,
                              })
                            }
                            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900"
                          >
                            {DOCUMENT_CATEGORIES.map((c) => (
                              <option key={c.value} value={c.value}>
                                {c.label}
                              </option>
                            ))}
                          </select>
                          <FinancialYearSelect
                            value={item.review?.finalFinancialYear || ''}
                            disabled={isApproved || isBusy}
                            onChange={(val) =>
                              handleReviewChange(item.documentId, {
                                decision: 'CUSTOM',
                                finalFinancialYear: val,
                              })
                            }
                          />
                          <AssessmentYearSelect
                            value={item.review?.finalAssessmentYear || ''}
                            disabled={isApproved || isBusy}
                            onChange={(val) =>
                              handleReviewChange(item.documentId, {
                                decision: 'CUSTOM',
                                finalAssessmentYear: val,
                              })
                            }
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  {(item.status === 'PENDING' || item.status === 'PROCESSING') && (
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      <Clock className="h-3.5 w-3.5" />
                      <span>Waiting in controlled Gemini processing queue...</span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
