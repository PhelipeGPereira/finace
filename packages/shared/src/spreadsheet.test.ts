import { describe, expect, it } from 'vitest';
import { civil, formatCivilDate, parseSpreadsheetDate, toISO } from './dates';
import {
  bulkUpdateTransactionsSchema,
  exportTransactionsQuerySchema,
  spreadsheetQuerySchema,
} from './schemas';

const UUID_A = '11111111-1111-4111-8111-111111111111';
const UUID_B = '22222222-2222-4222-8222-222222222222';

describe('contratos da planilha (F5)', () => {
  it('aplica padrões de filtro, ordenação e teto de linhas', () => {
    const query = spreadsheetQuerySchema.parse({});
    expect(query.sort).toBe('date');
    expect(query.direction).toBe('desc');
    expect(query.limit).toBe(5000);
    expect(query.status).toBeUndefined();
  });

  it('aceita filtros combinados iguais aos da lista', () => {
    const query = spreadsheetQuerySchema.parse({
      from: '2026-01-01',
      to: '2026-12-31',
      accountId: [UUID_A, UUID_B],
      categoryId: UUID_A,
      type: 'EXPENSE',
      status: 'OVERDUE',
      q: 'mercado',
      sort: 'category',
      direction: 'asc',
      limit: '200',
    });
    expect(query.accountId).toEqual([UUID_A, UUID_B]);
    expect(query.sort).toBe('category');
    expect(query.limit).toBe(200);
  });

  it('recusa ordenação desconhecida e limite acima do teto', () => {
    expect(() => spreadsheetQuerySchema.parse({ sort: 'status' })).toThrow();
    expect(() => spreadsheetQuerySchema.parse({ limit: 10001 })).toThrow();
  });

  it('exporta com formato padrão csv e sem limite de linhas', () => {
    const query = exportTransactionsQuerySchema.parse({ q: 'café' });
    expect(query.format).toBe('csv');
    expect('limit' in query).toBe(false);
    expect(exportTransactionsQuerySchema.parse({ format: 'xlsx' }).format).toBe('xlsx');
    expect(() => exportTransactionsQuerySchema.parse({ format: 'pdf' })).toThrow();
  });

  it('exige ao menos uma alteração no lote e aceita categoria nula para limpar', () => {
    expect(() => bulkUpdateTransactionsSchema.parse({ ids: [UUID_A] })).toThrow();
    expect(
      bulkUpdateTransactionsSchema.parse({ ids: [UUID_A], categoryId: null }).categoryId,
    ).toBeNull();
    expect(
      bulkUpdateTransactionsSchema.parse({ ids: [UUID_A, UUID_B], markPaid: true }).markPaid,
    ).toBe(true);
  });

  it('recusa lote vazio ou acima de 5000 ids', () => {
    expect(() => bulkUpdateTransactionsSchema.parse({ ids: [], markPaid: true })).toThrow();
    const tooMany = Array.from(
      { length: 5001 },
      (_, index) => `00000000-0000-4000-8000-${String(index).padStart(12, '0')}`,
    );
    expect(() => bulkUpdateTransactionsSchema.parse({ ids: tooMany, markPaid: true })).toThrow();
  });
});

describe('datas digitadas na planilha', () => {
  const today = civil(2026, 12, 28);

  it('entende dd/mm/aaaa e aaaa-mm-dd', () => {
    expect(toISO(parseSpreadsheetDate('05/03/2026', today))).toBe('2026-03-05');
    expect(toISO(parseSpreadsheetDate('2026-03-05', today))).toBe('2026-03-05');
    expect(formatCivilDate(parseSpreadsheetDate('5/3/2026', today))).toBe('05/03/2026');
  });

  it('entende hoje e deslocamentos relativos', () => {
    expect(toISO(parseSpreadsheetDate('hoje', today))).toBe('2026-12-28');
    expect(toISO(parseSpreadsheetDate('+1m', today))).toBe('2027-01-28');
    expect(toISO(parseSpreadsheetDate('-1m', today))).toBe('2026-11-28');
    expect(toISO(parseSpreadsheetDate('+3d', today))).toBe('2026-12-31');
    expect(toISO(parseSpreadsheetDate('+1a', today))).toBe('2027-12-28');
  });

  it('rejeita datas inexistentes e texto livre', () => {
    expect(() => parseSpreadsheetDate('31/02/2026', today)).toThrow();
    expect(() => parseSpreadsheetDate('2026-02-30', today)).toThrow();
    expect(() => parseSpreadsheetDate('amanhã', today)).toThrow();
    expect(() => parseSpreadsheetDate('', today)).toThrow();
  });
});
