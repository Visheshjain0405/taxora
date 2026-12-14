import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Bell, Check, FileCheck2, FileEdit, Archive, RotateCcw } from 'lucide-react';
import { clientPortalService } from '../../services/clientPortalService';

function formatRelativeTime(dateInput) {
  if (!dateInput) return '';
  const diffMs = Date.now() - new Date(dateInput).getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(dateInput).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

function getTypeIcon(type) {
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

export function NotificationBell() {
  const navigate = useNavigate();
  const containerRef = useRef(null);

  const [open, setOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [recent, setRecent] = useState([]);
  const [loading, setLoading] = useState(false);

  const fetchUnreadCount = useCallback(async () => {
    try {
      const res = await clientPortalService.getUnreadNotificationCount();
      setUnreadCount(res?.data?.unreadCount ?? 0);
    } catch {
      // Ignore background polling errors
    }
  }, []);

  const fetchRecent = useCallback(async () => {
    setLoading(true);
    try {
      const res = await clientPortalService.getNotifications({ page: 1, limit: 5, status: 'all' });
      setRecent(res?.notifications || []);
      if (typeof res?.unreadCount === 'number') {
        setUnreadCount(res.unreadCount);
      }
    } catch {
      // Ignore dropdown load errors
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchUnreadCount();
    const timer = setInterval(fetchUnreadCount, 60000);
    return () => clearInterval(timer);
  }, [fetchUnreadCount]);

  useEffect(() => {
    if (!open) return;
    fetchRecent();
    const handleClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [open, fetchRecent]);

  const handleMarkAsRead = async (e, id) => {
    e.stopPropagation();
    try {
      await clientPortalService.markNotificationAsRead(id);
      setRecent((prev) => prev.map((n) => (n.id === id ? { ...n, isRead: true } : n)));
      setUnreadCount((prev) => Math.max(0, prev - 1));
    } catch {
      // Ignore
    }
  };

  const handleNotificationClick = async (notification) => {
    if (!notification.isRead) {
      try {
        await clientPortalService.markNotificationAsRead(notification.id);
        setUnreadCount((prev) => Math.max(0, prev - 1));
      } catch {
        // Ignore
      }
    }
    setOpen(false);
    if (notification.relatedDocumentId && notification.type !== 'DOCUMENT_ARCHIVED') {
      navigate('/client/documents', {
        state: { openDocumentId: notification.relatedDocumentId },
      });
    } else {
      navigate('/client/notifications');
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50 hover:text-slate-900"
        aria-label="Notifications"
      >
        <Bell className="h-4.5 w-4.5" />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 flex h-4.5 min-w-[18px] items-center justify-center rounded-full bg-blue-600 px-1 text-[10px] font-bold text-white">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 z-50 mt-2 w-80 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl sm:w-96">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <div>
              <p className="font-display text-sm font-bold text-slate-900">Notifications</p>
              <p className="text-[11px] text-slate-500">
                {unreadCount > 0 ? `${unreadCount} unread` : 'All caught up'}
              </p>
            </div>
            <Link
              to="/client/notifications"
              onClick={() => setOpen(false)}
              className="text-xs font-semibold text-blue-600 hover:underline"
            >
              View All
            </Link>
          </div>

          <div className="max-h-80 divide-y divide-slate-100 overflow-y-auto">
            {loading ? (
              <div className="space-y-2 p-4">
                <div className="h-12 animate-pulse rounded-xl bg-slate-100" />
                <div className="h-12 animate-pulse rounded-xl bg-slate-100" />
              </div>
            ) : recent.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                No notifications yet.
              </div>
            ) : (
              recent.map((item) => {
                const { Icon, cls } = getTypeIcon(item.type);
                return (
                  <div
                    key={item.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => handleNotificationClick(item)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') handleNotificationClick(item);
                    }}
                    className={`flex cursor-pointer items-start gap-3 px-4 py-3 transition hover:bg-slate-50 ${
                      item.isRead ? 'bg-white' : 'bg-blue-50/40'
                    }`}
                  >
                    <div className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${cls}`}>
                      <Icon className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate text-xs font-semibold text-slate-900">{item.title}</p>
                        <span className="shrink-0 text-[10px] text-slate-400">
                          {formatRelativeTime(item.createdAt)}
                        </span>
                      </div>
                      <p className="mt-0.5 line-clamp-2 text-xs text-slate-600">{item.message}</p>
                    </div>
                    {!item.isRead && (
                      <button
                        type="button"
                        onClick={(e) => handleMarkAsRead(e, item.id)}
                        title="Mark as read"
                        aria-label="Mark notification as read"
                        className="mt-1 shrink-0 rounded-md p-1 text-blue-600 hover:bg-blue-100"
                      >
                        <Check className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                );
              })
            )}
          </div>

          <div className="border-t border-slate-100 bg-slate-50/60 px-4 py-2.5 text-center">
            <Link
              to="/client/notifications"
              onClick={() => setOpen(false)}
              className="text-xs font-semibold text-blue-600 hover:underline"
            >
              View All Notifications
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
