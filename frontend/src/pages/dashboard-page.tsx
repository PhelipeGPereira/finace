import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import {
  ArrowLeftRight,
  BarChart3,
  CreditCard,
  Database,
  LayoutDashboard,
  RefreshCw,
  Server,
  Table2,
  Target,
  Wallet,
} from 'lucide-react';
import { formatMonthYear, todayCivil } from '@finace/shared';
import { PageHeader } from '@/components/layout/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { useMe } from '@/features/auth/hooks';
import { fetchSystemStatus } from '@/lib/api';
import { cn } from '@/lib/cn';

const MODULES = [
  { to: '/lancamentos', label: 'Lançamentos', icon: ArrowLeftRight, phase: 'F1', ready: true },
  { to: '/contas', label: 'Contas', icon: Wallet, phase: 'F1', ready: true },
  { to: '/cartoes', label: 'Cartões', icon: CreditCard, phase: 'F2', ready: false },
  { to: '/relatorios', label: 'Relatórios', icon: BarChart3, phase: 'F6', ready: false },
  { to: '/planilha', label: 'Planilha', icon: Table2, phase: 'F5', ready: false },
  { to: '/orcamentos', label: 'Orçamentos', icon: Target, phase: 'F6', ready: false },
] as const;

function StatusRow({
  label,
  ok,
  detail,
}: {
  label: string;
  ok: boolean | undefined;
  detail: string;
}) {
  return (
    <div className="flex items-center justify-between gap-3 border-b px-4 py-3 last:border-b-0">
      <div className="min-w-0">
        <p className="text-[13px] font-medium text-fg">{label}</p>
        <p className="truncate text-xs text-fg-muted">{detail}</p>
      </div>
      {ok === undefined ? (
        <Skeleton className="h-5 w-16 rounded-full" />
      ) : (
        <Badge variant={ok ? 'income' : 'expense'}>{ok ? 'Operacional' : 'Indisponível'}</Badge>
      )}
    </div>
  );
}

export function DashboardPage() {
  const { data: me } = useMe();
  const status = useQuery({
    queryKey: ['system', 'status'],
    queryFn: fetchSystemStatus,
    refetchInterval: 30_000,
    refetchOnWindowFocus: false,
  });

  const firstName = me?.user.name.split(/\s+/)[0] ?? 'você';

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Olá, ${firstName}`}
        description={`${me?.workspace.name ?? 'Seu espaço'} · ${formatMonthYear(todayCivil())}`}
        actions={
          <Button
            variant="secondary"
            size="sm"
            onClick={() => void status.refetch()}
            loading={status.isFetching}
          >
            <RefreshCw aria-hidden />
            Verificar ambiente
          </Button>
        }
      />

      <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <Card>
          <CardHeader className="flex-row items-center justify-between gap-2">
            <div className="space-y-1">
              <CardTitle>Seu mês começa aqui</CardTitle>
              <p className="text-[13px] text-fg-muted">
                Os KPIs e gráficos chegam na F4, ligados aos dados reais dos lançamentos.
              </p>
            </div>
            <LayoutDashboard className="size-5 shrink-0 text-fg-muted" aria-hidden />
          </CardHeader>
          <CardContent>
            <div className="rounded-md border border-dashed bg-surface-2/40">
              <EmptyState
                icon={LayoutDashboard}
                title="Ainda sem números para mostrar"
                description="Na F4 este espaço recebe saldo das contas, entradas e saídas do mês, faturas em aberto, orçamento consumido e a evolução dos últimos meses — tudo vindo das mesmas consultas dos relatórios."
                action={
                  <Link to="/lancamentos">
                    <Button variant="secondary" size="sm">
                      Ir para lançamentos
                    </Button>
                  </Link>
                }
              />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Ambiente</CardTitle>
            <p className="text-[13px] text-fg-muted">Verificação ao vivo da API e do PostgreSQL.</p>
          </CardHeader>
          <CardContent className="p-0">
            <div className="border-t">
              <StatusRow label="API" ok={status.data?.api} detail="NestJS · Fastify · /api/v1" />
              <StatusRow
                label="Banco de dados"
                ok={status.data?.database}
                detail="PostgreSQL 16 · Prisma"
              />
            </div>
            <div className="flex items-center gap-2 border-t px-4 py-2.5 text-xs text-fg-muted">
              <Server className="size-3.5" aria-hidden />
              <span>
                {status.data ? (
                  <>
                    Última verificação{' '}
                    <time dateTime={status.data.checkedAt.toISOString()}>
                      {status.data.checkedAt.toLocaleTimeString('pt-BR')}
                    </time>
                  </>
                ) : (
                  'Verificando…'
                )}
              </span>
              <Database className="ml-auto size-3.5" aria-hidden />
            </div>
          </CardContent>
        </Card>
      </div>

      <section className="space-y-3">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="text-[13px] font-medium uppercase tracking-wide text-fg-muted">Módulos</h2>
          <p className="text-xs text-fg-muted">F1 entregue · próximas fases abaixo</p>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {MODULES.map((module) => (
            <Link
              key={module.to}
              to={module.to}
              className={cn(
                'group flex items-center gap-3 rounded-lg border bg-surface px-4 py-3.5',
                'transition-colors hover:border-accent/40 hover:bg-surface-2/60',
              )}
            >
              <span className="grid size-9 shrink-0 place-items-center rounded-md bg-accent-subtle text-accent">
                <module.icon className="size-4" aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[13px] font-medium text-fg">{module.label}</span>
                <span className="block text-xs text-fg-muted">
                  {module.ready ? 'Disponível agora' : `Planejado para ${module.phase}`}
                </span>
              </span>
              <span className="text-xs font-medium text-fg-muted transition-colors group-hover:text-accent">
                Abrir
              </span>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
