import {
  addDays,
  addMonths,
  civil,
  compareCivil,
  diffInDays,
  endOfMonth,
  formatCivilDate,
  formatMonthYear,
  monthKey,
  parseCivil,
  startOfMonth,
  toISO,
  type CivilDate,
} from './dates';

export const PERIOD_KINDS = ['month', 'quarter', 'year', 'custom'] as const;
export type PeriodKind = (typeof PERIOD_KINDS)[number];

export interface PeriodRange {
  kind: PeriodKind;
  from: CivilDate;
  to: CivilDate;
}

export interface ResolvedPeriod extends PeriodRange {
  /** Valor canônico para a URL (`?period=`). */
  param: string;
}

export type Quarter = 1 | 2 | 3 | 4;

export function quarterOf(date: CivilDate): Quarter {
  return (Math.floor(date.getUTCMonth() / 3) + 1) as Quarter;
}

export function monthPeriod(date: CivilDate): ResolvedPeriod {
  const start = startOfMonth(date);
  return {
    kind: 'month',
    from: start,
    to: endOfMonth(start),
    param: monthKey(start),
  };
}

export function quarterPeriod(year: number, quarter: Quarter): ResolvedPeriod {
  const start = civil(year, (quarter - 1) * 3 + 1, 1);
  return {
    kind: 'quarter',
    from: start,
    to: endOfMonth(addMonths(start, 2)),
    param: `${year}-Q${quarter}`,
  };
}

export function yearPeriod(year: number): ResolvedPeriod {
  return {
    kind: 'year',
    from: civil(year, 1, 1),
    to: civil(year, 12, 31),
    param: String(year),
  };
}

export function customPeriod(from: CivilDate, to: CivilDate): ResolvedPeriod {
  const [start, end] = compareCivil(from, to) <= 0 ? [from, to] : [to, from];
  return {
    kind: 'custom',
    from: start,
    to: end,
    param: `${toISO(start)}..${toISO(end)}`,
  };
}

function tryCivil(value: string): CivilDate | null {
  try {
    return parseCivil(value);
  } catch {
    return null;
  }
}

function safeMonth(date: CivilDate): CivilDate | null {
  const y = date.getUTCFullYear();
  const m = date.getUTCMonth() + 1;
  return y >= 1900 && y <= 2100 ? civil(y, m, 1) : null;
}

/**
 * Lê o parâmetro global `?period=`.
 *
 * Formatos aceitos: `AAAA-MM` (mês), `AAAA-Tn` (trimestre), `AAAA` (ano),
 * `AAAA-MM-DD..AAAA-MM-DD` (personalizado). Qualquer valor inválido ou ausente
 * cai no mês corrente — a URL nunca derruba o painel.
 */
export function parsePeriodParam(
  param: string | undefined | null,
  today: CivilDate,
): ResolvedPeriod {
  const raw = (param ?? '').trim();
  if (!raw) return monthPeriod(today);

  const month = /^(\d{4})-(\d{2})$/.exec(raw);
  if (month) {
    const date = tryCivil(`${month[1]}-${month[2]}-01`);
    const monthStart = date ? safeMonth(date) : null;
    if (monthStart) return monthPeriod(monthStart);
  }

  const quarter = /^(\d{4})-Q([1-4])$/.exec(raw);
  if (quarter) {
    const year = Number(quarter[1]);
    if (year >= 1900 && year <= 2100) return quarterPeriod(year, Number(quarter[2]) as Quarter);
  }

  const year = /^(\d{4})$/.exec(raw);
  if (year) {
    const value = Number(year[1]);
    if (value >= 1900 && value <= 2100) return yearPeriod(value);
  }

  const custom = /^([^.]{10})\.\.([^.]{10})$/.exec(raw);
  if (custom) {
    const from = tryCivil(custom[1]);
    const to = tryCivil(custom[2]);
    if (from && to) return customPeriod(from, to);
  }

  return monthPeriod(today);
}

/** Anda um período inteiro para frente (`1`) ou para trás (`-1`). */
export function shiftPeriod(period: PeriodRange, delta: number): ResolvedPeriod {
  if (period.kind === 'month') return monthPeriod(addMonths(period.from, delta));

  if (period.kind === 'quarter') {
    const shifted = startOfMonth(addMonths(period.from, delta * 3));
    return quarterPeriod(shifted.getUTCFullYear(), quarterOf(shifted));
  }

  if (period.kind === 'year') return yearPeriod(period.from.getUTCFullYear() + delta);

  const length = diffInDays(period.to, period.from) + 1;
  return customPeriod(addDays(period.from, delta * length), addDays(period.to, delta * length));
}

/** Período imediatamente anterior, usado nos deltas "vs. período anterior". */
export function previousPeriod(period: PeriodRange): { from: CivilDate; to: CivilDate } {
  // Um intervalo personalizado que cobre meses inteiros anda em meses de
  // calendário (um ano de 2026 volta para 2025, não para 365 dias antes).
  if (
    period.kind === 'custom' &&
    compareCivil(period.from, startOfMonth(period.from)) === 0 &&
    compareCivil(period.to, endOfMonth(period.to)) === 0
  ) {
    const count = Math.floor(
      (period.to.getUTCFullYear() - period.from.getUTCFullYear()) * 12 +
        (period.to.getUTCMonth() - period.from.getUTCMonth()) +
        1,
    );
    const from = addMonths(period.from, -count);
    return { from, to: endOfMonth(addMonths(period.to, -count)) };
  }

  const previous = shiftPeriod(period, -1);
  return { from: previous.from, to: previous.to };
}

export function periodLabel(period: PeriodRange): string {
  if (period.kind === 'month') return formatMonthYear(period.from);
  if (period.kind === 'quarter') {
    return `${quarterOf(period.from)}º trimestre de ${period.from.getUTCFullYear()}`;
  }
  if (period.kind === 'year') return String(period.from.getUTCFullYear());
  return `${formatCivilDate(period.from)} – ${formatCivilDate(period.to)}`;
}

/** Um intervalo cobre exatamente um mês civil? */
export function isWholeMonth(from: CivilDate, to: CivilDate): boolean {
  return compareCivil(from, startOfMonth(from)) === 0 && compareCivil(to, endOfMonth(from)) === 0;
}

/** Atalho "últimos 12 meses": do início do 11º mês anterior ao fim do mês atual. */
export function lastTwelveMonthsPeriod(today: CivilDate): ResolvedPeriod {
  const end = endOfMonth(today);
  const start = startOfMonth(addMonths(today, -11));
  return customPeriod(start, end);
}
