import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Menu,
  Plus,
  Bell,
  ChevronRight,
  ChevronDown,
  UserCog,
  Building2,
  History,
  LogOut,
} from 'lucide-react';
import { useTaxora } from '../../context/TaxoraContext';
import { useAuth } from '../../context/AuthContext';
import { Dropdown } from '../ui/Dropdown';
import { formatDateTime, getInitials } from '../../utils/formatters';

const ROUTE_META = {
  '/': [{ label: 'Overview', to: '/' }],
  '/clients': [{ label: 'Clients', to: '/clients' }],
  '/documents': [{ label: 'Documents', to: '/documents' }],
  '/activity-logs': [{ label: 'Activity Logs', to: '/activity-logs' }],
  '/settings': [{ label: 'Settings', to: '/settings' }],
};

export function Header({ onOpenSidebar }) {
  const { settings, clients, activityLogs } = useTaxora();
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const adminName = user?.name || settings?.adminProfile?.fullName || 'CA Vishesh Jain';
  const adminRole = user?.role || settings?.adminProfile?.designation || 'ADMIN';
  const adminEmail = user?.email || settings?.adminProfile?.email || 'vishesh@jainassociates.in';

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  // Compute breadcrumbs
  let breadcrumbs = ROUTE_META[location.pathname];
  if (!breadcrumbs && location.pathname.startsWith('/clients/')) {
    const clientId = location.pathname.replace('/clients/', '');
    const client = clients.find((c) => c.id === clientId);
    breadcrumbs = [
      { label: 'Clients', to: '/clients' },
      { label: client?.fullName || 'Client Details', to: location.pathname },
    ];
  }
  if (!breadcrumbs && location.pathname.startsWith('/documents/')) {
    breadcrumbs = [
      { label: 'Documents', to: '/documents' },
      { label: 'Document Details', to: location.pathname },
    ];
  }
  if (!breadcrumbs) {
    breadcrumbs = [{ label: 'Overview', to: '/' }];
  }

  const pageTitle = breadcrumbs[breadcrumbs.length - 1].label;
  const recentNotifications = activityLogs.slice(0, 4);

  return (
    <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between border-b border-slate-200/80 bg-white/90 px-4 backdrop-blur-md sm:px-6 lg:px-8">
      {/* Left: Mobile Menu + Breadcrumbs */}
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          onClick={onOpenSidebar}
          className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
          aria-label="Open navigation menu"
        >
          <Menu className="h-5 w-5" />
        </button>

        <div className="min-w-0">
          <nav aria-label="Breadcrumb" className="flex items-center gap-1 text-xs text-slate-400">
            <Link to="/" className="font-medium text-slate-500 hover:text-blue-600">
              Taxora
            </Link>
            {breadcrumbs.map((crumb, idx) => {
              const isLast = idx === breadcrumbs.length - 1;
              return (
                <span key={crumb.to} className="flex items-center gap-1 min-w-0">
                  <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-300" />
                  {isLast ? (
                    <span className="truncate font-semibold text-slate-700">{crumb.label}</span>
                  ) : (
                    <Link
                      to={crumb.to}
                      className="truncate font-medium text-slate-500 hover:text-blue-600"
                    >
                      {crumb.label}
                    </Link>
                  )}
                </span>
              );
            })}
          </nav>
          <h1 className="truncate font-display text-base font-bold text-slate-900 sm:text-lg leading-tight">
            {pageTitle}
          </h1>
        </div>
      </div>

      {/* Right: Quick Upload + Notifications + Admin Profile Dropdown */}
      <div className="flex items-center gap-2 sm:gap-3">
        <button
          type="button"
          onClick={() => navigate('/documents?upload=1')}
          className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-blue-700 sm:px-3.5 sm:text-sm"
        >
          <Plus className="h-4 w-4" />
          <span className="hidden sm:inline">Upload Document</span>
          <span className="sm:hidden">Upload</span>
        </button>

        {/* Notifications Dropdown */}
        <Dropdown
          widthClass="w-80"
          trigger={
            <button
              type="button"
              className="relative rounded-xl border border-slate-200/80 bg-white p-2 text-slate-600 transition hover:bg-slate-50 hover:text-slate-900"
              aria-label="Notifications"
            >
              <Bell className="h-4.5 w-4.5" />
              {recentNotifications.length > 0 && (
                <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-blue-600 ring-2 ring-white" />
              )}
            </button>
          }
        >
          <div className="border-b border-slate-100 px-4 py-2.5">
            <p className="text-xs font-bold text-slate-900">Recent Practice Activity</p>
            <p className="text-[11px] text-slate-500">Latest mock session events</p>
          </div>
          <div className="max-h-64 divide-y divide-slate-100 overflow-y-auto">
            {recentNotifications.map((item) => (
              <div key={item.id} className="px-4 py-2.5 text-xs hover:bg-slate-50">
                <p className="font-semibold text-slate-800">
                  {item.action}
                  {item.clientName && item.clientName !== '—' ? ` · ${item.clientName}` : ''}
                </p>
                {item.documentName && item.documentName !== '—' && (
                  <p className="mt-0.5 truncate text-slate-500">{item.documentName}</p>
                )}
                <p className="mt-1 text-[10px] text-slate-400">
                  {formatDateTime(item.timestamp)}
                </p>
              </div>
            ))}
          </div>
          <div className="border-t border-slate-100 px-4 py-2">
            <Link
              to="/activity-logs"
              className="block text-center text-xs font-semibold text-blue-600 hover:text-blue-700"
            >
              View all activity logs
            </Link>
          </div>
        </Dropdown>

        <div className="hidden h-6 w-px bg-slate-200 sm:block" />

        {/* Admin Profile Dropdown */}
        <Dropdown
          widthClass="w-60"
          trigger={
            <button
              type="button"
              className="flex items-center gap-2 rounded-xl py-1 pr-2 pl-1 transition hover:bg-slate-100"
              aria-label="Admin profile menu"
            >
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900 text-xs font-bold text-white">
                {getInitials(adminName)}
              </div>
              <div className="hidden text-left md:block">
                <p className="text-xs font-semibold text-slate-900 leading-tight">{adminName}</p>
                <p className="text-[11px] text-slate-500 leading-tight">{adminRole}</p>
              </div>
              <ChevronDown className="hidden h-3.5 w-3.5 text-slate-400 md:block" />
            </button>
          }
        >
          <div className="border-b border-slate-100 px-4 py-2.5">
            <p className="truncate text-xs font-bold text-slate-900">{adminName}</p>
            <p className="truncate text-[11px] text-slate-500">{adminEmail}</p>
          </div>
          <div className="py-1">
            <button
              type="button"
              onClick={() => navigate('/settings')}
              className="flex w-full items-center gap-2.5 px-4 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <UserCog className="h-4 w-4 text-slate-400" />
              Admin Profile
            </button>
            <button
              type="button"
              onClick={() => navigate('/settings')}
              className="flex w-full items-center gap-2.5 px-4 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <Building2 className="h-4 w-4 text-slate-400" />
              Firm Information
            </button>
            <button
              type="button"
              onClick={() => navigate('/activity-logs')}
              className="flex w-full items-center gap-2.5 px-4 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <History className="h-4 w-4 text-slate-400" />
              Audit Trail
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
  );
}
