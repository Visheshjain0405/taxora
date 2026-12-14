import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Archive,
  Bell,
  Check,
  CheckCheck,
  FileCheck2,
  FileEdit,
  RotateCcw,
} from 'lucide-react';
import { clientPortalService } from '../../services/clientPortalService';
import { PageHeader } from '../../components/ui/PageHeader';
import { Pagination } from '../../components/ui/Pagination';
import { EmptyState } from '../../components/ui/EmptyState';

const PAGE_SIZE = 15;

const STATUS_FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'unread', label: 'Unread' },
  { id: 'read', label: 'Read' },
];

function formatRelativeTime(dateInput) {
  if (!dateInput) return '';
  const diffMs = Date.now() - new Date(dateInput).getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins} minute${mins === 1 ? '' : 's'} ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? '' : 's'} ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days} day${days === 1 ? '' : 's'} ago`;
  return new Date(dateInput).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function getTypeMeta(type) {
  switch (type) {
    case 'DOCUMENT_UPLOADED':
      return { Icon: FileCheck2, cls: 'bg-blue-50 text-blue-600' };
    case 'DOCUMENT_UPDATED':
      return { Icon: FileEdit, cls: 'bg-amber-50 text-amber-600' };
    case 'DOCUMENT_ARCHIVED':
      return { Icon: Archive, cls: 'bg-slate-100 text-slate-600' };
    case 'DOCUMENT_RESTORED':
      return { Icon: RotateCcw, cls: 'bg-emerald-50 text-emerald-600' };
    default:
      return { Icon: Bell, cls: 'bg-blue-50 text-blue-600' };
  }
}

export function ClientNotificationsPage() {
  const navigate = useNavigate();

  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [statusFilter, setStatusFilter] = useState('all');
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ page: 1, limit: PAGE_SIZE, total: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [markingAll, setMarkingAll] = useState(false);

  const loadNotifications = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await clientPortalService.getNotifications({
        page,
        limit: PAGE_SIZE,
        status: statusFilter,
      });
      setNotifications(res?.notifications || []);
      setUnreadCount(res?.unreadCount ?? 0);
      setPagination(res?.pagination || { page: 1, limit: PAGE_SIZE, total: 0 });
    } catch (err) {
      setError(err.message || 'Unable to load notifications.');
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter]);

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications]);

  const handleMarkAsRead = async (e, id) => {
    e.stopPropagation();
    try {
      await clientPortalService.markNotificationAsRead(id);
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, isRead: true } : n))
      );
      setUnreadCount((prev) => Math.max(0, prev - 1));
    } catch {
      // Ignore
    }
  };

  const handleMarkAllAsRead = async () => {
    setMarkingAll(true);
    try {
      await clientPortalService.markAllNotificationsAsRead();
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnreadCount(0);
    } catch {
      // Ignore
    } finally {
      setMarkingAll(false);
    }
  };

  const handleOpenNotification = async (item) => {
    if (!item.isRead) {
      try {
        await clientPortalService.markNotificationAsRead(item.id);
        setUnreadCount((prev) => Math.max(0, prev - 1));
      } catch {
        // Ignore
      }
    }
    if (item.relatedDocumentId && item.type !== 'DOCUMENT_ARCHIVED') {
      navigate('/client/documents', {
        state: { openDocumentId: item.relatedDocumentId },
      });
    } else {
      loadNotifications();
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Notifications"
        subtitle="Stay updated on document uploads, updates, and status changes from your CA firm."
        actions={
          unreadCount > 0 ? (
            <button
              type="button"
              disabled={markingAll}
              onClick={handleMarkAllAsRead}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
            >
              <CheckCheck className="h-4 w-4 text-blue-600" />
              {markingAll ? 'Updating...' : 'Mark all as read'}
            </button>
          ) : null
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {STATUS_FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => {
                setStatusFilter(f.id);
                setPage(1);
              }}
              className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition ${
                statusFilter === f.id
                  ? 'bg-slate-900 text-white'
                  : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50'
              }`}
            >
              {f.label}
              {f.id === 'unread' && unreadCount > 0 ? ` (${unreadCount})` : ''}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-24 animate-pulse rounded-2xl border border-slate-200 bg-white" />
          ))}
        </div>
      ) : error ? (
        <div className="rounded-2xl border border-rose-200 bg-white p-8 text-center text-sm text-rose-600 shadow-xs">
          {error}
        </div>
      ) : notifications.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-xs">
          <EmptyState
            icon={Bell}
            title={statusFilter === 'unread' ? 'No unread notifications' : 'No notifications yet'}
            description="You will see updates here whenever your CA firm uploads, updates, or restores your documents."
          />
        </div>
      ) : (
        <div className="space-y-3">
          {notifications.map((item) => {
            const { Icon, cls } = getTypeMeta(item.type);
            return (
              <div
                key={item.id}
                role="button"
                tabIndex={0}
                onClick={() => handleOpenNotification(item)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') handleOpenNotification(item);
                }}
                className={`flex cursor-pointer flex-col justify-between gap-3 rounded-2xl border p-4 shadow-xs transition hover:border-blue-200 sm:flex-row sm:items-center ${
                  item.isRead
                    ? 'border-slate-200/90 bg-white'
                    : 'border-blue-200 bg-blue-50/35'
                }`}
              >
                <div className="flex items-start gap-3.5">
                  <div className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${cls}`}>
                    <Icon className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      {!item.isRead && (
                        <span className="h-2 w-2 rounded-full bg-blue-600" aria-hidden="true" />
                      )}
                      <h3 className="font-display text-sm font-bold text-slate-900">{item.title}</h3>
                      <span className="text-xs text-slate-400">·</span>
                      <span className="text-xs text-slate-500">
                        {formatRelativeTime(item.createdAt)}
                      </span>
                    </div>
                    <p className="mt-1 text-sm text-slate-600">{item.message}</p>
                  </div>
                </div>

                {!item.isRead && (
                  <button
                    type="button"
                    onClick={(e) => handleMarkAsRead(e, item.id)}
                    className="inline-flex shrink-0 items-center gap-1.5 self-end rounded-xl border border-blue-200 bg-white px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-50 sm:self-center"
                  >
                    <Check className="h-3.5 w-3.5" />
                    Mark as read
                  </button>
                )}
              </div>
            );
          })}

          <Pagination
            page={pagination.page}
            limit={pagination.limit}
            total={pagination.total}
            onPageChange={setPage}
          />
        </div>
      )}
    </div>
  );
}
