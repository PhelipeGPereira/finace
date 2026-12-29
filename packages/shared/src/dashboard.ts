import { z } from 'zod';
import { TX_TYPES } from './enums';
import { civilDateSchema, idSchema } from './schemas';

/**
 * Contratos do painel (F4).
 *
 * Regime padrão: **competência** (`tx.date`). Transferências nunca entram em
 * receita/despesa. Dinheiro em centavos inteiros.
 */

export const dashboardQuerySchema = z.object({
  from: civilDateSchema.optional(),
  to: civilDateSchema.optional(),
  accountId: idSchema.optional(),
  categoryId: idSchema.optional(),
  type: z.enum(TX_TYPES).optional(),
});

export type DashboardQuery = z.infer<typeof dashboardQuerySchema>;

export interface DashboardKpiDeltaDto {
  previousCents: number;
  /** Variação percentual arredondada em 0,1 p.p.; `null` quando o anterior é zero. */
  percent: number | null;
}

export interface DashboardKpisDto {
  /** Saldo total disponível (contas que não são cartão). */
  balanceCents: number;
  /** Dívida nos cartões (saldo negativo das contas de cartão), em valor positivo. */
  cardDebtCents: number;
  /** Saldo disponível menos dívida dos cartões. */
  patrimonyCents: number;
  /** Receitas do período por competência. */
  incomeCents: number;
  /** Despesas do período por competência (inclui compras no cartão). */
  expenseCents: number;
  resultCents: number;
  /** Despesas em aberto com vencimento até o fim do período (inclui atrasadas). */
  pendingCents: number;
  pendingCount: number;
  /** Saldo em aberto das faturas de cartão (total - pago). */
  openInvoicesCents: number;
  openInvoicesCount: number;
  /** Despesas e faturas em aberto vencendo nos próximos 30 dias. */
  upcomingDueCents: number;
  upcomingDueCount: number;
  deltas: {
    income: DashboardKpiDeltaDto;
    expense: DashboardKpiDeltaDto;
    result: DashboardKpiDeltaDto;
    pending: DashboardKpiDeltaDto;
  };
}

export interface DashboardMonthlyPointDto {
  /** `AAAA-MM` */
  month: string;
  incomeCents: number;
  expenseCents: number;
}

export interface DashboardCategorySpendDto {
  categoryId: string | null;
  name: string;
  color: string | null;
  amountCents: number;
}

export interface DashboardBalancePointDto {
  /** `AAAA-MM` */
  month: string;
  /** Saldo real no fim do mês; `null` em meses projetados. */
  balanceCents: number | null;
  /** Saldo projetado; no último mês real repete o saldo como âncora da linha tracejada. */
  projectedCents: number | null;
}

export interface DashboardBudgetPointDto {
  categoryId: string;
  name: string;
  color: string | null;
  plannedCents: number;
  actualCents: number;
}

export interface DashboardDto {
  period: { from: string; to: string };
  regime: 'ACCRUAL';
  kpis: DashboardKpisDto;
  /** 12 meses terminando no mês final do período. */
  monthly: DashboardMonthlyPointDto[];
  /** Gastos por categoria no período (despesas), em ordem decrescente. */
  byCategory: DashboardCategorySpendDto[];
  /** 12 meses de saldo real + 3 meses de projeção por recorrências. */
  balanceEvolution: DashboardBalancePointDto[];
  /** Primeiro mês projetado (`AAAA-MM`) ou `null` se não houver projeção. */
  projectionFrom: string | null;
  /** `null` quando não há orçamento planejado para o período. */
  plannedVsActual: DashboardBudgetPointDto[] | null;
}

export const EMPTY_DELTA: DashboardKpiDeltaDto = { previousCents: 0, percent: null };

export function percentDelta(currentCents: number, previousCents: number): DashboardKpiDeltaDto {
  if (previousCents === 0) return { previousCents, percent: null };
  const percent = ((currentCents - previousCents) / Math.abs(previousCents)) * 100;
  return { previousCents, percent: Math.round(percent * 10) / 10 };
}
