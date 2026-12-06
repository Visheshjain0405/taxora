import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Building2,
  Mail,
  Phone,
  MapPin,
  CreditCard,
  Calendar,
  Pencil,
  Power,
  FileText,
  History,
  StickyNote,
  UploadCloud,
  Download,
  Trash2,
  Archive,
  RotateCcw,
  Eye,
  FileSearch,
  KeyRound,
  Copy,
  Check,
  UserCheck,
  Ban,
  Send,
} from 'lucide-react';
import { clientService } from '../services/clientService';
import { clientPortalService } from '../services/clientPortalService';
import { documentService, getCategoryMeta } from '../services/documentService';
import { useTaxora } from '../context/TaxoraContext';
import { Badge } from '../components/ui/Badge';
import { StatusBadge } from '../components/ui/StatusBadge';
import { Pagination } from '../components/ui/Pagination';
import { Modal } from '../components/ui/Modal';
import { EmptyState } from '../components/ui/EmptyState';
import { ClientFormModal } from '../components/clients/ClientFormModal';
import { UploadDocumentModal } from '../components/documents/UploadDocumentModal';
import { DocumentPreviewModal } from '../components/documents/DocumentPreviewModal';
import { formatDate, formatDateTime, formatFileSize, getInitials } from '../utils/formatters';

const DOC_PAGE_SIZE = 6;

export function ClientDetailsPage() {
  const { id } = useParams();
  const { showToast } = useTaxora();

  const [activeTab, setActiveTab] = useState('overview');

  const [client, setClient] = useState(null);
  const [documentStats, setDocumentStats] = useState({ totalDocuments: 0, lastUploadedAt: null });
  const [recentActivity, setRecentActivity] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [clientDocs, setClientDocs] = useState([]);
  const [docPagination, setDocPagination] = useState({ page: 1, limit: DOC_PAGE_SIZE, total: 0 });
  const [docStatusFilter, setDocStatusFilter] = useState('ACTIVE');
  const [docPage, setDocPage] = useState(1);

  const [portalStatus, setPortalStatus] = useState(null);
  const [portalBusy, setPortalBusy] = useState(false);
  const [devInviteUrl, setDevInviteUrl] = useState('');
  const [inviteFeedback, setInviteFeedback] = useState(null);
  const [copiedInvite, setCopiedInvite] = useState(false);

  const [editOpen, setEditOpen] = useState(false);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [retryDoc, setRetryDoc] = useState(null);
  const [previewDoc, setPreviewDoc] = useState(null);
  const [deleteFileTarget, setDeleteFileTarget] = useState(null);

  const loadClient = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [res, portalRes] = await Promise.all([
        clientService.getClientById(id),
        clientPortalService.getPortalStatus(id).catch(() => null),
      ]);
      setClient(res.client);
      setDocumentStats(res.documentStats || { totalDocuments: 0, lastUploadedAt: null });
      setRecentActivity(res.recentActivity || []);
      if (portalRes) setPortalStatus(portalRes);
    } catch (err) {
      setError(err.message || 'Unable to load client details.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  const loadClientDocuments = useCallback(async () => {
    try {
      const docsRes = await documentService.getClientDocuments(id, {
        page: docPage,
        limit: DOC_PAGE_SIZE,
        status: docStatusFilter,
      });
      setClientDocs(docsRes.documents || []);
      setDocPagination(docsRes.pagination || { page: docPage, limit: DOC_PAGE_SIZE, total: 0 });
    } catch {
      setClientDocs([]);
    }
  }, [id, docPage, docStatusFilter]);

  useEffect(() => {
    loadClient();
  }, [loadClient]);

  useEffect(() => {
    loadClientDocuments();
  }, [loadClientDocuments]);

  const handleUpdate = async (data) => {
    await clientService.updateClient(client.id, data);
    showToast('Client profile updated.');
    await loadClient();
  };

  const handleToggleStatus = async () => {
    try {
      const res = await clientService.toggleClientStatus(client.id);
      showToast(
        `${client.fullName} marked as ${res.client.status === 'ACTIVE' ? 'Active' : 'Inactive'}.`,
        'info'
      );
      await loadClient();
    } catch (err) {
      showToast(err.message || 'Unable to update status.', 'error');
    }
  };

  const handleUploadSuccess = async (uploadedDoc, meta) => {
    if (uploadedDoc) {
      showToast(`"${uploadedDoc.fileName}" uploaded to ${client.fullName}.`);
      setDocPage(1);
    } else if (meta?.partial) {
      showToast('Document record saved as pending upload.', 'info');
    }
    await Promise.all([loadClient(), loadClientDocuments()]);
  };

  const handleDownload = async (doc) => {
    try {
      const res = await documentService.getDownloadUrl(doc.id);
      window.open(res.downloadUrl, '_blank', 'noopener,noreferrer');
      showToast(`Download link generated for "${doc.fileName}".`, 'info');
    } catch (err) {
      showToast(err.message || 'Failed to generate download link.', 'error');
    }
  };

  const handleConfirmDeleteFile = async () => {
    if (!deleteFileTarget) return;
    try {
      await documentService.deleteDocumentFile(deleteFileTarget.id);
      showToast(`File removed from "${deleteFileTarget.title}".`, 'info');
      setDeleteFileTarget(null);
      await Promise.all([loadClient(), loadClientDocuments()]);
    } catch (err) {
      showToast(err.message || 'Failed to delete file.', 'error');
    }
  };

  const handleArchiveToggle = async (doc) => {
    try {
      if (doc.status === 'ACTIVE') {
        await documentService.archiveDocument(doc.id);
        showToast(`"${doc.title}" archived.`, 'info');
      } else {
        await documentService.restoreDocument(doc.id);
        showToast(`"${doc.title}" restored to Active.`);
      }
      await Promise.all([loadClient(), loadClientDocuments()]);
    } catch (err) {
      showToast(err.message || 'Operation failed.', 'error');
    }
  };

  const handleInvitePortal = async () => {
    setPortalBusy(true);
    setDevInviteUrl('');
    setInviteFeedback(null);
    try {
      const res = await clientPortalService.inviteClient(client.id);
      if (res.emailSent) {
        showToast(res.message || `Invitation email sent to ${client.email}.`);
        setInviteFeedback({
          type: 'success',
          message: res.message || `Invitation email sent to ${client.email}.`,
        });
      } else if (res.emailError) {
        showToast(res.emailError, 'error');
        setInviteFeedback({
          type: 'error',
          message: res.emailError,
        });
      } else {
        showToast(res.message || 'Portal invitation created.', 'info');
        setInviteFeedback({
          type: 'warning',
          message: res.message || 'Portal invitation created. SMTP is not configured.',
        });
      }
      if (res.devInvitationUrl) {
        setDevInviteUrl(res.devInvitationUrl);
      }
      await loadClient();
    } catch (err) {
      const msg = err.message || 'Failed to create portal invitation.';
      showToast(msg, 'error');
      setInviteFeedback({ type: 'error', message: msg });
    } finally {
      setPortalBusy(false);
    }
  };

  const handleTogglePortalAccess = async () => {
    setPortalBusy(true);
    try {
      if (portalStatus?.accountStatus === 'ACTIVE') {
        await clientPortalService.disablePortal(client.id);
        showToast('Client portal account disabled.', 'info');
      } else {
        await clientPortalService.enablePortal(client.id);
        showToast('Client portal account enabled.');
      }
      await loadClient();
    } catch (err) {
      showToast(err.message || 'Failed to update portal account.', 'error');
    } finally {
      setPortalBusy(false);
    }
  };

  const handleCopyInviteUrl = async () => {
    if (!devInviteUrl) return;
    try {
      await navigator.clipboard.writeText(devInviteUrl);
      setCopiedInvite(true);
      setTimeout(() => setCopiedInvite(false), 2000);
    } catch {
      showToast('Copy failed. Please copy the link manually.', 'error');
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-44 animate-pulse rounded-2xl border border-slate-200 bg-white" />
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="h-48 animate-pulse rounded-2xl border border-slate-200 bg-white" />
          <div className="h-48 animate-pulse rounded-2xl border border-slate-200 bg-white" />
        </div>
      </div>
    );
  }

  if (error || !client) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center shadow-xs">
        <h2 className="font-display text-lg font-bold text-slate-900">Client Not Found</h2>
        <p className="mt-1 text-sm text-slate-500">
          {error || 'The requested client record could not be located.'}
        </p>
        <Link
          to="/clients"
          className="mt-5 inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Clients
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <Link
          to="/clients"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-blue-600"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Clients
        </Link>
      </div>

      {/* Client Header Card */}
      <div className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-xs">
        <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-center">
          <div className="flex items-start gap-4">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-slate-900 to-blue-800 font-display text-lg font-bold text-white shadow-sm">
              {getInitials(client.fullName)}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h2 className="font-display text-xl font-bold text-slate-900">
                  {client.fullName}
                </h2>
                <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-xs font-semibold text-slate-700">
                  {client.clientId}
                </span>
                <StatusBadge status={client.status} />
                <Badge variant={client.clientType === 'BUSINESS' ? 'indigo' : 'blue'}>
                  {client.clientType === 'BUSINESS' ? 'Business' : 'Individual'}
                </Badge>
              </div>
              {client.companyName && (
                <p className="mt-1 flex items-center gap-1.5 text-sm font-medium text-slate-600">
                  <Building2 className="h-4 w-4 text-slate-400" />
                  {client.companyName}
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {client.status === 'ACTIVE' && (
              <button
                type="button"
                onClick={() => {
                  setRetryDoc(null);
                  setUploadOpen(true);
                }}
                className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-blue-700"
              >
                <UploadCloud className="h-4 w-4" />
                + Upload Document
              </button>
            )}
            <button
              type="button"
              onClick={() => setEditOpen(true)}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
            >
              <Pencil className="h-4 w-4" />
              Edit Client
            </button>
            <button
              type="button"
              onClick={handleToggleStatus}
              className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-sm font-semibold transition ${
                client.status === 'ACTIVE'
                  ? 'border-rose-200 bg-rose-50/50 text-rose-700 hover:bg-rose-50'
                  : 'border-emerald-200 bg-emerald-50/50 text-emerald-700 hover:bg-emerald-50'
              }`}
            >
              <Power className="h-4 w-4" />
              {client.status === 'ACTIVE' ? 'Deactivate' : 'Activate'}
            </button>
          </div>
        </div>

        {/* Section Tabs */}
        <div className="mt-6 flex gap-2 border-t border-slate-100 pt-4">
          <button
            type="button"
            onClick={() => setActiveTab('overview')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition ${
              activeTab === 'overview'
                ? 'bg-slate-900 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            Overview &amp; Activity
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('documents')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition ${
              activeTab === 'documents'
                ? 'bg-slate-900 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <FileText className="h-4 w-4" />
            Documents ({documentStats.totalDocuments})
          </button>
        </div>
      </div>

      {activeTab === 'overview' ? (
        <>
          {/* Contact & Address */}
          <div className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-xs">
            <h3 className="font-display text-base font-bold text-slate-900">
              Contact &amp; Compliance Information
            </h3>

            <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl bg-slate-50/80 p-3.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
                  <Mail className="h-3.5 w-3.5" /> Email Address
                </div>
                <p className="mt-1 truncate text-sm font-medium text-slate-900">{client.email}</p>
              </div>

              <div className="rounded-xl bg-slate-50/80 p-3.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
                  <Phone className="h-3.5 w-3.5" /> Mobile Number
                </div>
                <p className="mt-1 text-sm font-medium text-slate-900">{client.phone}</p>
              </div>

              <div className="rounded-xl bg-slate-50/80 p-3.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
                  <CreditCard className="h-3.5 w-3.5" /> PAN Number
                </div>
                <p className="mt-1 font-mono text-sm font-semibold text-slate-900">
                  {client.panMasked || 'Not Provided'}
                </p>
              </div>

              <div className="rounded-xl bg-slate-50/80 p-3.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
                  <Calendar className="h-3.5 w-3.5" /> Onboarded On
                </div>
                <p className="mt-1 text-sm font-medium text-slate-900">
                  {formatDate(client.createdAt)}
                </p>
              </div>
            </div>

            <div className="mt-4 grid gap-4 lg:grid-cols-2">
              <div className="rounded-xl border border-slate-100 bg-slate-50/40 p-4">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
                  <MapPin className="h-3.5 w-3.5" /> Address
                </div>
                <p className="mt-1 text-sm text-slate-800">
                  {client.address}, {client.city}, {client.state} — {client.pinCode}
                </p>
              </div>

              <div className="rounded-xl border border-slate-100 bg-slate-50/40 p-4">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
                  <StickyNote className="h-3.5 w-3.5" /> Notes
                </div>
                <p className="mt-1 text-sm text-slate-800">
                  {client.notes || 'No engagement notes recorded.'}
                </p>
              </div>
            </div>
          </div>

          {/* Portal Account Section */}
          <div className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-xs">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                  <KeyRound className="h-5 w-5" />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-display text-base font-bold text-slate-900">
                      Portal Account
                    </h3>
                    <Badge
                      variant={
                        portalStatus?.accountStatus === 'ACTIVE'
                          ? 'emerald'
                          : portalStatus?.accountStatus === 'INVITED'
                          ? 'amber'
                          : portalStatus?.accountStatus === 'DISABLED'
                          ? 'rose'
                          : 'slate'
                      }
                      dot
                    >
                      {portalStatus?.accountStatus === 'ACTIVE'
                        ? 'Active'
                        : portalStatus?.accountStatus === 'INVITED'
                        ? 'Invited (Pending Activation)'
                        : portalStatus?.accountStatus === 'DISABLED'
                        ? 'Disabled'
                        : 'Not Invited'}
                    </Badge>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Registered Email:{' '}
                    <span className="font-medium text-slate-700">
                      {portalStatus?.email || client.email}
                    </span>
                    {portalStatus?.lastLoginAt && (
                      <> · Last login: {formatDateTime(portalStatus.lastLoginAt)}</>
                    )}
                    {portalStatus?.accountStatus === 'INVITED' && portalStatus?.emailStatus && (
                      <>
                        {' '}
                        · Email:{' '}
                        <span className="font-medium text-slate-700">
                          {portalStatus.emailStatus === 'SENT'
                            ? 'Sent'
                            : portalStatus.emailStatus === 'FAILED'
                            ? 'Delivery Failed'
                            : 'Not Configured'}
                        </span>
                      </>
                    )}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {(!portalStatus || portalStatus.accountStatus === 'NOT_INVITED') &&
                  client.status === 'ACTIVE' && (
                    <button
                      type="button"
                      disabled={portalBusy}
                      onClick={handleInvitePortal}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
                    >
                      <Send className="h-3.5 w-3.5" />
                      {portalBusy ? 'Sending...' : 'Create Portal Account'}
                    </button>
                  )}

                {portalStatus?.accountStatus === 'INVITED' && (
                  <button
                    type="button"
                    disabled={portalBusy}
                    onClick={handleInvitePortal}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-4 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-100 disabled:opacity-60"
                  >
                    <Send className="h-3.5 w-3.5" />
                    {portalBusy ? 'Sending...' : 'Resend Invitation'}
                  </button>
                )}

                {portalStatus?.accountStatus === 'ACTIVE' && (
                  <button
                    type="button"
                    disabled={portalBusy}
                    onClick={handleTogglePortalAccess}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50/60 px-4 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-60"
                  >
                    <Ban className="h-3.5 w-3.5" />
                    {portalBusy ? 'Updating...' : 'Disable Account'}
                  </button>
                )}

                {portalStatus?.accountStatus === 'DISABLED' && (
                  <button
                    type="button"
                    disabled={portalBusy}
                    onClick={handleTogglePortalAccess}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50/60 px-4 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-50 disabled:opacity-60"
                  >
                    <UserCheck className="h-3.5 w-3.5" />
                    {portalBusy ? 'Updating...' : 'Enable Account'}
                  </button>
                )}
              </div>
            </div>

            {inviteFeedback && (
              <div
                className={`mt-4 rounded-xl border p-3.5 text-xs font-medium ${
                  inviteFeedback.type === 'success'
                    ? 'border-emerald-200 bg-emerald-50/70 text-emerald-800'
                    : inviteFeedback.type === 'error'
                    ? 'border-rose-200 bg-rose-50/70 text-rose-800'
                    : 'border-amber-200 bg-amber-50/70 text-amber-800'
                }`}
              >
                {inviteFeedback.message}
              </div>
            )}

            {devInviteUrl && (
              <div className="mt-4 rounded-xl border border-blue-200 bg-blue-50/60 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-blue-900">
                    Development Activation Link (24h expiry, single-use):
                  </p>
                  <button
                    type="button"
                    onClick={handleCopyInviteUrl}
                    className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-xs font-semibold text-blue-700 ring-1 ring-blue-200 hover:bg-blue-50"
                  >
                    {copiedInvite ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        Copy Link
                      </>
                    )}
                  </button>
                </div>
                <p className="mt-1.5 break-all font-mono text-[11px] text-slate-700">
                  {devInviteUrl}
                </p>
              </div>
            )}
          </div>

          {/* Document Stats + Recent Activity */}
          <div className="grid gap-6 lg:grid-cols-3">
            <div className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-xs">
              <div className="flex items-center gap-2">
                <FileText className="h-4 w-4 text-blue-600" />
                <h3 className="font-display text-base font-bold text-slate-900">
                  Document Statistics
                </h3>
              </div>
              <div className="mt-5 grid grid-cols-2 gap-3">
                <div className="rounded-xl bg-blue-50/60 p-4">
                  <p className="text-xs font-semibold text-blue-700">Total Documents</p>
                  <p className="mt-1 font-display text-2xl font-bold text-slate-900">
                    {documentStats.totalDocuments}
                  </p>
                </div>
                <div className="rounded-xl bg-slate-50 p-4">
                  <p className="text-xs font-semibold text-slate-500">Account Status</p>
                  <div className="mt-2">
                    <StatusBadge status={client.status} />
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('documents')}
                className="mt-4 w-full rounded-xl border border-slate-200 py-2 text-xs font-semibold text-blue-600 hover:bg-blue-50"
              >
                Open Documents Tab
              </button>
            </div>

            <div className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-xs lg:col-span-2">
              <div className="flex items-center gap-2">
                <History className="h-4 w-4 text-blue-600" />
                <h3 className="font-display text-base font-bold text-slate-900">Recent Activity</h3>
              </div>

              {recentActivity.length === 0 ? (
                <EmptyState
                  icon={History}
                  title="No activity recorded yet"
                  description="Client updates and document events will appear here."
                />
              ) : (
                <div className="mt-4 divide-y divide-slate-100">
                  {recentActivity.map((item) => (
                    <div key={item.id} className="flex items-center justify-between gap-3 py-3">
                      <div>
                        <p className="text-sm font-semibold text-slate-800">{item.action}</p>
                        <p className="text-xs text-slate-500">
                          {item.userName} ({item.userRole})
                          {item.details ? ` · ${item.details}` : ''}
                        </p>
                      </div>
                      <span className="shrink-0 text-xs text-slate-400">
                        {formatDateTime(item.createdAt)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </>
      ) : (
        /* Documents Tab */
        <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xs">
          <div className="flex flex-col justify-between gap-3 border-b border-slate-100 px-6 py-4 sm:flex-row sm:items-center">
            <div>
              <h3 className="font-display text-base font-bold text-slate-900">
                Client Documents
              </h3>
              <p className="text-xs text-slate-500">
                Documents stored for {client.fullName} ({client.clientId})
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={docStatusFilter}
                onChange={(e) => {
                  setDocStatusFilter(e.target.value);
                  setDocPage(1);
                }}
                className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 focus:border-blue-500 focus:outline-none"
                aria-label="Filter client documents by status"
              >
                <option value="ACTIVE">Active</option>
                <option value="ARCHIVED">Archived</option>
              </select>

              {client.status === 'ACTIVE' && (
                <button
                  type="button"
                  onClick={() => {
                    setRetryDoc(null);
                    setUploadOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                >
                  <UploadCloud className="h-3.5 w-3.5" />
                  + Upload Document
                </button>
              )}
            </div>
          </div>

          {clientDocs.length === 0 ? (
            <EmptyState
              icon={FileText}
              title="No documents found"
              description="Upload a document for this client to store it in the private vault."
              action={
                client.status === 'ACTIVE' && docStatusFilter === 'ACTIVE' ? (
                  <button
                    type="button"
                    onClick={() => {
                      setRetryDoc(null);
                      setUploadOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                  >
                    <UploadCloud className="h-4 w-4" />
                    + Upload Document
                  </button>
                ) : null
              }
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-100 bg-slate-50/80 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    <th className="px-5 py-3">Document ID</th>
                    <th className="px-5 py-3">Title</th>
                    <th className="px-5 py-3">Category</th>
                    <th className="px-5 py-3">Financial Year</th>
                    <th className="px-5 py-3">Upload Date</th>
                    <th className="px-5 py-3">File Status</th>
                    <th className="px-5 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {clientDocs.map((doc) => {
                    const catMeta = getCategoryMeta(doc.category);
                    const hasFile = doc.uploadStatus === 'UPLOADED' && Boolean(doc.fileName);
                    return (
                      <tr key={doc.id} className="transition hover:bg-slate-50/70">
                        <td className="px-5 py-3.5">
                          <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs font-semibold text-slate-700">
                            {doc.documentId}
                          </span>
                        </td>
                        <td className="px-5 py-3.5">
                          <Link
                            to={`/documents/${doc.id}`}
                            className="font-semibold text-slate-900 hover:text-blue-600"
                          >
                            {doc.title}
                          </Link>
                          {hasFile && (
                            <p className="text-xs text-slate-400">
                              {doc.fileName} · {formatFileSize(doc.fileSize)}
                            </p>
                          )}
                        </td>
                        <td className="px-5 py-3.5">
                          <Badge variant={catMeta.color}>{catMeta.label}</Badge>
                        </td>
                        <td className="px-5 py-3.5 text-slate-700">
                          {doc.financialYear ? `FY ${doc.financialYear}` : '—'}
                        </td>
                        <td className="px-5 py-3.5 text-xs text-slate-500">
                          {formatDate(doc.uploadedAt || doc.createdAt)}
                        </td>
                        <td className="px-5 py-3.5">
                          <Badge
                            variant={
                              hasFile
                                ? 'emerald'
                                : doc.uploadStatus === 'FAILED'
                                ? 'rose'
                                : 'amber'
                            }
                            dot
                          >
                            {hasFile
                              ? 'Uploaded'
                              : doc.uploadStatus === 'FAILED'
                              ? 'Failed'
                              : 'Pending'}
                          </Badge>
                        </td>
                        <td className="px-5 py-3.5">
                          <div className="flex items-center justify-end gap-1">
                            <Link
                              to={`/documents/${doc.id}`}
                              className="rounded-lg p-1.5 text-slate-500 hover:bg-blue-50 hover:text-blue-600"
                              title="View details"
                            >
                              <Eye className="h-4 w-4" />
                            </Link>
                            {!hasFile && doc.status === 'ACTIVE' && (
                              <button
                                type="button"
                                onClick={() => {
                                  setRetryDoc(doc);
                                  setUploadOpen(true);
                                }}
                                className="rounded-lg p-1.5 text-blue-600 hover:bg-blue-50"
                                title="Upload / Retry file"
                              >
                                <UploadCloud className="h-4 w-4" />
                              </button>
                            )}
                            {hasFile && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => setPreviewDoc(doc)}
                                  className="rounded-lg p-1.5 text-blue-600 hover:bg-blue-50"
                                  title="View / Preview file"
                                >
                                  <FileSearch className="h-4 w-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDownload(doc)}
                                  className="rounded-lg p-1.5 text-emerald-600 hover:bg-emerald-50"
                                  title="Download file"
                                >
                                  <Download className="h-4 w-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDeleteFileTarget(doc)}
                                  className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                                  title="Delete file"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </button>
                              </>
                            )}
                            <button
                              type="button"
                              onClick={() => handleArchiveToggle(doc)}
                              className={`rounded-lg p-1.5 ${
                                doc.status === 'ACTIVE'
                                  ? 'text-slate-400 hover:bg-rose-50 hover:text-rose-600'
                                  : 'text-emerald-600 hover:bg-emerald-50'
                              }`}
                              title={doc.status === 'ACTIVE' ? 'Archive' : 'Restore'}
                            >
                              {doc.status === 'ACTIVE' ? (
                                <Archive className="h-4 w-4" />
                              ) : (
                                <RotateCcw className="h-4 w-4" />
                              )}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          <Pagination
            currentPage={docPagination.page}
            totalItems={docPagination.total}
            pageSize={docPagination.limit}
            onPageChange={setDocPage}
          />
        </div>
      )}

      <ClientFormModal
        isOpen={editOpen}
        onClose={() => setEditOpen(false)}
        initialData={client}
        onSubmit={handleUpdate}
      />

      <UploadDocumentModal
        isOpen={uploadOpen}
        onClose={() => setUploadOpen(false)}
        preselectedClientId={!retryDoc ? client.id : ''}
        preselectedClient={!retryDoc ? client : null}
        retryDocument={retryDoc}
        onSuccess={handleUploadSuccess}
      />

      <DocumentPreviewModal
        isOpen={Boolean(previewDoc)}
        onClose={() => setPreviewDoc(null)}
        document={previewDoc ? { ...previewDoc, client } : null}
        onDownload={handleDownload}
      />

      <Modal
        isOpen={Boolean(deleteFileTarget)}
        onClose={() => setDeleteFileTarget(null)}
        title="Delete Attached File"
        subtitle="The document record will remain intact."
        maxWidth="max-w-md"
        footer={
          <>
            <button
              type="button"
              onClick={() => setDeleteFileTarget(null)}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleConfirmDeleteFile}
              className="rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700"
            >
              Delete File
            </button>
          </>
        }
      >
        {deleteFileTarget && (
          <p className="text-sm text-slate-600">
            Permanently remove{' '}
            <span className="font-semibold text-slate-900">{deleteFileTarget.fileName}</span> from
            Backblaze B2 storage?
          </p>
        )}
      </Modal>
    </div>
  );
}
