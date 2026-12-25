import { useCallback, useEffect, useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  FileText,
  ClipboardList,
  User,
  LogOut,
  Menu,
  X,
  ShieldCheck,
  ChevronDown,
  Bell,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { documentRequestService } from '../../services/documentRequestService';
import { BrandLogo } from '../BrandLogo';
import { Dropdown } from '../ui/Dropdown';
import { ToastContainer } from '../ui/ToastContainer';
import { NotificationBell } from '../client-portal/NotificationBell';
import { getInitials } from '../../utils/formatters';

const CLIENT_NAV_ITEMS = [
  { to: '/client/portal', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/client/documents', label: 'My Documents', icon: FileText },
  { to: '/client/document-requests', label: 'Document Requests', icon: ClipboardList },
  { to: '/client/notifications', label: 'Notifications', icon: Bell },
  { to: '/client/profile', label: 'My Profile', icon: User },
];

export function ClientPortalLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [pendingRequestCount, setPendingRequestCount] = useState(0);
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const clientName = user?.name || 'Client';
  const clientEmail = user?.email || '';

  const loadRequestCount = useCallback(async () => {
    try {
      const res = await documentRequestService.listClientRequests({ page: 1, limit: 1 });
      const s = res?.summary || {};
      const count = (s.pending || 0) + (s.overdue || 0) + (s.revisionRequested || 0);
      setPendingRequestCount(count);
    } catch {
      // Ignore sidebar badge fetch errors silently
    }
  }, []);

  useEffect(() => {
    loadRequestCount();
    const handleRefresh = () => loadRequestCount();
    window.addEventListener('taxora:requests-updated', handleRefresh);
    window.addEventListener('focus', handleRefresh);
    return () => {
      window.removeEventListener('taxora:requests-updated', handleRefresh);
      window.removeEventListener('focus', handleRefresh);
    };
  }, [loadRequestCount]);

  const handleLogout = async () => {
    await logout();
    navigate('/client/login', { replace: true });
  };

  const renderSidebar = () => (
    <div className="flex h-full flex-col bg-white">
      <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
        <BrandLogo showTagline />
        <button
          type="button"
          onClick={() => setSidebarOpen(false)}
          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 lg:hidden"
          aria-label="Close navigation"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="px-4 pt-4 pb-2">
        <div className="rounded-xl border border-blue-100 bg-blue-50/50 px-3 py-2.5">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-blue-700">
            Client Portal
          </p>
          <p className="mt-0.5 truncate text-xs font-semibold text-slate-800">{clientName}</p>
        </div>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-3" aria-label="Client navigation">
        {CLIENT_NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            onClick={() => setSidebarOpen(false)}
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
                {to === '/client/document-requests' && pendingRequestCount > 0 && (
                  <span
                    className={`inline-flex min-w-[20px] items-center justify-center rounded-full px-1.5 py-0.5 text-[11px] font-bold leading-none ${
                      isActive
                        ? 'bg-blue-600 text-white'
                        : 'bg-blue-100 text-blue-700'
                    }`}
                  >
                    {pendingRequestCount > 99 ? '99+' : pendingRequestCount}
                  </span>
                )}
              </>
            )}
          </NavLink>
        ))}

        <button
          type="button"
          onClick={handleLogout}
          className="group flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-medium text-rose-600 transition hover:bg-rose-50"
        >
          <LogOut className="h-4.5 w-4.5 shrink-0 text-rose-500" />
          <span>Logout</span>
        </button>
      </nav>

      <div className="border-t border-slate-100 p-4">
        <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-800">
            <ShieldCheck className="h-4 w-4 text-blue-600" />
            <span>Private Vault Access</span>
          </div>
          <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
            Your documents are encrypted and accessible only via short-lived secure links.
          </p>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-slate-50">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 border-r border-slate-200/80 bg-white lg:fixed lg:inset-y-0 lg:flex lg:flex-col">
        {renderSidebar()}
      </aside>

      {/* Mobile Drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs"
            onClick={() => setSidebarOpen(false)}
          />
          <aside className="relative z-50 flex w-72 max-w-[85vw] flex-col border-r border-slate-200 bg-white shadow-xl">
            {renderSidebar()}
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col lg:pl-64">
        <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between border-b border-slate-200/80 bg-white/90 px-4 backdrop-blur-md sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
              aria-label="Open navigation menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div>
              <p className="text-xs font-medium text-slate-500">Welcome back,</p>
              <p className="font-display text-sm font-bold text-slate-900 sm:text-base leading-tight">
                {clientName}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <NotificationBell />
            <Dropdown
            widthClass="w-56"
            trigger={
              <button
                type="button"
                className="flex items-center gap-2 rounded-xl py-1 pr-2 pl-1 transition hover:bg-slate-100"
                aria-label="Client profile menu"
              >
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600 text-xs font-bold text-white">
                  {getInitials(clientName)}
                </div>
                <div className="hidden text-left md:block">
                  <p className="text-xs font-semibold text-slate-900 leading-tight">{clientName}</p>
                  <p className="text-[11px] text-slate-500 leading-tight">Client Portal</p>
                </div>
                <ChevronDown className="hidden h-3.5 w-3.5 text-slate-400 md:block" />
              </button>
            }
          >
            <div className="border-b border-slate-100 px-4 py-2.5">
              <p className="truncate text-xs font-bold text-slate-900">{clientName}</p>
              <p className="truncate text-[11px] text-slate-500">{clientEmail}</p>
            </div>
            <div className="py-1">
              <button
                type="button"
                onClick={() => navigate('/client/profile')}
                className="flex w-full items-center gap-2.5 px-4 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <User className="h-4 w-4 text-slate-400" />
                My Profile
              </button>
              <button
                type="button"
                onClick={() => navigate('/client/documents')}
                className="flex w-full items-center gap-2.5 px-4 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <FileText className="h-4 w-4 text-slate-400" />
                My Documents
              </button>
            </div>
            <div className="border-t border-slate-100 py-1">
              <button
                type="button"
                onClick={handleLogout}
                className="flex w-full items-center gap-2.5 px-4 py-2 text-left text-xs font-semibold text-rose-600 hover:bg-rose-50"
              >
                <LogOut className="h-4 w-4" />
                Sign Out
              </button>
            </div>
          </Dropdown>
          </div>
        </header>

        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-6xl">
            <Outlet />
          </div>
        </main>
      </div>

      <ToastContainer />
    </div>
  );
}
