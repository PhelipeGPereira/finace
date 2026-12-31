import {
  formatCivilDate,
  PAYMENT_METHOD_LABELS,
  PAYMENT_METHODS,
  TX_TYPE_LABELS,
  type TransactionDto,
} from '@finace/shared';
import { memo, useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { MoneyText } from '@/components/ui/money-text';
import { StatusDot } from '@/components/ui/status-dot';
import { cn } from '@/lib/cn';
import { COLUMN_META, type DataColumnId, type EditableField } from './spreadsheet-model';

export const CATEGORY_LIST_PREFIX = 'sheet-categories-';
export const ACCOUNT_LIST_ID = 'sheet-accounts';

export interface ActiveCell {
  rowId: string;
  col: DataColumnId;
}

/**
 * Célula ativa fora do state global do React: um ref + assinatura.
 * Mover a seleção não re-renderiza a grade inteira nem reavalia 5.000 linhas.
 */
export class ActiveCellStore {
  private current: ActiveCell | null = null;
  private readonly listeners = new Set<() => void>();

  get = (): ActiveCell | null => this.current;

  set(next: ActiveCell | null): void {
    if (
      this.current === next ||
      (this.current && next && this.current.rowId === next.rowId && this.current.col === next.col)
    ) {
      return;
    }
    this.current = next;
    for (const listener of this.listeners) listener();
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
}

function useIsActiveCell(store: ActiveCellStore, rowId: string, col: DataColumnId): boolean {
  return useSyncExternalStore(
    store.subscribe,
    () => {
      const active = store.get();
      return active !== null && active.rowId === rowId && active.col === col;
    },
    () => false,
  );
}

function sanitizeMoneyInput(raw: string): string {
  return raw.replace(/[^\d.,\-\s]/g, '').slice(0, 18);
}

/** Máscara progressiva dd/mm/aaaa; texto não numérico (ISO, "hoje", "+1m") passa direto. */
function maskDateInput(value: string): string {
  if (!/^[\d/]*$/.test(value)) return value;
  const digits = value.replace(/\D/g, '').slice(0, 8);
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
}

export type EditorMove = 'down' | 'next' | 'prev' | null;

interface CellEditorProps {
  tx: TransactionDto;
  col: DataColumnId;
  field: EditableField;
  rawValue: string;
  initialText: string | undefined;
  autoFocus: boolean;
  onCommit: (raw: string, move: EditorMove) => void;
  onCancel: () => void;
}

function CellEditor({
  tx,
  col,
  field,
  rawValue,
  initialText,
  autoFocus,
  onCommit,
  onCancel,
}: CellEditorProps) {
  const isChoice = col === 'type' || col === 'paymentMethod' || col === 'status';
  const [value, setValue] = useState(() =>
    !isChoice && initialText !== undefined ? initialText : rawValue,
  );
  const doneRef = useRef(false);
  const lastRawRef = useRef(rawValue);

  // Sincroniza quando o valor externo muda (ex.: rascunho normalizado ou resetado).
  useEffect(() => {
    if (lastRawRef.current === rawValue) return;
    lastRawRef.current = rawValue;
    setValue(rawValue);
  }, [rawValue]);

  const attachRef = useCallback(
    (element: HTMLInputElement | HTMLSelectElement | null) => {
      if (!element || !autoFocus) return;
      element.focus();
      if (element instanceof HTMLInputElement) {
        const length = element.value.length;
        try {
          element.setSelectionRange(length, length);
        } catch {
          // inputs sem seleção (ex.: type=number) não suportam setSelectionRange
        }
      }
    },
    [autoFocus],
  );

  function finish(move: EditorMove): void {
    if (doneRef.current) return;
    doneRef.current = true;
    onCommit(value, move);
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLInputElement | HTMLSelectElement>): void {
    if (event.nativeEvent.isComposing) return;
    if (event.key === 'Enter') {
      event.preventDefault();
      event.stopPropagation();
      finish('down');
    } else if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      doneRef.current = true;
      onCancel();
    } else if (event.key === 'Tab') {
      event.preventDefault();
      event.stopPropagation();
      finish(event.shiftKey ? 'prev' : 'next');
    }
  }

  function handleBlur(): void {
    if (doneRef.current) return;
    doneRef.current = true;
    onCommit(value, null);
  }

  const label = `Editar ${COLUMN_META[col].label.toLowerCase()}${
    tx.description ? ` de ${tx.description}` : ''
  }`;
  const inputClass = cn(
    'h-full w-full min-w-0 rounded-sm border bg-surface px-1.5 text-[13px] text-fg outline-none',
    autoFocus
      ? 'border-accent focus-visible:outline-2 focus-visible:outline-accent'
      : 'border-border focus:border-accent focus:outline-2 focus:outline-accent',
  );

  if (isChoice) {
    let options: Array<{ value: string; label: string }> = [];
    if (col === 'type') {
      options = [
        { value: 'INCOME', label: TX_TYPE_LABELS.INCOME },
        { value: 'EXPENSE', label: TX_TYPE_LABELS.EXPENSE },
      ];
    } else if (col === 'paymentMethod') {
      options = PAYMENT_METHODS.map((method) => ({
        value: method,
        label: PAYMENT_METHOD_LABELS[method],
      }));
    } else {
      options = [
        { value: 'PAID', label: 'Pago' },
        { value: 'PENDING', label: 'Pendente' },
      ];
    }
    return (
      <select
        ref={attachRef}
        aria-label={label}
        value={value}
        onChange={(event) => setValue(event.target.value)}
        onKeyDown={handleKeyDown}
        onBlur={handleBlur}
        className={cn(inputClass, 'px-1')}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    );
  }

  if (field === 'amountCents') {
    return (
      <div
        className={cn(
          'flex h-full w-full items-center gap-1 rounded-sm border bg-surface px-1.5',
          autoFocus
            ? 'border-accent focus-within:outline-2 focus-within:outline-accent'
            : 'border-border focus-within:border-accent focus-within:outline-2 focus-within:outline-accent',
        )}
      >
        <span className="text-[11px] text-fg-muted" aria-hidden>
          R$
        </span>
        <input
          ref={attachRef}
          aria-label={label}
          inputMode="decimal"
          autoComplete="off"
          value={value}
          onChange={(event) => setValue(sanitizeMoneyInput(event.target.value))}
          onKeyDown={handleKeyDown}
          onBlur={handleBlur}
          className="h-full w-full min-w-0 bg-transparent text-right text-[13px] tabular text-fg outline-none"
        />
      </div>
    );
  }

  if (field === 'date') {
    return (
      <input
        ref={attachRef}
        aria-label={label}
        inputMode="numeric"
        autoComplete="off"
        placeholder="dd/mm/aaaa"
        value={value}
        onChange={(event) => setValue(maskDateInput(event.target.value))}
        onKeyDown={handleKeyDown}
        onBlur={handleBlur}
        className={cn(inputClass, 'tabular')}
      />
    );
  }

  if (field === 'categoryId' || field === 'accountId') {
    return (
      <input
        ref={attachRef}
        aria-label={label}
        autoComplete="off"
        list={field === 'categoryId' ? `${CATEGORY_LIST_PREFIX}${tx.type}` : ACCOUNT_LIST_ID}
        value={value}
        onChange={(event) => setValue(event.target.value)}
        onKeyDown={handleKeyDown}
        onBlur={handleBlur}
        className={inputClass}
      />
    );
  }

  return (
    <input
      ref={attachRef}
      aria-label={label}
      autoComplete="off"
      value={value}
      onChange={(event) => setValue(event.target.value)}
      onKeyDown={handleKeyDown}
      onBlur={handleBlur}
      className={inputClass}
    />
  );
}

function DisplayValue({
  tx,
  col,
  isDraft,
  rawValue,
}: {
  tx: TransactionDto;
  col: DataColumnId;
  isDraft: boolean;
  rawValue: string;
}) {
  switch (col) {
    case 'date':
      return (
        <span className="inline-flex items-center gap-1.5 tabular text-fg-muted">
          {tx.status === 'OVERDUE' && !isDraft && (
            <span className="size-1.5 shrink-0 rounded-full bg-expense" aria-hidden />
          )}
          {formatCivilDate(tx.date)}
        </span>
      );
    case 'description':
      return tx.description ? (
        <span className="truncate text-fg" title={tx.description}>
          {tx.description}
        </span>
      ) : (
        <span className="truncate text-fg-muted">Digite aqui um novo lançamento…</span>
      );
    case 'category':
      if (tx.type === 'TRANSFER') return <span className="text-fg-muted/70">—</span>;
      if (!tx.category) return <span className="truncate text-fg-muted/70">Sem categoria</span>;
      return (
        <span className="inline-flex min-w-0 items-center gap-1.5 text-fg-muted">
          <span
            className="size-1.5 shrink-0 rounded-full bg-fg-muted/40"
            style={tx.category.color ? { backgroundColor: tx.category.color } : undefined}
            aria-hidden
          />
          <span className="truncate">{tx.category.name}</span>
        </span>
      );
    case 'account':
      return (
        <span className="truncate text-fg-muted">
          {tx.type === 'TRANSFER' && tx.destinationAccount
            ? `${tx.account.name} → ${tx.destinationAccount.name}`
            : tx.account.name}
        </span>
      );
    case 'type':
      return <span className="truncate text-fg-muted">{TX_TYPE_LABELS[tx.type]}</span>;
    case 'paymentMethod':
      return (
        <span className="truncate text-fg-muted">{PAYMENT_METHOD_LABELS[tx.paymentMethod]}</span>
      );
    case 'status':
      return <StatusDot status={tx.status} />;
    case 'amount': {
      if (isDraft && !rawValue.trim()) {
        return <span className="text-fg-muted/60">—</span>;
      }
      const signed =
        tx.type === 'INCOME'
          ? tx.amountCents
          : tx.type === 'EXPENSE'
            ? -tx.amountCents
            : tx.amountCents;
      return (
        <MoneyText
          value={signed}
          tone={tx.type === 'INCOME' ? 'income' : tx.type === 'EXPENSE' ? 'expense' : 'muted'}
          sign={tx.type === 'TRANSFER' ? 'auto' : 'always'}
          size="sm"
          className="font-medium"
        />
      );
    }
  }
}

export interface SpreadsheetCellProps {
  store: ActiveCellStore;
  rowId: string;
  tx: TransactionDto;
  col: DataColumnId;
  colIndex: number;
  field: EditableField | undefined;
  editable: boolean;
  isDraft: boolean;
  rawValue: string;
  isEditing: boolean;
  editingInitial: string | undefined;
  error: string | undefined;
  hasRowError: boolean;
  saving: boolean;
  stickyLeft: number | undefined;
  width: number;
  onActivate: (rowId: string, col: DataColumnId) => void;
  onStartEdit: (rowId: string, col: DataColumnId) => void;
  onCommitEdit: (rowId: string, col: DataColumnId, raw: string, move: EditorMove) => void;
  onCancelEdit: (rowId: string, col: DataColumnId) => void;
}

export const SpreadsheetCell = memo(function SpreadsheetCell({
  store,
  rowId,
  tx,
  col,
  colIndex,
  field,
  editable,
  isDraft,
  rawValue,
  isEditing,
  editingInitial,
  error,
  hasRowError,
  saving,
  stickyLeft,
  width,
  onActivate,
  onStartEdit,
  onCommitEdit,
  onCancelEdit,
}: SpreadsheetCellProps) {
  const isActive = useIsActiveCell(store, rowId, col);
  const meta = COLUMN_META[col];

  return (
    <div
      role="gridcell"
      aria-colindex={colIndex}
      aria-readonly={!editable ? true : undefined}
      aria-invalid={error ? true : undefined}
      data-cell={`${rowId}:${col}`}
      data-col={col}
      tabIndex={isActive ? 0 : -1}
      style={{ width, left: stickyLeft }}
      className={cn(
        'relative flex h-full min-w-0 shrink-0 items-center gap-1.5 border-r border-border/50 px-2.5 outline-none',
        'focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent',
        meta.align === 'right' && 'justify-end',
        stickyLeft !== undefined && 'sheet-sticky',
        error && 'shadow-[inset_0_0_0_1px_var(--expense)]',
        isActive && 'outline outline-2 -outline-offset-2 outline-accent',
      )}
      onMouseDown={(event) => {
        if (!isEditing) event.currentTarget.focus({ preventScroll: true });
        onActivate(rowId, col);
      }}
      onDoubleClick={() => {
        if (editable && !isEditing) onStartEdit(rowId, col);
      }}
      onFocus={() => onActivate(rowId, col)}
    >
      {isEditing && field && editable ? (
        <CellEditor
          key={`${rowId}:${col}:${editingInitial ?? ''}`}
          tx={tx}
          col={col}
          field={field}
          rawValue={rawValue}
          initialText={editingInitial}
          autoFocus
          onCommit={(raw, move) => onCommitEdit(rowId, col, raw, move)}
          onCancel={() => onCancelEdit(rowId, col)}
        />
      ) : (
        <>
          <div
            className={cn(
              'flex min-w-0 flex-1 items-center gap-1',
              meta.align === 'right' && 'justify-end',
            )}
          >
            {error ? (
              <span className="truncate text-[11px] font-medium text-expense" title={error}>
                {error}
              </span>
            ) : (
              <DisplayValue tx={tx} col={col} isDraft={isDraft} rawValue={rawValue} />
            )}
          </div>
          {saving && col === 'description' && (
            <span className="shrink-0 text-[10px] text-fg-muted/70" aria-label="Salvando">
              salvando…
            </span>
          )}
          {hasRowError && col === 'description' && (
            <span
              className="shrink-0 rounded bg-expense/10 px-1 text-[10px] font-medium leading-4 text-expense"
              title="Linha com erro"
            >
              com erro
            </span>
          )}
        </>
      )}
    </div>
  );
});
