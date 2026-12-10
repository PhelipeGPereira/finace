import { useNavigate } from '@tanstack/react-router';
import { LogOut, Monitor, Moon, Sun } from 'lucide-react';
import type { ReactNode } from 'react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/layout/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useTheme, type Theme } from '@/components/theme/theme-provider';
import { useLogout, useMe } from '@/features/auth/hooks';
import { CategoriesSection } from '@/features/categories/categories-section';
import { cn } from '@/lib/cn';

const ROLE_LABELS: Record<string, string> = {
  OWNER: 'Proprietário',
  ADMIN: 'Administrador',
  MEMBER: 'Membro',
  VIEWER: 'Visitante',
};

const THEMES: Array<{ value: Theme; label: string; icon: typeof Sun }> = [
  { value: 'light', label: 'Claro', icon: Sun },
  { value: 'dark', label: 'Escuro', icon: Moon },
  { value: 'system', label: 'Sistema', icon: Monitor },
];

function InfoRow({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 border-b py-2.5 last:border-b-0">
      <span className="text-[13px] text-fg-muted">{label}</span>
      <span className="min-w-0 truncate text-[13px] font-medium text-fg">{value}</span>
    </div>
  );
}

export function SettingsPage() {
  const { data } = useMe();
  const { theme, setTheme } = useTheme();
  const logout = useLogout();
  const navigate = useNavigate();

  async function handleLogout(): Promise<void> {
    try {
      await logout.mutateAsync();
      toast.success('Sessão encerrada.');
    } finally {
      await navigate({ to: '/login', replace: true });
    }
  }

  return (
    <div className="max-w-5xl space-y-6">
      <PageHeader
        title="Configurações"
        description="Conta, espaço de trabalho e preferências deste navegador."
      />

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Perfil</CardTitle>
          </CardHeader>
          <CardContent className="pt-0">
            {data ? (
              <>
                <InfoRow label="Nome" value={data.user.name} />
                <InfoRow label="E-mail" value={data.user.email} />
                <InfoRow
                  label="Papel"
                  value={<Badge variant="outline">{ROLE_LABELS[data.role] ?? data.role}</Badge>}
                />
              </>
            ) : (
              <div className="space-y-2 py-1">
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-2/3" />
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Espaço de trabalho</CardTitle>
          </CardHeader>
          <CardContent className="pt-0">
            {data ? (
              <>
                <InfoRow label="Nome" value={data.workspace.name} />
                <InfoRow label="Moeda" value={data.workspace.currency} />
                <InfoRow label="Fuso horário" value={data.workspace.timezone} />
              </>
            ) : (
              <div className="space-y-2 py-1">
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-1/2" />
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <CategoriesSection />

      <Card>
        <CardHeader>
          <CardTitle>Aparência</CardTitle>
          <p className="text-[13px] text-fg-muted">
            O tema é salvo neste navegador. Valores positivos e negativos mantêm o mesmo significado
            em ambos.
          </p>
        </CardHeader>
        <CardContent>
          <div role="radiogroup" aria-label="Tema" className="grid gap-2 sm:grid-cols-3">
            {THEMES.map((option) => {
              const selected = theme === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => setTheme(option.value)}
                  className={cn(
                    'flex items-center gap-2 rounded-md border px-3 py-2.5 text-[13px] transition-colors',
                    selected
                      ? 'border-accent bg-accent-subtle font-medium text-accent'
                      : 'bg-surface text-fg-muted hover:bg-surface-2 hover:text-fg',
                  )}
                >
                  <option.icon className="size-4" aria-hidden />
                  {option.label}
                </button>
              );
            })}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Sessão</CardTitle>
          <p className="text-[13px] text-fg-muted">
            Você está autenticado por cookie seguro. Sair encerra a sessão também no servidor.
          </p>
        </CardHeader>
        <CardContent>
          <Button variant="secondary" onClick={handleLogout} loading={logout.isPending}>
            <LogOut aria-hidden />
            Sair da conta
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
