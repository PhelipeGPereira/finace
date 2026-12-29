import {
  formatCentsPlain,
  formatCivilDate,
  PAYMENT_METHOD_LABELS,
  TX_TYPE_LABELS,
  type TransactionDto,
  type TransactionTotalsDto,
  type TxStatusDerived,
} from '@finace/shared';
import type { Writable } from 'node:stream';
import ExcelJS from 'exceljs';

/**
 * Formatação do export (F5).
 *
 * A planilha, o CSV e o XLSX usam o mesmo conjunto de linhas e os mesmos
 * totais calculados no servidor (invariante I9). Nada aqui recalcula soma:
 * recebe o `TransactionTotalsDto` já agregado pelo banco.
 */

export const EXPORT_HEADERS = [
  'Data',
  'Descrição',
  'Tipo',
  'Categoria',
  'Conta',
  'Forma de pagamento',
  'Situação',
  'Valor (R$)',
  'Vencimento',
  'Pago em',
] as const;

const STATUS_LABELS: Record<TxStatusDerived, string> = {
  PAID: 'Pago',
  PENDING: 'Pendente',
  OVERDUE: 'Atrasado',
};

export type ExportCell = string | number;

/** Valor com sinal para leitura humana; transferência não é receita nem despesa. */
export function signedAmountCents(tx: Pick<TransactionDto, 'type' | 'amountCents'>): number {
  if (tx.type === 'EXPENSE') return -tx.amountCents;
  return tx.amountCents;
}

export function exportRowOf(tx: TransactionDto): ExportCell[] {
  return [
    formatCivilDate(tx.date),
    tx.description,
    TX_TYPE_LABELS[tx.type],
    tx.category?.name ?? '',
    tx.destinationAccount ? `${tx.account.name} → ${tx.destinationAccount.name}` : tx.account.name,
    PAYMENT_METHOD_LABELS[tx.paymentMethod],
    STATUS_LABELS[tx.status],
    signedAmountCents(tx) / 100,
    tx.dueDate ? formatCivilDate(tx.dueDate) : '',
    tx.paidAt ? formatCivilDate(tx.paidAt.slice(0, 10)) : '',
  ];
}

/** Escapa um campo CSV no dialeto pt-BR (separador `;`, quebra de linha e aspas). */
export function csvEscape(value: string | number): string {
  const text = String(value);
  if (/[";\r\n]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

export function csvLine(cells: readonly (string | number)[]): string {
  return cells.map(csvEscape).join(';');
}

export function csvHeaderLine(): string {
  return csvLine(EXPORT_HEADERS);
}

export function csvTransactionLine(tx: TransactionDto): string {
  const row = exportRowOf(tx);
  // Valor em texto pt-BR com vírgula decimal, como o usuário vê na tela.
  row[7] = formatCentsPlain(signedAmountCents(tx));
  return csvLine(row);
}

/** Bloco de totais idêntico ao rodapé da planilha (mesmos campos e sinais). */
export function totalsCsvLines(totals: TransactionTotalsDto): string[] {
  return [
    '',
    csvLine(['Resumo', 'Lançamentos', 'Receitas', 'Despesas', 'Resultado']),
    csvLine([
      'Totais do filtro',
      totals.count,
      formatCentsPlain(totals.incomeCents),
      formatCentsPlain(totals.expenseCents),
      formatCentsPlain(totals.netCents),
    ]),
  ];
}

export function totalsRows(totals: TransactionTotalsDto): ExportCell[][] {
  return [
    [],
    ['Resumo', 'Lançamentos', 'Receitas', 'Despesas', 'Resultado'],
    [
      'Totais do filtro',
      totals.count,
      totals.incomeCents / 100,
      totals.expenseCents / 100,
      totals.netCents / 100,
    ],
  ];
}

export function exportFilename(format: 'csv' | 'xlsx', date: string): string {
  return `finace-lancamentos-${date.replaceAll('-', '')}.${format}`;
}

/**
 * Gera o XLSX direto no stream (sem buffer em memória) com as mesmas linhas e
 * o mesmo bloco de totais do CSV/rodapé. O `WorkbookWriter` faz streaming das
 * linhas e encerra o stream HTTP quando `commit()` termina.
 */
export async function writeXlsxStream(
  rows: AsyncIterable<TransactionDto>,
  totals: TransactionTotalsDto,
  stream: Writable,
): Promise<void> {
  const workbook = new ExcelJS.stream.xlsx.WorkbookWriter({
    stream,
    useStyles: true,
    useSharedStrings: false,
  });
  const sheet = workbook.addWorksheet('Lançamentos', {
    views: [{ state: 'frozen', ySplit: 1 }],
  });
  sheet.columns = [
    { header: EXPORT_HEADERS[0], width: 12 },
    { header: EXPORT_HEADERS[1], width: 38 },
    { header: EXPORT_HEADERS[2], width: 14 },
    { header: EXPORT_HEADERS[3], width: 20 },
    { header: EXPORT_HEADERS[4], width: 26 },
    { header: EXPORT_HEADERS[5], width: 20 },
    { header: EXPORT_HEADERS[6], width: 10 },
    { header: EXPORT_HEADERS[7], width: 16, style: { numFmt: '#,##0.00' } },
    { header: EXPORT_HEADERS[8], width: 12 },
    { header: EXPORT_HEADERS[9], width: 12 },
  ];
  sheet.getRow(1).font = { bold: true };
  sheet.getRow(1).commit();

  for await (const tx of rows) {
    sheet.addRow(exportRowOf(tx)).commit();
  }

  const summary = totalsRows(totals);
  for (let index = 0; index < summary.length; index += 1) {
    const row = sheet.addRow(summary[index]);
    if (index === summary.length - 1) {
      // A linha de totais também sai com formato de moeda nas três colunas de valores.
      for (const column of [3, 4, 5]) {
        const cell = row.getCell(column);
        if (typeof cell.value === 'number') cell.numFmt = '#,##0.00';
      }
    }
    row.commit();
  }

  await workbook.commit();
}
