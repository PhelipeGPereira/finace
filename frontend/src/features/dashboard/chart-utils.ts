import { useEffect, useState } from 'react';
import { civil, formatMonthShort, parseCivil } from '@finace/shared';

/** Cor dos eixos/grade: tokens do doc 03, nunca valores fixos. */
export const AXIS_TICK = { fill: 'var(--fg-muted)', fontSize: 11 } as const;
export const GRID_STROKE = 'var(--border)';
export const ANIMATION_MS = 600;

/**
 * Animação de entrada uma única vez (600 ms). Depois do primeiro desenho
 * desliga para que filtros/re-renders não reanimem os gráficos.
 */
export function useEntryAnimation(): boolean {
  const [animate, setAnimate] = useState(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
    return !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  useEffect(() => {
    if (!animate) return;
    const timer = window.setTimeout(() => setAnimate(false), ANIMATION_MS + 100);
    return () => window.clearTimeout(timer);
  }, [animate]);

  return animate;
}

/** `AAAA-MM` → `jan`/`jan/26` (ano aparece em janeiro para orientar a série). */
export function monthTick(month: string): string {
  const [year, monthNumber] = month.split('-').map(Number);
  const date = civil(year, monthNumber, 1);
  const short = formatMonthShort(date);
  return monthNumber === 1 ? `${short}/${String(year).slice(2)}` : short;
}

/** `AAAA-MM` → "janeiro de 2026". */
export function monthTitle(month: string): string {
  const date = parseCivil(`${month}-01`);
  return new Intl.DateTimeFormat('pt-BR', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date);
}

/** Eixo em reais compactos: `R$ 1,2 mil`, `R$ 3,4 mi`, `R$ 450`. */
export function axisMoney(cents: number): string {
  const reais = cents / 100;
  const abs = Math.abs(reais);
  const sign = reais < 0 ? '-' : '';
  if (abs >= 1_000_000) {
    return `${sign}R$ ${(abs / 1_000_000).toLocaleString('pt-BR', {
      maximumFractionDigits: 1,
    })} mi`;
  }
  if (abs >= 1_000) {
    return `${sign}R$ ${(abs / 1_000).toLocaleString('pt-BR', {
      maximumFractionDigits: 1,
    })} mil`;
  }
  return `${sign}R$ ${abs.toLocaleString('pt-BR', { maximumFractionDigits: 0 })}`;
}

/** Trunca rótulos longos do eixo de categorias sem quebrar o layout. */
export function truncateLabel(value: string, max = 14): string {
  return value.length > max ? `${value.slice(0, max - 1)}…` : value;
}
