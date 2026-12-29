import { useQuery } from '@tanstack/react-query';
import { Filter, X } from 'lucide-react';
import { TX_TYPE_LABELS, type TxType } from '@finace/shared';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Select } from '@/components/ui/select';
import { accountsQueryOptions, categoriesQueryOptions } from '@/features/finance/queries';
import { flattenCategories } from '@/features/categories/category-utils';
import type { DashboardSearch } from '@/lib/search';

const TYPE_OPTIONS: readonly TxType[] = ['INCOME', 'EXPENSE', 'TRANSFER'];

export interface DashboardFiltersProps {
  search: DashboardSearch;
  onChange: (patch: Partial<DashboardSearch>) => void;
}

/** Filtros do painel (conta, categoria, tipo) espelhados na URL. */
export function DashboardFilters({ search, onChange }: DashboardFiltersProps) {
  const accounts = useQuery(accountsQueryOptions(true));
  const categories = useQuery(categoriesQueryOptions({ includeArchived: true }));

  const accountItems = accounts.data?.items ?? [];
  const flatCategories = flattenCategories(categories.data?.items ?? []);
  const hasFilters = Boolean(search.accountId || search.categoryId || search.type);

  return (
    <Card className="p-3">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end">
        <div className="hidden items-center gap-1.5 pb-2 text-xs font-medium uppercase tracking-wide text-fg-muted lg:flex">
          <Filter className="size-3.5" aria-hidden />
          Filtros
        </div>

        <div className="grid flex-1 gap-2 sm:grid-cols-3">
          <div className="space-y-1">
            <label className="text-xs text-fg-muted" htmlFor="dashboard-filter-account">
              Conta
            </label>
            <Select
              id="dashboard-filter-account"
              value={search.accountId ?? ''}
              onChange={(event) => onChange({ accountId: event.target.value || undefined })}
            >
              <option value="">Todas as contas</option>
              {accountItems.map((account) => (
                <option key={account.id} value={account.id}>
                  {account.name}
                </option>
              ))}
            </Select>
          </div>

          <div className="space-y-1">
            <label className="text-xs text-fg-muted" htmlFor="dashboard-filter-category">
              Categoria
            </label>
            <Select
              id="dashboard-filter-category"
              value={search.categoryId ?? ''}
              onChange={(event) => onChange({ categoryId: event.target.value || undefined })}
            >
              <option value="">Todas as categorias</option>
              {flatCategories.map(({ category, depth }) => (
                <option key={category.id} value={category.id}>
                  {depth > 0 ? `\u00A0\u00A0${category.name}` : category.name}
                </option>
              ))}
            </Select>
          </div>

          <div className="space-y-1">
            <label className="text-xs text-fg-muted" htmlFor="dashboard-filter-type">
              Tipo
            </label>
            <Select
              id="dashboard-filter-type"
              value={search.type ?? ''}
              onChange={(event) =>
                onChange({ type: (event.target.value || undefined) as TxType | undefined })
              }
            >
              <option value="">Receitas e despesas</option>
              {TYPE_OPTIONS.map((type) => (
                <option key={type} value={type}>
                  {TX_TYPE_LABELS[type]}
                </option>
              ))}
            </Select>
          </div>
        </div>

        {hasFilters && (
          <Button
            variant="ghost"
            size="sm"
            className="self-end"
            onClick={() =>
              onChange({ accountId: undefined, categoryId: undefined, type: undefined })
            }
          >
            <X aria-hidden />
            Limpar filtros
          </Button>
        )}
      </div>
    </Card>
  );
}
