import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react';
import { formatCents, type DashboardKpiDeltaDto } from '@finace/shared';
import { cn } from '@/lib/cn';

export interface DeltaIndicatorProps {
  delta: DashboardKpiDeltaDto;
  /** Direção considerada positiva para este KPI (despesa melhora quando cai). */
  goodWhen: 'up' | 'down';
}

/** Variação percentual vs. período anterior: seta + cor semântica (nunca só cor). */
export function DeltaIndicator({ delta, goodWhen }: DeltaIndicatorProps) {
  if (delta.percent === null) {
    return (
      <span
        className="text-xs text-fg-muted tabular"
        title="Sem valor no período anterior para comparar"
      >
        sem comparação
      </span>
    );
  }

  const percent = delta.percent;
  const direction = percent > 0 ? 'up' : percent < 0 ? 'down' : 'flat';
  const positive = direction === 'flat' ? null : (direction === 'up') === (goodWhen === 'up');
  const Icon = direction === 'up' ? ArrowUpRight : direction === 'down' ? ArrowDownRight : Minus;
  const formatted = `${Math.abs(percent).toLocaleString('pt-BR', {
    maximumFractionDigits: 1,
  })}%`;

  return (
    <span
      className={cn(
        'inline-flex items-center gap-0.5 text-xs font-medium tabular',
        positive === null ? 'text-fg-muted' : positive ? 'text-income' : 'text-expense',
      )}
      title={`vs. período anterior (${formatCents(delta.previousCents)})`}
      aria-label={`${direction === 'down' ? 'queda' : direction === 'up' ? 'alta' : 'estável'} de ${formatted} em relação ao período anterior`}
    >
      <Icon className="size-3.5" aria-hidden />
      {formatted}
    </span>
  );
}
