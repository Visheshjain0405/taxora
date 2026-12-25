import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Bell, ChevronDown, ChevronRight, LogOut, Menu, Search, User } from 'lucide-react';
import { useSuperAdminAuth } from '../../contexts/SuperAdminAuthContext';
import { SUPER_ADMIN_NAV_ITEMS } from './Sidebar';

function getInitials(name = 'SA') {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'SA';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function Header({ onOpenMobile }) {
  const location = useLocation();
  const navigate = useNavigate();
  const { superAdmin, logout } = useSuperAdminAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const menuRef = useRef(null);

  const currentNav =
    SUPER_ADMIN_NAV_ITEMS.find((item) => location.pathname.startsWith(item.to)) ||
    SUPER_ADMIN_NAV_ITEMS[0];

  useEffect(() => {
    const handleOutsideClick = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await logout();
      setMenuOpen(false);
      navigate('/login', { replace: true });
    } finally {
      setLoggingOut(false);
    }
  };

  const displayName = superAdmin?.name || 'Super Admin';
  const displayEmail = superAdmin?.email || '';

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-slate-200/80 bg-white/95 px-4 backdrop-blur-xs sm:px-6 lg:px-8">
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          onClick={onOpenMobile}
          className="rounded-xl p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-800 lg:hidden"
          aria-label="Open navigation menu"
        >
          <Menu className="h-5 w-5" />
        </button>

        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-xs text-slate-400">
            <span>Super Admin</span>
            <ChevronRight className="h-3.5 w-3.5" />
            <span className="truncate font-medium text-slate-600">{currentNav.label}</span>
          </div>
          <h2 className="truncate font-display text-sm font-bold text-slate-900 sm:text-base">
            {currentNav.label}
          </h2>
        </div>
      </div>

      <div className="flex items-center gap-2.5 sm:gap-3">
        <div className="relative hidden md:block">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            readOnly
            placeholder="Quick search..."
            aria-label="Search"
            className="w-56 cursor-default rounded-xl border border-slate-200 bg-slate-50/70 py-1.5 pl-9 pr-3 text-xs text-slate-600 placeholder:text-slate-400 focus:outline-none lg:w-64"
          />
        </div>

        <button
          type="button"
          title="Notifications"
          aria-label="Notifications"
          className="relative rounded-xl border border-slate-200/80 bg-white p-2 text-slate-500 transition hover:bg-slate-50 hover:text-slate-800"
        >
          <Bell className="h-4.5 w-4.5" />
        </button>

        <div className="relative" ref={menuRef}>
          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            className="flex items-center gap-2 rounded-xl border border-slate-200/80 bg-white px-2.5 py-1.5 text-left transition hover:bg-slate-50"
          >
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-blue-600 text-xs font-semibold text-white">
              {getInitials(displayName)}
            </div>
            <div className="hidden sm:block">
              <p className="max-w-[140px] truncate text-xs font-semibold text-slate-800">
                {displayName}
              </p>
              <p className="max-w-[140px] truncate text-[10px] text-slate-500">
                {displayEmail || 'SUPER_ADMIN'}
              </p>
            </div>
            <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
          </button>

          {menuOpen && (
            <div className="absolute right-0 mt-2 w-60 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-lg">
              <div className="border-b border-slate-100 px-3 py-2">
                <p className="truncate text-xs font-semibold text-slate-900">{displayName}</p>
                {displayEmail && (
                  <p className="truncate text-[11px] text-slate-500">{displayEmail}</p>
                )}
                <span className="mt-1 inline-block rounded-md bg-blue-50 px-1.5 py-0.5 text-[10px] font-semibold text-blue-700">
                  SUPER_ADMIN
                </span>
              </div>
              <Link
                to="/settings"
                onClick={() => setMenuOpen(false)}
                className="mt-1 flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <User className="h-3.5 w-3.5 text-slate-400" />
                <span>Profile &amp; Settings</span>
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                disabled={loggingOut}
                className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-medium text-rose-600 hover:bg-rose-50 disabled:opacity-60"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>{loggingOut ? 'Signing out...' : 'Sign Out'}</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
