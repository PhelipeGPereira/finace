import { useQuery } from '@tanstack/react-query';
import { Link, useSearch } from '@tanstack/react-router';
import {
  AlertTriangle,
  CalendarDays,
  CalendarRange,
  CheckCircle2,
  Columns3,
  Download,
  Filter,
  Inbox,
  Landmark,
  Monitor,
  Plus,
  RefreshCw,
  Search,
  Tag,
  Trash2,
  Undo2,
  Wallet,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import {
  formatCents,
  formatCivilDate,
  monthPeriod,
  periodLabel,
  toISO,
  TX_TYPE_LABELS,
  type ExportFormat,
  type ExportTransactionsQuery,
  type SpreadsheetQuery,
  type SpreadsheetSort,
  type TransactionDto,
  type TransactionTotalsDto,
  type TxStatusDerived,
  type TxType,
} from '@finace/shared';
import { PageHeader } from '@/components/layout/page-header';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { MoneyText } from '@/components/ui/money-text';
import { MonthPicker } from '@/components/ui/month-picker';
import { Select } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { StatusDot } from '@/components/ui/status-dot';
import { useMe } from '@/features/auth/hooks';
import { flattenCategories } from '@/features/categories/category-utils';
import {
  accountsQueryOptions,
  categoriesQueryOptions,
  spreadsheetQueryOptions,
} from '@/features/finance/queries';
import { useGlobalPeriod } from '@/features/period/use-global-period';
import { downloadTransactionsExport } from '@/lib/api';
import { cn } from '@/lib/cn';
import type { SpreadsheetSearch } from '@/lib/search';
import { useDebouncedValue } from '@/lib/use-debounced-value';
import { useMediaQuery } from '@/lib/use-media-query';
import { ActiveCellStore } from './spreadsheet-cell';
import { PasteDialog } from './paste-dialog';
import { SpreadsheetGrid } from './spreadsheet-grid';
import {
  COLUMN_META,
  COLUMN_ORDER,
  buildEditContext,
  rowHasErrors,
  type DataColumnId,
} from './spreadsheet-model';
import { apiErrorMessage, useSpreadsheetEditor, type CellErrors } from './use-spreadsheet-editor';
import { useWorkspaceColumns } from './use-spreadsheet-prefs';

const GRID_LIMIT = 5000;
const MOBILE_LIMIT = 200;
const EMPTY_ITEMS: TransactionDto[] = [];

function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="rounded border bg-surface px-1 py-0.5 font-mono text-[10px] leading-none text-fg-muted">
      {children}
    </kbd>
  );
}

function TotalsFooter({
  totals,
  totalRows,
}: {
  totals: TransactionTotalsDto | undefined;
  totalRows: number;
}) {
  const income = totals?.incomeCents ?? 0;
  const expense = totals?.expenseCents ?? 0;
  const net = totals?.netCents ?? 0;

  return (
    <div
      role="group"
      aria-label="Totais das linhas filtradas"
      className="border-t bg-surface-2/50 px-4 py-2.5"
    >
      <div className="flex flex-wrap items-baseline gap-x-6 gap-y-1.5">
        <span className="text-[11px] font-medium uppercase tracking-wide text-fg-muted">
          Totais do filtro
        </span>
        <span className="text-xs text-fg-muted">
          {totalRows} {totalRows === 1 ? 'linha' : 'linhas'}
        </span>
        <span className="inline-flex items-baseline gap-1.5 text-xs text-fg-muted">
          Receitas
          <MoneyText value={income} tone="income" size="sm" className="font-semibold" />
        </span>
        <span className="inline-flex items-baseline gap-1.5 text-xs text-fg-muted">
          Despesas
          <MoneyText value={-expense} tone="expense" size="sm" className="font-semibold" />
        </span>
        <span
          className="inline-flex items-baseline gap-1.5 text-xs text-fg-muted"
          title="Receitas menos despesas das linhas filtradas"
        >
          Resultado / saldo
          <MoneyText
            value={net}
            tone={net < 0 ? 'expense' : net > 0 ? 'income' : 'neutral'}
            size="sm"
            className="font-semibold"
          />
        </span>
      </div>
    </div>
  );
}

function MobileList({
  rows,
  errors,
  totalRows,
}: {
  rows: TransactionDto[];
  errors: Record<string, CellErrors>;
  totalRows: number;
}) {
  const visibleRows = rows.slice(0, MOBILE_LIMIT);
  return (
    <div className="space-y-3 p-3">
      <div className="flex items-start gap-2 rounded-lg border border-pending/40 bg-pending/5 px-3 py-2.5 text-[13px] text-fg">
        <Monitor className="mt-0.5 size-4 shrink-0 text-pending" aria-hidden />
        <p>
          A planilha completa, com edição por teclado, é melhor no desktop. Aqui você vê os mesmos
          lançamentos em lista
          {rows.length > MOBILE_LIMIT ? ` (primeiros ${MOBILE_LIMIT})` : ''}.
        </p>
      </div>
      {rows.length === 0 ? (
        <p className="px-1 py-6 text-center text-[13px] text-fg-muted">
          Nenhum lançamento neste filtro.
        </p>
      ) : (
        <ul className="space-y-2">
          {visibleRows.map((tx) => {
            const hasError = rowHasErrors(errors[tx.id]);
            const signed =
              tx.type === 'INCOME'
                ? tx.amountCents
                : tx.type === 'EXPENSE'
                  ? -tx.amountCents
                  : tx.amountCents;
            const tone =
              tx.type === 'INCOME' ? 'income' : tx.type === 'EXPENSE' ? 'expense' : 'muted';
            return (
              <li
                key={tx.id}
                className={cn(
                  'rounded-lg border px-3 py-2.5',
                  tx.status === 'OVERDUE'
                    ? 'border-expense/40 bg-expense/5'
                    : tx.status === 'PENDING'
                      ? 'border-pending/40 bg-pending/5'
                      : 'border-border',
                )}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-[13px] font-medium text-fg">
                      {tx.description || 'Sem descrição'}
                    </p>
                    <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-fg-muted">
                      <span className="tabular">{formatCivilDate(tx.date)}</span>
                      <span aria-hidden>·</span>
                      <span>
                        {tx.category?.name ??
                          (tx.type === 'TRANSFER' ? 'Transferência' : 'Sem categoria')}
                      </span>
                      <span aria-hidden>·</span>
                      <span>{tx.account.name}</span>
                    </p>
                  </div>
                  <MoneyText
                    value={signed}
                    tone={tone}
                    sign={tx.type === 'TRANSFER' ? 'auto' : 'always'}
                    size="sm"
                    className="shrink-0 font-medium"
                  />
                </div>
                <div className="mt-1.5 flex items-center justify-between gap-2 text-xs">
                  <StatusDot status={tx.status} />
                  {hasError && (
                    <span className="rounded bg-expense/10 px-1 text-[10px] font-medium text-expense">
                      com erro
                    </span>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {rows.length > MOBILE_LIMIT && (
        <p className="px-1 text-center text-xs text-fg-muted">
          Mostrando {MOBILE_LIMIT} de {totalRows} linhas no filtro. Use filtros ou exporte para ver
          todas.
        </p>
      )}
    </div>
  );
}

export function SpreadsheetPage() {
  const { period, setPeriod, updateSearch } = useGlobalPeriod();
  const urlSearch = useSearch({ strict: false }) as SpreadsheetSearch;

  const type = urlSearch.type ?? '';
  const status = urlSearch.status ?? '';
  const accountId = urlSearch.accountId ?? '';
  const categoryId = urlSearch.categoryId ?? '';
  const urlQuery = urlSearch.q ?? '';
  const sort: SpreadsheetSort = urlSearch.sort ?? 'date';
  const direction = urlSearch.direction ?? 'desc';

  const explicitFrom = urlSearch.from;
  const explicitTo = urlSearch.to;
  const hasExplicitRange = Boolean(explicitFrom || explicitTo);
  const rangeFrom = explicitFrom ?? toISO(period.from);
  const rangeTo = explicitTo ?? toISO(period.to);

  const [search, setSearch] = useState(urlQuery);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [columnsOpen, setColumnsOpen] = useState(false);
  const [exporting, setExporting] = useState<ExportFormat | null>(null);
  const isDesktop = useMediaQuery('(min-width: 1024px)');

  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const anchorRef = useRef<number | null>(null);
  const [bulkCategoryOpen, setBulkCategoryOpen] = useState(false);
  const [bulkAccountOpen, setBulkAccountOpen] = useState(false);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  const [bulkCategoryId, setBulkCategoryId] = useState('');
  const [bulkAccountId, setBulkAccountId] = useState('');

  const storeRef = useRef<ActiveCellStore | null>(null);
  if (!storeRef.current) storeRef.current = new ActiveCellStore();
  const activeStore = storeRef.current;

  const debouncedSearch = useDebouncedValue(search, 300);

  // Busca digitada → URL (com debounce); URL (limpar/voltar) → campo.
  useEffect(() => {
    if (debouncedSearch !== search) return;
    const query = debouncedSearch.trim();
    if (query === urlQuery) return;
    updateSearch({ q: query || undefined });
  }, [debouncedSearch, search, urlQuery, updateSearch]);

  useEffect(() => {
    setSearch((current) => (current.trim() === urlQuery ? current : urlQuery));
  }, [urlQuery]);

  const query = useMemo<SpreadsheetQuery>(() => {
    const next: SpreadsheetQuery = {
      from: rangeFrom,
      to: rangeTo,
      limit: GRID_LIMIT,
      sort,
      direction,
    };
    const q = debouncedSearch.trim();
    if (type) next.type = type;
    if (status) next.status = status;
    if (accountId) next.accountId = accountId;
    if (categoryId) next.categoryId = categoryId;
    if (q) next.q = q;
    return next;
  }, [rangeFrom, rangeTo, sort, direction, type, status, accountId, categoryId, debouncedSearch]);

  const me = useMe();
  const spreadsheet = useQuery(spreadsheetQueryOptions(query));
  const accounts = useQuery(accountsQueryOptions(true));
  const categories = useQuery(categoriesQueryOptions({ includeArchived: true }));
  const columns = useWorkspaceColumns(me.data?.workspace.id);

  const items = spreadsheet.data?.items ?? EMPTY_ITEMS;
  const totals = spreadsheet.data?.totals;
  const totalRows = spreadsheet.data?.totalRows ?? items.length;
  const limited = spreadsheet.data?.limited ?? false;

  const accountItems = useMemo(() => accounts.data?.items ?? [], [accounts.data]);
  const flatCategories = useMemo(
    () => flattenCategories(categories.data?.items ?? []),
    [categories.data],
  );
  const activeAccounts = useMemo(
    () => accountItems.filter((account) => !account.archived),
    [accountItems],
  );
  const ctx = useMemo(
    () => buildEditContext(accountItems, flatCategories),
    [accountItems, flatCategories],
  );
  const defaultAccountId = activeAccounts[0]?.id ?? '';
  const canCreate = Boolean(defaultAccountId) && accounts.isSuccess && Boolean(me.data);

  const editor = useSpreadsheetEditor({ items, totals, ctx, defaultAccountId, canCreate });
  const rows = editor.displayRows;

  const rowsRef = useRef(rows);
  rowsRef.current = rows;

  // Remove da seleção ids que saíram do filtro.
  useEffect(() => {
    setSelected((prev) => {
      if (prev.size === 0) return prev;
      const ids = new Set(items.map((tx) => tx.id));
      let changed = false;
      const next = new Set<string>();
      for (const id of prev) {
        if (ids.has(id)) next.add(id);
        else changed = true;
      }
      return changed ? next : prev;
    });
  }, [items]);

  const clearSelection = useCallback(() => {
    anchorRef.current = null;
    setSelected((prev) => (prev.size === 0 ? prev : new Set()));
  }, []);

  const toggleRow = useCallback((rowId: string, rowIndex: number, shiftKey: boolean) => {
    setSelected((prev) => {
      const next = new Set(prev);
      const anchor = anchorRef.current;
      const currentRows = rowsRef.current;
      if (
        shiftKey &&
        anchor !== null &&
        anchor >= 0 &&
        anchor < currentRows.length &&
        rowIndex >= 0 &&
        rowIndex < currentRows.length
      ) {
        const start = Math.min(anchor, rowIndex);
        const end = Math.max(anchor, rowIndex);
        for (let index = start; index <= end; index += 1) {
          const tx = currentRows[index];
          if (tx) next.add(tx.id);
        }
        return next;
      }
      if (next.has(rowId)) next.delete(rowId);
      else next.add(rowId);
      anchorRef.current = rowIndex;
      return next;
    });
  }, []);

  const selectAll = useCallback(() => {
    anchorRef.current = 0;
    setSelected(new Set(rowsRef.current.map((tx) => tx.id)));
  }, []);

  const selectedIds = useMemo(() => [...selected], [selected]);

  const handleSort = useCallback(
    (column: DataColumnId) => {
      const sortable = COLUMN_META[column].sortable;
      if (!sortable) return;
      const nextDirection = sort === sortable ? (direction === 'asc' ? 'desc' : 'asc') : 'asc';
      updateSearch({ sort: sortable, direction: nextDirection });
    },
    [sort, direction, updateSearch],
  );

  const hasFilters = Boolean(
    type || status || accountId || categoryId || search.trim() || hasExplicitRange,
  );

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

  function handleExport(format: ExportFormat): void {
    if (exporting) return;
    setExporting(format);
    const request: ExportTransactionsQuery = {
      from: query.from,
      to: query.to,
      sort: query.sort,
      direction: query.direction,
      format,
    };
    if (query.type) request.type = query.type;
    if (query.status) request.status = query.status;
    if (query.accountId) request.accountId = query.accountId;
    if (query.categoryId) request.categoryId = query.categoryId;
    if (query.q) request.q = query.q;

    void downloadTransactionsExport(request)
      .then(({ blob, filename }) => {
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = filename;
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
        toast.success(`Exportação pronta: ${filename}`);
      })
      .catch((error: unknown) => {
        toast.error('Não foi possível exportar a planilha.', {
          description: apiErrorMessage(error),
        });
      })
      .finally(() => setExporting(null));
  }

  async function handleBulkCategory(): Promise<void> {
    const ok = await editor.bulkUpdate(selectedIds, {
      categoryId: bulkCategoryId ? bulkCategoryId : null,
    });
    if (ok) {
      setBulkCategoryOpen(false);
      clearSelection();
    }
  }

  async function handleBulkAccount(): Promise<void> {
    if (!bulkAccountId) return;
    const ok = await editor.bulkUpdate(selectedIds, { accountId: bulkAccountId });
    if (ok) {
      setBulkAccountOpen(false);
      clearSelection();
    }
  }

  async function handleBulkMarkPaid(): Promise<void> {
    const ok = await editor.bulkUpdate(selectedIds, { markPaid: true });
    if (ok) clearSelection();
  }

  async function handleBulkDelete(): Promise<void> {
    const removed = await editor.bulkDelete(selectedIds);
    setBulkDeleteOpen(false);
    if (removed.length) clearSelection();
  }

  const liveSummary = totals
    ? `${totalRows} ${totalRows === 1 ? 'linha' : 'linhas'} no filtro. Receitas ${formatCents(
        totals.incomeCents,
      )}, despesas ${formatCents(totals.expenseCents)}, resultado ${formatCents(totals.netCents)}.`
    : '';

  const loadedCount = rows.length;
  const empty = loadedCount === 0;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Planilha"
        description="Os mesmos lançamentos em formato de planilha, para corrigir ou incluir vários de uma vez."
        actions={
          <>
            <Button
              variant="secondary"
              size="sm"
              loading={exporting === 'csv'}
              disabled={exporting !== null}
              onClick={() => handleExport('csv')}
            >
              <Download aria-hidden />
              Exportar CSV
            </Button>
            <Button
              variant="secondary"
              size="sm"
              loading={exporting === 'xlsx'}
              disabled={exporting !== null}
              onClick={() => handleExport('xlsx')}
            >
              <Download aria-hidden />
              Exportar XLSX
            </Button>
          </>
        }
      />

      {accounts.isSuccess && activeAccounts.length === 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-pending/40 bg-pending/5 px-4 py-3">
          <p className="text-[13px] text-fg">
            Você precisa de pelo menos uma conta ativa para lançar e editar na planilha.
          </p>
          <Link to="/contas">
            <Button variant="secondary" size="sm">
              <Wallet aria-hidden />
              Ir para contas
            </Button>
          </Link>
        </div>
      )}

      {editor.errorRowCount > 0 && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-lg border border-expense/40 bg-expense/5 px-4 py-2.5 text-[13px] text-fg"
        >
          <AlertTriangle className="size-4 shrink-0 text-expense" aria-hidden />
          <span>
            {editor.errorRowCount === 1
              ? '1 linha está com erro de validação.'
              : `${editor.errorRowCount} linhas estão com erro de validação.`}{' '}
            Corrija as células destacadas; linhas com erro não entram em alterações em lote.
          </span>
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
                aria-label="Remover intervalo personalizado"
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
              <span className="capitalize">{periodLabel(period)}</span>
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
              aria-label="Buscar lançamentos na planilha"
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

          <Button
            variant={columnsOpen ? 'secondary' : 'ghost'}
            size="sm"
            aria-expanded={columnsOpen}
            onClick={() => setColumnsOpen((open) => !open)}
          >
            <Columns3 aria-hidden />
            Colunas
          </Button>

          <Button
            variant="ghost"
            size="sm"
            disabled={editor.undoCount === 0}
            onClick={editor.undoLast}
            title="Desfazer última alteração (Ctrl/⌘+Z)"
          >
            <Undo2 aria-hidden />
            Desfazer{editor.undoCount > 0 ? ` (${editor.undoCount})` : ''}
          </Button>

          {hasFilters && (
            <Button variant="ghost" size="sm" onClick={clearFilters}>
              <X aria-hidden />
              Limpar
            </Button>
          )}
        </div>

        {columnsOpen && (
          <div className="mt-3 border-t pt-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-medium uppercase tracking-wide text-fg-muted">
                Colunas visíveis
              </p>
              <Button variant="ghost" size="sm" onClick={columns.reset}>
                Restaurar padrão
              </Button>
            </div>
            <div className="mt-2 flex flex-wrap gap-x-5 gap-y-2">
              {COLUMN_ORDER.map((id) => {
                const meta = COLUMN_META[id];
                const visible = !columns.hidden.has(id);
                return (
                  <label
                    key={id}
                    className={cn(
                      'inline-flex items-center gap-1.5 text-[13px]',
                      meta.locked ? 'text-fg-muted' : 'cursor-pointer text-fg',
                    )}
                  >
                    <Checkbox
                      checked={visible}
                      disabled={Boolean(meta.locked)}
                      onChange={(event) => columns.setColumnVisible(id, event.target.checked)}
                    />
                    <span>{meta.label}</span>
                    {meta.locked && <span className="text-[11px] text-fg-muted/70">(fixa)</span>}
                  </label>
                );
              })}
            </div>
            <p className="mt-2 text-[11px] text-fg-muted/80">
              Arraste a borda do cabeçalho para redimensionar. A configuração fica salva neste
              espaço.
            </p>
          </div>
        )}

        <div className="px-3 py-2">
          <PasteDialog accounts={accountItems} />
          <p className="mt-1 text-xs text-fg-muted">
            Para um só lançamento, use a linha em branco no fim da planilha.
          </p>
        </div>

        {filtersOpen && (
          <div className="mt-3 grid gap-2 border-t pt-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
            <div className="space-y-1">
              <label className="text-xs text-fg-muted" htmlFor="sheet-filter-type">
                Tipo
              </label>
              <Select
                id="sheet-filter-type"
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
              <label className="text-xs text-fg-muted" htmlFor="sheet-filter-status">
                Situação
              </label>
              <Select
                id="sheet-filter-status"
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
              <label className="text-xs text-fg-muted" htmlFor="sheet-filter-account">
                Conta
              </label>
              <Select
                id="sheet-filter-account"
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
              <label className="text-xs text-fg-muted" htmlFor="sheet-filter-category">
                Categoria
              </label>
              <Select
                id="sheet-filter-category"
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

            <div className="space-y-1">
              <label className="text-xs text-fg-muted" htmlFor="sheet-filter-from">
                De
              </label>
              <Input
                id="sheet-filter-from"
                type="date"
                value={explicitFrom ?? ''}
                max={rangeTo}
                onChange={(event) => updateSearch({ from: event.target.value || undefined })}
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs text-fg-muted" htmlFor="sheet-filter-to">
                Até
              </label>
              <Input
                id="sheet-filter-to"
                type="date"
                value={explicitTo ?? ''}
                min={rangeFrom}
                onChange={(event) => updateSearch({ to: event.target.value || undefined })}
              />
            </div>
          </div>
        )}
      </Card>

      <Card className="overflow-hidden">
        {spreadsheet.isPending ? (
          <div className="space-y-2 p-4" aria-label="Carregando planilha">
            {Array.from({ length: 10 }).map((_, index) => (
              <Skeleton key={index} className="h-7" />
            ))}
          </div>
        ) : spreadsheet.isError ? (
          <EmptyState
            icon={RefreshCw}
            title="Não foi possível carregar a planilha"
            description="Verifique se o app está no ar e tente novamente."
            action={
              <Button variant="secondary" size="sm" onClick={() => void spreadsheet.refetch()}>
                <RefreshCw aria-hidden />
                Tentar novamente
              </Button>
            }
          />
        ) : empty && !canCreate ? (
          <EmptyState
            icon={hasFilters ? Inbox : Plus}
            title={hasFilters ? 'Nenhum lançamento no filtro' : 'Nenhum lançamento ainda'}
            description={
              hasFilters
                ? 'Ajuste o período ou limpe os filtros para ver mais.'
                : 'Crie uma conta ativa para começar a lançar pela planilha.'
            }
            action={
              hasFilters ? (
                <Button variant="secondary" size="sm" onClick={clearFilters}>
                  Limpar filtros
                </Button>
              ) : (
                <Link to="/contas">
                  <Button variant="secondary" size="sm">
                    <Wallet aria-hidden />
                    Ir para contas
                  </Button>
                </Link>
              )
            }
          />
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-surface-2/40 px-3 py-2 text-[12px] text-fg-muted">
              <span>
                {loadedCount === 0
                  ? 'Nenhuma linha carregada'
                  : `${loadedCount.toLocaleString('pt-BR')} ${
                      loadedCount === 1 ? 'linha exibida' : 'linhas exibidas'
                    }`}
                {limited
                  ? ` de ${totalRows.toLocaleString('pt-BR')} no filtro (limite de ${GRID_LIMIT.toLocaleString('pt-BR')} na grade; a exportação inclui todas)`
                  : ''}
              </span>
              <span className="hidden sm:inline">Ordenação e filtros aplicados no servidor</span>
            </div>

            {empty && canCreate && (
              <div className="flex flex-wrap items-center justify-between gap-3 border-b bg-surface px-4 py-3 text-[13px] text-fg-muted">
                <span>
                  {hasFilters
                    ? 'Nenhum lançamento neste filtro. Ajuste o período ou preencha a linha nova no fim da planilha.'
                    : 'Nenhum lançamento ainda. Preencha a linha nova no fim da planilha para começar.'}
                </span>
                {hasFilters && (
                  <Button variant="secondary" size="sm" onClick={clearFilters}>
                    Limpar filtros
                  </Button>
                )}
              </div>
            )}

            {isDesktop ? (
              <SpreadsheetGrid
                store={activeStore}
                rows={rows}
                draft={editor.draft}
                ctx={ctx}
                canCreate={canCreate}
                visible={columns.visible}
                widths={columns.widths}
                sort={sort}
                direction={direction}
                selected={selected}
                errors={editor.errors}
                savingIds={editor.savingIds}
                onResizeColumn={columns.setColumnWidth}
                onSort={handleSort}
                onToggleRow={toggleRow}
                onSelectAll={selectAll}
                onClearSelection={clearSelection}
                commitCell={editor.commitCell}
                clearCell={editor.clearCell}
                updateDraftField={editor.updateDraftField}
                undoLast={editor.undoLast}
              />
            ) : (
              <MobileList rows={rows} errors={editor.errors} totalRows={totalRows} />
            )}

            <TotalsFooter totals={editor.displayTotals} totalRows={totalRows} />
            <p className="sr-only" aria-live="polite">
              {liveSummary}
            </p>

            {isDesktop && (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t px-3 py-2 text-[11px] text-fg-muted">
                <span className="w-full">
                  Clique em uma célula e digite para alterar. Para várias linhas, marque-as e use a
                  barra de ações.
                </span>
                <span>
                  <Kbd>Setas</Kbd> mover
                </span>
                <span>
                  <Kbd>Home</Kbd> / <Kbd>End</Kbd> primeira e última coluna
                </span>
                <span>
                  <Kbd>Enter</Kbd> editar/confirmar
                </span>
                <span>
                  <Kbd>Tab</Kbd> próxima editável
                </span>
                <span>
                  <Kbd>Esc</Kbd> cancelar
                </span>
                <span>
                  <Kbd>Del</Kbd> limpar
                </span>
                <span>
                  <Kbd>Ctrl/⌘ C</Kbd> / <Kbd>V</Kbd> copiar/colar
                </span>
                <span>
                  <Kbd>Ctrl/⌘ Z</Kbd> desfazer
                </span>
                <span>
                  <Kbd>Shift+clique</Kbd> intervalo
                </span>
                <span>
                  <Kbd>Ctrl/⌘ A</Kbd> selecionar filtro
                </span>
              </div>
            )}
          </>
        )}
      </Card>

      {selected.size > 0 && (
        <div
          role="region"
          aria-label="Ações em lote"
          className="fixed bottom-4 left-1/2 z-40 flex max-w-[calc(100vw-1rem)] -translate-x-1/2 flex-wrap items-center justify-center gap-1.5 rounded-xl border bg-surface px-3 py-2 shadow-lg"
        >
          <span className="px-1 text-[13px] font-medium text-fg" aria-live="polite">
            {selected.size} {selected.size === 1 ? 'selecionado' : 'selecionados'}
          </span>
          <Button
            variant="secondary"
            size="sm"
            disabled={editor.bulkBusy}
            onClick={() => {
              setBulkCategoryId('');
              setBulkCategoryOpen(true);
            }}
          >
            <Tag aria-hidden />
            Alterar categoria
          </Button>
          <Button
            variant="secondary"
            size="sm"
            disabled={editor.bulkBusy}
            onClick={() => {
              setBulkAccountId('');
              setBulkAccountOpen(true);
            }}
          >
            <Landmark aria-hidden />
            Alterar conta
          </Button>
          <Button
            variant="secondary"
            size="sm"
            disabled={editor.bulkBusy}
            onClick={() => void handleBulkMarkPaid()}
          >
            <CheckCircle2 aria-hidden />
            Marcar pago
          </Button>
          <Button
            variant="danger"
            size="sm"
            disabled={editor.bulkBusy}
            onClick={() => setBulkDeleteOpen(true)}
          >
            <Trash2 aria-hidden />
            Excluir
          </Button>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Limpar seleção"
            disabled={editor.bulkBusy}
            onClick={clearSelection}
          >
            <X aria-hidden />
          </Button>
        </div>
      )}

      <Dialog open={bulkCategoryOpen} onOpenChange={setBulkCategoryOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Alterar categoria em lote</DialogTitle>
            <DialogDescription>
              A nova categoria será aplicada a {selectedIds.length}{' '}
              {selectedIds.length === 1 ? 'lançamento selecionado' : 'lançamentos selecionados'} em
              uma única transação. Transferências não podem receber categoria. Você pode desfazer.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-2">
            <label htmlFor="bulk-category" className="text-xs text-fg-muted">
              Categoria
            </label>
            <Select
              id="bulk-category"
              value={bulkCategoryId}
              onChange={(event) => setBulkCategoryId(event.target.value)}
            >
              <option value="">Sem categoria</option>
              {flatCategories
                .filter(({ category }) => !category.archived)
                .map(({ category, depth }) => (
                  <option key={category.id} value={category.id}>
                    {depth > 0 ? `\u00A0\u00A0${category.name}` : category.name} ·{' '}
                    {category.kind === 'INCOME' ? 'Receita' : 'Despesa'}
                  </option>
                ))}
            </Select>
          </div>
          <DialogFooter>
            <Button variant="secondary" size="sm" onClick={() => setBulkCategoryOpen(false)}>
              Cancelar
            </Button>
            <Button
              size="sm"
              loading={editor.bulkBusy}
              disabled={selectedIds.length === 0}
              onClick={() => void handleBulkCategory()}
            >
              Aplicar categoria
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={bulkAccountOpen} onOpenChange={setBulkAccountOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Alterar conta em lote</DialogTitle>
            <DialogDescription>
              A conta será aplicada a {selectedIds.length}{' '}
              {selectedIds.length === 1 ? 'lançamento selecionado' : 'lançamentos selecionados'} em
              uma única transação. Transferências não podem trocar de conta. Você pode desfazer.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-2">
            <label htmlFor="bulk-account" className="text-xs text-fg-muted">
              Conta
            </label>
            <Select
              id="bulk-account"
              value={bulkAccountId}
              onChange={(event) => setBulkAccountId(event.target.value)}
            >
              <option value="">Escolha uma conta</option>
              {activeAccounts.map((account) => (
                <option key={account.id} value={account.id}>
                  {account.name}
                </option>
              ))}
            </Select>
          </div>
          <DialogFooter>
            <Button variant="secondary" size="sm" onClick={() => setBulkAccountOpen(false)}>
              Cancelar
            </Button>
            <Button
              size="sm"
              loading={editor.bulkBusy}
              disabled={!bulkAccountId || selectedIds.length === 0}
              onClick={() => void handleBulkAccount()}
            >
              Aplicar conta
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={bulkDeleteOpen} onOpenChange={setBulkDeleteOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              Excluir {selectedIds.length} {selectedIds.length === 1 ? 'lançamento' : 'lançamentos'}
              ?
            </DialogTitle>
            <DialogDescription>
              Os lançamentos selecionados serão excluídos e os saldos recalculados. Você poderá
              desfazer por alguns segundos pelo aviso ou com Ctrl/⌘+Z.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="secondary" size="sm" onClick={() => setBulkDeleteOpen(false)}>
              Cancelar
            </Button>
            <Button
              variant="danger"
              size="sm"
              loading={editor.bulkBusy}
              disabled={selectedIds.length === 0}
              onClick={() => void handleBulkDelete()}
            >
              Excluir
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
