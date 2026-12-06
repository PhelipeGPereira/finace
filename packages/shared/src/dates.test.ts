import { describe, expect, it } from 'vitest';
import {
  addMonths,
  civil,
  clampDay,
  daysInMonth,
  invoiceCycle,
  isoWeekKey,
  monthKey,
  monthsBetween,
  parseCivil,
  toISO,
} from './dates';

describe('calendário civil', () => {
  it('não desloca o dia por causa de fuso', () => {
    const date = parseCivil('2026-11-30');
    expect(date.getUTCDate()).toBe(30);
    expect(toISO(date)).toBe('2026-11-30');
  });

  it('rejeita data inexistente', () => {
    expect(() => parseCivil('2026-02-30')).toThrow();
    expect(() => parseCivil('30/11/2026')).toThrow();
  });

  it('conhece fevereiro e ano bissexto', () => {
    expect(daysInMonth(2026, 2)).toBe(28);
    expect(daysInMonth(2028, 2)).toBe(29);
    expect(daysInMonth(2026, 4)).toBe(30);
  });

  it('faz clamp do dia 31', () => {
    expect(clampDay(2026, 2, 31)).toBe(28);
    expect(clampDay(2028, 2, 31)).toBe(29);
    expect(clampDay(2026, 4, 31)).toBe(30);
    expect(clampDay(2026, 1, 31)).toBe(31);
  });

  it('soma meses preservando o dia quando possível', () => {
    expect(toISO(addMonths(civil(2026, 1, 31), 1))).toBe('2026-02-28');
    expect(toISO(addMonths(civil(2026, 1, 15), 1))).toBe('2026-02-15');
    expect(toISO(addMonths(civil(2026, 12, 31), 1))).toBe('2027-01-31');
  });

  it('gera séries de meses', () => {
    const months = monthsBetween(civil(2026, 1, 15), civil(2026, 4, 2));
    expect(months.map(toISO)).toEqual(['2026-01-01', '2026-02-01', '2026-03-01', '2026-04-01']);
  });

  it('gera chaves de competência', () => {
    expect(monthKey(civil(2026, 3, 9))).toBe('2026-03');
    expect(isoWeekKey(civil(2026, 1, 1))).toBe('2026-W01');
  });
});

describe('invoiceCycle', () => {
  const card = { closingDay: 5, dueDay: 12 };

  it('compra antes do fechamento entra na fatura do mês', () => {
    const cycle = invoiceCycle(card, civil(2026, 11, 3));
    expect(toISO(cycle.referenceMonth)).toBe('2026-11-01');
    expect(toISO(cycle.closingDate)).toBe('2026-11-05');
    expect(toISO(cycle.dueDate)).toBe('2026-11-12');
  });

  it('compra no dia exato do fechamento ainda entra na fatura do mês', () => {
    const cycle = invoiceCycle(card, civil(2026, 11, 5));
    expect(toISO(cycle.referenceMonth)).toBe('2026-11-01');
  });

  it('compra depois do fechamento vai para a fatura seguinte', () => {
    const cycle = invoiceCycle(card, civil(2026, 11, 6));
    expect(toISO(cycle.referenceMonth)).toBe('2026-12-01');
    expect(toISO(cycle.closingDate)).toBe('2026-12-05');
    expect(toISO(cycle.dueDate)).toBe('2026-12-12');
  });

  it('fechamento dia 31 em fevereiro não quebra', () => {
    const cycle = invoiceCycle({ closingDay: 31, dueDay: 10 }, civil(2026, 2, 28));
    expect(toISO(cycle.referenceMonth)).toBe('2026-02-01');
    expect(toISO(cycle.closingDate)).toBe('2026-02-28');
    expect(toISO(cycle.dueDate)).toBe('2026-03-10');
  });

  it('vencimento posterior ao fechamento no mesmo mês', () => {
    const cycle = invoiceCycle({ closingDay: 20, dueDay: 28 }, civil(2026, 11, 10));
    expect(toISO(cycle.closingDate)).toBe('2026-11-20');
    expect(toISO(cycle.dueDate)).toBe('2026-11-28');
  });

  it('vencimento anterior ao fechamento vai para o mês seguinte', () => {
    const cycle = invoiceCycle({ closingDay: 25, dueDay: 5 }, civil(2026, 11, 10));
    expect(toISO(cycle.closingDate)).toBe('2026-11-25');
    expect(toISO(cycle.dueDate)).toBe('2026-12-05');
  });
});
