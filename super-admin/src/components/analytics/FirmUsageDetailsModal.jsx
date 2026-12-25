import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertCircle,
  FileText,
  FolderCheck,
  HardDrive,
  Inbox,
  Users,
  X,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Button } from '../common/Button';
import { LoadingState } from '../common/LoadingState';
import { StatusBadge } from '../common/StatusBadge';
import { superAdminAnalyticsService } from '../../services/superAdminAnalyticsService';
import { formatBytes, formatDate } from '../../utils/formatters';

export function FirmUsageDetailsModal({ firmId, dateFilter, onClose }) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [data, setData] = useState(null);

  const loadDetails = useCallback(async () => {
    if (!firmId) return;
    setLoading(true);
    setError('');
    try {
      const res = await superAdminAnalyticsService.getFirmUsageDetails(firmId, dateFilter);
      setData(res);
    } catch (err) {
      setError(err.message || 'Unable to load firm usage details.');
    } finally {
      setLoading(false);
    }
  }, [firmId, dateFilter]);

  useEffect(() => {
    if (firmId) {
      loadDetails();
    } else {
      setData(null);
      setError('');
    }
  }, [firmId, loadDetails]);

  if (!firmId) return null;

  const firm = data?.firm;
  const summary = data?.usageSummary;
  const trendData = (data?.monthlyTrend || []).map((row) => ({
    ...row,
    storageMB: Number(((row.storageBytes || 0) / (1024 * 1024)).toFixed(2)),
  }));
  const hasTrend = trendData.some((d) => d.documentCount > 0 || d.storageBytes > 0);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="firm-usage-modal-title"
    >
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col rounded-2xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 px-6 py-4">
          <div>
            <h2
              id="firm-usage-modal-title"
              className="font-display text-base font-bold text-slate-900"
            >
              {firm ? firm.firmName : 'Firm Usage Details'}
            </h2>
            {firm && (
              <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                <span className="font-mono font-semibold text-slate-700">{firm.firmCode}</span>
                <span>·</span>
                <span>{firm.email}</span>
                <StatusBadge status={firm.status} />
                <span>·</span>
                <span>Joined {formatDate(firm.createdAt)}</span>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Close firm usage details"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
          {loading ? (
            <LoadingState message="Loading read-only firm usage details..." rows={4} />
          ) : error ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-rose-200 bg-rose-50/70 p-6 text-center">
              <AlertCircle className="h-7 w-7 text-rose-500" />
              <p className="mt-2 text-sm font-semibold text-slate-900">
                Unable to load firm usage details
              </p>
              <p className="mt-1 text-xs text-slate-600">{error}</p>
              <Button variant="secondary" size="sm" className="mt-4" onClick={loadDetails}>
                Retry
              </Button>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                <div className="rounded-xl border border-slate-200/80 bg-slate-50/50 p-3">
                  <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
                    <Users className="h-3.5 w-3.5 text-blue-600" />
                    <span>Clients</span>
                  </div>
                  <p className="mt-1 text-base font-bold text-slate-900">
                    {summary?.clientCount ?? 0}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200/80 bg-slate-50/50 p-3">
                  <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
                    <FileText className="h-3.5 w-3.5 text-blue-600" />
                    <span>Documents</span>
                  </div>
                  <p className="mt-1 text-base font-bold text-slate-900">
                    {summary?.documentCount ?? 0}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200/80 bg-slate-50/50 p-3">
                  <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
                    <HardDrive className="h-3.5 w-3.5 text-blue-600" />
                    <span>Storage (DB)</span>
                  </div>
                  <p className="mt-1 text-base font-bold text-slate-900">
                    {formatBytes(summary?.storageBytes ?? 0)}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200/80 bg-slate-50/50 p-3">
                  <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
                    <Inbox className="h-3.5 w-3.5 text-blue-600" />
                    <span>Requests</span>
                  </div>
                  <p className="mt-1 text-base font-bold text-slate-900">
                    {summary?.requestCount ?? 0}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200/80 bg-slate-50/50 p-3">
                  <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
                    <FolderCheck className="h-3.5 w-3.5 text-blue-600" />
                    <span>Submissions</span>
                  </div>
                  <p className="mt-1 text-base font-bold text-slate-900">
                    {summary?.submissionCount ?? 0}
                  </p>
                </div>
              </div>

              {/* Monthly Trend */}
              <div className="rounded-2xl border border-slate-200/80 p-4">
                <div className="mb-3 flex items-center justify-between">
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                      6-Month Document Upload Trend
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      Recorded uploaded document counts (DB metadata only)
                    </p>
                  </div>
                </div>
                {hasTrend ? (
                  <div className="h-48 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={trendData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                        <XAxis
                          dataKey="month"
                          tick={{ fontSize: 11, fill: '#64748b' }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <YAxis
                          allowDecimals={false}
                          tick={{ fontSize: 11, fill: '#64748b' }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <Tooltip />
                        <Bar
                          dataKey="documentCount"
                          name="Uploaded Docs"
                          fill="#2563eb"
                          radius={[6, 6, 0, 0]}
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                ) : (
                  <p className="rounded-xl border border-dashed border-slate-200 p-4 text-center text-xs text-slate-500">
                    No document uploads recorded in the last 6 months.
                  </p>
                )}
              </div>

              {/* Recent Firm Activity (Sanitized) */}
              <div className="rounded-2xl border border-slate-200/80 p-4">
                <div className="mb-3 flex items-center gap-2">
                  <Activity className="h-4 w-4 text-blue-600" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                    Recent Firm Activity (Read-Only)
                  </h3>
                </div>
                {data?.recentActivity?.length > 0 ? (
                  <ul className="divide-y divide-slate-100">
                    {data.recentActivity.map((log) => (
                      <li
                        key={log.id}
                        className="flex flex-wrap items-center justify-between gap-2 py-2 text-xs"
                      >
                        <div>
                          <span className="font-medium text-slate-800">{log.action}</span>
                          <span className="ml-2 rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                            {log.actorRole}
                          </span>
                        </div>
                        <span className="text-slate-500">{formatDate(log.createdAt)}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-slate-500">
                    No firm activity recorded in the selected period.
                  </p>
                )}
              </div>
            </>
          )}
        </div>

        <div className="flex items-center justify-end border-t border-slate-100 px-6 py-3.5">
          <Button variant="secondary" size="sm" onClick={onClose}>
            Close
          </Button>
        </div>
      </div>
    </div>
  );
}
