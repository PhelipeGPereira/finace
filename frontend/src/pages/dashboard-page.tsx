import { useQuery } from '@tanstack/react-query';
import { useSearch } from '@tanstack/react-router';
import { RefreshCw } from 'lucide-react';
import { periodLabel, toISO, type DashboardQuery } from '@finace/shared';
import { PageHeader } from '@/components/layout/page-header';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { useMe } from '@/features/auth/hooks';
import { DashboardCharts, DashboardChartsSkeleton } from '@/features/dashboard/dashboard-charts';
import { DashboardFilters } from '@/features/dashboard/dashboard-filters';
import { DashboardKpis } from '@/features/dashboard/dashboard-kpis';
import { OverdueAlert } from '@/features/dashboard/overdue-alert';
import { StartHereChecklist } from '@/features/dashboard/start-here';
import { anyTransactionsQueryOptions, dashboardQueryOptions } from '@/features/finance/queries';
import { useGlobalPeriod } from '@/features/period/use-global-period';
import type { DashboardSearch } from '@/lib/search';

function capitalize(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

export function DashboardPage() {
  const { data: me } = useMe();
  const { period, updateSearch } = useGlobalPeriod();
  const search = useSearch({ strict: false }) as DashboardSearch;

  const query: DashboardQuery = {
    from: toISO(period.from),
    to: toISO(period.to),
    accountId: search.accountId,
    categoryId: search.categoryId,
    type: search.type,
  };

  const dashboard = useQuery(dashboardQueryOptions(query));
  const transactionsCheck = useQuery(anyTransactionsQueryOptions());
  const firstName = me?.user.name.split(/\s+/)[0] ?? 'você';

  const showStartHere = transactionsCheck.isSuccess && transactionsCheck.data.items.length === 0;

  return (
    <div className="space-y-5">
      <PageHeader
        title={`Olá, ${firstName}`}
        description={`${me?.workspace.name ?? 'Seu espaço'} · ${capitalize(periodLabel(period))}`}
      />

      {transactionsCheck.isPending ? (
        <div className="space-y-4" aria-busy="true">
          <DashboardKpis data={undefined} isPending period={period} query={query} />
          <DashboardChartsSkeleton />
        </div>
      ) : showStartHere ? (
        <StartHereChecklist />
      ) : (
        <>
          <OverdueAlert />
          <DashboardFilters
            search={search}
            onChange={(patch) =>
              updateSearch({
                accountId: 'accountId' in patch ? patch.accountId : search.accountId,
                categoryId: 'categoryId' in patch ? patch.categoryId : search.categoryId,
                type: 'type' in patch ? patch.type : search.type,
              })
            }
          />

          {dashboard.isError ? (
            <Card>
              <EmptyState
                icon={RefreshCw}
                title="Não foi possível carregar o painel"
                description="Verifique se o app está no ar e tente novamente. Seus lançamentos continuam salvos."
                action={
                  <Button
                    variant="secondary"
                    size="sm"
                    loading={dashboard.isFetching}
                    onClick={() => void dashboard.refetch()}
                  >
                    <RefreshCw aria-hidden />
                    Tentar novamente
                  </Button>
                }
              />
            </Card>
          ) : dashboard.isPending || !dashboard.data ? (
            <div className="space-y-4" aria-busy="true">
              <DashboardKpis data={undefined} isPending period={period} query={query} />
              <DashboardChartsSkeleton />
            </div>
          ) : (
            <div className="space-y-4">
              <DashboardKpis
                data={dashboard.data}
                isPending={false}
                period={period}
                query={query}
              />
              <DashboardCharts data={dashboard.data} query={query} />
            </div>
          )}

          <StartHereChecklist compact />
        </>
      )}
    </div>
  );
}
