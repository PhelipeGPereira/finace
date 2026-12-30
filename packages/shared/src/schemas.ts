import { z } from 'zod';
import {
  ACCOUNT_TYPES,
  CATEGORY_KINDS,
  FREQUENCIES,
  INVOICE_STATUSES,
  PAYMENT_METHODS,
  ROLES,
  TX_TYPES,
} from './enums';

// ---------------------------------------------------------------------------
// Primitivos
// ---------------------------------------------------------------------------

export const civilDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use o formato AAAA-MM-DD');

export const hexColorSchema = z
  .string()
  .regex(/^#[0-9a-fA-F]{6}$/, 'Cor deve estar no formato #RRGGBB');

/** Dinheiro sempre em centavos inteiros. A API nunca recebe "1.234,56". */
export const centsSchema = z
  .number({ invalid_type_error: 'Valor deve ser numérico (centavos)' })
  .int('Valor deve ser inteiro de centavos')
  .safe('Valor excede o limite suportado');

export const positiveCentsSchema = centsSchema.positive('Valor deve ser maior que zero');
export const nonNegativeCentsSchema = centsSchema.min(0, 'Valor não pode ser negativo');

export const idSchema = z.string().uuid('Identificador inválido');

/** Query strings só têm "true"/"false"; `z.coerce.boolean()` trataria "false" como true. */
export const booleanQuerySchema = z.enum(['true', 'false']).transform((value) => value === 'true');

export const idParamSchema = z.object({ id: idSchema });

// ---------------------------------------------------------------------------
// Autenticação
// ---------------------------------------------------------------------------

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(5, 'Informe um e-mail')
  .max(254, 'E-mail muito longo')
  .email('E-mail inválido');

export const passwordSchema = z
  .string()
  .min(10, 'A senha precisa ter ao menos 10 caracteres')
  .max(128, 'A senha pode ter no máximo 128 caracteres');

export const registerSchema = z.object({
  name: z.string().trim().min(2, 'Informe seu nome').max(80),
  email: emailSchema,
  password: passwordSchema,
});

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Informe a senha').max(128),
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;

// ---------------------------------------------------------------------------
// Contas
// ---------------------------------------------------------------------------

export const accountTypeSchema = z.enum(ACCOUNT_TYPES);

export const createAccountSchema = z.object({
  name: z.string().trim().min(1, 'Informe o nome da conta').max(80),
  type: accountTypeSchema,
  institution: z.string().trim().max(80).optional(),
  openingBalanceCents: centsSchema.default(0),
  openingDate: civilDateSchema.optional(),
  color: hexColorSchema.optional(),
  icon: z.string().trim().max(40).optional(),
});

export const updateAccountSchema = createAccountSchema.partial().extend({
  archived: z.boolean().optional(),
});

export type CreateAccountInput = z.infer<typeof createAccountSchema>;
export type UpdateAccountInput = z.infer<typeof updateAccountSchema>;

// ---------------------------------------------------------------------------
// Categorias e tags
// ---------------------------------------------------------------------------

export const categoryKindSchema = z.enum(CATEGORY_KINDS);

export const createCategorySchema = z.object({
  name: z.string().trim().min(1, 'Informe o nome').max(60),
  kind: categoryKindSchema,
  parentId: idSchema.nullish(),
  color: hexColorSchema.optional(),
  icon: z.string().trim().max(40).optional(),
  sortOrder: z.number().int().min(0).max(9999).optional(),
});

export const updateCategorySchema = createCategorySchema.partial().extend({
  archived: z.boolean().optional(),
});

export const createTagSchema = z.object({
  name: z.string().trim().min(1).max(40),
  color: hexColorSchema.optional(),
});

/** Resolve nomes em tags: cria as que não existem, sem duplicar. */
export const ensureTagsSchema = z.object({
  names: z
    .array(z.string().trim().min(1, 'Tag vazia').max(40, 'Tag muito longa'))
    .min(1, 'Informe ao menos uma tag')
    .max(20, 'Máximo de 20 tags por vez'),
});

export const listCategoriesQuerySchema = z.object({
  kind: categoryKindSchema.optional(),
  includeArchived: booleanQuerySchema.default('false'),
});

export const accountStatementQuerySchema = z.object({
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(200).default(50),
  from: civilDateSchema.optional(),
  to: civilDateSchema.optional(),
});

export const listAccountsQuerySchema = z.object({
  includeArchived: booleanQuerySchema.default('false'),
});

export type CreateCategoryInput = z.infer<typeof createCategorySchema>;
export type UpdateCategoryInput = z.infer<typeof updateCategorySchema>;
export type EnsureTagsInput = z.infer<typeof ensureTagsSchema>;
export type ListCategoriesQuery = z.infer<typeof listCategoriesQuerySchema>;
export type AccountStatementQuery = z.infer<typeof accountStatementQuerySchema>;
export type ListAccountsQuery = z.infer<typeof listAccountsQuerySchema>;

/** Apelidos usados pelos controllers dos módulos. */
export type AccountListQuery = ListAccountsQuery;
export type CategoryListQuery = ListCategoriesQuery;

// ---------------------------------------------------------------------------
// Lançamentos
// ---------------------------------------------------------------------------

export const txTypeSchema = z.enum(TX_TYPES);
export const paymentMethodSchema = z.enum(PAYMENT_METHODS);

const transactionBase = z.object({
  description: z.string().trim().min(1, 'Informe uma descrição').max(160),
  amountCents: positiveCentsSchema,
  type: txTypeSchema,
  date: civilDateSchema,
  dueDate: civilDateSchema.nullish(),
  paidAt: z.string().datetime().nullish(),
  accountId: idSchema,
  destinationAccountId: idSchema.nullish(),
  categoryId: idSchema.nullish(),
  paymentMethod: paymentMethodSchema.default('PIX'),
  notes: z.string().trim().max(2000).nullish(),
  installments: z.number().int().min(1).max(60).optional(),
  tagIds: z.array(idSchema).max(20).optional(),
  /** Alternativa a `tagIds`: o servidor cria as tags que faltarem. */
  tagNames: z.array(z.string().trim().min(1).max(40)).max(20).optional(),
});

/**
 * Transferência: uma linha, duas contas, sem categoria.
 * O refine aqui vale para API e formulário — a regra é a mesma.
 */
export const createTransactionSchema = transactionBase.superRefine((value, ctx) => {
  if (value.type === 'TRANSFER') {
    if (!value.destinationAccountId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['destinationAccountId'],
        message: 'Transferência precisa de uma conta de destino.',
      });
    } else if (value.destinationAccountId === value.accountId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['destinationAccountId'],
        message: 'A conta de destino deve ser diferente da origem.',
      });
    }
    if (value.categoryId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['categoryId'],
        message: 'Transferência não recebe categoria.',
      });
    }
    if (value.installments && value.installments > 1) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['installments'],
        message: 'Transferência não pode ser parcelada.',
      });
    }
  } else {
    if (value.destinationAccountId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['destinationAccountId'],
        message: 'Apenas transferências têm conta de destino.',
      });
    }
    if (value.installments && value.installments > 1 && value.type !== 'EXPENSE') {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['installments'],
        message: 'Apenas despesas podem ser parceladas.',
      });
    }
  }
});

export const updateTransactionSchema = transactionBase
  .partial()
  .extend({ expectedUpdatedAt: z.string().datetime().optional() });

/** Duplicar cria uma cópia pendente; a data pode ser trocada no gesto. */
export const duplicateTransactionSchema = z.object({
  date: civilDateSchema.optional(),
});

export const listTagsQuerySchema = z.object({
  q: z.string().trim().max(60).optional(),
});

export const txStatusFilterSchema = z.enum(['PAID', 'PENDING', 'OVERDUE']);

export const listTransactionsQuerySchema = z.object({
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(200).default(50),
  from: civilDateSchema.optional(),
  to: civilDateSchema.optional(),
  accountId: z.union([idSchema, z.array(idSchema)]).optional(),
  categoryId: z.union([idSchema, z.array(idSchema)]).optional(),
  type: txTypeSchema.optional(),
  status: txStatusFilterSchema.optional(),
  q: z.string().trim().max(120).optional(),
  sort: z.enum(['date', 'amount', 'description', 'createdAt']).default('date'),
  direction: z.enum(['asc', 'desc']).default('desc'),
});

export type CreateTransactionInput = z.infer<typeof createTransactionSchema>;
export type UpdateTransactionInput = z.infer<typeof updateTransactionSchema>;
export type DuplicateTransactionInput = z.infer<typeof duplicateTransactionSchema>;
export type ListTransactionsQuery = z.infer<typeof listTransactionsQuerySchema>;
export type ListTagsQuery = z.infer<typeof listTagsQuerySchema>;

// ---------------------------------------------------------------------------
// Planilha (F5): grade, edição em lote e exportação
// ---------------------------------------------------------------------------

/** Colunas ordenáveis no servidor. `status` é derivado e fica fora da ordenação. */
export const SPREADSHEET_SORTS = [
  'date',
  'amount',
  'description',
  'account',
  'category',
  'type',
  'createdAt',
] as const;
export type SpreadsheetSort = (typeof SPREADSHEET_SORTS)[number];

/**
 * Filtros da planilha = os mesmos de `/transactions` (para o rodapé bater com
 * o painel e com o export), sem cursor e com teto maior de linhas.
 */
export const spreadsheetQuerySchema = listTransactionsQuerySchema.omit({ cursor: true }).extend({
  limit: z.coerce.number().int().min(1).max(10_000).default(5_000),
  sort: z.enum(SPREADSHEET_SORTS).default('date'),
});
export type SpreadsheetQuery = z.infer<typeof spreadsheetQuerySchema>;

export const EXPORT_FORMATS = ['csv', 'xlsx'] as const;
export type ExportFormat = (typeof EXPORT_FORMATS)[number];

export const exportTransactionsQuerySchema = spreadsheetQuerySchema.omit({ limit: true }).extend({
  format: z.enum(EXPORT_FORMATS).default('csv'),
});
export type ExportTransactionsQuery = z.infer<typeof exportTransactionsQuerySchema>;

export const bulkTransactionIdsSchema = z.object({
  ids: z
    .array(idSchema)
    .min(1, 'Selecione ao menos um lançamento')
    .max(5_000, 'Máximo de 5.000 lançamentos por vez'),
});

export const bulkUpdateTransactionsSchema = bulkTransactionIdsSchema
  .extend({
    /** `null` limpa a categoria; ausente não altera. */
    categoryId: idSchema.nullish(),
    accountId: idSchema.optional(),
    paymentMethod: paymentMethodSchema.optional(),
    markPaid: z.boolean().optional(),
  })
  .refine(
    (value) =>
      value.categoryId !== undefined ||
      value.accountId !== undefined ||
      value.paymentMethod !== undefined ||
      value.markPaid !== undefined,
    { message: 'Informe ao menos uma alteração' },
  );

export const bulkDeleteTransactionsSchema = bulkTransactionIdsSchema;
export const bulkRestoreTransactionsSchema = bulkTransactionIdsSchema;

/** Snapshot dos campos alteráveis para o "Desfazer" de um lote (uma transação). */
export const bulkSnapshotItemSchema = z.object({
  id: idSchema,
  categoryId: idSchema.nullable(),
  accountId: idSchema,
  destinationAccountId: idSchema.nullable(),
  paymentMethod: paymentMethodSchema,
  paidAt: z.string().datetime().nullable(),
});
export const bulkRestoreSnapshotSchema = z.object({
  items: z.array(bulkSnapshotItemSchema).min(1).max(5_000),
});

export type BulkUpdateTransactionsInput = z.infer<typeof bulkUpdateTransactionsSchema>;
export type BulkDeleteTransactionsInput = z.infer<typeof bulkDeleteTransactionsSchema>;
export type BulkRestoreTransactionsInput = z.infer<typeof bulkRestoreTransactionsSchema>;
export type BulkRestoreSnapshotInput = z.infer<typeof bulkRestoreSnapshotSchema>;
export type BulkSnapshotItem = z.infer<typeof bulkSnapshotItemSchema>;

// ---------------------------------------------------------------------------
// Cartões e faturas
// ---------------------------------------------------------------------------

export const createCreditCardSchema = z.object({
  accountId: idSchema,
  brand: z.string().trim().max(30).optional(),
  last4: z
    .string()
    .regex(/^\d{4}$/, 'Informe os 4 últimos dígitos')
    .optional(),
  limitCents: nonNegativeCentsSchema,
  closingDay: z.number().int().min(1).max(31),
  dueDay: z.number().int().min(1).max(31),
  color: hexColorSchema.optional(),
});

/** Cadastro pela tela: a API cria a conta-passivo e o cartão juntos. */
export const createCardSchema = createCreditCardSchema
  .omit({ accountId: true })
  .extend({ name: z.string().trim().min(1, 'Informe o nome').max(60) });
export type CreateCardInput = z.infer<typeof createCardSchema>;

export const updateCardSchema = createCardSchema.partial();
export type UpdateCardInput = z.infer<typeof updateCardSchema>;

export const updateRecurringRuleSchema = z.object({
  description: z.string().trim().min(1).max(120),
  amountCents: z.number().int().positive(),
});
export type UpdateRecurringRuleInput = z.infer<typeof updateRecurringRuleSchema>;

export interface CardDto {
  id: string;
  accountId: string;
  name: string;
  limitCents: number;
  availableCents: number;
  closingDay: number;
  dueDay: number;
}

export const updateCreditCardSchema = createCreditCardSchema.omit({ accountId: true }).partial();

export const payInvoiceSchema = z.object({
  invoiceId: idSchema,
  accountId: idSchema,
  amountCents: positiveCentsSchema,
  date: civilDateSchema,
});

export const invoiceStatusSchema = z.enum(INVOICE_STATUSES);

export type CreateCreditCardInput = z.infer<typeof createCreditCardSchema>;
export type PayInvoiceInput = z.infer<typeof payInvoiceSchema>;

// ---------------------------------------------------------------------------
// Recorrências
// ---------------------------------------------------------------------------

export const frequencySchema = z.enum(FREQUENCIES);

export const createRecurringRuleSchema = z.object({
  type: txTypeSchema.refine((type) => type !== 'TRANSFER', {
    message: 'Recorrência é apenas para receitas e despesas.',
  }),
  description: z.string().trim().min(1).max(160),
  amountCents: positiveCentsSchema,
  accountId: idSchema,
  categoryId: idSchema.nullish(),
  paymentMethod: paymentMethodSchema.default('PIX'),
  frequency: frequencySchema,
  interval: z.number().int().min(1).max(12).default(1),
  dayOfMonth: z.number().int().min(1).max(31).optional(),
  weekday: z.number().int().min(0).max(6).optional(),
  startDate: civilDateSchema,
  endDate: civilDateSchema.nullish(),
  maxOccurrences: z.number().int().min(1).max(600).nullish(),
  autoPost: z.boolean().default(false),
});

export type CreateRecurringRuleInput = z.infer<typeof createRecurringRuleSchema>;

// ---------------------------------------------------------------------------
// Orçamentos e metas
// ---------------------------------------------------------------------------

export const upsertBudgetSchema = z.object({
  categoryId: idSchema,
  year: z.number().int().min(2000).max(2100),
  /** 0 = plano anual. */
  month: z.number().int().min(0).max(12),
  plannedCents: nonNegativeCentsSchema,
  rollover: z.boolean().default(false),
  alertAt: z.number().int().min(1).max(100).default(80),
});

export const createGoalSchema = z.object({
  name: z.string().trim().min(1).max(80),
  targetCents: positiveCentsSchema,
  targetDate: civilDateSchema.nullish(),
  accountId: idSchema.nullish(),
  color: hexColorSchema.optional(),
  monthsOfExpenses: z.number().int().min(1).max(36).nullish(),
});

export const contributeToGoalSchema = z.object({
  goalId: idSchema,
  amountCents: positiveCentsSchema,
  date: civilDateSchema,
});

export type UpsertBudgetInput = z.infer<typeof upsertBudgetSchema>;
export type CreateGoalInput = z.infer<typeof createGoalSchema>;

// ---------------------------------------------------------------------------
// Importação
// ---------------------------------------------------------------------------

export const columnMappingSchema = z.object({
  date: z.string(),
  description: z.string(),
  amount: z.string(),
  category: z.string().nullish(),
  notes: z.string().nullish(),
  externalId: z.string().nullish(),
});

export const confirmImportSchema = z.object({
  batchId: idSchema,
  accountId: idSchema,
  mapping: columnMappingSchema,
  invertedSign: z.boolean().default(false),
});

export type ConfirmImportInput = z.infer<typeof confirmImportSchema>;

// ---------------------------------------------------------------------------
// Membros
// ---------------------------------------------------------------------------

export const roleSchema = z.enum(ROLES);

/** Valor negativo é retirada. */
export const goalEntrySchema = z.object({
  amountCents: z.number().int().refine((value) => value !== 0),
});
export type GoalEntryInput = z.infer<typeof goalEntrySchema>;

export interface GoalDto {
  id: string;
  name: string;
  targetCents: number;
  savedCents: number;
  targetDate: string | null;
}
