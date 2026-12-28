import { addDays, addMonths, toISO, type CivilDate } from './dates';
import type { Frequency } from './enums';

const STEP: Record<Frequency, { days?: number; months?: number }> = {
  WEEKLY: { days: 7 },
  BIWEEKLY: { days: 14 },
  MONTHLY: { months: 1 },
  QUARTERLY: { months: 3 },
  SEMIANNUAL: { months: 6 },
  YEARLY: { months: 12 },
};

/**
 * Ocorrências entre `from` e `until`. Cada data é calculada a partir do início,
 * e não da anterior: assim o dia 31 volta a ser 31 depois de fevereiro.
 */
export function occurrencesBetween(
  rule: {
    startDate: CivilDate;
    frequency: Frequency;
    interval: number;
    endDate?: CivilDate | null;
    maxOccurrences?: number | null;
  },
  from: CivilDate,
  until: CivilDate,
): CivilDate[] {
  const { days, months } = STEP[rule.frequency];
  const result: CivilDate[] = [];

  for (let n = 0; n < (rule.maxOccurrences ?? Infinity); n += 1) {
    const date = months
      ? addMonths(rule.startDate, n * months * rule.interval)
      : addDays(rule.startDate, n * days! * rule.interval);
    const iso = toISO(date);
    if (iso > toISO(until) || (rule.endDate && iso > toISO(rule.endDate))) break;
    if (iso >= toISO(from)) result.push(date);
  }
  return result;
}
