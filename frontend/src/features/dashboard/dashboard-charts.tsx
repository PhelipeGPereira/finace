import { Link } from '@tanstack/react-router';
import type { DashboardDto, DashboardQuery } from '@finace/shared';
import { transactionsSearchFor } from '@/lib/search';
import { BalanceEvolutionChart } from './balance-evolution-chart';
import { CategorySpendChart } from './category-spend-chart';
import { ChartCard } from './chart-card';
import { IncomeExpenseChart } from './income-expense-chart';
import { PlannedVsActualChart } from './planned-vs-actual-chart';

const DETAIL_LINK_CLASS =
  'font-medium text-fg-muted underline-offset-2 transition-colors hover:text-accent hover:underline';

function ChartDetailLink({
  to,
  search,
}: {
  to: '/lancamentos' | '/contas';
  search?: ReturnType<typeof transactionsSearchFor>;
}) {
  return (
    <Link to={to} search={search as never} className={DETAIL_LINK_CLASS}>
      Ver detalhe
    </Link>
  );
}

export function DashboardCharts({ data, query }: { data: DashboardDto; query: DashboardQuery }) {
  const base = {
    from: query.from,
    to: query.to,
    accountId: query.accountId,
    categoryId: query.categoryId,
  };

  return (
    <div className="grid gap-4 xl:grid-cols-2">
      <ChartCard
        title="Receitas × Despesas"
        description="últimos 12 meses"
        legend={[
          { label: 'Receitas', color: 'var(--income)' },
          { label: 'Despesas', color: 'var(--expense)' },
        ]}
        action={<ChartDetailLink to="/lancamentos" search={transactionsSearchFor({ ...base })} />}
      >
        <IncomeExpenseChart data={data.monthly} />
      </ChartCard>

      <ChartCard
        title="Gastos por categoria"
        description="despesas do período"
        action={
          <ChartDetailLink
            to="/lancamentos"
            search={transactionsSearchFor({ ...base, type: query.type ?? 'EXPENSE' })}
          />
        }
      >
        <CategorySpendChart data={data.byCategory} />
      </ChartCard>

      <ChartCard
        title="Evolução do saldo"
        description={data.projectionFrom ? 'real + 3 meses projetados' : '12 meses'}
        legend={[
          { label: 'Saldo real', color: 'var(--accent)' },
          ...(data.projectionFrom
            ? [{ label: 'Projeção', color: 'var(--accent)', dashed: true, dim: true }]
            : []),
        ]}
        action={<ChartDetailLink to="/contas" />}
      >
        <BalanceEvolutionChart data={data.balanceEvolution} projectionFrom={data.projectionFrom} />
      </ChartCard>

      <ChartCard
        title="Planejado × Realizado"
        description="orçamento por categoria"
        legend={[
          { label: 'Planejado', color: 'var(--fg-muted)', outlined: true, dim: true },
          { label: 'Realizado', color: 'var(--accent)' },
        ]}
      >
        <PlannedVsActualChart data={data.plannedVsActual} />
      </ChartCard>
    </div>
  );
}

export function DashboardChartsSkeleton() {
  return (
    <div className="grid gap-4 xl:grid-cols-2" aria-busy="true">
      {Array.from({ length: 4 }).map((_, index) => (
        <ChartCard key={index} title="Carregando gráfico" loading>
          {null}
        </ChartCard>
      ))}
    </div>
  );
}
