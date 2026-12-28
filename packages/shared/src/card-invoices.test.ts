import { describe, expect, it } from 'vitest';
import { groupInvoices, installmentDates } from './card-invoices';
import { invoiceCycle, parseCivil, toISO } from './dates';

describe('groupInvoices', () => {
  const buy = (date: string, amountCents: number) => ({
    description: date,
    date: parseCivil(date),
    amountCents,
  });

  it('separa pelo fechamento e desconta estorno', () => {
    const result = groupInvoices(
      { closingDay: 25, dueDay: 5 },
      [buy('2026-12-25', 1000), buy('2026-12-26', 500), buy('2026-12-10', -200)],
      parseCivil('2026-12-28'),
    );

    expect(result.map((i) => [i.referenceMonth, i.totalCents, i.status, i.dueDate])).toEqual([
      ['2027-01-01', 500, 'OPEN', '2027-02-05'],
      ['2026-12-01', 800, 'CLOSED', '2027-01-05'],
    ]);
  });

  it('quita a fatura mais antiga primeiro', () => {
    const result = groupInvoices(
      { closingDay: 25, dueDay: 5 },
      [buy('2026-11-10', 1000), buy('2026-12-10', 500)],
      parseCivil('2026-12-28'),
      1200,
    );

    expect(result.map((i) => [i.paidCents, i.status])).toEqual([
      [200, 'PARTIAL'],
      [1000, 'PAID'],
    ]);
  });

  it('marca como vencida o que passou do vencimento sem pagamento', () => {
    const [invoice] = groupInvoices(
      { closingDay: 25, dueDay: 5 },
      [buy('2026-11-10', 1000)],
      parseCivil('2026-12-28'),
    );
    expect(invoice.status).toBe('OVERDUE');
  });

  it('coloca uma parcela em cada fatura, mesmo no fim do mês', () => {
    const card = { closingDay: 30, dueDay: 10 };
    const months = installmentDates(card, parseCivil('2027-01-31'), 4).map((date) =>
      toISO(invoiceCycle(card, date).referenceMonth),
    );
    expect(months).toEqual(['2027-02-01', '2027-03-01', '2027-04-01', '2027-05-01']);
  });
});
