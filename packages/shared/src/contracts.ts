import type { AccountType, CategoryKind, PaymentMethod, TxStatusDerived, TxType } from './enums';

/**
 * Contratos de resposta da API (F1).
 *
 * Datas civis trafegam como `AAAA-MM-DD`; instantes (criação, pagamento)
 * como ISO-8601. Dinheiro é sempre inteiro de centavos.
 */

export interface AccountRefDto {
  id: string;
  name: string;
  type: AccountType;
  color: string | null;
}

export interface AccountDto {
  id: string;
  name: string;
  type: AccountType;
  institution: string | null;
  openingBalanceCents: number;
  /** `AAAA-MM-DD` */
  openingDate: string;
  color: string | null;
  icon: string | null;
  sortOrder: number;
  archived: boolean;
  /** Saldo derivado: saldo inicial + todos os lançamentos não excluídos. */
  balanceCents: number;
  createdAt: string;
  updatedAt: string;
}

export interface AccountTotalsDto {
  /** Soma dos saldos positivos. */
  assetsCents: number;
  /** Soma dos saldos negativos (cartões), em valor absoluto. */
  liabilitiesCents: number;
  /** ativos − passivos. */
  netCents: number;
}

export interface AccountListResponse {
  items: AccountDto[];
  totals: AccountTotalsDto;
}

export interface CategoryRefDto {
  id: string;
  name: string;
  color: string | null;
  parentId: string | null;
}

export interface CategoryDto {
  id: string;
  parentId: string | null;
  name: string;
  kind: CategoryKind;
  color: string | null;
  icon: string | null;
  sortOrder: number;
  archived: boolean;
  children?: CategoryDto[];
}

export interface CategoryListResponse {
  items: CategoryDto[];
}

export interface TagDto {
  id: string;
  name: string;
  color: string | null;
}

export interface TransactionDto {
  id: string;
  type: TxType;
  description: string;
  amountCents: number;
  /** Competência, `AAAA-MM-DD`. */
  date: string;
  dueDate: string | null;
  paidAt: string | null;
  /** Derivado em tempo de leitura — nunca persistido. */
  status: TxStatusDerived;
  accountId: string;
  destinationAccountId: string | null;
  account: AccountRefDto;
  destinationAccount: AccountRefDto | null;
  category: CategoryRefDto | null;
  paymentMethod: PaymentMethod;
  notes: string | null;
  installmentNumber: number | null;
  installmentTotal: number | null;
  tags: TagDto[];
  createdAt: string;
  updatedAt: string;
}

export interface TransactionTotalsDto {
  count: number;
  /** Soma de receitas no filtro. Transferências não entram. */
  incomeCents: number;
  /** Soma de despesas no filtro, em valor absoluto. */
  expenseCents: number;
  /** receitas − despesas. */
  netCents: number;
}

export interface TransactionListResponse {
  items: TransactionDto[];
  /** Opaque. `null` quando acabaram as páginas. */
  nextCursor: string | null;
  totals: TransactionTotalsDto;
}

export interface SpreadsheetResponse {
  items: TransactionDto[];
  /** Totais de **todas** as linhas filtradas, inclusive além de `items`. */
  totals: TransactionTotalsDto;
  totalRows: number;
  /** `true` quando o filtro tem mais linhas do que o teto da grade. */
  limited: boolean;
  limit: number;
}

export interface BulkUpdateResultDto {
  updated: number;
  ids: string[];
}

export interface BulkDeleteResultDto {
  /** Ids efetivamente excluídos (soft delete). */
  ids: string[];
}

export interface BulkRestoreResultDto {
  restored: number;
  ids: string[];
}

export interface BulkRestoreSnapshotResultDto {
  updated: number;
}

export interface StatementTotalsDto extends TransactionTotalsDto {
  /** Saldo da conta imediatamente antes de `from` (ou o saldo inicial). */
  openingCents: number;
  /** Saldo da conta ao final de `to`. */
  closingCents: number;
}

export interface StatementResponse {
  account: AccountDto;
  items: TransactionDto[];
  nextCursor: string | null;
  totals: StatementTotalsDto;
}
