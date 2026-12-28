import { describe, expect, it } from 'vitest';
import { parseCivil, toISO } from './dates';
import { occurrencesBetween } from './recurrence';

describe('occurrencesBetween', () => {
  const rule = { startDate: parseCivil('2027-01-31'), frequency: 'MONTHLY' as const, interval: 1 };

  it('mantém o dia 31 depois de fevereiro', () => {
    const dates = occurrencesBetween(rule, rule.startDate, parseCivil('2027-04-30'));
    expect(dates.map(toISO)).toEqual(['2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30']);
  });

  it('respeita o limite de ocorrências contando desde o início', () => {
    const dates = occurrencesBetween(
      { ...rule, maxOccurrences: 2 },
      parseCivil('2027-02-01'),
      parseCivil('2027-12-31'),
    );
    expect(dates.map(toISO)).toEqual(['2027-02-28']);
  });
});
