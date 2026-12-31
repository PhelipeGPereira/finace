import {
  createColumnHelper,
  flexRender,
  getCoreRowModel,
  useReactTable,
  type SortingState,
} from '@tanstack/react-table';
import { useVirtualizer } from '@tanstack/react-virtual';
import { ArrowDown, ArrowUp, ChevronsUpDown } from 'lucide-react';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { toast } from 'sonner';
import { formatCents, type SpreadsheetSort, type TransactionDto } from '@finace/shared';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { cn } from '@/lib/cn';
import {
  COLUMN_META,
  DRAFT_ID,
  SELECT_WIDTH,
  draftFieldRawValue,
  draftToDto,
  fieldRawValue,
  rowHasErrors,
  type DataColumnId,
  type DraftRow,
  type EditContext,
  type EditableField,
} from './spreadsheet-model';
import {
  ACCOUNT_LIST_ID,
  CATEGORY_LIST_PREFIX,
  SpreadsheetCell,
  type ActiveCell,
  type ActiveCellStore,
  type EditorMove,
} from './spreadsheet-cell';
import type { CellErrors } from './use-spreadsheet-editor';

export const GRID_ROW_HEIGHT = 34;
const HEADER_HEIGHT = 36;

interface SpreadsheetRow {
  tx: TransactionDto;
}

const columnHelper = createColumnHelper<SpreadsheetRow>();

interface EditingState {
  rowId: string;
  col: DataColumnId;
  initial?: string;
}

interface PendingClear {
  rowId: string;
  col: DataColumnId;
  description: string;
  amountCents: number;
}

export interface SpreadsheetGridProps {
  store: ActiveCellStore;
  rows: TransactionDto[];
  draft: DraftRow;
  ctx: EditContext;
  canCreate: boolean;
  visible: DataColumnId[];
  widths: Record<DataColumnId, number>;
  sort: SpreadsheetSort;
  direction: 'asc' | 'desc';
  selected: Set<string>;
  errors: Record<string, CellErrors>;
  savingIds: Record<string, true>;
  onResizeColumn: (id: DataColumnId, width: number) => void;
  onSort: (column: DataColumnId) => void;
  onToggleRow: (rowId: string, rowIndex: number, shiftKey: boolean) => void;
  onSelectAll: () => void;
  onClearSelection: () => void;
  commitCell: (rowId: string, field: EditableField, raw: string) => boolean;
  clearCell: (rowId: string, field: EditableField) => boolean;
  updateDraftField: (field: EditableField, raw: string) => void;
  undoLast: () => void;
}

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}

const TEXT_LIKE_FIELDS: ReadonlySet<EditableField> = new Set([
  'description',
  'amountCents',
  'date',
  'categoryId',
  'accountId',
]);

function fieldFor(col: DataColumnId): EditableField | undefined {
  return COLUMN_META[col].editable;
}

function isEditableCol(rowId: string, col: DataColumnId): boolean {
  if (!fieldFor(col)) return false;
  // O rascunho nasce pendente: situação só é editável depois de criado.
  if (rowId === DRAFT_ID && col === 'status') return false;
  return true;
}

export function SpreadsheetGrid({
  store,
  rows,
  draft,
  ctx,
  canCreate,
  visible,
  widths,
  sort,
  direction,
  selected,
  errors,
  savingIds,
  onResizeColumn,
  onSort,
  onToggleRow,
  onSelectAll,
  onClearSelection,
  commitCell,
  clearCell,
  updateDraftField,
  undoLast,
}: SpreadsheetGridProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const selectAllRef = useRef<HTMLInputElement>(null);
  const [editing, setEditing] = useState<EditingState | null>(null);
  const [pendingClear, setPendingClear] = useState<PendingClear | null>(null);

  const rowsRef = useRef(rows);
  rowsRef.current = rows;
  const visibleRef = useRef(visible);
  visibleRef.current = visible;
  const widthsRef = useRef(widths);
  widthsRef.current = widths;
  const canCreateRef = useRef(canCreate);
  canCreateRef.current = canCreate;
  const draftRef = useRef(draft);
  draftRef.current = draft;
  const ctxRef = useRef(ctx);
  ctxRef.current = ctx;
  const selectedRef = useRef(selected);
  selectedRef.current = selected;
  const commitRef = useRef({ commitCell, clearCell, updateDraftField, undoLast });
  commitRef.current = { commitCell, clearCell, updateDraftField, undoLast };

  const draftTx = useMemo(() => draftToDto(draft, ctx), [draft, ctx]);
  const totalRowCount = rows.length + (canCreate ? 1 : 0);

  const columns = useMemo(
    () => [
      columnHelper.display({ id: 'select', header: '' }),
      ...visible.map((id) =>
        columnHelper.accessor((row) => row.tx, {
          id,
          header: COLUMN_META[id].label,
          enableSorting: Boolean(COLUMN_META[id].sortable),
        }),
      ),
    ],
    [visible],
  );

  const sorting = useMemo<SortingState>(
    () => [{ id: sort, desc: direction === 'desc' }],
    [sort, direction],
  );

  const tableData = useMemo<SpreadsheetRow[]>(() => rows.map((tx) => ({ tx })), [rows]);
  const table = useReactTable({
    data: tableData,
    columns,
    getCoreRowModel: getCoreRowModel(),
    getRowId: (row) => row.tx.id,
    state: { sorting },
    manualSorting: true,
    enableSortingRemoval: false,
  });
  const tableRows = table.getRowModel().rows;
  const headerGroup = table.getHeaderGroups()[0];

  const layout = useMemo(() => {
    const stickyLeft: Partial<Record<DataColumnId, number>> = {};
    const columnLeft = {} as Record<DataColumnId, number>;
    let x = SELECT_WIDTH;
    for (const id of visible) {
      columnLeft[id] = x;
      if (COLUMN_META[id].locked) stickyLeft[id] = x;
      x += widths[id];
    }
    return { stickyLeft, columnLeft, totalWidth: x };
  }, [visible, widths]);

  const stickyBoundary =
    layout.stickyLeft.description !== undefined
      ? layout.stickyLeft.description + widths.description
      : layout.stickyLeft.date !== undefined
        ? layout.stickyLeft.date + widths.date
        : SELECT_WIDTH;

  const rowVirtualizer = useVirtualizer({
    count: totalRowCount,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => GRID_ROW_HEIGHT,
    overscan: 10,
    scrollMargin: HEADER_HEIGHT,
    getItemKey: (index) => (index < rows.length ? (rows[index]?.id ?? index) : DRAFT_ID),
  });

  const selectedInRows = useMemo(() => {
    let count = 0;
    for (const tx of rows) if (selected.has(tx.id)) count += 1;
    return count;
  }, [rows, selected]);
  const allSelected = rows.length > 0 && selectedInRows === rows.length;
  const someSelected = selectedInRows > 0 && !allSelected;

  useEffect(() => {
    if (selectAllRef.current) selectAllRef.current.indeterminate = someSelected;
  }, [someSelected]);

  // Mantém a célula ativa dentro dos dados/colunas visíveis atuais.
  useEffect(() => {
    const ids = new Set(rows.map((tx) => tx.id));
    if (canCreate) ids.add(DRAFT_ID);
    const visibleSet = new Set(visible);
    const active = store.get();
    if (!active || !ids.has(active.rowId) || !visibleSet.has(active.col)) {
      const firstRow = rows[0]?.id ?? (canCreate ? DRAFT_ID : null);
      const firstCol = visible[0];
      store.set(firstRow && firstCol ? { rowId: firstRow, col: firstCol } : null);
    }
    setEditing((prev) =>
      prev && (!ids.has(prev.rowId) || !visibleSet.has(prev.col)) ? null : prev,
    );
  }, [rows, visible, canCreate, store]);

  const ensureColumnVisible = useCallback(
    (col: DataColumnId) => {
      const scrollEl = scrollRef.current;
      if (!scrollEl) return;
      const stickyLeftNow = {};
      let x = SELECT_WIDTH;
      for (const id of visibleRef.current) {
        if (COLUMN_META[id].locked)
          (stickyLeftNow as Partial<Record<DataColumnId, number>>)[id] = x;
        x += widthsRef.current[id];
      }
      if ((stickyLeftNow as Partial<Record<DataColumnId, number>>)[col] !== undefined) return;
      let left = SELECT_WIDTH;
      for (const id of visibleRef.current) {
        if (id === col) break;
        left += widthsRef.current[id];
      }
      const right = left + widthsRef.current[col];
      const stickyWidth = stickyBoundary;
      const viewLeft = scrollEl.scrollLeft + stickyWidth;
      const viewRight = scrollEl.scrollLeft + scrollEl.clientWidth;
      if (left < viewLeft) scrollEl.scrollLeft = Math.max(0, left - stickyWidth);
      else if (right > viewRight) scrollEl.scrollLeft = right - scrollEl.clientWidth;
    },
    [stickyBoundary],
  );

  const focusCellElement = useCallback(
    (rowId: string, col: DataColumnId, rowIndex: number, refocusOnly = false) => {
      if (!refocusOnly) {
        rowVirtualizer.scrollToIndex(rowIndex, { align: 'auto' });
        ensureColumnVisible(col);
      }
      const attempt = (tries: number) => {
        const root = scrollRef.current;
        if (!root) return;
        const selector = `[data-cell="${rowId}:${col}"]`;
        const element = root.querySelector<HTMLElement>(selector);
        if (element) {
          element.focus({ preventScroll: true });
          return;
        }
        if (tries < 8) requestAnimationFrame(() => attempt(tries + 1));
      };
      requestAnimationFrame(() => attempt(0));
    },
    [rowVirtualizer, ensureColumnVisible],
  );

  const setActiveAndFocus = useCallback(
    (rowId: string, col: DataColumnId, rowIndex: number) => {
      store.set({ rowId, col });
      setEditing(null);
      focusCellElement(rowId, col, rowIndex);
    },
    [store, focusCellElement],
  );

  const rowIndexById = useCallback((rowId: string): number => {
    const currentRows = rowsRef.current;
    if (rowId === DRAFT_ID) return canCreateRef.current ? currentRows.length : -1;
    return currentRows.findIndex((tx) => tx.id === rowId);
  }, []);

  const moveActive = useCallback(
    (rowId: string, col: DataColumnId, move: Exclude<EditorMove, null>) => {
      const currentRows = rowsRef.current;
      const visibleCols = visibleRef.current;
      const total = currentRows.length + (canCreateRef.current ? 1 : 0);
      if (total === 0) return;
      let rowIndex = rowIndexById(rowId);
      const colIndex = visibleCols.indexOf(col);
      if (rowIndex < 0 || colIndex < 0) return;

      if (move === 'down') {
        rowIndex = Math.min(total - 1, rowIndex + 1);
        const targetRowId = rowIndex < currentRows.length ? currentRows[rowIndex].id : DRAFT_ID;
        setActiveAndFocus(targetRowId, col, rowIndex);
        return;
      }

      const delta = move === 'next' ? 1 : -1;
      const indexRowId = (r: number): string | null =>
        r < currentRows.length ? currentRows[r].id : canCreateRef.current ? DRAFT_ID : null;

      let r = rowIndex;
      let c = colIndex + delta;
      while (r >= 0 && r < total) {
        if (c >= 0 && c < visibleCols.length) {
          const candidate = visibleCols[c];
          const targetRowId = indexRowId(r);
          if (targetRowId && isEditableCol(targetRowId, candidate)) {
            setActiveAndFocus(targetRowId, candidate, r);
            return;
          }
        }
        if (c >= visibleCols.length || c < 0) {
          r += delta;
          c = delta > 0 ? 0 : visibleCols.length - 1;
        } else {
          c += delta;
        }
      }
    },
    [rowIndexById, setActiveAndFocus],
  );

  const handleActivate = useCallback(
    (rowId: string, col: DataColumnId) => {
      store.set({ rowId, col });
    },
    [store],
  );

  const handleStartEdit = useCallback(
    (rowId: string, col: DataColumnId, initial?: string) => {
      if (!isEditableCol(rowId, col)) return;
      store.set({ rowId, col });
      setEditing({ rowId, col, initial });
    },
    [store],
  );

  const handleCommitEdit = useCallback(
    (rowId: string, col: DataColumnId, raw: string, move: EditorMove) => {
      const field = fieldFor(col);
      if (!field) return;
      const editor = commitRef.current;
      if (rowId === DRAFT_ID) editor.updateDraftField(field, raw);
      else editor.commitCell(rowId, field, raw);
      setEditing((prev) => (prev && prev.rowId === rowId && prev.col === col ? null : prev));
      if (move) moveActive(rowId, col, move);
    },
    [moveActive],
  );

  const handleCancelEdit = useCallback(
    (rowId: string, col: DataColumnId) => {
      setEditing((prev) => (prev && prev.rowId === rowId && prev.col === col ? null : prev));
      const index = rowIndexById(rowId);
      if (index >= 0) focusCellElement(rowId, col, index, true);
    },
    [rowIndexById, focusCellElement],
  );

  const handleClearActive = useCallback((active: ActiveCell) => {
    const field = fieldFor(active.col);
    if (!field || !isEditableCol(active.rowId, active.col)) return;
    if (active.rowId === DRAFT_ID) {
      commitRef.current.updateDraftField(field, '');
    } else {
      commitRef.current.clearCell(active.rowId, field);
    }
  }, []);

  const requestDelete = useCallback(
    (active: ActiveCell) => {
      const field = fieldFor(active.col);
      if (!field || !isEditableCol(active.rowId, active.col)) return;
      if (active.col === 'amount' && active.rowId !== DRAFT_ID) {
        const tx = rowsRef.current.find((item) => item.id === active.rowId);
        if (tx) {
          setPendingClear({
            rowId: active.rowId,
            col: active.col,
            description: tx.description,
            amountCents: tx.amountCents,
          });
          return;
        }
      }
      handleClearActive(active);
    },
    [handleClearActive],
  );

  const copySelection = useCallback(() => {
    const active = store.get();
    const selectedNow = selectedRef.current;
    const visibleCols = visibleRef.current;
    let text = '';
    if (selectedNow.size > 0) {
      const lines: string[] = [];
      for (const tx of rowsRef.current) {
        if (!selectedNow.has(tx.id)) continue;
        lines.push(
          visibleCols
            .map((col) => {
              const field = fieldFor(col);
              return field ? fieldRawValue(tx, field) : '';
            })
            .join('\t'),
        );
      }
      text = lines.join('\n');
    } else if (active) {
      const field = fieldFor(active.col);
      if (!field) return;
      if (active.rowId === DRAFT_ID) {
        text = draftFieldRawValue(draftRef.current, ctxRef.current, field);
      } else {
        const tx = rowsRef.current.find((item) => item.id === active.rowId);
        text = tx ? fieldRawValue(tx, field) : '';
      }
    } else {
      return;
    }
    void navigator.clipboard.writeText(text).catch(() => {
      toast.error('Não foi possível copiar para a área de transferência.');
    });
  }, [store]);

  const pasteText = useCallback(
    (rawText: string) => {
      const active = store.get();
      if (!active) return;
      const currentRows = rowsRef.current;
      const visibleCols = visibleRef.current;
      const startRow = rowIndexById(active.rowId);
      const startCol = visibleCols.indexOf(active.col);
      if (startRow < 0 || startCol < 0) return;

      const lines = rawText.replace(/\r\n?/g, '\n').split('\n');
      while (lines.length > 0 && lines[lines.length - 1] === '') lines.pop();
      if (!lines.length) return;

      const editor = commitRef.current;
      for (let r = 0; r < lines.length; r += 1) {
        const targetRowIndex = startRow + r;
        const isExisting = targetRowIndex < currentRows.length;
        const isDraftTarget =
          !isExisting && canCreateRef.current && targetRowIndex === currentRows.length;
        if (!isExisting && !isDraftTarget) break;
        const targetRowId = isExisting ? currentRows[targetRowIndex].id : DRAFT_ID;
        const cells = lines[r].split('\t');
        for (let c = 0; c < cells.length; c += 1) {
          const col = visibleCols[startCol + c];
          if (!col) break;
          const field = fieldFor(col);
          if (!field || !isEditableCol(targetRowId, col)) continue;
          if (targetRowId === DRAFT_ID) editor.updateDraftField(field, cells[c]);
          else editor.commitCell(targetRowId, field, cells[c]);
        }
      }
    },
    [store, rowIndexById],
  );

  function handleGridKeyDown(event: ReactKeyboardEvent<HTMLDivElement>): void {
    if (event.nativeEvent.isComposing) return;
    if (isTypingTarget(event.target)) return;
    const currentRows = rowsRef.current;
    const visibleCols = visibleRef.current;
    const total = currentRows.length + (canCreateRef.current ? 1 : 0);
    const active = store.get();
    const mod = event.metaKey || event.ctrlKey;

    if (mod && !event.altKey && event.key.toLowerCase() === 'z' && !event.shiftKey) {
      event.preventDefault();
      undoLast();
      return;
    }
    if (mod && !event.altKey && event.key.toLowerCase() === 'a') {
      event.preventDefault();
      onSelectAll();
      return;
    }
    if (mod && !event.altKey && event.key.toLowerCase() === 'c') {
      event.preventDefault();
      copySelection();
      return;
    }
    if (mod && !event.altKey && event.key.toLowerCase() === 'v') {
      event.preventDefault();
      void navigator.clipboard
        .readText()
        .then((text) => pasteText(text))
        .catch(() => {
          toast.error('Não foi possível ler a área de transferência.');
        });
      return;
    }
    if (mod || event.altKey) return;

    if (!active) {
      if (total === 0 || !visibleCols.length) return;
      const firstRowId = currentRows[0]?.id ?? DRAFT_ID;
      const firstCol = visibleCols[0];
      if (['ArrowDown', 'ArrowRight', 'ArrowUp', 'ArrowLeft', 'Enter', 'Tab'].includes(event.key)) {
        event.preventDefault();
        setActiveAndFocus(firstRowId, firstCol, 0);
      }
      return;
    }

    let rowIndex = rowIndexById(active.rowId);
    let colIndex = visibleCols.indexOf(active.col);
    if (rowIndex < 0 || colIndex < 0) return;

    if (event.key === 'Escape') {
      if (selectedRef.current.size > 0) {
        event.preventDefault();
        onClearSelection();
      }
      return;
    }

    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (total === 0) return;
      rowIndex = Math.max(0, Math.min(total - 1, rowIndex + (event.key === 'ArrowDown' ? 1 : -1)));
      const targetRowId = rowIndex < currentRows.length ? currentRows[rowIndex].id : DRAFT_ID;
      setActiveAndFocus(targetRowId, active.col, rowIndex);
      return;
    }
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      if (!visibleCols.length) return;
      colIndex = Math.max(
        0,
        Math.min(visibleCols.length - 1, colIndex + (event.key === 'ArrowRight' ? 1 : -1)),
      );
      setActiveAndFocus(active.rowId, visibleCols[colIndex], rowIndex);
      return;
    }
    if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault();
      if (!visibleCols.length) return;
      const targetCol = event.key === 'Home' ? visibleCols[0] : visibleCols[visibleCols.length - 1];
      setActiveAndFocus(active.rowId, targetCol, rowIndex);
      return;
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      if (isEditableCol(active.rowId, active.col)) {
        handleStartEdit(active.rowId, active.col);
      } else {
        moveActive(active.rowId, active.col, 'down');
      }
      return;
    }
    if (event.key === 'Tab') {
      event.preventDefault();
      moveActive(active.rowId, active.col, event.shiftKey ? 'prev' : 'next');
      return;
    }
    if (event.key === 'Delete' || event.key === 'Backspace') {
      event.preventDefault();
      requestDelete(active);
      return;
    }
    if (event.key.length === 1 && event.key !== ' ') {
      const field = fieldFor(active.col);
      if (field && TEXT_LIKE_FIELDS.has(field) && isEditableCol(active.rowId, active.col)) {
        event.preventDefault();
        handleStartEdit(active.rowId, active.col, event.key);
      }
    }
  }

  function confirmClear(): void {
    const target = pendingClear;
    setPendingClear(null);
    if (!target) return;
    commitRef.current.clearCell(target.rowId, 'amountCents');
  }

  function startResize(event: ReactPointerEvent<HTMLSpanElement>, id: DataColumnId): void {
    event.preventDefault();
    event.stopPropagation();
    const startX = event.clientX;
    const startWidth = widthsRef.current[id];
    const previousCursor = document.body.style.cursor;
    const previousSelect = document.body.style.userSelect;
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
    const onMove = (moveEvent: PointerEvent) => {
      onResizeColumn(id, startWidth + (moveEvent.clientX - startX));
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      document.body.style.cursor = previousCursor;
      document.body.style.userSelect = previousSelect;
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  }

  const virtualItems = rowVirtualizer.getVirtualItems();
  const rascunhoLabel = canCreate ? 'Novo lançamento (rascunho)' : '';

  return (
    <>
      <div
        ref={scrollRef}
        role="grid"
        aria-label="Planilha de lançamentos"
        aria-rowcount={totalRowCount + 1}
        aria-colcount={visible.length + 1}
        aria-multiselectable="true"
        className="relative max-h-[min(70vh,720px)] overflow-auto overscroll-contain focus-visible:outline-none"
        onKeyDown={handleGridKeyDown}
      >
        <div
          role="row"
          aria-rowindex={1}
          className="sticky top-0 z-30 flex border-b bg-surface-2 text-xs uppercase tracking-wide text-fg-muted"
          style={{ width: layout.totalWidth, minWidth: '100%', height: HEADER_HEIGHT }}
        >
          {headerGroup.headers.map((header) => {
            const id = header.column.id;
            if (id === 'select') {
              return (
                <div
                  key="select"
                  role="columnheader"
                  aria-colindex={1}
                  className="sheet-sticky z-40 flex shrink-0 items-center justify-center border-r border-border/60"
                  style={{ width: SELECT_WIDTH, left: 0, height: HEADER_HEIGHT }}
                >
                  <Checkbox
                    ref={selectAllRef}
                    aria-label="Selecionar todos os lançamentos filtrados"
                    checked={allSelected}
                    disabled={rows.length === 0}
                    onChange={(event) => {
                      if (event.target.checked) onSelectAll();
                      else onClearSelection();
                    }}
                  />
                </div>
              );
            }
            const col = id as DataColumnId;
            const meta = COLUMN_META[col];
            const sortable = Boolean(meta.sortable);
            const isSorted = sortable && meta.sortable === sort;
            const ariaSort = isSorted
              ? direction === 'asc'
                ? 'ascending'
                : 'descending'
              : sortable
                ? 'none'
                : undefined;
            const stickyLeft = layout.stickyLeft[col];
            return (
              <div
                key={id}
                role="columnheader"
                aria-colindex={header.index + 1}
                aria-sort={ariaSort}
                className={cn(
                  'relative flex shrink-0 items-center border-r border-border/60 px-2.5',
                  stickyLeft !== undefined && 'sheet-sticky z-40',
                  meta.align === 'right' && 'justify-end',
                )}
                style={{ width: widths[col], left: stickyLeft, height: HEADER_HEIGHT }}
              >
                {sortable ? (
                  <button
                    type="button"
                    onClick={() => onSort(col)}
                    className={cn(
                      'flex h-full min-w-0 flex-1 items-center gap-1 text-xs font-medium uppercase tracking-wide outline-none transition-colors hover:text-fg focus-visible:outline-2 focus-visible:outline-accent',
                      meta.align === 'right' && 'justify-end',
                      isSorted ? 'text-fg' : 'text-fg-muted',
                    )}
                    aria-label={`Ordenar por ${meta.label}${
                      isSorted ? (direction === 'asc' ? ', ascendente' : ', descendente') : ''
                    }`}
                  >
                    <span className="truncate">
                      {flexRender(header.column.columnDef.header, header.getContext())}
                    </span>
                    {isSorted ? (
                      direction === 'asc' ? (
                        <ArrowUp className="size-3 shrink-0" aria-hidden />
                      ) : (
                        <ArrowDown className="size-3 shrink-0" aria-hidden />
                      )
                    ) : (
                      <ChevronsUpDown className="size-3 shrink-0 opacity-50" aria-hidden />
                    )}
                  </button>
                ) : (
                  <span className="truncate">
                    {flexRender(header.column.columnDef.header, header.getContext())}
                  </span>
                )}
                <span
                  role="separator"
                  aria-orientation="vertical"
                  aria-label={`Redimensionar coluna ${meta.label}`}
                  onPointerDown={(event) => startResize(event, col)}
                  onDoubleClick={(event) => {
                    event.stopPropagation();
                    onResizeColumn(col, meta.width);
                  }}
                  className="absolute right-0 top-0 h-full w-1.5 cursor-col-resize touch-none select-none hover:bg-accent/40"
                />
              </div>
            );
          })}
        </div>

        <div
          role="rowgroup"
          className="relative"
          style={{
            width: layout.totalWidth,
            minWidth: '100%',
            height: Math.max(0, rowVirtualizer.getTotalSize() - HEADER_HEIGHT),
          }}
        >
          {virtualItems.map((virtualRow) => {
            const index = virtualRow.index;
            const isDraftRow = index >= rows.length;
            const rowTx = isDraftRow ? draftTx : (tableRows[index]?.original.tx ?? rows[index]);
            if (!rowTx) return null;
            const rowId = isDraftRow ? DRAFT_ID : rowTx.id;
            const isSelected = !isDraftRow && selected.has(rowTx.id);
            const rowErrors = isDraftRow ? draft.errors : errors[rowId];
            const hasRowError = rowHasErrors(rowErrors);
            const isSaving = Boolean(savingIds[rowId]);
            const dataState = isSelected
              ? 'selected'
              : !isDraftRow && rowTx.status === 'OVERDUE'
                ? 'overdue'
                : !isDraftRow && rowTx.status === 'PENDING'
                  ? 'pending'
                  : undefined;

            return (
              <div
                key={rowId}
                role="row"
                aria-rowindex={index + 2}
                aria-selected={isSelected}
                data-row-id={rowId}
                data-state={dataState}
                className={`sheet-row absolute left-0 top-0 flex border-b border-border/50 ${
                  isDraftRow ? 'bg-accent-subtle' : ''
                }`}
                style={{
                  height: GRID_ROW_HEIGHT,
                  width: layout.totalWidth,
                  minWidth: '100%',
                  top: virtualRow.start - HEADER_HEIGHT,
                }}
              >
                <div
                  role="gridcell"
                  aria-colindex={1}
                  className="sheet-sticky z-10 flex shrink-0 items-center justify-center border-r border-border/50"
                  style={{ width: SELECT_WIDTH, left: 0 }}
                >
                  {isDraftRow ? (
                    <span className="text-base font-semibold text-accent" aria-hidden>
                      +
                    </span>
                  ) : (
                    <Checkbox
                      aria-label={`Selecionar ${rowTx.description || 'lançamento'}`}
                      checked={isSelected}
                      onChange={(event) => {
                        const mouse = event.nativeEvent as MouseEvent;
                        onToggleRow(rowTx.id, index, Boolean(mouse.shiftKey));
                      }}
                    />
                  )}
                </div>
                {visible.map((col, colOffset) => {
                  const field = fieldFor(col);
                  const rawValue = field
                    ? isDraftRow
                      ? draftFieldRawValue(draft, ctx, field)
                      : fieldRawValue(rowTx, field)
                    : '';
                  const isEditing =
                    editing !== null && editing.rowId === rowId && editing.col === col;
                  return (
                    <SpreadsheetCell
                      key={col}
                      store={store}
                      rowId={rowId}
                      tx={rowTx}
                      col={col}
                      colIndex={colOffset + 2}
                      field={field}
                      editable={isEditableCol(rowId, col)}
                      isDraft={isDraftRow}
                      rawValue={rawValue}
                      isEditing={isEditing}
                      editingInitial={isEditing ? editing?.initial : undefined}
                      error={field ? rowErrors?.[field] : undefined}
                      hasRowError={hasRowError}
                      saving={isSaving}
                      stickyLeft={layout.stickyLeft[col]}
                      width={widths[col]}
                      onActivate={handleActivate}
                      onStartEdit={handleStartEdit}
                      onCommitEdit={handleCommitEdit}
                      onCancelEdit={handleCancelEdit}
                    />
                  );
                })}
              </div>
            );
          })}
        </div>

        {rows.length === 0 && canCreate && <p className="sr-only">{rascunhoLabel}</p>}
      </div>

      <datalist id={`${CATEGORY_LIST_PREFIX}INCOME`}>
        {ctx.flatCategories
          .filter(({ category }) => category.kind === 'INCOME' && !category.archived)
          .map(({ category, depth }) => (
            <option key={category.id} value={category.name}>
              {depth > 0 ? `${category.name} (subcategoria)` : category.name}
            </option>
          ))}
      </datalist>
      <datalist id={`${CATEGORY_LIST_PREFIX}EXPENSE`}>
        {ctx.flatCategories
          .filter(({ category }) => category.kind === 'EXPENSE' && !category.archived)
          .map(({ category, depth }) => (
            <option key={category.id} value={category.name}>
              {depth > 0 ? `${category.name} (subcategoria)` : category.name}
            </option>
          ))}
      </datalist>
      <datalist id={ACCOUNT_LIST_ID}>
        {ctx.accounts
          .filter((account) => !account.archived)
          .map((account) => (
            <option key={account.id} value={account.name} />
          ))}
      </datalist>

      <Dialog
        open={pendingClear !== null}
        onOpenChange={(open) => {
          if (!open) setPendingClear(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Limpar valor?</DialogTitle>
            <DialogDescription>
              O valor de{' '}
              <strong className="text-fg">
                {pendingClear?.description || 'lançamento sem descrição'}
              </strong>{' '}
              ({pendingClear ? formatCents(pendingClear.amountCents) : ''}) será apagado e o saldo
              recalculado. A linha ficará marcada com erro até você informar um novo valor. Você
              pode desfazer.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="secondary" size="sm" onClick={() => setPendingClear(null)}>
              Cancelar
            </Button>
            <Button variant="danger" size="sm" onClick={confirmClear}>
              Limpar valor
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
