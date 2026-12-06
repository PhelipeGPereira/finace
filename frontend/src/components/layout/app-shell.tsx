import { Outlet } from '@tanstack/react-router';
import { useState } from 'react';
import { Sidebar, MobileSidebar } from './sidebar';
import { Topbar } from './topbar';
import { useUnauthorizedRedirect } from '@/features/auth/use-unauthorized';

export function AppShell() {
  const [menuOpen, setMenuOpen] = useState(false);
  useUnauthorizedRedirect();

  return (
    <div className="flex min-h-screen bg-bg">
      <Sidebar />
      <MobileSidebar open={menuOpen} onOpenChange={setMenuOpen} />

      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar onOpenMenu={() => setMenuOpen(true)} />
        <main className="mx-auto w-full max-w-[1200px] flex-1 px-4 py-6 lg:px-8 lg:py-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
