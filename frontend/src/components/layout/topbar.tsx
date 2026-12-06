import { useNavigate, useRouterState } from '@tanstack/react-router';
import { CalendarDays, ChevronDown, LogOut, Menu } from 'lucide-react';
import { formatMonthYear, todayCivil } from '@finace/shared';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ThemeToggle } from '@/components/theme/theme-toggle';
import { useLogout, useMe } from '@/features/auth/hooks';
import { titleForPath } from '@/lib/navigation';

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

const ROLE_LABELS: Record<string, string> = {
  OWNER: 'Proprietário',
  ADMIN: 'Administrador',
  MEMBER: 'Membro',
  VIEWER: 'Visitante',
};

export function Topbar({ onOpenMenu }: { onOpenMenu: () => void }) {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const { data } = useMe();
  const logout = useLogout();
  const navigate = useNavigate();

  async function handleLogout(): Promise<void> {
    try {
      await logout.mutateAsync();
    } finally {
      await navigate({ to: '/login', replace: true });
    }
  }

  return (
    <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center gap-2 border-b bg-bg/85 px-4 backdrop-blur lg:px-6">
      <Button
        variant="ghost"
        size="icon"
        className="lg:hidden"
        onClick={onOpenMenu}
        aria-label="Abrir navegação"
      >
        <Menu aria-hidden />
      </Button>

      <p className="min-w-0 flex-1 truncate text-[13px] font-medium text-fg">
        {titleForPath(pathname)}
      </p>

      <div
        className="hidden items-center gap-1.5 rounded-md border bg-surface px-2.5 py-1.5 text-[13px] text-fg-muted sm:flex"
        title="O seletor de período global chega na F1"
      >
        <CalendarDays className="size-3.5" aria-hidden />
        <span className="capitalize">{formatMonthYear(todayCivil())}</span>
      </div>

      <ThemeToggle />

      <details className="group relative">
        <summary className="flex h-9 cursor-pointer list-none items-center gap-2 rounded-md px-1.5 text-fg-muted transition-colors hover:bg-surface-2 hover:text-fg [&::-webkit-details-marker]:hidden">
          <span className="grid size-6 place-items-center rounded-full bg-accent-subtle text-xs font-semibold text-accent">
            {data ? initials(data.user.name) : '…'}
          </span>
          <span className="hidden max-w-32 truncate text-[13px] font-medium text-fg md:block">
            {data?.user.name ?? 'Conta'}
          </span>
          <ChevronDown className="size-3.5" aria-hidden />
        </summary>

        <div className="absolute right-0 top-11 z-50 w-60 rounded-lg border bg-surface p-3 shadow-xl animate-content-in">
          <div className="flex items-center justify-between gap-2">
            <p className="truncate text-[13px] font-medium text-fg">{data?.user.name}</p>
            {data?.role && <Badge variant="outline">{ROLE_LABELS[data.role] ?? data.role}</Badge>}
          </div>
          <p className="mt-0.5 truncate text-xs text-fg-muted">{data?.user.email}</p>
          <div className="my-2 h-px bg-border" />
          <Button
            variant="ghost"
            size="sm"
            className="w-full justify-start px-2"
            onClick={handleLogout}
            loading={logout.isPending}
          >
            <LogOut aria-hidden />
            Sair
          </Button>
        </div>
      </details>
    </header>
  );
}
