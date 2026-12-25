import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertCircle,
  CheckCircle2,
  Cpu,
  IndianRupee,
  RefreshCw,
  Save,
  Sparkles,
} from 'lucide-react';
import { superAdminAiUsageService } from '../../services/superAdminAiUsageService';
import { superAdminFirmsService } from '../../services/superAdminFirmsService';

export function AiUsageAnalyticsPage() {
  const [overview, setOverview] = useState(null);
  const [trends, setTrends] = useState({ daily: [], monthly: [] });
  const [records, setRecords] = useState([]);
  const [firms, setFirms] = useState([]);
  const [configForm, setConfigForm] = useState({
    activeModel: 'gemini-3.1-flash-lite',
    maxConcurrency: 2,
    maxOutputTokens: 1024,
    maxJobDocuments: 500,
    maxEstimatedCostInr: '',
    usdToInrRate: 85,
    rateCards: [],
  });

  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [firmFilter, setFirmFilter] = useState('all');
  const [modelFilter, setModelFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');

  const [loading, setLoading] = useState(true);
  const [savingConfig, setSavingConfig] = useState(false);
  const [error, setError] = useState('');
  const [saveMessage, setSaveMessage] = useState('');

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = {};
      if (fromDate) params.from = fromDate;
      if (toDate) params.to = toDate;
      if (firmFilter !== 'all') params.firmId = firmFilter;
      if (modelFilter !== 'all') params.modelId = modelFilter;
      if (statusFilter !== 'all') params.status = statusFilter;

      const [ovRes, trendsRes, recRes, cfgRes, firmsRes] = await Promise.all([
        superAdminAiUsageService.getOverview(params),
        superAdminAiUsageService.getTrends(params),
        superAdminAiUsageService.getRecords({ ...params, limit: 25 }),
        superAdminAiUsageService.getConfig(),
        superAdminFirmsService.listFirms({ page: 1, limit: 100 }).catch(() => ({ firms: [] })),
      ]);

      setOverview(ovRes);
      setTrends({ daily: trendsRes.daily || [], monthly: trendsRes.monthly || [] });
      setRecords(recRes.items || []);
      setFirms(firmsRes.firms || firmsRes.items || []);
      setConfigForm({
        activeModel: cfgRes.activeModel || 'gemini-3.1-flash-lite',
        maxConcurrency: cfgRes.maxConcurrency ?? 2,
        maxOutputTokens: cfgRes.maxOutputTokens ?? 1024,
        maxJobDocuments: cfgRes.maxJobDocuments ?? 500,
        maxEstimatedCostInr:
          cfgRes.maxEstimatedCostInr !== null && cfgRes.maxEstimatedCostInr !== undefined
            ? String(cfgRes.maxEstimatedCostInr)
            : '',
        usdToInrRate: cfgRes.usdToInrRate ?? 85,
        rateCards: cfgRes.rateCards || [],
      });
    } catch (err) {
      setError(err.message || 'Failed to load platform Gemini AI usage.');
    } finally {
      setLoading(false);
    }
  }, [fromDate, toDate, firmFilter, modelFilter, statusFilter]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleSaveConfig = async (e) => {
    e.preventDefault();
    setSavingConfig(true);
    setSaveMessage('');
    setError('');
    try {
      await superAdminAiUsageService.updateConfig({
        activeModel: configForm.activeModel,
        maxConcurrency: Number(configForm.maxConcurrency),
        maxOutputTokens: Number(configForm.maxOutputTokens),
        maxJobDocuments: Number(configForm.maxJobDocuments),
        maxEstimatedCostInr:
          configForm.maxEstimatedCostInr === '' ? null : Number(configForm.maxEstimatedCostInr),
        usdToInrRate: Number(configForm.usdToInrRate),
        rateCards: configForm.rateCards,
      });
      setSaveMessage('Global Gemini AI configuration and rate card saved.');
      await loadAll();
    } catch (err) {
      setError(err.message || 'Failed to update AI configuration.');
    } finally {
      setSavingConfig(false);
    }
  };

  const summary = overview?.summary || {
    totalRequests: 0,
    successfulRequests: 0,
    failedRequests: 0,
    inputTokens: 0,
    outputTokens: 0,
    totalTokens: 0,
    estimatedCostUsd: 0,
    estimatedCostInr: 0,
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            Gemini AI Usage &amp; Global Cost Controls
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Platform-wide token consumption, firm-wise Estimated Gemini API Cost, model rate cards, and global limits.
          </p>
        </div>
        <button
          type="button"
          onClick={loadAll}
          disabled={loading}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {saveMessage && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{saveMessage}</span>
        </div>
      )}

      {/* Filters */}
      <div className="grid gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs sm:grid-cols-6">
        <div>
          <label className="mb-1 block text-[11px] font-semibold text-slate-500">From Date</label>
          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
          />
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-semibold text-slate-500">To Date</label>
          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
          />
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-semibold text-slate-500">Firm</label>
          <select
            value={firmFilter}
            onChange={(e) => setFirmFilter(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
          >
            <option value="all">All Firms</option>
            {firms.map((f) => (
              <option key={f.id || f._id} value={f.id || f._id}>
                {f.firmName} ({f.firmCode})
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-semibold text-slate-500">Model</label>
          <select
            value={modelFilter}
            onChange={(e) => setModelFilter(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
          >
            <option value="all">All Models</option>
            {configForm.rateCards.map((rc) => (
              <option key={rc.modelId} value={rc.modelId}>
                {rc.modelId}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-semibold text-slate-500">Status</label>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
          >
            <option value="all">All Statuses</option>
            <option value="SUCCESS">SUCCESS</option>
            <option value="FAILED">FAILED</option>
          </select>
        </div>
        <div className="flex items-end">
          <button
            type="button"
            onClick={() => {
              setFromDate('');
              setToDate('');
              setFirmFilter('all');
              setModelFilter('all');
              setStatusFilter('all');
            }}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Clear Filters
          </button>
        </div>
      </div>

      {/* Platform KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Total Gemini Requests</span>
            <Sparkles className="h-4 w-4 text-blue-600" />
          </div>
          <p className="mt-2 font-display text-2xl font-bold text-slate-900">
            {summary.totalRequests}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {summary.successfulRequests} succeeded · {summary.failedRequests} failed
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Input Tokens</span>
            <Cpu className="h-4 w-4 text-indigo-600" />
          </div>
          <p className="mt-2 font-display text-2xl font-bold text-slate-900">
            {summary.inputTokens.toLocaleString('en-IN')}
          </p>
          <p className="mt-1 text-xs text-slate-500">PDF &amp; image multimodal input</p>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Output / Total Tokens</span>
            <Activity className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-2 font-display text-2xl font-bold text-slate-900">
            {summary.outputTokens.toLocaleString('en-IN')}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Total: {summary.totalTokens.toLocaleString('en-IN')}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Estimated Gemini API Cost</span>
            <IndianRupee className="h-4 w-4 text-amber-600" />
          </div>
          <p className="mt-2 font-display text-2xl font-bold text-slate-900">
            ₹{Number(summary.estimatedCostInr || 0).toFixed(2)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Est. ${Number(summary.estimatedCostUsd || 0).toFixed(4)} USD (Rate card)
          </p>
        </div>
      </div>

      {/* Firm-wise & Model-wise Breakdown */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
          <h2 className="font-display text-base font-bold text-slate-900">
            Firm-Wise Usage &amp; Estimated Cost
          </h2>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 text-slate-500">
                <tr>
                  <th className="py-2 font-semibold">Firm</th>
                  <th className="py-2 font-semibold">Requests</th>
                  <th className="py-2 font-semibold">Tokens</th>
                  <th className="py-2 font-semibold">Est. INR</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(overview?.byFirm || []).length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-6 text-center text-slate-500">
                      No firm AI usage recorded yet.
                    </td>
                  </tr>
                ) : (
                  overview.byFirm.map((f) => (
                    <tr key={f.firmId || f.firmCode}>
                      <td className="py-2.5 font-medium text-slate-900">
                        {f.firmName} <span className="text-slate-400">({f.firmCode})</span>
                      </td>
                      <td className="py-2.5 text-slate-600">
                        {f.requests} ({f.failedRequests} failed)
                      </td>
                      <td className="py-2.5 text-slate-600">
                        {f.totalTokens.toLocaleString('en-IN')}
                      </td>
                      <td className="py-2.5 font-semibold text-slate-900">
                        ₹{Number(f.estimatedCostInr || 0).toFixed(4)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
          <h2 className="font-display text-base font-bold text-slate-900">
            Model-Wise &amp; Daily Usage
          </h2>
          <div className="mt-3 space-y-2 text-xs">
            {(overview?.byModel || []).map((m) => (
              <div
                key={m.modelId}
                className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/70 px-3.5 py-2.5"
              >
                <div>
                  <p className="font-semibold text-slate-900">{m.modelId}</p>
                  <p className="text-[11px] text-slate-500">
                    {m.requests} reqs · {m.totalTokens.toLocaleString('en-IN')} tokens
                  </p>
                </div>
                <span className="font-semibold text-slate-900">
                  ₹{Number(m.estimatedCostInr || 0).toFixed(4)}
                </span>
              </div>
            ))}
            {trends.monthly.slice(-4).map((m) => (
              <div
                key={m.month}
                className="flex items-center justify-between rounded-xl border border-blue-100 bg-blue-50/40 px-3.5 py-2"
              >
                <span className="font-mono text-[11px] font-semibold text-blue-900">
                  Month {m.month}
                </span>
                <span className="text-slate-700">
                  {m.requests} reqs · {m.totalTokens.toLocaleString('en-IN')} tokens · ₹
                  {Number(m.estimatedCostInr || 0).toFixed(4)}
                </span>
              </div>
            ))}
            {trends.daily.slice(-5).map((d) => (
              <div
                key={d.date}
                className="flex items-center justify-between rounded-xl border border-slate-100 px-3.5 py-2"
              >
                <span className="font-mono text-[11px] text-slate-600">{d.date}</span>
                <span className="text-slate-600">
                  {d.requests} reqs · ₹{Number(d.estimatedCostInr || 0).toFixed(4)}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Batch-Wise Processing Statistics */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs">
        <div className="border-b border-slate-100 px-5 py-3.5">
          <h2 className="font-display text-base font-bold text-slate-900">
            Batch-Wise AI Processing Statistics
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
              <tr>
                <th className="px-4 py-2.5 font-semibold">Batch ID</th>
                <th className="px-4 py-2.5 font-semibold">Firm</th>
                <th className="px-4 py-2.5 font-semibold">Requests</th>
                <th className="px-4 py-2.5 font-semibold">Succeeded / Failed</th>
                <th className="px-4 py-2.5 font-semibold">Total Tokens</th>
                <th className="px-4 py-2.5 font-semibold">Est. INR</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(overview?.byBatch || []).length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-6 text-center text-slate-500">
                    No batch AI statistics recorded yet.
                  </td>
                </tr>
              ) : (
                overview.byBatch.map((b) => (
                  <tr key={`${b.batchId}-${b.firmId}`}>
                    <td className="px-4 py-2.5 font-mono text-[11px] font-semibold text-slate-900">
                      {b.batchId}
                    </td>
                    <td className="px-4 py-2.5 text-slate-700">
                      {b.firmName} ({b.firmCode})
                    </td>
                    <td className="px-4 py-2.5 text-slate-600">{b.requests}</td>
                    <td className="px-4 py-2.5 text-slate-600">
                      {b.successfulRequests} / {b.failedRequests}
                    </td>
                    <td className="px-4 py-2.5 text-slate-600">
                      {b.totalTokens.toLocaleString('en-IN')}
                    </td>
                    <td className="px-4 py-2.5 font-semibold text-slate-800">
                      ₹{Number(b.estimatedCostInr || 0).toFixed(4)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Global Model, Limits & Rate Card Configuration */}
      <form
        onSubmit={handleSaveConfig}
        className="space-y-4 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900">
              Global Gemini Model, Limits &amp; Pricing Rate Card
            </h2>
            <p className="text-xs text-slate-500">
              Controls platform-wide Gemini processing limits and Estimated Gemini API Cost calculations.
            </p>
          </div>
          <button
            type="submit"
            disabled={savingConfig}
            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" />
            {savingConfig ? 'Saving...' : 'Save Global Config'}
          </button>
        </div>

        <div className="grid gap-4 sm:grid-cols-3 lg:grid-cols-6">
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-600">
              Active Model
            </label>
            <select
              value={configForm.activeModel}
              onChange={(e) =>
                setConfigForm((prev) => ({ ...prev, activeModel: e.target.value }))
              }
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
            >
              {(configForm.rateCards.length > 0
                ? configForm.rateCards
                : [{ modelId: 'gemini-3.5-flash-lite', displayName: 'Gemini 3.5 Flash-Lite' }]
              ).map((rc) => (
                <option key={rc.modelId} value={rc.modelId}>
                  {rc.modelId}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-600">
              Max Concurrency (1–5)
            </label>
            <input
              type="number"
              min={1}
              max={5}
              value={configForm.maxConcurrency}
              onChange={(e) =>
                setConfigForm((prev) => ({ ...prev, maxConcurrency: e.target.value }))
              }
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-600">
              Max Output Tokens
            </label>
            <input
              type="number"
              min={128}
              max={8192}
              value={configForm.maxOutputTokens}
              onChange={(e) =>
                setConfigForm((prev) => ({ ...prev, maxOutputTokens: e.target.value }))
              }
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-600">
              Max Docs / Job
            </label>
            <input
              type="number"
              min={1}
              max={500}
              value={configForm.maxJobDocuments}
              onChange={(e) =>
                setConfigForm((prev) => ({ ...prev, maxJobDocuments: e.target.value }))
              }
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-600">
              USD → INR Rate
            </label>
            <input
              type="number"
              step="0.1"
              min={1}
              value={configForm.usdToInrRate}
              onChange={(e) =>
                setConfigForm((prev) => ({ ...prev, usdToInrRate: e.target.value }))
              }
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-600">
              Cost Limit (INR)
            </label>
            <input
              type="number"
              min={0}
              placeholder="Optional"
              value={configForm.maxEstimatedCostInr}
              onChange={(e) =>
                setConfigForm((prev) => ({ ...prev, maxEstimatedCostInr: e.target.value }))
              }
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
            />
          </div>
        </div>

        {/* Editable Rate Card Table */}
        {configForm.rateCards.length > 0 && (
          <div className="overflow-x-auto pt-2">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 text-slate-500">
                <tr>
                  <th className="py-2 pr-3 font-semibold">Model</th>
                  <th className="py-2 pr-3 font-semibold">Input ($/1M)</th>
                  <th className="py-2 pr-3 font-semibold">Output ($/1M)</th>
                  <th className="py-2 pr-3 font-semibold">Cached ($/1M)</th>
                  <th className="py-2 pr-3 font-semibold">Version</th>
                  <th className="py-2 font-semibold">Effective Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {configForm.rateCards.map((rc, idx) => (
                  <tr key={rc.modelId}>
                    <td className="py-2 pr-3 font-semibold text-slate-800">{rc.modelId}</td>
                    <td className="py-2 pr-3">
                      <input
                        type="number"
                        step="0.01"
                        min={0}
                        value={rc.inputRateUsdPerMillion}
                        onChange={(e) => {
                          const val = Number(e.target.value);
                          setConfigForm((prev) => ({
                            ...prev,
                            rateCards: prev.rateCards.map((item, i) =>
                              i === idx ? { ...item, inputRateUsdPerMillion: val } : item
                            ),
                          }));
                        }}
                        className="w-24 rounded-lg border border-slate-200 px-2 py-1 text-xs"
                      />
                    </td>
                    <td className="py-2 pr-3">
                      <input
                        type="number"
                        step="0.01"
                        min={0}
                        value={rc.outputRateUsdPerMillion}
                        onChange={(e) => {
                          const val = Number(e.target.value);
                          setConfigForm((prev) => ({
                            ...prev,
                            rateCards: prev.rateCards.map((item, i) =>
                              i === idx ? { ...item, outputRateUsdPerMillion: val } : item
                            ),
                          }));
                        }}
                        className="w-24 rounded-lg border border-slate-200 px-2 py-1 text-xs"
                      />
                    </td>
                    <td className="py-2 pr-3">
                      <input
                        type="number"
                        step="0.01"
                        min={0}
                        value={rc.cachedInputRateUsdPerMillion || 0}
                        onChange={(e) => {
                          const val = Number(e.target.value);
                          setConfigForm((prev) => ({
                            ...prev,
                            rateCards: prev.rateCards.map((item, i) =>
                              i === idx ? { ...item, cachedInputRateUsdPerMillion: val } : item
                            ),
                          }));
                        }}
                        className="w-24 rounded-lg border border-slate-200 px-2 py-1 text-xs"
                      />
                    </td>
                    <td className="py-2 pr-3">
                      <input
                        type="text"
                        value={rc.pricingVersion}
                        onChange={(e) => {
                          const val = e.target.value;
                          setConfigForm((prev) => ({
                            ...prev,
                            rateCards: prev.rateCards.map((item, i) =>
                              i === idx ? { ...item, pricingVersion: val } : item
                            ),
                          }));
                        }}
                        className="w-24 rounded-lg border border-slate-200 px-2 py-1 text-xs"
                      />
                    </td>
                    <td className="py-2">
                      <input
                        type="text"
                        value={rc.effectiveDate}
                        onChange={(e) => {
                          const val = e.target.value;
                          setConfigForm((prev) => ({
                            ...prev,
                            rateCards: prev.rateCards.map((item, i) =>
                              i === idx ? { ...item, effectiveDate: val } : item
                            ),
                          }));
                        }}
                        className="w-28 rounded-lg border border-slate-200 px-2 py-1 text-xs"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </form>

      {/* Usage & Failed Requests History */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs">
        <div className="border-b border-slate-100 px-5 py-3.5">
          <h2 className="font-display text-base font-bold text-slate-900">
            Recent Platform Gemini Requests &amp; Failures
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
              <tr>
                <th className="px-4 py-2.5 font-semibold">Firm</th>
                <th className="px-4 py-2.5 font-semibold">Document</th>
                <th className="px-4 py-2.5 font-semibold">Model</th>
                <th className="px-4 py-2.5 font-semibold">Tokens (In / Out)</th>
                <th className="px-4 py-2.5 font-semibold">Est. INR</th>
                <th className="px-4 py-2.5 font-semibold">Status</th>
                <th className="px-4 py-2.5 font-semibold">Error</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {records.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                    No Gemini API requests recorded yet.
                  </td>
                </tr>
              ) : (
                records.map((r) => (
                  <tr key={r.id}>
                    <td className="px-4 py-2.5 font-medium text-slate-900">
                      {r.firmName || r.firmCode || '—'}
                    </td>
                    <td className="px-4 py-2.5 text-slate-700">
                      {r.fileName || r.documentCode || '—'}
                    </td>
                    <td className="px-4 py-2.5 text-slate-600">{r.modelId}</td>
                    <td className="px-4 py-2.5 text-slate-600">
                      {r.usageAvailable ? `${r.inputTokens} / ${r.outputTokens}` : 'Unavailable'}
                    </td>
                    <td className="px-4 py-2.5 font-semibold text-slate-800">
                      {r.estimatedCostInr !== null
                        ? `₹${Number(r.estimatedCostInr).toFixed(4)}`
                        : '—'}
                    </td>
                    <td className="px-4 py-2.5">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                          r.status === 'SUCCESS'
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-rose-50 text-rose-700'
                        }`}
                      >
                        {r.status}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-rose-600">{r.errorCategory || '—'}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
