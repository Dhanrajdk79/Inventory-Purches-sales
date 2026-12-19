import { useEffect, useState } from 'react';
import { Outlet } from 'react-router-dom';
import { Menu, Warehouse } from 'lucide-react';
import Sidebar from './Sidebar';

function MainLayout() {
  const [mobileOpen, setMobileOpen] = useState(false);

  // Escape closes the mobile menu
  useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMobileOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mobileOpen]);

  return (
    <div className="min-h-screen bg-gray-50">
      <Sidebar mobileOpen={mobileOpen} onClose={() => setMobileOpen(false)} />

      {/* Backdrop behind the open mobile menu */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/50 md:hidden"
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Top bar on small screens */}
      <header className="sticky top-0 z-30 flex h-14 items-center gap-3 bg-slate-900 px-4 text-white shadow md:hidden">
        <button
          type="button"
          onClick={() => setMobileOpen(true)}
          aria-label="Open menu"
          aria-controls="app-sidebar"
          aria-expanded={mobileOpen}
          className="rounded-lg p-2 hover:bg-slate-800"
        >
          <Menu size={22} />
        </button>
        <Warehouse size={20} className="text-blue-400" />
        <span className="font-semibold">StockMaster</span>
      </header>

      <main
        className="min-h-screen min-w-0 overflow-x-hidden transition-[margin] duration-300 ease-in-out md:ml-[72px] md:peer-hover:ml-64"
      >
        <Outlet />
      </main>
    </div>
  );
}

export default MainLayout;
