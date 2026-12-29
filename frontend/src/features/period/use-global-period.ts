import { useNavigate, useSearch } from '@tanstack/react-router';
import { useCallback } from 'react';
import { parsePeriodParam, todayCivil, type ResolvedPeriod } from '@finace/shared';

export interface GlobalSearch {
  period?: string;
  [key: string]: unknown;
}

export interface GlobalPeriodState {
  /** Período resolvido a partir de `?period=` (mês atual quando ausente/inválido). */
  period: ResolvedPeriod;
  /** Valor bruto na URL, quando presente. */
  rawParam: string | undefined;
  /** Atualiza `?period=` preservando rota e demais filtros. */
  setPeriod: (param: string) => void;
  /** Mescla parâmetros na URL atual; `undefined` remove a chave. */
  updateSearch: (patch: Record<string, string | undefined>) => void;
}

/**
 * O período global vive na URL (`?period=`). O painel e os relatórios leem
 * daqui; trocar o período não perde filtros nem muda de rota.
 */
export function useGlobalPeriod(): GlobalPeriodState {
  const search = useSearch({ strict: false }) as GlobalSearch;
  const navigate = useNavigate();
  const rawParam = typeof search.period === 'string' ? search.period : undefined;
  const period = parsePeriodParam(rawParam, todayCivil());

  const updateSearch = useCallback(
    (patch: Record<string, string | undefined>) => {
      void navigate({
        search: ((prev: Record<string, unknown>) => {
          const next: Record<string, unknown> = { ...prev, ...patch };
          for (const [key, value] of Object.entries(patch)) {
            if (value === undefined) delete next[key];
          }
          return next;
        }) as never,
        replace: true,
      } as never);
    },
    [navigate],
  );

  const setPeriod = useCallback((param: string) => updateSearch({ period: param }), [updateSearch]);

  return {
    period,
    rawParam,
    setPeriod,
    updateSearch,
  };
}
