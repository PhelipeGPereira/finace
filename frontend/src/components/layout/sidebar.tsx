import { useQuery } from '@tanstack/react-query';
import { Link, useRouterState } from '@tanstack/react-router';
import { X } from 'lucide-react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { Brand } from '@/components/brand';
import { DialogOverlay } from '@/components/ui/dialog';
import { meQueryOptions } from '@/features/auth/queries';
import { NAV_GROUPS, SETTINGS_ITEM } from '@/lib/navigation';
import { cn } from '@/lib/cn';

function isActive(pathname: string, to: string): boolean {
  return pathname === to || (to !== '/' && pathname.startsWith(`${to}/`));
}

function SidebarBody({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const { data } = useQuery(meQueryOptions());

  const roleLabel =
    data?.role === 'OWNER'
      ? 'Proprietário'
      : data?.role === 'ADMIN'
        ? 'Administrador'
        : data?.role === 'MEMBER'
          ? 'Membro'
          : 'Visitante';

  return (
    <div className="flex h-full flex-col">
      <div className="flex h-14 items-center px-4">
        <Brand />
      </div>

      <nav className="flex-1 overflow-y-auto px-2 py-3" aria-label="Navegação principal">
        {NAV_GROUPS.map((group) => (
          <div key={group.label} className="mb-4">
            <p className="px-2 pb-1 text-xs font-medium uppercase tracking-wide text-fg-muted/70">
              {group.label}
            </p>
            <ul className="space-y-0.5">
              {group.items.map((item) => {
                const active = isActive(pathname, item.to);
                return (
                  <li key={item.to}>
                    <Link
                      to={item.to}
                      onClick={onNavigate}
                      aria-current={active ? 'page' : undefined}
                      className={cn(
                        'flex h-8 items-center gap-2 rounded-md px-2 text-[13px] transition-colors duration-120',
                        active
                          ? 'bg-accent-subtle font-medium text-accent'
                          : 'text-fg-muted hover:bg-surface-2 hover:text-fg',
                      )}
                    >
                      <item.icon className="size-4" aria-hidden />
                      {item.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div className="border-t p-2">
        <Link
          to={SETTINGS_ITEM.to}
          onClick={onNavigate}
          aria-current={isActive(pathname, SETTINGS_ITEM.to) ? 'page' : undefined}
          className={cn(
            'flex h-8 items-center gap-2 rounded-md px-2 text-[13px] transition-colors',
            isActive(pathname, SETTINGS_ITEM.to)
              ? 'bg-accent-subtle font-medium text-accent'
              : 'text-fg-muted hover:bg-surface-2 hover:text-fg',
          )}
        >
          <SETTINGS_ITEM.icon className="size-4" aria-hidden />
          {SETTINGS_ITEM.label}
        </Link>

        <div className="mt-2 rounded-md border bg-surface px-2.5 py-2">
          <p className="truncate text-[13px] font-medium text-fg">
            {data?.workspace.name ?? 'Carregando…'}
          </p>
          <p className="truncate text-xs text-fg-muted">
            {data?.workspace.currency ?? 'BRL'} · {roleLabel}
          </p>
        </div>
      </div>
    </div>
  );
}

export function Sidebar() {
  return (
    <aside className="sticky top-0 hidden h-screen w-60 shrink-0 border-r bg-bg lg:block">
      <SidebarBody />
    </aside>
  );
}

/** Drawer de navegação no mobile. Radix garante foco preso e Esc. */
export function MobileSidebar({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogOverlay />
        <DialogPrimitive.Content className="fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r bg-bg shadow-xl animate-content-in">
          <DialogPrimitive.Title className="sr-only">Navegação</DialogPrimitive.Title>
          <DialogPrimitive.Description className="sr-only">
            Escolha uma seção do Finace.
          </DialogPrimitive.Description>
          <SidebarBody onNavigate={() => onOpenChange(false)} />
          <DialogPrimitive.Close
            className="absolute right-2 top-3 rounded-md p-1.5 text-fg-muted transition-colors hover:bg-surface-2 hover:text-fg"
            aria-label="Fechar navegação"
          >
            <X className="size-4" aria-hidden />
          </DialogPrimitive.Close>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
