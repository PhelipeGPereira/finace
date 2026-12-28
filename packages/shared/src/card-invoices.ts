import { addMonths, compareCivil, invoiceCycle, toISO, type CivilDate, type InvoiceCycleConfig } from './dates';

export interface InvoiceSummaryDto {
  referenceMonth: string;
  closingDate: string;
  dueDate: string;
  totalCents: number;
  paidCents: number;
  status: 'OPEN' | 'CLOSED' | 'PARTIAL' | 'PAID' | 'OVERDUE';
  items: { description: string; date: string; amountCents: number }[];
}

/**
 * Agrupa as compras em faturas. O resultado é calculado, não gravado: editar ou
 * excluir um lançamento já reflete aqui. Estorno entra com valor negativo.
 */
export function groupInvoices(
  card: InvoiceCycleConfig,
  entries: { description: string; date: CivilDate; amountCents: number }[],
  today: CivilDate,
  paymentsCents = 0,
): InvoiceSummaryDto[] {
  const invoices = new Map<string, InvoiceSummaryDto>();

  for (const entry of entries) {
    const cycle = invoiceCycle(card, entry.date);
    const key = toISO(cycle.referenceMonth);
    const invoice = invoices.get(key) ?? {
      referenceMonth: key,
      closingDate: toISO(cycle.closingDate),
      dueDate: toISO(cycle.dueDate),
      totalCents: 0,
      paidCents: 0,
      status: compareCivil(today, cycle.closingDate) > 0 ? 'CLOSED' : 'OPEN',
      items: [],
    };
    invoice.totalCents += entry.amountCents;
    invoice.items.push({ ...entry, date: toISO(entry.date) });
    invoices.set(key, invoice);
  }

  const oldestFirst = [...invoices.values()].sort((a, b) =>
    a.referenceMonth.localeCompare(b.referenceMonth),
  );

  // Pagamentos quitam a fatura mais antiga primeiro. Saldo credor de uma fatura
  // (estorno maior que as compras) também abate as seguintes.
  let credit = paymentsCents;
  for (const invoice of oldestFirst) {
    if (invoice.totalCents <= 0) {
      credit -= invoice.totalCents;
      invoice.status = 'PAID';
      continue;
    }
    invoice.paidCents = Math.min(credit, invoice.totalCents);
    credit -= invoice.paidCents;

    // ISO `AAAA-MM-DD` ordena como data.
    if (invoice.paidCents === invoice.totalCents) invoice.status = 'PAID';
    else if (toISO(today) > invoice.dueDate) invoice.status = 'OVERDUE';
    else if (invoice.paidCents > 0) invoice.status = 'PARTIAL';
  }

  return oldestFirst.reverse();
}

/**
 * Data de cada parcela, garantindo uma por fatura. O ajuste de fim de mês pode
 * jogar duas parcelas na mesma fatura (31/01 → 28/02 com fechamento dia 30);
 * nesse caso usa o dia 1, que sempre fica antes do fechamento.
 */
export function installmentDates(
  card: InvoiceCycleConfig,
  purchase: CivilDate,
  count: number,
): CivilDate[] {
  const first = invoiceCycle(card, purchase).referenceMonth;

  return Array.from({ length: count }, (_, index) => {
    const expected = addMonths(first, index);
    const date = addMonths(purchase, index);
    const landed = invoiceCycle(card, date).referenceMonth;
    return compareCivil(landed, expected) === 0 ? date : expected;
  });
}
