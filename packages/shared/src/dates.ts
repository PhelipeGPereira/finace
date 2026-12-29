/**
 * Datas financeiras são datas **civis**, não instantes.
 *
 * "Vence em 30/11/2026" não tem hora nem fuso. Usar `new Date('2026-11-30')`
 * (que é UTC midnight) e exibir com `toLocaleDateString()` no Brasil mostra
 * 29/11 às 21h. Por isso todo `CivilDate` aqui é construído em UTC meia-noite
 * e lido com getters UTC. Assim o dia nunca "anda".
 */

export type CivilDate = Date;

const MS_DAY = 86_400_000;

export function civil(year: number, month1: number, day: number): CivilDate {
  return new Date(Date.UTC(year, month1 - 1, day));
}

export function isCivilDate(value: unknown): value is CivilDate {
  return value instanceof Date && !Number.isNaN(value.getTime());
}

export function civilFrom(now: Date = new Date(), timeZone = 'America/Sao_Paulo'): CivilDate {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);

  const get = (type: string) => Number(parts.find((part) => part.type === type)?.value ?? 0);
  return civil(get('year'), get('month'), get('day'));
}

export function todayCivil(timeZone = 'America/Sao_Paulo'): CivilDate {
  return civilFrom(new Date(), timeZone);
}

/** `2026-11-30` → CivilDate. Rejeita formatos ambíguos. */
export function parseCivil(value: string): CivilDate {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!match) throw new Error(`Data inválida: "${value}" (esperado AAAA-MM-DD)`);
  const [, y, m, d] = match;
  const date = civil(Number(y), Number(m), Number(d));
  if (toISO(date) !== value.trim()) throw new Error(`Data inexistente: "${value}"`);
  return date;
}

export function toCivil(value: CivilDate | string): CivilDate {
  return typeof value === 'string' ? parseCivil(value.slice(0, 10)) : value;
}

/** `2026-11-30` — formato de transporte na API. */
export function toISO(date: CivilDate | string): string {
  const value = typeof date === 'string' ? parseCivil(date.slice(0, 10)) : date;
  const y = value.getUTCFullYear();
  const m = String(value.getUTCMonth() + 1).padStart(2, '0');
  const d = String(value.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function daysInMonth(year: number, month1: number): number {
  return new Date(Date.UTC(year, month1, 0)).getUTCDate();
}

/** Garante dia válido no mês (31 em fevereiro → 28/29). */
export function clampDay(year: number, month1: number, day: number): number {
  return Math.min(Math.max(1, day), daysInMonth(year, month1));
}

export function startOfMonth(date: CivilDate): CivilDate {
  return civil(date.getUTCFullYear(), date.getUTCMonth() + 1, 1);
}

export function endOfMonth(date: CivilDate): CivilDate {
  const y = date.getUTCFullYear();
  const m = date.getUTCMonth() + 1;
  return civil(y, m, daysInMonth(y, m));
}

export function addDays(date: CivilDate, days: number): CivilDate {
  return new Date(date.getTime() + days * MS_DAY);
}

/** Soma meses preservando o dia quando possível (31/01 + 1 mês → 28/02). */
export function addMonths(date: CivilDate, months: number): CivilDate {
  const y = date.getUTCFullYear();
  const m0 = date.getUTCMonth();
  const target = new Date(Date.UTC(y, m0 + months, 1));
  const ty = target.getUTCFullYear();
  const tm = target.getUTCMonth() + 1;
  return civil(ty, tm, clampDay(ty, tm, date.getUTCDate()));
}

export function addYears(date: CivilDate, years: number): CivilDate {
  return addMonths(date, years * 12);
}

export function compareCivil(a: CivilDate, b: CivilDate): number {
  return a.getTime() - b.getTime();
}

export function isBefore(a: CivilDate, b: CivilDate): boolean {
  return compareCivil(a, b) < 0;
}

export function isAfter(a: CivilDate, b: CivilDate): boolean {
  return compareCivil(a, b) > 0;
}

export function isSameDay(a: CivilDate, b: CivilDate): boolean {
  return compareCivil(a, b) === 0;
}

export function isWithin(date: CivilDate, from: CivilDate, to: CivilDate): boolean {
  return compareCivil(date, from) >= 0 && compareCivil(date, to) <= 0;
}

export function diffInDays(a: CivilDate, b: CivilDate): number {
  return Math.round((a.getTime() - b.getTime()) / MS_DAY);
}

/** `2026-11` — chave de competência mensal. */
export function monthKey(date: CivilDate): string {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
}

/** `2026-06-12` — semana ISO. */
export function isoWeekKey(date: CivilDate): string {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const dayNumber = d.getUTCDay() === 0 ? 7 : d.getUTCDay();
  d.setUTCDate(d.getUTCDate() + 4 - dayNumber);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((d.getTime() - yearStart.getTime()) / MS_DAY + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}

export function formatCivilDate(date: CivilDate | string): string {
  const value = toCivil(date);
  const d = String(value.getUTCDate()).padStart(2, '0');
  const m = String(value.getUTCMonth() + 1).padStart(2, '0');
  return `${d}/${m}/${value.getUTCFullYear()}`;
}

/**
 * Datas digitadas na planilha: `dd/mm/aaaa`, `aaaa-mm-dd`, `hoje`, `+1m`
 * (meses), `-15d` (dias) ou `+1a` (anos). Rejeita o que não for data real.
 */
export function parseSpreadsheetDate(input: string, today: CivilDate = todayCivil()): CivilDate {
  const raw = input.trim().toLowerCase();
  if (!raw) throw new Error('Informe uma data');

  if (raw === 'hoje' || raw === 'agora') return today;

  const relative = /^([+-])(\d{1,3})([dma])$/.exec(raw);
  if (relative) {
    const signal = relative[1] === '-' ? -1 : 1;
    const amount = Number(relative[2]) * signal;
    const unit = relative[3];
    if (unit === 'd') return addDays(today, amount);
    if (unit === 'm') return addMonths(today, amount);
    return addYears(today, amount);
  }

  const br = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(raw);
  if (br) {
    const [, d, m, y] = br;
    const value = civil(Number(y), Number(m), Number(d));
    const iso = `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
    if (toISO(value) !== iso) throw new Error('Data inexistente');
    return value;
  }

  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
  if (isoMatch) {
    try {
      return parseCivil(raw);
    } catch {
      throw new Error('Data inexistente');
    }
  }

  throw new Error('Use dd/mm/aaaa, hoje ou +1m');
}

export function formatMonthYear(date: CivilDate | string): string {
  const value = toCivil(date);
  return new Intl.DateTimeFormat('pt-BR', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(value);
}

export function formatMonthShort(date: CivilDate | string): string {
  const value = toCivil(date);
  return new Intl.DateTimeFormat('pt-BR', { month: 'short', timeZone: 'UTC' })
    .format(value)
    .replace('.', '');
}

/** Lista de meses entre `from` e `to`, inclusive. Usada em séries de gráfico. */
export function monthsBetween(from: CivilDate, to: CivilDate): CivilDate[] {
  const result: CivilDate[] = [];
  let cursor = startOfMonth(from);
  const limit = startOfMonth(to);
  let guard = 0;
  while (compareCivil(cursor, limit) <= 0 && guard < 600) {
    result.push(cursor);
    cursor = addMonths(cursor, 1);
    guard += 1;
  }
  return result;
}

// ---------------------------------------------------------------------------
// Ciclo de fatura de cartão de crédito
// ---------------------------------------------------------------------------

export interface InvoiceCycleConfig {
  /** Dia de fechamento (1–31). Compras até este dia entram na fatura do mês. */
  closingDay: number;
  /** Dia de vencimento (1–31). Se for antes/depois do fechamento é ajustado. */
  dueDay: number;
}

export interface InvoiceCycle {
  referenceMonth: CivilDate;
  closingDate: CivilDate;
  dueDate: CivilDate;
}

/**
 * Determina a fatura de uma compra.
 *
 * Regra: compra até o dia de fechamento → fatura do mês corrente;
 * depois do fechamento → fatura do mês seguinte.
 * Vencimento é o próximo dia de vencimento **após** o fechamento.
 *
 * Bordas cobertas por teste: compra no dia exato do fechamento; fechamento
 * dia 31 em fevereiro; `dueDay` menor que `closingDay`; ano bissexto.
 */
export function invoiceCycle(card: InvoiceCycleConfig, purchaseDate: CivilDate): InvoiceCycle {
  const day = purchaseDate.getUTCDate();
  const base = startOfMonth(purchaseDate);

  const referenceMonth = day <= card.closingDay ? base : addMonths(base, 1);

  const refYear = referenceMonth.getUTCFullYear();
  const refMonth = referenceMonth.getUTCMonth() + 1;
  const closingDate = civil(refYear, refMonth, clampDay(refYear, refMonth, card.closingDay));

  let dueMonthDate = referenceMonth;
  let dueDate = civil(
    dueMonthDate.getUTCFullYear(),
    dueMonthDate.getUTCMonth() + 1,
    clampDay(dueMonthDate.getUTCFullYear(), dueMonthDate.getUTCMonth() + 1, card.dueDay),
  );

  if (compareCivil(dueDate, closingDate) <= 0) {
    dueMonthDate = addMonths(referenceMonth, 1);
    const y = dueMonthDate.getUTCFullYear();
    const m = dueMonthDate.getUTCMonth() + 1;
    dueDate = civil(y, m, clampDay(y, m, card.dueDay));
  }

  return { referenceMonth, closingDate, dueDate };
}
