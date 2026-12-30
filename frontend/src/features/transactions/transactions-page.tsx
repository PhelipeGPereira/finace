import { addDays, todayCivil } from '@finace/shared';
import { useUpdateTransaction } from '@/features/finance/hooks';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { Link, useSearch } from '@tanstack/react-router';
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  CalendarDays,
  CalendarRange,
  Download,
  Filter,
  Inbox,
  Plus,
  RefreshCw,
  Search,
  StickyNote,
  Wallet,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState, Fragment, type ReactNode } from 'react';
import {
  formatCivilDate,
  monthPeriod,
  PAYMENT_METHOD_LABELS,
  periodLabel,
  toISO,
  TX_TYPE_LABELS,
  type AccountDto,
  type CategoryDto,
  type TransactionDto,
  type TxStatusDerived,
  type TxType,
} from '@finace/shared';
import { PageHeader } from '@/components/layout/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { MoneyText, type MoneyTone } from '@/components/ui/money-text';
import { MonthPicker } from '@/components/ui/month-picker';
import { Select } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { StatusDot } from '@/components/ui/status-dot';
import {
  accountsQueryOptions,
  categoriesQueryOptions,
  tagsQueryOptions,
  transactionsQueryOptions,
  type TransactionFilters,
} from '@/features/finance/queries';
import { flattenCategories } from '@/features/categories/category-utils';
import { txTypeTone } from '@/features/finance/transaction-utils';
import { useGlobalPeriod } from '@/features/period/use-global-period';
import { cn } from '@/lib/cn';
import type { TransactionsSearch } from '@/lib/search';
import { useDebouncedValue } from '@/lib/use-debounced-value';
import { TransactionDrawer } from './transaction-drawer';

const TYPE_ICON: Record<TxType, typeof ArrowDownLeft> = {
  INCOME: ArrowDownLeft,
  EXPENSE: ArrowUpRight,
  TRANSFER: ArrowLeftRight,
};

function displayAmount(tx: TransactionDto): { value: number; tone: MoneyTone } {
  if (tx.type === 'INCOME') return { value: tx.amountCents, tone: 'income' };
  if (tx.type === 'EXPENSE') return { value: -tx.amountCents, tone: 'expense' };
  return { value: tx.amountCents, tone: 'muted' };
}

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}

function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="rounded border bg-surface-2 px-1 py-0.5 font-mono text-[10px] leading-none text-fg-muted">
      {children}
    </kbd>
  );
}

function TotalsBar({
  income,
  expense,
  net,
  count,
}: {
  income: number;
  expense: number;
  net: number;
  count: number;
}) {
  return (
    <div className="grid gap-3 rounded-lg border bg-surface p-4 sm:grid-cols-4">
      <div>
        <p className="text-xs uppercase tracking-wide text-fg-muted">Lançamentos</p>
        <p className="mt-1 text-lg font-semibold tabular text-fg">{count}</p>
      </div>
      <div>
        <p className="text-xs uppercase tracking-wide text-fg-muted">Receitas</p>
        <MoneyText value={income} tone="income" size="lg" className="mt-1 block" />
      </div>
      <div>
        <p className="text-xs uppercase tracking-wide text-fg-muted">Despesas</p>
        <MoneyText value={expense ? -expense : 0} tone="expense" size="lg" className="mt-1 block" />
      </div>
      <div>
        <p className="text-xs uppercase tracking-wide text-fg-muted">Resultado</p>
        <MoneyText
          value={net}
          tone={net < 0 ? 'expense' : net > 0 ? 'income' : 'neutral'}
          size="lg"
          className="mt-1 block"
        />
      </div>
    </div>
  );
}

function TransactionRow({ tx, onEdit }: { tx: TransactionDto; onEdit: () => void }) {
  const amount = displayAmount(tx);
  const Icon = TYPE_ICON[tx.type];
  const isTransfer = tx.type === 'TRANSFER';

  return (
    <tr
      tabIndex={0}
      onClick={onEdit}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onEdit();
        }
      }}
      className="cursor-pointer border-b transition-colors last:border-b-0 hover:bg-surface-2/60 focus-visible:bg-surface-2/60 focus-visible:outline-none"
    >
      <td className="px-4 py-2.5">
        <div className="flex items-center gap-2">
          <span
            className={cn(
              'grid size-9 shrink-0 place-items-center rounded-full bg-surface-2',
              txTypeTone(tx) === 'income' && 'text-income',
              txTypeTone(tx) === 'expense' && 'text-expense',
            )}
            // Cor da categoria no fundo; sem categoria, fica a cor do tipo.
            style={
              tx.category?.color
                ? { backgroundColor: `${tx.category.color}26`, color: tx.category.color }
                : undefined
            }
            aria-hidden
          >
            <Icon className="size-4" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-fg">{tx.description}</p>
            <div className="flex items-center gap-1.5">
              {isTransfer && tx.destinationAccount ? (
                <p className="truncate text-xs text-fg-muted">
                  {tx.account.name} → {tx.destinationAccount.name}
                </p>
              ) : (
                <p className="truncate text-xs text-fg-muted">
                  {PAYMENT_METHOD_LABELS[tx.paymentMethod]}
                </p>
              )}
              {tx.status !== 'PAID' &&
                !(tx.account.type === 'CREDIT_CARD' && tx.type === 'EXPENSE') && (
                  <span className="lg:hidden">
                    <MarkPaid id={tx.id} />
                  </span>
                )}
              {tx.notes && <StickyNote className="size-3 shrink-0 text-fg-muted" aria-hidden />}
              {tx.tags.map((tag) => (
                <Badge key={tag.id} variant="outline" className="px-1.5 py-0 text-[11px]">
                  {tag.name}
                </Badge>
              ))}
            </div>
          </div>
        </div>
      </td>

      <td className="hidden px-4 py-2.5 sm:table-cell">
        {tx.category ? (
          <span className="inline-flex items-center gap-1.5 text-[13px] text-fg-muted">
            <span
              className="size-1.5 rounded-full bg-fg-muted/50"
              style={tx.category.color ? { backgroundColor: tx.category.color } : undefined}
              aria-hidden
            />
            {tx.category.name}
          </span>
        ) : isTransfer ? (
          <span className="text-[13px] text-fg-muted">Transferência</span>
        ) : (
          <span className="text-[13px] text-fg-muted/70">Sem categoria</span>
        )}
      </td>

      <td className="hidden px-4 py-2.5 md:table-cell">
        <span className="text-[13px] text-fg-muted">{tx.account.name}</span>
      </td>

      <td className="hidden px-4 py-2.5 lg:table-cell">
        {tx.account.type === 'CREDIT_CARD' && tx.type === 'EXPENSE' ? (
          <span className="text-xs text-fg-muted">Na fatura</span>
        ) : (
          <>
            <StatusDot status={tx.status} />
            {tx.status !== 'PAID' && <MarkPaid id={tx.id} />}
          </>
        )}
      </td>

      <td className="whitespace-nowrap px-4 py-2.5 text-right">
        <MoneyText
          value={amount.value}
          tone={amount.tone}
          sign={tx.type === 'TRANSFER' ? 'auto' : 'always'}
          className="text-sm font-semibold"
        />
      </td>
    </tr>
  );
}

export function TransactionsPage() {
  const { period, setPeriod, updateSearch } = useGlobalPeriod();
  const urlSearch = useSearch({ strict: false }) as TransactionsSearch;

  const type = urlSearch.type ?? '';
  const status = urlSearch.status ?? '';
  const accountId = urlSearch.accountId ?? '';
  const categoryId = urlSearch.categoryId ?? '';
  const urlQuery = urlSearch.q ?? '';

  const explicitFrom = urlSearch.from;
  const explicitTo = urlSearch.to;
  const hasExplicitRange = Boolean(explicitFrom || explicitTo);
  const rangeFrom = explicitFrom ?? toISO(period.from);
  const rangeTo = explicitTo ?? toISO(period.to);

  const [search, setSearch] = useState(urlQuery);
  const [filtersOpen, setFiltersOpen] = useState(false);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editing, setEditing] = useState<TransactionDto | null>(null);

  const debouncedSearch = useDebouncedValue(search, 300);

  // Busca digitada → URL (com debounce); URL (limpar/voltar) → campo.
  // Só propaga quando o debounce alcançou o campo atual: evita religar um `q`
  // antigo na URL depois de "Limpar" ou de voltar no histórico.
  useEffect(() => {
    if (debouncedSearch !== search) return;
    const query = debouncedSearch.trim();
    if (query === urlQuery) return;
    updateSearch({ q: query || undefined });
  }, [debouncedSearch, search, urlQuery, updateSearch]);

  useEffect(() => {
    setSearch((current) => (current.trim() === urlQuery ? current : urlQuery));
  }, [urlQuery]);

  const filters = useMemo<TransactionFilters>(() => {
    const next: TransactionFilters = { from: rangeFrom, to: rangeTo };
    if (type) next.type = type;
    if (status) next.status = status;
    if (accountId) next.accountId = accountId;
    if (categoryId) next.categoryId = categoryId;
    const query = debouncedSearch.trim();
    if (query) next.q = query;
    return next;
  }, [rangeFrom, rangeTo, type, status, accountId, categoryId, debouncedSearch]);

  const transactions = useInfiniteQuery(transactionsQueryOptions(filters));
  const accounts = useQuery(accountsQueryOptions(true));
  const categories = useQuery(categoriesQueryOptions({ includeArchived: true }));
  const tags = useQuery(tagsQueryOptions());

  const items = transactions.data?.pages.flatMap((page) => page.items) ?? [];
  const totals = transactions.data?.pages[0]?.totals;
  const accountItems: AccountDto[] = accounts.data?.items ?? [];
  const categoryRoots: CategoryDto[] = categories.data?.items ?? [];
  const flatCategories = flattenCategories(categoryRoots);
  const tagSuggestions = (tags.data ?? []).map((tag) => tag.name);
  const activeAccounts = accountItems.filter((account) => !account.archived);

  const hasFilters = Boolean(
    type || status || accountId || categoryId || search.trim() || hasExplicitRange,
  );

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent): void {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.key.toLowerCase() !== 'n' || isTypingTarget(event.target)) return;
      if (drawerOpen) return;
      event.preventDefault();
      setEditing(null);
      setDrawerOpen(true);
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [drawerOpen]);

  // Atalho vindo de links com `?novo=1` (ex.: checklist do primeiro uso).
  const openNewFromUrl = urlSearch.novo === '1';
  useEffect(() => {
    if (!openNewFromUrl) return;
    if (accounts.isPending) return;
    if (activeAccounts.length > 0) {
      setEditing(null);
      setDrawerOpen(true);
    }
    updateSearch({ novo: undefined });
  }, [openNewFromUrl, accounts.isPending, activeAccounts.length, updateSearch]);

  function openCreate(): void {
    setEditing(null);
    setDrawerOpen(true);
  }

  function openEdit(tx: TransactionDto): void {
    setEditing(tx);
    setDrawerOpen(true);
  }

  function clearFilters(): void {
    setSearch('');
    updateSearch({
      from: undefined,
      to: undefined,
      type: undefined,
      status: undefined,
      accountId: undefined,
      categoryId: undefined,
      q: undefined,
    });
  }

  const empty = !transactions.isPending && !transactions.isError && items.length === 0;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Lançamentos"
        description="Registre aqui o que você pagou, recebeu ou transferiu entre suas contas."
        actions={
          <Button onClick={openCreate} disabled={accounts.isPending || activeAccounts.length === 0}>
            <Plus aria-hidden />
            Novo lançamento
            <Kbd>N</Kbd>
          </Button>
        }
      />

      {!accounts.isPending && activeAccounts.length === 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-pending/40 bg-pending/5 px-4 py-3">
          <p className="text-[13px] text-fg">
            Você precisa de pelo menos uma conta ativa para lançar.
          </p>
          <Link to="/contas">
            <Button variant="secondary" size="sm">
              <Wallet aria-hidden />
              Ir para contas
            </Button>
          </Link>
        </div>
      )}

      <Card className="p-3">
        <div className="flex flex-wrap items-center gap-2">
          {hasExplicitRange ? (
            <div
              className="flex h-9 items-center gap-1.5 rounded-md border bg-surface px-2.5 text-[13px] text-fg"
              aria-label={`Intervalo filtrado: ${formatCivilDate(rangeFrom)} a ${formatCivilDate(rangeTo)}`}
            >
              <CalendarRange className="size-3.5 shrink-0 text-fg-muted" aria-hidden />
              <span className="tabular whitespace-nowrap">
                {formatCivilDate(rangeFrom)} – {formatCivilDate(rangeTo)}
              </span>
              <button
                type="button"
                aria-label="Remover intervalo do painel"
                onClick={() => updateSearch({ from: undefined, to: undefined })}
                className="rounded p-0.5 text-fg-muted transition-colors hover:bg-surface-2 hover:text-fg"
              >
                <X className="size-3.5" aria-hidden />
              </button>
            </div>
          ) : period.kind === 'month' ? (
            <MonthPicker
              value={period.from}
              showAllToggle={false}
              onChange={(date) => {
                if (date) setPeriod(monthPeriod(date).param);
              }}
            />
          ) : (
            <div className="flex h-9 items-center gap-1.5 rounded-md border bg-surface px-2.5 text-[13px] text-fg">
              <CalendarDays className="size-3.5 shrink-0 text-fg-muted" aria-hidden />
              <span className="inline-block first-letter:uppercase">{periodLabel(period)}</span>
            </div>
          )}

          <div className="relative min-w-[180px] flex-1">
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-fg-muted"
              aria-hidden
            />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Buscar por descrição…"
              className="pl-8"
              aria-label="Buscar lançamentos"
            />
          </div>

          <Button
            variant={filtersOpen ? 'secondary' : 'ghost'}
            size="sm"
            aria-expanded={filtersOpen}
            onClick={() => setFiltersOpen((open) => !open)}
          >
            <Filter aria-hidden />
            Filtros
            {hasFilters && <span className="size-1.5 rounded-full bg-accent" aria-hidden />}
          </Button>

          {hasFilters && (
            <Button variant="ghost" size="sm" onClick={clearFilters}>
              <X aria-hidden />
              Limpar
            </Button>
          )}
        </div>

        {filtersOpen && (
          <div className="mt-3 grid gap-2 border-t pt-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-1">
              <label className="text-xs text-fg-muted" htmlFor="filter-type">
                Tipo
              </label>
              <Select
                id="filter-type"
                value={type}
                onChange={(event) =>
                  updateSearch({
                    type: (event.target.value || undefined) as TxType | undefined,
                  })
                }
              >
                <option value="">Todos</option>
                {(Object.keys(TX_TYPE_LABELS) as TxType[]).map((value) => (
                  <option key={value} value={value}>
                    {TX_TYPE_LABELS[value]}
                  </option>
                ))}
              </Select>
            </div>

            <div className="space-y-1">
              <label className="text-xs text-fg-muted" htmlFor="filter-status">
                Situação
              </label>
              <Select
                id="filter-status"
                value={status}
                onChange={(event) =>
                  updateSearch({
                    status: (event.target.value || undefined) as TxStatusDerived | undefined,
                  })
                }
              >
                <option value="">Todas</option>
                <option value="PAID">Pago</option>
                <option value="PENDING">Pendente</option>
                <option value="OVERDUE">Atrasado</option>
              </Select>
            </div>

            <div className="space-y-1">
              <label className="text-xs text-fg-muted" htmlFor="filter-account">
                Conta
              </label>
              <Select
                id="filter-account"
                value={accountId}
                onChange={(event) => updateSearch({ accountId: event.target.value || undefined })}
              >
                <option value="">Todas</option>
                {accountItems.map((account) => (
                  <option key={account.id} value={account.id}>
                    {account.name}
                  </option>
                ))}
              </Select>
            </div>

            <div className="space-y-1">
              <label className="text-xs text-fg-muted" htmlFor="filter-category">
                Categoria
              </label>
              <Select
                id="filter-category"
                value={categoryId}
                onChange={(event) => updateSearch({ categoryId: event.target.value || undefined })}
              >
                <option value="">Todas</option>
                {flatCategories.map(({ category, depth }) => (
                  <option key={category.id} value={category.id}>
                    {depth > 0 ? `\u00A0\u00A0${category.name}` : category.name}
                  </option>
                ))}
              </Select>
            </div>
          </div>
        )}
      </Card>

      {totals && (
        <TotalsBar
          income={totals.incomeCents}
          expense={totals.expenseCents}
          net={totals.netCents}
          count={totals.count}
        />
      )}

      <Card className="overflow-hidden">
        {transactions.isPending ? (
          <div className="space-y-2 p-4">
            {Array.from({ length: 6 }).map((_, index) => (
              <Skeleton key={index} className="h-11" />
            ))}
          </div>
        ) : transactions.isError ? (
          <EmptyState
            icon={RefreshCw}
            title="Não foi possível carregar os lançamentos"
            description="Verifique se o app está no ar e tente novamente."
            action={
              <Button variant="secondary" size="sm" onClick={() => void transactions.refetch()}>
                <RefreshCw aria-hidden />
                Tentar novamente
              </Button>
            }
          />
        ) : empty ? (
          <EmptyState
            icon={hasFilters ? Inbox : Plus}
            title={hasFilters ? 'Nenhum lançamento no filtro' : 'Comece pelo primeiro lançamento'}
            description={
              hasFilters
                ? 'Ajuste o período ou limpe os filtros para ver mais.'
                : 'Uma compra, um salário, uma transferência. Tudo entra por aqui e recalcula os saldos.'
            }
            action={
              hasFilters ? (
                <Button variant="secondary" size="sm" onClick={clearFilters}>
                  Limpar filtros
                </Button>
              ) : (
                <Button size="sm" onClick={openCreate} disabled={activeAccounts.length === 0}>
                  <Plus aria-hidden />
                  Novo lançamento
                </Button>
              )
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <caption className="sr-only">Lista de lançamentos financeiros</caption>
              <thead>
                <tr className="sr-only">
                  <th scope="col" className="px-4 py-2 font-medium">
                    Descrição
                  </th>
                  <th scope="col" className="hidden px-4 py-2 font-medium sm:table-cell">
                    Categoria
                  </th>
                  <th scope="col" className="hidden px-4 py-2 font-medium md:table-cell">
                    Conta
                  </th>
                  <th scope="col" className="hidden px-4 py-2 font-medium lg:table-cell">
                    Situação
                  </th>
                  <th scope="col" className="px-4 py-2 text-right font-medium">
                    Valor
                  </th>
                </tr>
              </thead>
              <tbody>
                {items.map((tx, index) => (
                  <Fragment key={tx.id}>
                    {tx.date !== items[index - 1]?.date && (
                      <tr className="border-b bg-surface-2/60">
                        <th
                          scope="colgroup"
                          colSpan={5}
                          className="px-4 py-1.5 text-[13px] font-semibold text-fg"
                        >
                          {dayLabel(tx.date)}
                        </th>
                      </tr>
                    )}
                    <TransactionRow tx={tx} onEdit={() => openEdit(tx)} />
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {transactions.hasNextPage && (
          <div className="flex justify-center border-t p-3">
            <Button
              variant="secondary"
              size="sm"
              loading={transactions.isFetchingNextPage}
              onClick={() => void transactions.fetchNextPage()}
            >
              <Download aria-hidden />
              Carregar mais
            </Button>
          </div>
        )}
      </Card>

      <TransactionDrawer
        open={drawerOpen}
        onOpenChange={setDrawerOpen}
        transaction={editing}
        accounts={accountItems}
        categories={categoryRoots}
        tagSuggestions={tagSuggestions}
      />
    </div>
  );
}

function MarkPaid({ id }: { id: string }) {
  const update = useUpdateTransaction();
  return (
    <Button
      variant="ghost"
      size="sm"
      loading={update.isPending}
      onClick={(event) => {
        event.stopPropagation();
        update.mutate({ id, input: { paidAt: new Date().toISOString() } });
      }}
    >
      Marcar como pago
    </Button>
  );
}

function dayLabel(iso: string): string {
  const today = todayCivil();
  if (iso === toISO(today)) return 'Hoje';
  if (iso === toISO(addDays(today, -1))) return 'Ontem';
  const text = new Intl.DateTimeFormat('pt-BR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${iso}T00:00:00Z`));
  return text.charAt(0).toUpperCase() + text.slice(1);
}
