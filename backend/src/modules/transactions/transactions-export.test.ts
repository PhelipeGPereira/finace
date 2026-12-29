import assert from 'node:assert/strict';
import { test } from 'vitest';
import type { TransactionDto, TransactionTotalsDto } from '@finace/shared';
import {
  csvEscape,
  csvLine,
  csvTransactionLine,
  exportFilename,
  exportRowOf,
  signedAmountCents,
  totalsCsvLines,
  totalsRows,
} from './transactions-export';

function tx(overrides: Partial<TransactionDto> = {}): TransactionDto {
  return {
    id: 'tx-1',
    type: 'EXPENSE',
    description: 'Mercado',
    amountCents: 123456,
    date: '2026-12-10',
    dueDate: '2026-12-10',
    paidAt: '2026-12-10T15:00:00.000Z',
    status: 'PAID',
    accountId: 'acc-1',
    destinationAccountId: null,
    account: { id: 'acc-1', name: 'Conta corrente', type: 'CHECKING', color: null },
    destinationAccount: null,
    category: { id: 'cat-1', name: 'Mercado', color: null, parentId: null },
    paymentMethod: 'DEBIT',
    notes: null,
    installmentNumber: null,
    installmentTotal: null,
    tags: [],
    createdAt: '2026-12-10T15:00:00.000Z',
    updatedAt: '2026-12-10T15:00:00.000Z',
    ...overrides,
  };
}

const totals: TransactionTotalsDto = {
  count: 3,
  incomeCents: 500000,
  expenseCents: 123456,
  netCents: 376544,
};

test('linha de export traz colunas legíveis e valor com sinal', () => {
  const row = exportRowOf(tx());
  assert.equal(row[0], '10/12/2026');
  assert.equal(row[1], 'Mercado');
  assert.equal(row[2], 'Despesa');
  assert.equal(row[3], 'Mercado');
  assert.equal(row[4], 'Conta corrente');
  assert.equal(row[6], 'Pago');
  assert.equal(row[7], -1234.56);
});

test('receita soma positivo e transferência não vira despesa', () => {
  assert.equal(signedAmountCents(tx({ type: 'INCOME' })), 123456);
  assert.equal(signedAmountCents(tx({ type: 'EXPENSE' })), -123456);
  assert.equal(signedAmountCents(tx({ type: 'TRANSFER' })), 123456);
});

test('transferência mostra origem e destino e status derivado', () => {
  const row = exportRowOf(
    tx({
      type: 'TRANSFER',
      status: 'PENDING',
      category: null,
      destinationAccount: {
        id: 'acc-2',
        name: 'Poupança',
        type: 'SAVINGS',
        color: null,
      },
    }),
  );
  assert.equal(row[4], 'Conta corrente → Poupança');
  assert.equal(row[6], 'Pendente');
  assert.equal(row[3], '');
});

test('escape CSV protege separador, aspas e quebra de linha', () => {
  assert.equal(csvEscape('simples'), 'simples');
  assert.equal(csvEscape('a;b'), '"a;b"');
  assert.equal(csvEscape('diz "oi"'), '"diz ""oi"""');
  assert.equal(csvEscape('linha1\nlinha2'), '"linha1\nlinha2"');
  assert.equal(csvLine(['a', 10, -5.5]), 'a;10;-5.5');
});

test('CSV usa vírgula decimal e BOM fica a cargo do stream', () => {
  const line = csvTransactionLine(tx());
  const cells = line.split(';');
  assert.equal(cells[7], '-1.234,56');
  assert.ok(!line.includes('\uFEFF'));
});

test('totais do CSV e do XLSX são exatamente os do rodapé', () => {
  const lines = totalsCsvLines(totals);
  const values = lines[2].split(';');
  assert.equal(lines[1], 'Resumo;Lançamentos;Receitas;Despesas;Resultado');
  assert.equal(values[0], 'Totais do filtro');
  assert.equal(values[1], '3');
  assert.equal(values[2], '5.000,00');
  assert.equal(values[3], '1.234,56');
  assert.equal(values[4], '3.765,44');

  const rows = totalsRows(totals);
  assert.deepEqual(rows[2], ['Totais do filtro', 3, 5000, 1234.56, 3765.44]);
  // Nenhum recálculo: o líquido exportado é o mesmo `netCents` do DTO.
  assert.equal(Number(rows[2][4]) * 100, totals.netCents);
});

test('nome do arquivo inclui data e formato', () => {
  assert.equal(exportFilename('csv', '2026-12-28'), 'finace-lancamentos-20261228.csv');
  assert.equal(exportFilename('xlsx', '2026-12-28'), 'finace-lancamentos-20261228.xlsx');
});
