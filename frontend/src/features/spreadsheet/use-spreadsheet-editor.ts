import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import {
  createTransactionSchema,
  formatCentsPlain,
  formatCivilDate,
  parseCivil,
  parseMoneyToCents,
  parseSpreadsheetDate,
  toISO,
  todayCivil,
  type BulkSnapshotItem,
  type BulkUpdateTransactionsInput,
  type TransactionDto,
  type TransactionTotalsDto,
  type UpdateTransactionInput,
} from '@finace/shared';
import { ApiError, api } from '@/lib/api';
import {
  applyPatchToDto,
  emptyDraft,
  parseDraftField,
  parseFieldInput,
  restoreInputOf,
  rowHasErrors,
  DRAFT_ID,
  type DraftRow,
  type EditContext,
  type EditableField,
} from './spreadsheet-model';

/** Debounce do salvamento otimista por linha (doc 03 §5). */
const SAVE_DEBOUNCE_MS = 400;
const UNDO_LIMIT = 20;

export type CellErrors = Partial<Record<EditableField, string>>;

export interface UndoCellEntry {
  kind: 'cell';
  txId: string;
  before: UpdateTransactionInput;
  label: string;
}

export interface UndoBulkUpdateEntry {
  kind: 'bulk-update';
  items: BulkSnapshotItem[];
  label: string;
}

export interface UndoBulkDeleteEntry {
  kind: 'bulk-delete';
  ids: string[];
  label: string;
}

export interface UndoCreateEntry {
  kind: 'create';
  id: string;
  label: string;
}

export type UndoEntry = UndoCellEntry | UndoBulkUpdateEntry | UndoBulkDeleteEntry | UndoCreateEntry;

export function apiErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    return error.problem.detail ?? error.problem.title;
  }
  if (error instanceof Error && error.message) return error.message;
  return 'Falha de conexão com o servidor';
}

interface PendingRow {
  patch: UpdateTransactionInput;
  timer: number | null;
  inFlight: boolean;
  /** Estado visível antes do primeiro patch ainda não confirmado. */
  revertTo: TransactionDto | null;
}

interface EditorOptions {
  items: TransactionDto[];
  totals: TransactionTotalsDto | undefined;
  ctx: EditContext;
  defaultAccountId: string;
  canCreate: boolean;
}

function contribution(tx: TransactionDto): { income: number; expense: number } {
  return {
    income: tx.type === 'INCOME' ? tx.amountCents : 0,
    expense: tx.type === 'EXPENSE' ? tx.amountCents : 0,
  };
}

function draftIsComplete(draft: DraftRow, ctx: EditContext): boolean {
  if (rowHasErrors(draft.errors)) return false;
  if (!draft.description.trim()) return false;
  if (!draft.amountText.trim()) return false;
  let cents: number;
  try {
    cents = parseMoneyToCents(draft.amountText);
  } catch {
    return false;
  }
  if (cents <= 0) return false;
  try {
    parseSpreadsheetDate(draft.dateText, todayCivil());
  } catch {
    return false;
  }
  if (draft.type === 'TRANSFER') return false;
  const account = ctx.accountsById.get(draft.accountId);
  if (!account || account.archived) return false;
  if (draft.categoryId) {
    const category = ctx.categoriesById.get(draft.categoryId);
    if (!category || category.kind !== draft.type) return false;
  }
  return true;
}

export function useSpreadsheetEditor({
  items,
  totals,
  ctx,
  defaultAccountId,
  canCreate,
}: EditorOptions) {
  const queryClient = useQueryClient();

  const [optimistic, setOptimistic] = useState<Record<string, TransactionDto>>({});
  const [errors, setErrors] = useState<Record<string, CellErrors>>({});
  const [savingIds, setSavingIds] = useState<Record<string, true>>({});
  const [draft, setDraft] = useState<DraftRow>(() => emptyDraft(defaultAccountId));
  const [undoCount, setUndoCount] = useState(0);
  const [bulkBusy, setBulkBusy] = useState(false);

  const optimisticRef = useRef(optimistic);
  const errorsRef = useRef(errors);
  const ctxRef = useRef(ctx);
  const draftRef = useRef(draft);
  const baseById = useMemo(() => new Map(items.map((tx) => [tx.id, tx])), [items]);
  const baseByIdRef = useRef(baseById);
  const pendingRef = useRef(new Map<string, PendingRow>());
  const undoRef = useRef<UndoEntry[]>([]);
  const creatingRef = useRef(false);

  ctxRef.current = ctx;
  baseByIdRef.current = baseById;

  const setOptimisticBoth = useCallback((next: Record<string, TransactionDto>) => {
    optimisticRef.current = next;
    setOptimistic(next);
  }, []);

  const setErrorsBoth = useCallback((next: Record<string, CellErrors>) => {
    errorsRef.current = next;
    setErrors(next);
  }, []);

  const setSaving = useCallback((rowId: string, on: boolean) => {
    setSavingIds((prev) => {
      if (on) {
        if (prev[rowId]) return prev;
        return { ...prev, [rowId]: true };
      }
      if (!prev[rowId]) return prev;
      const next = { ...prev };
      delete next[rowId];
      return next;
    });
  }, []);

  const setCellError = useCallback(
    (rowId: string, field: EditableField, message: string) => {
      const current = errorsRef.current[rowId] ?? {};
      setErrorsBoth({ ...errorsRef.current, [rowId]: { ...current, [field]: message } });
    },
    [setErrorsBoth],
  );

  const clearCellError = useCallback(
    (rowId: string, field: EditableField) => {
      const current = errorsRef.current[rowId];
      if (!current || !(field in current)) return;
      const rowErrors = { ...current };
      delete rowErrors[field];
      const next = { ...errorsRef.current };
      if (Object.keys(rowErrors).length) next[rowId] = rowErrors;
      else delete next[rowId];
      setErrorsBoth(next);
    },
    [setErrorsBoth],
  );

  const pushUndo = useCallback((entry: UndoEntry) => {
    undoRef.current = [...undoRef.current.slice(-(UNDO_LIMIT - 1)), entry];
    setUndoCount(undoRef.current.length);
  }, []);

  const invalidateAll = useCallback(async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['spreadsheet'] }),
      queryClient.invalidateQueries({ queryKey: ['transactions'] }),
      queryClient.invalidateQueries({ queryKey: ['accounts'] }),
      queryClient.invalidateQueries({ queryKey: ['dashboard'] }),
      queryClient.invalidateQueries({ queryKey: ['budgets'] }),
    ]);
  }, [queryClient]);

  const cancelPendingFor = useCallback(
    (rowId: string) => {
      const pending = pendingRef.current.get(rowId);
      if (!pending) return;
      if (pending.timer !== null) window.clearTimeout(pending.timer);
      pendingRef.current.delete(rowId);
      setSaving(rowId, false);
    },
    [setSaving],
  );

  const flushRow = useCallback(
    async (rowId: string) => {
      const pending = pendingRef.current.get(rowId);
      if (!pending || pending.inFlight) return;
      const patch = pending.patch;
      pending.patch = {};
      if (!Object.keys(patch).length) {
        pendingRef.current.delete(rowId);
        setSaving(rowId, false);
        return;
      }

      pending.inFlight = true;
      try {
        await api.transactions.update(rowId, patch);
        pending.inFlight = false;
        if (Object.keys(pending.patch).length > 0) {
          if (pending.timer === null) {
            pending.timer = window.setTimeout(() => {
              pending.timer = null;
              void flushRow(rowId);
            }, SAVE_DEBOUNCE_MS);
          }
        } else {
          pendingRef.current.delete(rowId);
          setSaving(rowId, false);
        }
        void invalidateAll();
      } catch (error) {
        pending.inFlight = false;
        if (pending.timer !== null) window.clearTimeout(pending.timer);
        pendingRef.current.delete(rowId);
        setSaving(rowId, false);

        const revert = pending.revertTo;
        const nextOptimistic = { ...optimisticRef.current };
        if (revert) nextOptimistic[rowId] = revert;
        else delete nextOptimistic[rowId];
        setOptimisticBoth(nextOptimistic);

        undoRef.current = undoRef.current.filter(
          (entry) => !(entry.kind === 'cell' && entry.txId === rowId),
        );
        setUndoCount(undoRef.current.length);
        toast.error('Não foi possível salvar a alteração.', {
          description: apiErrorMessage(error),
        });
        void invalidateAll();
      }
    },
    [invalidateAll, setOptimisticBoth, setSaving],
  );

  const scheduleSave = useCallback(
    (rowId: string, patch: UpdateTransactionInput, beforeRow: TransactionDto) => {
      const existing = pendingRef.current.get(rowId);
      const pending: PendingRow = existing ?? {
        patch: {},
        timer: null,
        inFlight: false,
        revertTo: beforeRow,
      };
      if (existing?.timer != null) window.clearTimeout(existing.timer);
      pending.patch = { ...pending.patch, ...patch };
      if (!pending.inFlight) {
        pending.timer = window.setTimeout(() => {
          pending.timer = null;
          void flushRow(rowId);
        }, SAVE_DEBOUNCE_MS);
      }
      pendingRef.current.set(rowId, pending);
      setSaving(rowId, true);
    },
    [flushRow, setSaving],
  );

  const sendImmediate = useCallback(
    async (rowId: string, input: UpdateTransactionInput): Promise<void> => {
      cancelPendingFor(rowId);
      setSaving(rowId, true);
      try {
        await api.transactions.update(rowId, input);
      } finally {
        setSaving(rowId, false);
      }
    },
    [cancelPendingFor, setSaving],
  );

  const performUndo = useCallback(
    async (entry: UndoEntry) => {
      const before = undoRef.current;
      undoRef.current = before.filter((item) => item !== entry);
      setUndoCount(undoRef.current.length);
      try {
        if (entry.kind === 'cell') {
          const current = optimisticRef.current[entry.txId] ?? baseByIdRef.current.get(entry.txId);
          if (current) {
            const restored = applyPatchToDto(current, entry.before, ctxRef.current);
            setOptimisticBoth({ ...optimisticRef.current, [entry.txId]: restored });
          }
          await sendImmediate(entry.txId, entry.before);
        } else if (entry.kind === 'bulk-update') {
          await api.transactions.bulkRestoreSnapshot({ items: entry.items });
        } else if (entry.kind === 'bulk-delete') {
          await api.transactions.bulkRestore(entry.ids);
        } else {
          await api.transactions.remove(entry.id);
        }
        await invalidateAll();
        toast('Alteração desfeita.');
      } catch (error) {
        undoRef.current = [...undoRef.current.slice(-(UNDO_LIMIT - 1)), entry];
        setUndoCount(undoRef.current.length);
        toast.error('Não foi possível desfazer.', { description: apiErrorMessage(error) });
        void invalidateAll();
      }
    },
    [invalidateAll, sendImmediate, setOptimisticBoth],
  );

  const undoLast = useCallback(() => {
    const entry = undoRef.current.at(-1);
    if (!entry) return;
    void performUndo(entry);
  }, [performUndo]);

  const commitCell = useCallback(
    (rowId: string, field: EditableField, raw: string): boolean => {
      const tx = optimisticRef.current[rowId] ?? baseByIdRef.current.get(rowId);
      if (!tx || tx.id === DRAFT_ID) return false;
      const result = parseFieldInput(field, raw, tx, ctxRef.current);
      if (result.error) {
        setCellError(rowId, field, result.error);
        return false;
      }
      clearCellError(rowId, field);
      if (result.noop || !result.patch) return true;

      const next = applyPatchToDto(tx, result.patch, ctxRef.current);
      setOptimisticBoth({ ...optimisticRef.current, [rowId]: next });
      pushUndo({
        kind: 'cell',
        txId: rowId,
        before: restoreInputOf(tx),
        label: 'Alteração na planilha',
      });
      scheduleSave(rowId, result.patch, tx);
      return true;
    },
    [clearCellError, pushUndo, scheduleSave, setCellError, setOptimisticBoth],
  );

  const clearCell = useCallback(
    (rowId: string, field: EditableField): boolean => commitCell(rowId, field, ''),
    [commitCell],
  );

  const persistDraft = useCallback(
    async (next: DraftRow): Promise<void> => {
      if (creatingRef.current) return;
      const currentCtx = ctxRef.current;
      if (!draftIsComplete(next, currentCtx)) return;

      let amountCents: number;
      try {
        amountCents = parseMoneyToCents(next.amountText);
      } catch {
        return;
      }
      let dateIso: string;
      try {
        dateIso = toISO(parseSpreadsheetDate(next.dateText, todayCivil()));
      } catch {
        return;
      }

      const parsed = createTransactionSchema.safeParse({
        description: next.description.trim(),
        amountCents,
        type: next.type,
        date: dateIso,
        dueDate: null,
        paidAt: null,
        accountId: next.accountId,
        destinationAccountId: null,
        categoryId: next.categoryId ?? null,
        paymentMethod: next.paymentMethod,
        notes: null,
      });
      if (!parsed.success) return;

      creatingRef.current = true;
      setSaving(DRAFT_ID, true);
      try {
        const created = await api.transactions.create(parsed.data, crypto.randomUUID());
        const usableAccount =
          currentCtx.accounts.find((account) => !account.archived)?.id ?? defaultAccountId;
        const fresh = emptyDraft(usableAccount);
        draftRef.current = fresh;
        setDraft(fresh);
        pushUndo({ kind: 'create', id: created.id, label: 'Criação na planilha' });
        await invalidateAll();
        toast.success('Lançamento criado.');
      } catch (error) {
        toast.error('Não foi possível salvar o novo lançamento.', {
          description: apiErrorMessage(error),
        });
      } finally {
        creatingRef.current = false;
        setSaving(DRAFT_ID, false);
      }
    },
    [defaultAccountId, invalidateAll, pushUndo, setSaving],
  );

  const updateDraftField = useCallback(
    (field: EditableField, raw: string) => {
      if (field === 'status') return;
      const current = draftRef.current;
      const parsed = parseDraftField(field, raw, current, ctxRef.current);
      const { error, description, amountCents, date, type, accountId, categoryId, paymentMethod } =
        parsed;
      let next: DraftRow;

      if (error) {
        next = { ...current, errors: { ...current.errors, [field]: error } };
      } else {
        const rowErrors = { ...current.errors };
        delete rowErrors[field];
        next = { ...current, errors: rowErrors };
        if (description !== undefined) next.description = description;
        if (amountCents !== undefined) next.amountText = formatCentsPlain(amountCents);
        if (date !== undefined) {
          try {
            next.dateText = formatCivilDate(parseCivil(date));
          } catch {
            next.dateText = raw;
          }
        }
        if (type !== undefined) next.type = type;
        if (accountId !== undefined) next.accountId = accountId;
        if (categoryId !== undefined) next.categoryId = categoryId;
        if (paymentMethod !== undefined) next.paymentMethod = paymentMethod;

        if (field === 'type' && next.categoryId) {
          const category = ctxRef.current.categoriesById.get(next.categoryId);
          if (category && category.kind !== next.type) {
            next.errors = {
              ...next.errors,
              categoryId: 'Categoria não combina com o tipo',
            };
          }
        }
        if (field === 'categoryId' && next.errors.accountId) {
          // não altera outros erros; apenas mantém o objeto imutável
        }
      }

      draftRef.current = next;
      setDraft(next);
      void persistDraft(next);
    },
    [persistDraft],
  );

  // Rascunho acompanha a primeira conta disponível quando as contas carregam.
  useEffect(() => {
    const current = draftRef.current;
    if (current.accountId) {
      const account = ctx.accountsById.get(current.accountId);
      if (account && !account.archived) return;
    }
    if (!defaultAccountId) return;
    const rowErrors = { ...current.errors };
    delete rowErrors.accountId;
    const next: DraftRow = { ...current, accountId: defaultAccountId, errors: rowErrors };
    draftRef.current = next;
    setDraft(next);
  }, [defaultAccountId, ctx]);

  // Se o rascunho deixou de ser possível (nenhuma conta ativa), limpa o estado salvo.
  useEffect(() => {
    if (canCreate) return;
    const current = draftRef.current;
    if (!current.description && !current.amountText && !current.categoryId) return;
    const fresh = emptyDraft('');
    draftRef.current = fresh;
    setDraft(fresh);
  }, [canCreate]);

  const displayRows = useMemo(
    () => items.map((tx) => optimistic[tx.id] ?? tx),
    [items, optimistic],
  );

  const displayTotals = useMemo<TransactionTotalsDto | undefined>(() => {
    if (!totals) return undefined;
    let income = totals.incomeCents;
    let expense = totals.expenseCents;
    for (const base of items) {
      const edited = optimistic[base.id];
      if (!edited) continue;
      const before = contribution(base);
      const after = contribution(edited);
      income += after.income - before.income;
      expense += after.expense - before.expense;
    }
    return {
      ...totals,
      incomeCents: income,
      expenseCents: expense,
      netCents: income - expense,
    };
  }, [items, optimistic, totals]);

  const snapshotOf = useCallback(
    (tx: TransactionDto): BulkSnapshotItem => ({
      id: tx.id,
      categoryId: tx.category?.id ?? null,
      accountId: tx.accountId,
      destinationAccountId: tx.destinationAccountId,
      paymentMethod: tx.paymentMethod,
      paidAt: tx.paidAt,
    }),
    [],
  );

  const bulkUpdate = useCallback(
    async (ids: string[], input: Omit<BulkUpdateTransactionsInput, 'ids'>): Promise<boolean> => {
      const targets = ids.filter((id) => id !== DRAFT_ID);
      if (!targets.length) return false;
      if (targets.some((id) => rowHasErrors(errorsRef.current[id]))) {
        toast.error('Corrija as células com erro antes de salvar em lote.');
        return false;
      }
      const snapshots: BulkSnapshotItem[] = [];
      for (const id of targets) {
        const tx = optimisticRef.current[id] ?? baseByIdRef.current.get(id);
        if (tx) snapshots.push(snapshotOf(tx));
      }
      if (!snapshots.length) return false;

      setBulkBusy(true);
      try {
        const result = await api.transactions.bulkUpdate({
          ids: snapshots.map((s) => s.id),
          ...input,
        });
        const changed = new Set(result.ids);
        const changedSnapshots = snapshots.filter((snapshot) => changed.has(snapshot.id));
        for (const id of changed) cancelPendingFor(id);
        if (changedSnapshots.length) {
          pushUndo({ kind: 'bulk-update', items: changedSnapshots, label: 'Alteração em lote' });
        }
        const nextOptimistic = { ...optimisticRef.current };
        for (const id of changed) delete nextOptimistic[id];
        setOptimisticBoth(nextOptimistic);
        const nextErrors = { ...errorsRef.current };
        for (const id of changed) delete nextErrors[id];
        setErrorsBoth(nextErrors);
        await invalidateAll();
        const label =
          result.updated === 1
            ? '1 lançamento atualizado.'
            : `${result.updated} lançamentos atualizados.`;
        toast.success(label);
        return true;
      } catch (error) {
        toast.error('Não foi possível aplicar a alteração em lote.', {
          description: apiErrorMessage(error),
        });
        return false;
      } finally {
        setBulkBusy(false);
      }
    },
    [cancelPendingFor, invalidateAll, pushUndo, setErrorsBoth, setOptimisticBoth, snapshotOf],
  );

  const bulkDelete = useCallback(
    async (ids: string[]): Promise<string[]> => {
      const targets = ids.filter(
        (id) => id !== DRAFT_ID && (optimisticRef.current[id] ?? baseByIdRef.current.get(id)),
      );
      if (!targets.length) return [];
      setBulkBusy(true);
      try {
        const result = await api.transactions.bulkDelete(targets);
        const removed = result.ids;
        if (removed.length) {
          for (const id of removed) cancelPendingFor(id);
          const nextOptimistic = { ...optimisticRef.current };
          for (const id of removed) delete nextOptimistic[id];
          setOptimisticBoth(nextOptimistic);
          const nextErrors = { ...errorsRef.current };
          for (const id of removed) delete nextErrors[id];
          setErrorsBoth(nextErrors);

          const entry: UndoBulkDeleteEntry = {
            kind: 'bulk-delete',
            ids: removed,
            label: 'Exclusão em lote',
          };
          pushUndo(entry);
          await invalidateAll();
          toast(
            removed.length === 1
              ? '1 lançamento excluído.'
              : `${removed.length} lançamentos excluídos.`,
            {
              description: 'O saldo será recalculado. Você pode desfazer agora.',
              action: {
                label: 'Desfazer',
                onClick: () => void performUndo(entry),
              },
            },
          );
        }
        return removed;
      } catch (error) {
        toast.error('Não foi possível excluir os lançamentos.', {
          description: apiErrorMessage(error),
        });
        return [];
      } finally {
        setBulkBusy(false);
      }
    },
    [cancelPendingFor, invalidateAll, performUndo, pushUndo, setErrorsBoth, setOptimisticBoth],
  );

  // Ao desmontar, envia alterações ainda no debounce em vez de perdê-las.
  useEffect(() => {
    const pending = pendingRef.current;
    return () => {
      for (const [rowId, row] of pending) {
        if (row.timer !== null) window.clearTimeout(row.timer);
        row.timer = null;
        if (!row.inFlight && Object.keys(row.patch).length > 0) {
          void api.transactions.update(rowId, row.patch).catch(() => undefined);
        }
      }
      pending.clear();
    };
  }, []);

  const errorRowCount = useMemo(() => Object.keys(errors).length, [errors]);

  return {
    displayRows,
    displayTotals,
    optimistic,
    errors,
    errorRowCount,
    savingIds,
    draft,
    updateDraftField,
    commitCell,
    clearCell,
    undoCount,
    undoLast,
    bulkBusy,
    bulkUpdate,
    bulkDelete,
  };
}
