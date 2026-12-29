import { describe, expect, it } from 'vitest';
import { civil, toISO } from './dates';
import {
  customPeriod,
  isWholeMonth,
  lastTwelveMonthsPeriod,
  monthPeriod,
  parsePeriodParam,
  periodLabel,
  previousPeriod,
  quarterPeriod,
  shiftPeriod,
  yearPeriod,
} from './period';
import { percentDelta } from './dashboard';

const today = civil(2026, 12, 28);

describe('período global (?period=)', () => {
  it('lê mês, trimestre, ano e personalizado', () => {
    const month = parsePeriodParam('2026-11', today);
    expect([toISO(month.from), toISO(month.to), month.kind]).toEqual([
      '2026-11-01',
      '2026-11-30',
      'month',
    ]);

    const quarter = parsePeriodParam('2026-Q4', today);
    expect([toISO(quarter.from), toISO(quarter.to), quarter.kind]).toEqual([
      '2026-10-01',
      '2026-12-31',
      'quarter',
    ]);

    const year = parsePeriodParam('2026', today);
    expect([toISO(year.from), toISO(year.to), year.kind]).toEqual([
      '2026-01-01',
      '2026-12-31',
      'year',
    ]);

    const custom = parsePeriodParam('2026-02-01..2026-03-15', today);
    expect([toISO(custom.from), toISO(custom.to), custom.kind]).toEqual([
      '2026-02-01',
      '2026-03-15',
      'custom',
    ]);
  });

  it('cai no mês corrente quando ausente ou inválido', () => {
    for (const value of [
      undefined,
      null,
      '',
      'lixo',
      '2026-13',
      '2026-Q5',
      '2026-02-30..2026-03-01',
    ]) {
      const parsed = parsePeriodParam(value, today);
      expect([toISO(parsed.from), toISO(parsed.to)]).toEqual(['2026-12-01', '2026-12-31']);
    }
  });

  it('serializa de volta para o parâmetro canônico', () => {
    expect(monthPeriod(civil(2026, 2, 10)).param).toBe('2026-02');
    expect(quarterPeriod(2026, 1).param).toBe('2026-Q1');
    expect(yearPeriod(2026).param).toBe('2026');
    expect(customPeriod(civil(2026, 3, 1), civil(2026, 2, 1)).param).toBe('2026-02-01..2026-03-01');
  });

  it('inverte datas fora de ordem no período personalizado', () => {
    const period = customPeriod(civil(2026, 3, 15), civil(2026, 3, 1));
    expect([toISO(period.from), toISO(period.to)]).toEqual(['2026-03-01', '2026-03-15']);
  });

  it('anda para frente e para trás mantendo o tipo', () => {
    expect(shiftPeriod(monthPeriod(civil(2026, 12, 1)), 1).param).toBe('2027-01');
    expect(shiftPeriod(quarterPeriod(2026, 4), 1).param).toBe('2027-Q1');
    expect(shiftPeriod(quarterPeriod(2026, 1), -1).param).toBe('2025-Q4');
    expect(shiftPeriod(yearPeriod(2026), -1).param).toBe('2025');
    const custom = customPeriod(civil(2026, 1, 10), civil(2026, 1, 19));
    expect(shiftPeriod(custom, -1).param).toBe('2025-12-31..2026-01-09');
  });

  it('calcula o período anterior pela duração', () => {
    const previousMonth = previousPeriod(monthPeriod(civil(2026, 1, 15)));
    expect([toISO(previousMonth.from), toISO(previousMonth.to)]).toEqual([
      '2025-12-01',
      '2025-12-31',
    ]);
    const previousQuarter = previousPeriod(quarterPeriod(2026, 1));
    expect([toISO(previousQuarter.from), toISO(previousQuarter.to)]).toEqual([
      '2025-10-01',
      '2025-12-31',
    ]);
    const previousYearRange = previousPeriod(customPeriod(civil(2026, 1, 1), civil(2026, 12, 31)));
    expect([toISO(previousYearRange.from), toISO(previousYearRange.to)]).toEqual([
      '2025-01-01',
      '2025-12-31',
    ]);
  });

  it('rotula e reconhece mês cheio', () => {
    expect(periodLabel(quarterPeriod(2026, 4))).toBe('4º trimestre de 2026');
    expect(periodLabel(yearPeriod(2026))).toBe('2026');
    expect(isWholeMonth(civil(2026, 2, 1), civil(2026, 2, 28))).toBe(true);
    expect(isWholeMonth(civil(2026, 2, 1), civil(2026, 2, 27))).toBe(false);
  });

  it('últimos 12 meses terminam no fim do mês corrente', () => {
    const period = lastTwelveMonthsPeriod(today);
    expect([toISO(period.from), toISO(period.to)]).toEqual(['2026-01-01', '2026-12-31']);
  });
});

describe('delta percentual', () => {
  it('calcula variação e trata base zero', () => {
    expect(percentDelta(150, 100)).toEqual({ previousCents: 100, percent: 50 });
    expect(percentDelta(50, 100)).toEqual({ previousCents: 100, percent: -50 });
    expect(percentDelta(100, 0)).toEqual({ previousCents: 0, percent: null });
  });
});
