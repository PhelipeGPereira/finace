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

  return (
    <div className="space-y-2">
      <div className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-1 sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 sm:pb-0 xl:grid-cols-4">
        <KpiCard
          className="min-w-[82%] snap-start sm:min-w-0"
          label="Saldo nas contas"
          valueCents={kpis.balanceCents}
          tone={kpis.balanceCents < 0 ? 'expense' : 'neutral'}
          hint="Contas que não são cartão de crédito."
          action={<DetailLink to="/contas" />}
        />
        <KpiCard
          className="min-w-[82%] snap-start sm:min-w-0"
          label="Receitas do período"
          valueCents={kpis.incomeCents}
          tone="income"
          delta={<DeltaIndicator delta={kpis.deltas.income} goodWhen="up" />}
          hint={periodHint}
          action={
            <DetailLink
              to="/lancamentos"
              search={transactionsSearchFor({ ...base, type: query.type ?? 'INCOME' })}
            />
          }
        />
        <KpiCard
          className="min-w-[82%] snap-start sm:min-w-0"
          label="Despesas do período"
          valueCents={kpis.expenseCents}
          tone="expense"
          delta={<DeltaIndicator delta={kpis.deltas.expense} goodWhen="down" />}
          hint={periodHint}
          action={
            <DetailLink
              to="/lancamentos"
              search={transactionsSearchFor({ ...base, type: query.type ?? 'EXPENSE' })}
            />
          }
        />
        <KpiCard
          className="min-w-[82%] snap-start sm:min-w-0"
          label="Resultado (entradas − saídas)"
          valueCents={kpis.resultCents}
          tone={resultTone}
          delta={<DeltaIndicator delta={kpis.deltas.result} goodWhen="up" />}
          hint="Inclui o que ainda não foi pago ou recebido."
          action={
            <DetailLink
              to="/lancamentos"
              search={transactionsSearchFor({ ...base, type: query.type })}
            />
          }
        />
        {showMore && (
          <>
            <KpiCard
              className="min-w-[82%] snap-start sm:min-w-0"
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
              className="min-w-[82%] snap-start sm:min-w-0"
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
              className="min-w-[82%] snap-start sm:min-w-0"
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
              className="min-w-[82%] snap-start sm:min-w-0"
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
