import { toCivil, isBefore } from './dates';
import type { TxType, TxStatusDerived } from './enums';
import type { Cents } from './money';

/**
 * O coração do saldo. Toda conta, todo relatório e todo export passam por aqui.
 *
 * Convenção:
 *  - `amountCents` é SEMPRE positivo; o sinal vem do tipo e do papel da conta.
 *  - Em conta comum: receita soma, despesa subtrai, transferência subtrai na origem.
 *  - Em conta de cartão: despesa subtrai ⇒ saldo negativo = dívida.
 *  - Transferência soma no destino ⇒ o patrimônio total não muda.
 */
export interface LedgerAccountRef {
  id: string;
  type?: string;
}

export interface LedgerTx {
  type: TxType;
  amountCents: Cents;
  accountId: string;
  destinationAccountId?: string | null;
}

export function deltaFor(account: LedgerAccountRef, tx: LedgerTx): Cents {
  const amount = Math.abs(tx.amountCents);

  if (tx.accountId === account.id) {
    switch (tx.type) {
      case 'INCOME':
        return amount;
      case 'EXPENSE':
        return -amount;
      case 'TRANSFER':
        return -amount;
    }
  }

  if (tx.type === 'TRANSFER' && tx.destinationAccountId === account.id) {
    return amount;
  }

  return 0;
}

export function balanceOf(
  openingBalanceCents: Cents,
  transactions: readonly LedgerTx[],
  account?: LedgerAccountRef,
): Cents {
  const ref = account ?? { id: transactions[0]?.accountId ?? '' };
  return transactions.reduce((total, tx) => total + deltaFor(ref, tx), openingBalanceCents);
}

/**
 * Consolida saldos de várias contas.
 *
 * Cartão de crédito tem saldo negativo por construção (dívida). Aqui a dívida
 * aparece como passivo — nunca somada ao patrimônio como se fosse dinheiro.
 */
export function accountTotals(balances: readonly Cents[]): {
  assetsCents: Cents;
  liabilitiesCents: Cents;
  netCents: Cents;
} {
  let assetsCents = 0;
  let liabilitiesCents = 0;

  for (const balance of balances) {
    if (balance >= 0) assetsCents += balance;
    else liabilitiesCents += -balance;
  }

  return { assetsCents, liabilitiesCents, netCents: assetsCents - liabilitiesCents };
}

/**
 * Status de exibição. Nunca gravado no banco: se fosse coluna, ficaria
 * obsoleto no instante seguinte sem um cron atualizando tudo.
 */
export function deriveStatus(
  tx: {
    paidAt?: Date | string | null;
    dueDate?: Date | string | null;
    date?: Date | string | null;
  },
  today: Date,
): TxStatusDerived {
  if (tx.paidAt) return 'PAID';
  const due = tx.dueDate ?? tx.date;
  if (due && isBefore(toCivil(due), toCivil(today))) return 'OVERDUE';
  return 'PENDING';
}

export function isTransfer(tx: { type: TxType }): boolean {
  return tx.type === 'TRANSFER';
}

export interface TransferValidationInput {
  type: TxType;
  accountId: string;
  destinationAccountId?: string | null;
  categoryId?: string | null;
}

/** Uma transferência é um fato único entre duas contas distintas, sem categoria. */
export function validateTransferShape(input: TransferValidationInput): string[] {
  const errors: string[] = [];

  if (input.type === 'TRANSFER') {
    if (!input.destinationAccountId) {
      errors.push('Transferência precisa de uma conta de destino.');
    } else if (input.destinationAccountId === input.accountId) {
      errors.push('A conta de destino deve ser diferente da conta de origem.');
    }
    if (input.categoryId) {
      errors.push('Transferência não recebe categoria: ela não é receita nem despesa.');
    }
  } else if (input.destinationAccountId) {
    errors.push('Apenas transferências podem ter conta de destino.');
  }

  return errors;
}

/**
 * Divide um valor em N parcelas sem perder centavo.
 *
 * `splitInstallments(100000, 3)` → `[33334, 33333, 33333]` (soma exata = 100000).
 * O resto vai para as primeiras parcelas, como nos apps de cartão.
 */
export function splitInstallments(totalCents: Cents, count: number): Cents[] {
  if (!Number.isInteger(count) || count < 1) {
    throw new Error('Número de parcelas deve ser um inteiro positivo.');
  }
  if (!Number.isInteger(totalCents) || totalCents < 0) {
    throw new Error('Valor total deve ser um inteiro de centavos não negativo.');
  }

  const base = Math.floor(totalCents / count);
  const remainder = totalCents - base * count;

  return Array.from({ length: count }, (_, index) => base + (index < remainder ? 1 : 0));
}

/** Regime de apuração. Todo relatório precisa declarar o seu. */
export const REPORT_REGIMES = ['CASH', 'ACCRUAL'] as const;
export type ReportRegime = (typeof REPORT_REGIMES)[number];

export const REGIME_LABELS: Record<ReportRegime, string> = {
  CASH: 'Caixa',
  ACCRUAL: 'Competência',
};
