import { compareCivil, invoiceCycle, toISO, type CivilDate, type InvoiceCycleConfig } from './dates';

export interface InvoiceSummaryDto {
  referenceMonth: string;
  closingDate: string;
  dueDate: string;
  totalCents: number;
  status: 'OPEN' | 'CLOSED';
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
      status: compareCivil(today, cycle.closingDate) > 0 ? 'CLOSED' : 'OPEN',
      items: [],
    };
    invoice.totalCents += entry.amountCents;
    invoice.items.push({ ...entry, date: toISO(entry.date) });
    invoices.set(key, invoice);
  }

  return [...invoices.values()].sort((a, b) => b.referenceMonth.localeCompare(a.referenceMonth));
}
