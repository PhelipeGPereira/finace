/** Enums compartilhados entre Prisma, API e UI. Fonte única de verdade. */

export const ACCOUNT_TYPES = [
  'CHECKING',
  'SAVINGS',
  'WALLET',
  'CASH',
  'INVESTMENT',
  'CREDIT_CARD',
] as const;
export type AccountType = (typeof ACCOUNT_TYPES)[number];

export const ACCOUNT_TYPE_LABELS: Record<AccountType, string> = {
  CHECKING: 'Conta corrente',
  SAVINGS: 'Poupança',
  WALLET: 'Carteira digital',
  CASH: 'Dinheiro',
  INVESTMENT: 'Investimento',
  CREDIT_CARD: 'Cartão de crédito',
};

export const TX_TYPES = ['INCOME', 'EXPENSE', 'TRANSFER'] as const;
export type TxType = (typeof TX_TYPES)[number];

export const TX_TYPE_LABELS: Record<TxType, string> = {
  INCOME: 'Receita',
  EXPENSE: 'Despesa',
  TRANSFER: 'Transferência',
};

/** Persistimos apenas fato consumado. "Atrasado" é derivado do tempo. */
export const TX_STATUSES = ['PENDING', 'PAID'] as const;
export type TxStatus = (typeof TX_STATUSES)[number];

export type TxStatusDerived = 'PAID' | 'PENDING' | 'OVERDUE';

export const PAYMENT_METHODS = [
  'CASH',
  'DEBIT',
  'CREDIT',
  'PIX',
  'BOLETO',
  'TRANSFER',
  'OTHER',
] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  CASH: 'Dinheiro',
  DEBIT: 'Débito',
  CREDIT: 'Crédito',
  PIX: 'Pix',
  BOLETO: 'Boleto',
  TRANSFER: 'Transferência',
  OTHER: 'Outro',
};

export const CATEGORY_KINDS = ['INCOME', 'EXPENSE'] as const;
export type CategoryKind = (typeof CATEGORY_KINDS)[number];

export const FREQUENCIES = [
  'WEEKLY',
  'BIWEEKLY',
  'MONTHLY',
  'QUARTERLY',
  'SEMIANNUAL',
  'YEARLY',
] as const;
export type Frequency = (typeof FREQUENCIES)[number];

export const FREQUENCY_LABELS: Record<Frequency, string> = {
  WEEKLY: 'Semanal',
  BIWEEKLY: 'Quinzenal',
  MONTHLY: 'Mensal',
  QUARTERLY: 'Trimestral',
  SEMIANNUAL: 'Semestral',
  YEARLY: 'Anual',
};

export const INVOICE_STATUSES = ['OPEN', 'CLOSED', 'PARTIAL', 'PAID', 'OVERDUE'] as const;
export type InvoiceStatus = (typeof INVOICE_STATUSES)[number];

export const ROLES = ['OWNER', 'ADMIN', 'MEMBER', 'VIEWER'] as const;
export type Role = (typeof ROLES)[number];

export const IMPORT_STATUSES = ['STAGED', 'REVIEWING', 'IMPORTED', 'FAILED'] as const;
export type ImportStatus = (typeof IMPORT_STATUSES)[number];
