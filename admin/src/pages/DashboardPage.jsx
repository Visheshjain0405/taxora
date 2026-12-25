import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Users,
  UserCheck,
  FileText,
  FolderPlus,
  BarChart3,
  PieChart,
} from 'lucide-react';
import { useTaxora } from '../context/TaxoraContext';
import { clientService } from '../services/clientService';
import {
  DOCUMENT_CATEGORIES,
  documentService,
  getCategoryMeta,
} from '../services/documentService';
import { documentRequestService } from '../services/documentRequestService';
import { PageHeader } from '../components/ui/PageHeader';
import { StatCard } from '../components/ui/StatCard';
import { Badge } from '../components/ui/Badge';
import { StatusBadge } from '../components/ui/StatusBadge';
import { EmptyState } from '../components/ui/EmptyState';
import { formatDate, getInitials } from '../utils/formatters';

export function DashboardPage() {
  const { monthlyAnalytics } = useTaxora();
  const [hoveredMonth, setHoveredMonth] = useState(null);
  const [loading, setLoading] = useState(true);

  const [clientSummary, setClientSummary] = useState({
    totalClients: 0,
    activeClients: 0,
    inactiveClients: 0,
  });
  const [recentClients, setRecentClients] = useState([]);

  const [docSummary, setDocSummary] = useState({
    totalDocuments: 0,
    createdThisMonth: 0,
    uploadedThisMonth: 0,
    categoryDistribution: {},
  });
  const [recentDocs, setRecentDocs] = useState([]);
  const [requestSummary, setRequestSummary] = useState({
    pending: 0,
    submitted: 0,
    overdue: 0,
  });

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([
      clientService.getClients({ page: 1, limit: 5 }),
      documentService.getDocuments({ page: 1, limit: 5 }),
      documentRequestService.listAdminRequests({ page: 1, limit: 5 }).catch(() => null),
    ])
      .then(([clientRes, docRes, reqRes]) => {
        if (!active) return;
        setRecentClients(clientRes.clients || []);
        if (clientRes.summary) setClientSummary(clientRes.summary);

        setRecentDocs(docRes.documents || []);
        if (docRes.summary) setDocSummary(docRes.summary);
        if (reqRes?.summary) setRequestSummary(reqRes.summary);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const categoryDistribution = useMemo(() => {
    const total = docSummary.totalDocuments || 1;
    return DOCUMENT_CATEGORIES.map((cat) => {
      const count = docSummary.categoryDistribution?.[cat.value] || 0;
      return {
        ...cat,
        count,
        percentage: docSummary.totalDocuments > 0 ? Math.round((count / total) * 100) : 0,
      };
    }).sort((a, b) => b.count - a.count);
  }, [docSummary]);

  const maxUploads = Math.max(...monthlyAnalytics.map((m) => m.uploads), 10);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-12 w-64 animate-pulse rounded-xl bg-slate-200/70" />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-32 animate-pulse rounded-2xl border border-slate-200 bg-white p-6"
            />
          ))}
        </div>
      </div>
    );
  }

  const barColors = {
    blue: 'bg-blue-600',
    indigo: 'bg-indigo-600',
    emerald: 'bg-emerald-600',
    amber: 'bg-amber-500',
    purple: 'bg-purple-600',
    cyan: 'bg-cyan-600',
    slate: 'bg-slate-600',
    rose: 'bg-rose-600',
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Practice Overview"
        subtitle="Your Financial Documents. One Secure Place."
      />

      {/* KPI Stat Cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total Clients"
          value={clientSummary.totalClients}
          subtext={`${clientSummary.inactiveClients} inactive`}
          icon={Users}
          iconClassName="bg-blue-50 text-blue-600"
          to="/clients"
        />
        <StatCard
          label="Active Clients"
          value={clientSummary.activeClients}
          subtext={`${
            clientSummary.totalClients > 0
              ? Math.round((clientSummary.activeClients / clientSummary.totalClients) * 100)
              : 0
          }% of portfolio`}
          icon={UserCheck}
          iconClassName="bg-emerald-50 text-emerald-600"
          to="/clients"
        />
        <StatCard
          label="Total Documents"
          value={docSummary.totalDocuments}
          subtext={`Across ${DOCUMENT_CATEGORIES.length} categories`}
          icon={FileText}
          iconClassName="bg-indigo-50 text-indigo-600"
          to="/documents"
        />
        <StatCard
          label="Uploaded This Month"
          value={docSummary.uploadedThisMonth ?? docSummary.createdThisMonth}
          subtext="Files stored in Google Cloud Storage"
          icon={FolderPlus}
          iconClassName="bg-amber-50 text-amber-600"
          to="/documents"
        />
      </div>

      {/* Document Requests Summary Strip */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200/90 bg-white px-5 py-4 shadow-xs">
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <span className="font-display font-bold text-slate-900">Document Requests:</span>
          <Badge variant="blue">{requestSummary.submitted} Awaiting Review</Badge>
          <Badge variant="amber">{requestSummary.pending} Pending Client</Badge>
          <Badge variant="rose">{requestSummary.overdue} Overdue</Badge>
        </div>
        <Link
          to="/admin/document-requests"
          className="text-xs font-semibold text-blue-600 hover:text-blue-700"
        >
          Manage Requests →
        </Link>
      </div>

      {/* Document Upload Analytics + Document Category Distribution */}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-xs lg:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <BarChart3 className="h-4 w-4 text-blue-600" />
                <h3 className="font-display text-base font-bold text-slate-900">
                  Document Upload Analytics
                </h3>
              </div>
              <p className="mt-0.5 text-xs text-slate-500">
                Historical practice volume trend (file storage analytics in Phase 5)
              </p>
            </div>
            <Badge variant="blue">6-Month Trend</Badge>
          </div>

          <div className="mt-6 flex h-60 items-end justify-between gap-3 border-b border-slate-100 px-2 pt-8 pb-2 sm:gap-5">
            {monthlyAnalytics.map((item) => {
              const heightPct = Math.max(12, Math.round((item.uploads / maxUploads) * 100));
              const isHovered = hoveredMonth === item.month;
              return (
                <div
                  key={item.month}
                  className="relative flex flex-1 flex-col items-center gap-2"
                  onMouseEnter={() => setHoveredMonth(item.month)}
                  onMouseLeave={() => setHoveredMonth(null)}
                >
                  {isHovered && (
                    <div className="absolute -top-11 z-10 whitespace-nowrap rounded-lg bg-slate-900 px-2.5 py-1 text-[11px] font-medium text-white shadow-md">
                      {item.uploads} docs · {item.sizeMb} MB
                    </div>
                  )}
                  <span className="text-xs font-semibold text-slate-700">{item.uploads}</span>
                  <div className="flex h-40 w-full max-w-[44px] items-end rounded-t-xl bg-slate-100/80 p-1">
                    <div
                      style={{ height: `${heightPct}%` }}
                      className={`w-full rounded-lg transition-all duration-300 ${
                        isHovered
                          ? 'bg-blue-700 shadow-sm'
                          : 'bg-gradient-to-t from-blue-600 to-blue-400'
                      }`}
                    />
                  </div>
                  <span className="text-xs font-medium text-slate-500">{item.month}</span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-xs">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <PieChart className="h-4 w-4 text-blue-600" />
              <h3 className="font-display text-base font-bold text-slate-900">
                Document Category Distribution
              </h3>
            </div>
            <span className="text-xs font-medium text-slate-500">
              {docSummary.totalDocuments} total
            </span>
          </div>

          <div className="mt-5 space-y-3.5">
            {categoryDistribution.slice(0, 6).map((cat) => (
              <div key={cat.value} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="truncate font-medium text-slate-700">{cat.label}</span>
                  <span className="shrink-0 font-semibold text-slate-900">
                    {cat.count}{' '}
                    <span className="font-normal text-slate-400">({cat.percentage}%)</span>
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${
                      barColors[cat.color] || 'bg-blue-600'
                    }`}
                    style={{ width: `${Math.max(cat.percentage, cat.count > 0 ? 6 : 0)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Recent Document Records & Recently Added Clients */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200/90 bg-white shadow-xs">
          <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
            <div>
              <h3 className="font-display text-base font-bold text-slate-900">Recent Documents</h3>
              <p className="text-xs text-slate-500">Latest document metadata records</p>
            </div>
            <Link
              to="/documents"
              className="text-xs font-semibold text-blue-600 hover:text-blue-700"
            >
              View all
            </Link>
          </div>

          {recentDocs.length === 0 ? (
            <EmptyState
              icon={FileText}
              title="No document records yet"
              description="Created document metadata records will appear here."
            />
          ) : (
            <div className="divide-y divide-slate-100">
              {recentDocs.map((doc) => {
                const catMeta = getCategoryMeta(doc.category);
                return (
                  <Link
                    key={doc.id}
                    to={`/documents/${doc.id}`}
                    className="flex items-center justify-between gap-3 px-6 py-3.5 transition hover:bg-slate-50/70"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-900">{doc.title}</p>
                      <p className="truncate text-xs text-slate-500">
                        {doc.documentId} · {doc.client?.fullName || 'Client'}
                        {doc.financialYear ? ` · FY ${doc.financialYear}` : ''}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <Badge variant={catMeta.color}>{catMeta.label}</Badge>
                      <p className="mt-1 text-[11px] text-slate-400">
                        {formatDate(doc.createdAt)}
                      </p>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-slate-200/90 bg-white shadow-xs">
          <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
            <div>
              <h3 className="font-display text-base font-bold text-slate-900">
                Recently Added Clients
              </h3>
              <p className="text-xs text-slate-500">New onboardings across your practice</p>
            </div>
            <Link
              to="/clients"
              className="text-xs font-semibold text-blue-600 hover:text-blue-700"
            >
              Manage clients
            </Link>
          </div>

          {recentClients.length === 0 ? (
            <EmptyState
              title="No clients yet"
              description="Add your first client entity to begin archiving documents."
            />
          ) : (
            <div className="divide-y divide-slate-100">
              {recentClients.map((client) => (
                <Link
                  key={client.id}
                  to={`/clients/${client.id}`}
                  className="flex items-center justify-between gap-3 px-6 py-3.5 transition hover:bg-slate-50/70"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-xs font-bold text-white">
                      {getInitials(client.fullName)}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-900">
                        {client.fullName}
                      </p>
                      <p className="truncate text-xs text-slate-500">
                        {client.companyName || client.email} · {client.city}
                      </p>
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <StatusBadge status={client.status} />
                    <p className="mt-1 text-[11px] text-slate-400">
                      {client.clientType === 'BUSINESS' ? 'Business' : 'Individual'}
                    </p>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
