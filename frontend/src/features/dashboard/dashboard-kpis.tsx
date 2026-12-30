import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Link } from '@tanstack/react-router';
import {
  addDays,
  formatCents,
  periodLabel,
  todayCivil,
  toISO,
  type DashboardDto,
  type DashboardQuery,
  type ResolvedPeriod,
} from '@finace/shared';
import { KpiCard } from '@/components/ui/kpi-card';
import { Skeleton } from '@/components/ui/skeleton';
import { transactionsSearchFor } from '@/lib/search';
import { DeltaIndicator } from './delta-indicator';

const DETAIL_LINK_CLASS =
  'text-[11px] font-medium text-fg-muted underline-offset-2 transition-colors hover:text-accent hover:underline';

function DetailLink({
  to,
  search,
}: {
  to: '/lancamentos' | '/contas' | '/cartoes';
  search?: ReturnType<typeof transactionsSearchFor>;
}) {
  return (
    <Link to={to} search={search as never} className={DETAIL_LINK_CLASS}>
      Ver detalhe
    </Link>
  );
}

export interface DashboardKpisProps {
  data: DashboardDto | undefined;
  isPending: boolean;
  period: ResolvedPeriod;
  query: DashboardQuery;
}

export function DashboardKpis({ data, isPending, period, query }: DashboardKpisProps) {
  const [showMore, setShowMore] = useState(false);
  if (isPending || !data) {
    return (
      <div
        className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-1 sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 sm:pb-0 xl:grid-cols-4"
        aria-busy="true"
      >
        {Array.from({ length: 4 }).map((_, index) => (
          <KpiCard
            key={index}
            className="min-w-[82%] snap-start sm:min-w-0"
            label="Carregando indicador"
            hint={<Skeleton className="h-3 w-36" />}
          />
        ))}
      </div>
    );
  }

  const { kpis } = data;
  const base = {
    from: query.from,
    to: query.to,
    accountId: query.accountId,
    categoryId: query.categoryId,
  };
  const periodHint = `Pela data do lançamento · ${periodLabel(period)}`;

  const today = todayCivil();
  const upcomingFrom = toISO(today);
  const upcomingTo = toISO(addDays(today, 30));

  const resultTone = kpis.resultCents < 0 ? 'expense' : kpis.resultCents > 0 ? 'income' : 'neutral';

  const flow = [
    ['Receitas', kpis.incomeCents, 'text-income', 'up', kpis.deltas.income, query.type ?? 'INCOME'],
    [
      'Despesas',
      kpis.expenseCents,
      'text-expense',
      'down',
      kpis.deltas.expense,
      query.type ?? 'EXPENSE',
    ],
    [
      'Resultado',
      kpis.resultCents,
      resultTone === 'income'
        ? 'text-income'
        : resultTone === 'expense'
          ? 'text-expense'
          : 'text-fg',
      'up',
      kpis.deltas.result,
      query.type,
    ],
  ] as const;

  return (
    <div className="space-y-2">
      <section className="overflow-hidden rounded-lg border bg-surface">
        <div className="border-b bg-accent-subtle px-5 py-6 text-fg">
          <p className="text-sm">Você tem nas contas</p>
          <p className="text-4xl font-semibold tabular-nums tracking-tight sm:text-5xl">
            {formatCents(kpis.balanceCents)}
          </p>
          <Link to="/contas" className="text-[13px] underline underline-offset-2">
            Ver contas
          </Link>
        </div>
        <dl className="grid divide-y sm:grid-cols-3 sm:divide-x sm:divide-y-0">
          {flow.map(([label, cents, tone, goodWhen, delta, type]) => (
            <div key={label} className="space-y-1 px-5 py-4">
              <dt className="text-[13px] text-fg-muted">{label} no período</dt>
              <dd className={`text-xl font-semibold tabular-nums ${tone}`}>{formatCents(cents)}</dd>
              <DeltaIndicator delta={delta} goodWhen={goodWhen} />
              <dd>
                <DetailLink to="/lancamentos" search={transactionsSearchFor({ ...base, type })} />
              </dd>
            </div>
          ))}
        </dl>
      </section>
      <p className="text-xs text-fg-muted">
        {periodHint}. O resultado inclui o que ainda não foi pago ou recebido.
      </p>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {showMore && (
          <>
            <KpiCard
              label="A pagar no período"
              valueCents={kpis.pendingCents}
              tone={kpis.pendingCents > 0 ? 'expense' : 'muted'}
              delta={<DeltaIndicator delta={kpis.deltas.pending} goodWhen="down" />}
              hint={`${kpis.pendingCount} em aberto até o fim do período.`}
              action={
                <DetailLink
                  to="/lancamentos"
                  search={transactionsSearchFor(
                    { ...base, type: query.type ?? 'EXPENSE' },
                    { status: 'PENDING' },
                  )}
                />
              }
            />
            <KpiCard
              label="Faturas abertas"
              valueCents={kpis.openInvoicesCents}
              tone={kpis.openInvoicesCents > 0 ? 'expense' : 'muted'}
              hint={
                kpis.openInvoicesCount === 0
                  ? 'Nenhuma fatura em aberto.'
                  : `${kpis.openInvoicesCount} fatura${kpis.openInvoicesCount === 1 ? '' : 's'} em aberto.`
              }
              action={<DetailLink to="/cartoes" />}
            />
            <KpiCard
              label="Próximos vencimentos"
              valueCents={kpis.upcomingDueCents}
              tone={kpis.upcomingDueCents > 0 ? 'neutral' : 'muted'}
              hint={`Próximos 30 dias · ${kpis.upcomingDueCount} vencimento${kpis.upcomingDueCount === 1 ? '' : 's'}.`}
              action={
                <DetailLink
                  to="/lancamentos"
                  search={transactionsSearchFor(
                    {
                      from: upcomingFrom,
                      to: upcomingTo,
                      accountId: query.accountId,
                      categoryId: query.categoryId,
                      type: query.type ?? 'EXPENSE',
                    },
                    { status: 'PENDING' },
                  )}
                />
              }
            />
            <KpiCard
              label="Contas menos cartões"
              valueCents={kpis.patrimonyCents}
              tone={kpis.patrimonyCents < 0 ? 'expense' : 'neutral'}
              hint={`Disponível menos ${formatCents(kpis.cardDebtCents)} em cartões.`}
              action={<DetailLink to="/contas" />}
            />
          </>
        )}
        <p className="sr-only" aria-live="polite">
          Indicadores atualizados para {periodLabel(period)}.
        </p>
      </div>
      <Button
        variant="ghost"
        size="sm"
        aria-expanded={showMore}
        onClick={() => setShowMore((value) => !value)}
      >
        {showMore ? 'Ver menos' : 'Ver mais: contas a pagar, faturas e vencimentos'}
      </Button>
    </div>
  );
}
