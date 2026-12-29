import {
  deriveStatus,
  formatCentsPlain,
  formatCivilDate,
  parseCivil,
  parseMoneyToCents,
  parseSpreadsheetDate,
  PAYMENT_METHOD_LABELS,
  PAYMENT_METHODS,
  toISO,
  todayCivil,
  type AccountDto,
  type CategoryDto,
  type PaymentMethod,
  type SpreadsheetSort,
  type TransactionDto,
  type TxType,
  type UpdateTransactionInput,
} from '@finace/shared';
import type { FlatCategory } from '@/features/categories/category-utils';

export const DRAFT_ID = '__draft__';

export type DataColumnId =
  'date' | 'description' | 'category' | 'account' | 'type' | 'paymentMethod' | 'status' | 'amount';
export type ColumnId = 'select' | DataColumnId;

export type EditableField =
  | 'date'
  | 'description'
  | 'categoryId'
  | 'accountId'
  | 'type'
  | 'paymentMethod'
  | 'status'
  | 'amountCents';

export interface ColumnMeta {
  label: string;
  /** Largura inicial em px. */
  width: number;
  minWidth: number;
  editable?: EditableField;
  sortable?: SpreadsheetSort;
  /** Data e descrição ficam fixas; não podem ser ocultadas. */
  locked?: boolean;
  align?: 'left' | 'right';
}

export const COLUMN_ORDER: DataColumnId[] = [
  'date',
  'description',
  'category',
  'account',
  'type',
  'paymentMethod',
  'status',
  'amount',
];

export const COLUMN_META: Record<DataColumnId, ColumnMeta> = {
  date: {
    label: 'Data',
    width: 104,
    minWidth: 84,
    editable: 'date',
    sortable: 'date',
    locked: true,
  },
  description: {
    label: 'Descrição',
    width: 224,
    minWidth: 140,
    editable: 'description',
    sortable: 'description',
    locked: true,
  },
  category: {
    label: 'Categoria',
    width: 140,
    minWidth: 96,
    editable: 'categoryId',
    sortable: 'category',
  },
  account: {
    label: 'Conta',
    width: 144,
    minWidth: 96,
    editable: 'accountId',
    sortable: 'account',
  },
  type: {
    label: 'Tipo',
    width: 96,
    minWidth: 82,
    editable: 'type',
    sortable: 'type',
  },
  paymentMethod: {
    label: 'Forma de pagamento',
    width: 128,
    minWidth: 96,
    editable: 'paymentMethod',
  },
  status: {
    label: 'Situação',
    width: 104,
    minWidth: 92,
    editable: 'status',
  },
  amount: {
    label: 'Valor',
    width: 124,
    minWidth: 96,
    editable: 'amountCents',
    sortable: 'amount',
    align: 'right',
  },
};

export const SELECT_WIDTH = 36;

export const DEFAULT_WIDTHS: Record<DataColumnId, number> = Object.fromEntries(
  COLUMN_ORDER.map((id) => [id, COLUMN_META[id].width]),
) as Record<DataColumnId, number>;

export interface EditContext {
  accounts: AccountDto[];
  flatCategories: FlatCategory[];
  accountsById: Map<string, AccountDto>;
  categoriesById: Map<string, CategoryDto>;
}

export function buildEditContext(
  accounts: AccountDto[],
  flatCategories: FlatCategory[],
): EditContext {
  const accountsById = new Map<string, AccountDto>();
  for (const account of accounts) accountsById.set(account.id, account);
  const categoriesById = new Map<string, CategoryDto>();
  for (const { category } of flatCategories) categoriesById.set(category.id, category);
  return { accounts, flatCategories, accountsById, categoriesById };
}

function normalize(value: string): string {
  return value
    .trim()
    .toLocaleLowerCase('pt-BR')
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '');
}

function parseTypeInput(raw: string): TxType | null {
  const value = normalize(raw);
  if (!value) return null;
  if (value === 'income' || value === 'receita') return 'INCOME';
  if (value === 'expense' || value === 'despesa') return 'EXPENSE';
  if (value === 'transfer' || value === 'transferencia') return 'TRANSFER';
  return null;
}

function parsePaymentInput(raw: string): PaymentMethod | null {
  const value = normalize(raw);
  if (!value) return null;
  for (const method of PAYMENT_METHODS) {
    if (value === normalize(method) || value === normalize(PAYMENT_METHOD_LABELS[method])) {
      return method;
    }
  }
  return null;
}

/** Texto editável/copiável de uma célula. */
export function fieldRawValue(tx: TransactionDto, field: EditableField): string {
  switch (field) {
    case 'date':
      return formatCivilDate(tx.date);
    case 'description':
      return tx.description;
    case 'categoryId':
      return tx.category?.name ?? '';
    case 'accountId':
      return tx.account.name;
    case 'type':
      return tx.type;
    case 'paymentMethod':
      return tx.paymentMethod;
    case 'status':
      return tx.paidAt ? 'PAID' : 'PENDING';
    case 'amountCents':
      return formatCentsPlain(tx.amountCents);
  }
}

export interface ParsedCellEdit {
  patch?: UpdateTransactionInput;
  error?: string;
  noop?: boolean;
}

/** Converte texto digitado/colado em patch validado, com mensagem curta pt-BR. */
export function parseFieldInput(
  field: EditableField,
  raw: string,
  tx: TransactionDto,
  ctx: EditContext,
): ParsedCellEdit {
  switch (field) {
    case 'description': {
      const value = raw.trim();
      if (!value) return { error: 'Informe uma descrição' };
      if (value.length > 160) return { error: 'Máximo de 160 caracteres' };
      if (value === tx.description) return { noop: true };
      return { patch: { description: value } };
    }

    case 'amountCents': {
      if (!raw.trim()) return { error: 'Informe um valor' };
      let cents: number;
      try {
        cents = parseMoneyToCents(raw);
      } catch {
        return { error: 'Valor inválido' };
      }
      if (cents <= 0) return { error: 'Valor deve ser maior que zero' };
      if (cents === tx.amountCents) return { noop: true };
      return { patch: { amountCents: cents } };
    }

    case 'date': {
      let iso: string;
      try {
        iso = toISO(parseSpreadsheetDate(raw, todayCivil()));
      } catch (error) {
        return { error: error instanceof Error ? error.message : 'Data inválida' };
      }
      if (iso === tx.date) return { noop: true };
      return { patch: { date: iso } };
    }

    case 'categoryId': {
      const value = raw.trim();
      if (!value) {
        if (!tx.category) return { noop: true };
        return { patch: { categoryId: null } };
      }
      if (tx.type === 'TRANSFER') return { error: 'Transferência não recebe categoria' };

      const byId = ctx.categoriesById.get(value);
      const candidates = byId
        ? [byId]
        : ctx.flatCategories
            .map((item) => item.category)
            .filter(
              (category) =>
                normalize(category.name) === normalize(value) && category.id !== tx.category?.id,
            )
            .concat(
              ctx.flatCategories
                .map((item) => item.category)
                .filter(
                  (category) =>
                    normalize(category.name) === normalize(value) &&
                    category.id === tx.category?.id,
                ),
            );
      if (!candidates.length) return { error: 'Categoria não encontrada' };
      const match = candidates.find((category) => category.kind === tx.type) ?? candidates[0];
      if (match.id === tx.category?.id) return { noop: true };
      if (match.kind !== tx.type) {
        return {
          error:
            tx.type === 'INCOME' ? 'Use uma categoria de receita' : 'Use uma categoria de despesa',
        };
      }
      return { patch: { categoryId: match.id } };
    }

    case 'accountId': {
      const value = raw.trim();
      if (!value) return { error: 'Informe uma conta' };
      const byId = ctx.accountsById.get(value);
      const byName = ctx.accounts.find((account) => normalize(account.name) === normalize(value));
      const account = byId ?? byName;
      if (!account) return { error: 'Conta não encontrada' };
      if (account.archived && account.id !== tx.accountId) {
        return { error: 'Conta arquivada' };
      }
      if (account.id === tx.accountId) return { noop: true };
      if (tx.type === 'TRANSFER' && account.id === tx.destinationAccountId) {
        return { error: 'Destino deve ser diferente da origem' };
      }
      return { patch: { accountId: account.id } };
    }

    case 'type': {
      const type = parseTypeInput(raw);
      if (!type) return { error: 'Tipo inválido' };
      if (type === tx.type) return { noop: true };
      if (tx.type === 'TRANSFER' || type === 'TRANSFER') {
        return { error: 'Altere transferências pelo formulário' };
      }
      if (tx.category && tx.category.id) {
        const category = ctx.categoriesById.get(tx.category.id);
        if (category && category.kind !== type) {
          return { error: 'Categoria atual não combina com o tipo' };
        }
      }
      return { patch: { type } };
    }

    case 'paymentMethod': {
      const method = parsePaymentInput(raw);
      if (!method) return { error: 'Forma de pagamento inválida' };
      if (method === tx.paymentMethod) return { noop: true };
      return { patch: { paymentMethod: method } };
    }

    case 'status': {
      const value = normalize(raw);
      const paid = ['paid', 'pago', 'paga'].includes(value);
      const pending = ['pending', 'pendente', 'overdue', 'atrasado', 'atrasada'].includes(value);
      if (!paid && !pending) return { error: 'Situação inválida' };
      const currentlyPaid = tx.paidAt !== null;
      if (paid === currentlyPaid) return { noop: true };
      return { patch: { paidAt: paid ? new Date().toISOString() : null } };
    }
  }
}

/** Aplica o patch na linha local para o update otimista. */
export function applyPatchToDto(
  tx: TransactionDto,
  patch: UpdateTransactionInput,
  ctx: EditContext,
): TransactionDto {
  const next: TransactionDto = { ...tx };

  if (patch.description !== undefined) next.description = patch.description;
  if (patch.amountCents !== undefined) next.amountCents = patch.amountCents;
  if (patch.date !== undefined) next.date = patch.date;
  if (patch.type !== undefined) next.type = patch.type;
  if (patch.paymentMethod !== undefined) next.paymentMethod = patch.paymentMethod;
  if (patch.accountId !== undefined) {
    const account = ctx.accountsById.get(patch.accountId);
    if (account) {
      next.account = {
        id: account.id,
        name: account.name,
        type: account.type,
        color: account.color,
      };
      next.accountId = account.id;
    }
  }
  if (patch.categoryId !== undefined) {
    const category = patch.categoryId ? ctx.categoriesById.get(patch.categoryId) : undefined;
    next.category = category
      ? {
          id: category.id,
          name: category.name,
          color: category.color,
          parentId: category.parentId,
        }
      : null;
  }
  if (patch.paidAt !== undefined) {
    next.paidAt = patch.paidAt;
  }
  // A situação é sempre derivada dos campos atuais da linha (data, vencimento e pagamento).
  next.status = deriveStatus(
    {
      paidAt: next.paidAt ? new Date(next.paidAt) : null,
      dueDate: next.dueDate ? parseCivil(next.dueDate) : null,
      date: parseCivil(next.date),
    },
    todayCivil(),
  );
  return next;
}

export interface DraftRow {
  description: string;
  amountText: string;
  dateText: string;
  type: TxType;
  accountId: string;
  categoryId: string | null;
  paymentMethod: PaymentMethod;
  errors: Partial<Record<EditableField, string>>;
}

export function emptyDraft(accountId: string): DraftRow {
  return {
    description: '',
    amountText: '',
    dateText: formatCivilDate(todayCivil()),
    type: 'EXPENSE',
    accountId,
    categoryId: null,
    paymentMethod: 'PIX',
    errors: {},
  };
}

export interface DraftParsed {
  description?: string;
  amountCents?: number;
  date?: string;
  type?: TxType;
  accountId?: string;
  categoryId?: string | null;
  paymentMethod?: PaymentMethod;
  error?: string;
}

export function parseDraftField(
  field: EditableField,
  raw: string,
  draft: DraftRow,
  ctx: EditContext,
): DraftParsed {
  switch (field) {
    case 'description': {
      const value = raw.trim();
      if (!value) return { error: 'Informe uma descrição' };
      if (value.length > 160) return { error: 'Máximo de 160 caracteres' };
      return { description: value };
    }
    case 'amountCents': {
      if (!raw.trim()) return { error: 'Informe um valor' };
      try {
        const cents = parseMoneyToCents(raw);
        if (cents <= 0) return { error: 'Valor deve ser maior que zero' };
        return { amountCents: cents };
      } catch {
        return { error: 'Valor inválido' };
      }
    }
    case 'date': {
      try {
        return { date: toISO(parseSpreadsheetDate(raw, todayCivil())) };
      } catch (error) {
        return { error: error instanceof Error ? error.message : 'Data inválida' };
      }
    }
    case 'type': {
      const type = parseTypeInput(raw);
      if (!type) return { error: 'Tipo inválido' };
      if (type === 'TRANSFER') return { error: 'Transferências pelo formulário' };
      return { type };
    }
    case 'accountId': {
      const account =
        ctx.accountsById.get(raw) ??
        ctx.accounts.find((item) => normalize(item.name) === normalize(raw));
      if (!account) return { error: 'Conta não encontrada' };
      if (account.archived) return { error: 'Conta arquivada' };
      return { accountId: account.id };
    }
    case 'categoryId': {
      const value = raw.trim();
      if (!value) return { categoryId: null };
      if (draft.type === 'TRANSFER') return { error: 'Transferência não recebe categoria' };
      const category =
        ctx.categoriesById.get(value) ??
        ctx.flatCategories
          .map((item) => item.category)
          .find(
            (item) =>
              normalize(item.name) === normalize(value) &&
              (draft.type === 'TRANSFER' || item.kind === draft.type),
          );
      if (!category) return { error: 'Categoria não encontrada' };
      if (category.kind !== draft.type) {
        return {
          error:
            draft.type === 'INCOME'
              ? 'Use uma categoria de receita'
              : 'Use uma categoria de despesa',
        };
      }
      return { categoryId: category.id };
    }
    case 'paymentMethod': {
      const method = parsePaymentInput(raw);
      if (!method) return { error: 'Forma de pagamento inválida' };
      return { paymentMethod: method };
    }
    case 'status':
      return { error: 'Rascunho nasce pendente' };
  }
}

/** Texto exibido/editado de um campo do rascunho (antes de existir no servidor). */
export function draftFieldRawValue(
  draft: DraftRow,
  ctx: EditContext,
  field: EditableField,
): string {
  switch (field) {
    case 'date':
      return draft.dateText;
    case 'description':
      return draft.description;
    case 'categoryId':
      return draft.categoryId ? (ctx.categoriesById.get(draft.categoryId)?.name ?? '') : '';
    case 'accountId':
      return ctx.accountsById.get(draft.accountId)?.name ?? '';
    case 'type':
      return draft.type;
    case 'paymentMethod':
      return draft.paymentMethod;
    case 'status':
      return '';
    case 'amountCents':
      return draft.amountText;
  }
}

export function draftToDto(draft: DraftRow, ctx: EditContext): TransactionDto {
  let amountCents = 0;
  try {
    amountCents = Math.max(0, parseMoneyToCents(draft.amountText || '0'));
  } catch {
    amountCents = 0;
  }
  let date = toISO(todayCivil());
  try {
    date = toISO(parseSpreadsheetDate(draft.dateText, todayCivil()));
  } catch {
    // Mantém a data de hoje apenas para desenhar a linha; o erro fica na célula.
  }
  const account = ctx.accountsById.get(draft.accountId) ??
    ctx.accounts[0] ?? {
      id: '',
      name: '—',
      type: 'CHECKING' as const,
      color: null,
    };
  const category = draft.categoryId ? ctx.categoriesById.get(draft.categoryId) : undefined;
  return {
    id: DRAFT_ID,
    type: draft.type,
    description: draft.description,
    amountCents,
    date,
    dueDate: null,
    paidAt: null,
    status: 'PENDING',
    accountId: account.id,
    destinationAccountId: null,
    account: {
      id: account.id,
      name: account.name,
      type: account.type,
      color: account.color,
    },
    destinationAccount: null,
    category: category
      ? {
          id: category.id,
          name: category.name,
          color: category.color,
          parentId: category.parentId,
        }
      : null,
    paymentMethod: draft.paymentMethod,
    notes: null,
    installmentNumber: null,
    installmentTotal: null,
    tags: [],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}

/** Campos necessários para restaurar uma linha após um Desfazer. */
export function restoreInputOf(tx: TransactionDto): UpdateTransactionInput {
  return {
    type: tx.type,
    description: tx.description,
    amountCents: tx.amountCents,
    date: tx.date,
    dueDate: tx.dueDate,
    paidAt: tx.paidAt,
    accountId: tx.accountId,
    destinationAccountId: tx.destinationAccountId,
    categoryId: tx.category?.id ?? null,
    paymentMethod: tx.paymentMethod,
    notes: tx.notes,
  };
}

export function rowHasErrors(errors: Partial<Record<EditableField, string>> | undefined): boolean {
  return Boolean(errors && Object.values(errors).some(Boolean));
}
