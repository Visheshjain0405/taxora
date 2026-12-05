import { useState } from 'react';
import { Outlet } from 'react-router-dom';
import { useTaxora } from '../../context/TaxoraContext';
import { Sidebar } from './Sidebar';
import { Header } from './Header';
import { ToastContainer } from '../ui/ToastContainer';

export function AdminLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const { settings } = useTaxora();

  const firmName = settings?.firmInfo?.firmName || 'Jain & Associates';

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
