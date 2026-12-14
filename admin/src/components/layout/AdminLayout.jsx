import { useEffect, useState } from 'react';
import { Outlet } from 'react-router-dom';
import { settingsService } from '../../services/settingsService';
import { Sidebar } from './Sidebar';
import { Header } from './Header';
import { ToastContainer } from '../ui/ToastContainer';

export function AdminLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [firmName, setFirmName] = useState('Taxora Practice');

  useEffect(() => {
    let active = true;
    settingsService
      .getFirmProfile()
      .then((res) => {
        if (!active) return;
        const name = res?.firmProfile?.firmName?.trim();
        if (name) setFirmName(name);
      })
      .catch(() => {
        // Keep fallback firm name if settings fail to load
      });

    const handleProfileUpdated = (event) => {
      const name = event?.detail?.firmName?.trim();
      if (name) setFirmName(name);
    };

    window.addEventListener('taxora:firm-profile-updated', handleProfileUpdated);
    return () => {
      active = false;
      window.removeEventListener('taxora:firm-profile-updated', handleProfileUpdated);
    };
  }, []);

  return (
    <div className="flex min-h-screen bg-slate-50">
      <Sidebar
        firmName={firmName}
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col lg:pl-64">
        <Header onOpenSidebar={() => setSidebarOpen(true)} />

        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-7xl">
            <Outlet />
          </div>
        </main>
      </div>

      <ToastContainer />
    </div>
  );
}
