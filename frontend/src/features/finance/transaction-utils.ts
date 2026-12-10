import type { MoneyTone } from '@/components/ui/money-text';
import type { TransactionDto, TxType } from '@finace/shared';

export const TX_TYPE_TONE: Record<TxType, MoneyTone> = {
  INCOME: 'income',
  EXPENSE: 'expense',
  TRANSFER: 'neutral',
};

/**
 * Sinal de um lançamento na perspectiva de uma conta.
 *
 * Transferência é a única linha que aparece nas duas pontas: sai de uma conta
 * e entra na outra. Em vez de duplicar a linha, o sinal é derivado da conta
 * consultada — é o que mantém extrato e saldo coerentes.
 */
export function signedCentsForAccount(tx: TransactionDto, accountId: string): number {
  switch (tx.type) {
    case 'INCOME':
      return tx.accountId === accountId ? tx.amountCents : 0;
    case 'EXPENSE':
      return tx.accountId === accountId ? -tx.amountCents : 0;
    case 'TRANSFER':
      return tx.accountId === accountId ? -tx.amountCents : tx.amountCents;
  }
}

/** Valor exibido na lista geral: receitas somam, despesas subtraem, transferências neutralizam. */
export function signedCentsForList(tx: TransactionDto): number {
  if (tx.type === 'INCOME') return tx.amountCents;
  if (tx.type === 'EXPENSE') return -tx.amountCents;
  return tx.amountCents;
}

export function txTypeTone(tx: TransactionDto): MoneyTone {
  return TX_TYPE_TONE[tx.type];
}
