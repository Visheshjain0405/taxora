import { useCallback, useEffect, useState } from 'react';
import { NavLink } from 'react-router-dom';
import {
  LayoutDashboard,
  Users,
  FileText,
  ClipboardList,
  History,
  MessageSquarePlus,
  Settings,
  X,
  ShieldCheck,
} from 'lucide-react';
import { BrandLogo } from '../BrandLogo';
import { documentRequestService } from '../../services/documentRequestService';

export const SIDEBAR_NAV_ITEMS = [
  { to: '/', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/clients', label: 'Clients', icon: Users },
  { to: '/documents', label: 'Documents', icon: FileText },
  { to: '/admin/document-requests', label: 'Document Requests', icon: ClipboardList },
  { to: '/activity-logs', label: 'Activity Logs', icon: History },
  { to: '/feedback', label: 'Feedback', icon: MessageSquarePlus },
  { to: '/settings', label: 'Settings', icon: Settings },
];

export function Sidebar({ firmName, isOpen, onClose }) {
  const [reviewRequestCount, setReviewRequestCount] = useState(0);

  const loadAdminRequestCount = useCallback(async () => {
    try {
      const res = await documentRequestService.listAdminRequests({ page: 1, limit: 1 });
      const s = res?.summary || {};
      const count = (s.submitted || 0) + (s.underReview || 0);
      setReviewRequestCount(count);
    } catch {
      // Ignore sidebar badge fetch errors silently
    }
  }, []);

  useEffect(() => {
    loadAdminRequestCount();
    const handleRefresh = () => loadAdminRequestCount();
    window.addEventListener('taxora:requests-updated', handleRefresh);
    window.addEventListener('focus', handleRefresh);
    return () => {
      window.removeEventListener('taxora:requests-updated', handleRefresh);
      window.removeEventListener('focus', handleRefresh);
    };
  }, [loadAdminRequestCount]);

  const renderContent = () => (
    <div className="flex h-full flex-col bg-white">
      <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
        <BrandLogo showTagline />
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 lg:hidden"
          aria-label="Close navigation"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="px-4 pt-4 pb-2">
        <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 px-3 py-2.5">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Practice Workspace
          </p>
          <p className="mt-0.5 truncate text-xs font-semibold text-slate-800" title={firmName}>
            {firmName}
          </p>
        </div>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-3" aria-label="Main navigation">
        {SIDEBAR_NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            onClick={onClose}
            className={({ isActive }) =>
              `group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                isActive
                  ? 'bg-blue-50/90 text-blue-700 ring-1 ring-blue-600/15'
                  : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              }`
            }
          >
            {({ isActive }) => (
              <>
                <Icon
                  className={`h-4.5 w-4.5 shrink-0 transition ${
                    isActive ? 'text-blue-600' : 'text-slate-400 group-hover:text-slate-600'
                  }`}
                />
                <span className="flex-1">{label}</span>
                {to === '/admin/document-requests' && reviewRequestCount > 0 && (
                  <span
                    className={`inline-flex min-w-[20px] items-center justify-center rounded-full px-1.5 py-0.5 text-[11px] font-bold leading-none ${
                      isActive
                        ? 'bg-blue-600 text-white'
                        : 'bg-blue-100 text-blue-700'
                    }`}
                  >
                    {reviewRequestCount > 99 ? '99+' : reviewRequestCount}
                  </span>
                )}
              </>
            )}
          </NavLink>
        ))}
      </nav>

      <div className="border-t border-slate-100 p-4">
        <div className="rounded-xl border border-blue-100 bg-blue-50/50 p-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-blue-900">
            <ShieldCheck className="h-4 w-4 text-blue-600" />
            <span>Live Workspace</span>
          </div>
          <p className="mt-1 text-[11px] leading-relaxed text-slate-600">
            Connected to Taxora backend &amp; private Google Cloud Storage.
          </p>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Fixed Sidebar */}
      <aside className="hidden w-64 shrink-0 border-r border-slate-200/80 bg-white lg:fixed lg:inset-y-0 lg:flex lg:flex-col">
        {renderContent()}
      </aside>

      {/* Mobile Drawer */}
      {isOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs"
            onClick={onClose}
          />
          <aside className="relative z-50 flex w-72 max-w-[85vw] flex-col border-r border-slate-200 bg-white shadow-xl">
            {renderContent()}
          </aside>
        </div>
      )}
    </>
  );
}
