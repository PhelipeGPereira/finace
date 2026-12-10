import { describe, expect, it } from 'vitest';
import { civil } from './dates';
import type { TxType } from './enums';
import {
  deltaFor,
  deriveStatus,
  splitInstallments,
  validateTransferShape,
  accountTotals,
} from './transactions';

const bank = { id: 'bank', type: 'CHECKING' };
const card = { id: 'card', type: 'CREDIT_CARD' };
const wallet = { id: 'wallet', type: 'WALLET' };

function tx(type: TxType, amountCents: number, accountId: string, destinationAccountId?: string) {
  return { type, amountCents, accountId, destinationAccountId };
}

describe('invariante I1 — parcelas preservam o total', () => {
  const cases: Array<[number, number]> = [
    [100000, 3],
    [100, 3],
    [1, 3],
    [999999, 7],
    [123456, 12],
    [0, 4],
    [50, 60],
  ];

  it.each(cases)('divide %i centavos em %i parcelas sem perder centavo', (total, count) => {
    const parts = splitInstallments(total, count);
    expect(parts).toHaveLength(count);
    expect(parts.reduce((a, b) => a + b, 0)).toBe(total);
    expect(parts.every((part) => Number.isInteger(part))).toBe(true);
    expect(Math.max(...parts) - Math.min(...parts)).toBeLessThanOrEqual(1);
  });

  it('coloca o resto nas primeiras parcelas', () => {
    expect(splitInstallments(100000, 3)).toEqual([33334, 33333, 33333]);
    expect(splitInstallments(100, 3)).toEqual([34, 33, 33]);
  });
});

describe('invariante I5 — transferência preserva o patrimônio', () => {
  it('soma zero entre as duas contas', () => {
    const transfer = tx('TRANSFER', 25000, 'bank', 'wallet');
    const delta = deltaFor(bank, transfer) + deltaFor(wallet, transfer);
    expect(delta).toBe(0);
  });

  it('não afeta contas que não participam', () => {
    const transfer = tx('TRANSFER', 25000, 'bank', 'wallet');
    expect(deltaFor(card, transfer)).toBe(0);
  });

  it('sai da origem e entra no destino', () => {
    const transfer = tx('TRANSFER', 25000, 'bank', 'wallet');
    expect(deltaFor(bank, transfer)).toBe(-25000);
    expect(deltaFor(wallet, transfer)).toBe(25000);
  });
});

describe('invariante I3/I4 — cartão não é contado duas vezes', () => {
  it('compra no cartão gera dívida (saldo negativo)', () => {
    const purchase = tx('EXPENSE', 100000, 'card');
    expect(deltaFor(card, purchase)).toBe(-100000);
  });

  it('pagar a fatura zera a dívida e não cria despesa', () => {
    const purchase = tx('EXPENSE', 100000, 'card');
    const payment = tx('TRANSFER', 100000, 'bank', 'card');

    const cardBalance = deltaFor(card, purchase) + deltaFor(card, payment);
    expect(cardBalance).toBe(0);

    // a transferência mexe no banco, mas não é despesa
    expect(deltaFor(bank, payment)).toBe(-100000);
    expect(payment.type).toBe('TRANSFER');
  });
});

describe('deriveStatus', () => {
  const today = civil(2026, 11, 20);

  it('pago vence qualquer data', () => {
    expect(deriveStatus({ paidAt: civil(2026, 11, 1), dueDate: civil(2026, 11, 10) }, today)).toBe(
      'PAID',
    );
  });

  it('pendente com vencimento futuro', () => {
    expect(deriveStatus({ paidAt: null, dueDate: civil(2026, 11, 25) }, today)).toBe('PENDING');
  });

  it('atrasado quando o vencimento passou', () => {
    expect(deriveStatus({ paidAt: null, dueDate: civil(2026, 11, 19) }, today)).toBe('OVERDUE');
  });

  it('vence hoje ainda é pendente', () => {
    expect(deriveStatus({ paidAt: null, dueDate: civil(2026, 11, 20) }, today)).toBe('PENDING');
  });
});

describe('validateTransferShape', () => {
  it('aceita transferência válida', () => {
    expect(
      validateTransferShape({
        type: 'TRANSFER',
        accountId: 'a',
        destinationAccountId: 'b',
      }),
    ).toEqual([]);
  });

  it('rejeita transferência para a mesma conta', () => {
    const errors = validateTransferShape({
      type: 'TRANSFER',
      accountId: 'a',
      destinationAccountId: 'a',
    });
    expect(errors).toHaveLength(1);
  });

  it('rejeita despesa com destino', () => {
    const errors = validateTransferShape({
      type: 'EXPENSE',
      accountId: 'a',
      destinationAccountId: 'b',
    });
    expect(errors[0]).toContain('Apenas transferências');
  });
});

describe('accountTotals', () => {
  it('separa ativos de dívida de cartão', () => {
    expect(accountTotals([100000, -25000, 5000])).toEqual({
      assetsCents: 105000,
      liabilitiesCents: 25000,
      netCents: 80000,
    });
  });

  it('sem dívida, patrimônio é a soma dos saldos', () => {
    expect(accountTotals([1000, 2000])).toEqual({
      assetsCents: 3000,
      liabilitiesCents: 0,
      netCents: 3000,
    });
  });

  it('lista vazia é patrimônio zero', () => {
    expect(accountTotals([])).toEqual({ assetsCents: 0, liabilitiesCents: 0, netCents: 0 });
  });
});
