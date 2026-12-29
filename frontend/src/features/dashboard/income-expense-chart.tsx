import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { formatCents, type DashboardMonthlyPointDto } from '@finace/shared';
import { ChartEmpty, TooltipCard } from './chart-tooltip';
import {
  ANIMATION_MS,
  AXIS_TICK,
  GRID_STROKE,
  axisMoney,
  monthTick,
  monthTitle,
  useEntryAnimation,
} from './chart-utils';

export function IncomeExpenseChart({ data }: { data: readonly DashboardMonthlyPointDto[] }) {
  const animate = useEntryAnimation();
  const hasMovement = data.some((point) => point.incomeCents !== 0 || point.expenseCents !== 0);

  if (!hasMovement) {
    return (
      <ChartEmpty>
        Sem receitas ou despesas nos últimos 12 meses. Registre um lançamento para acompanhar o
        fluxo mês a mês.
      </ChartEmpty>
    );
  }

  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={[...data]} margin={{ top: 6, right: 4, bottom: 0, left: -12 }} barGap={2}>
        <CartesianGrid stroke={GRID_STROKE} strokeDasharray="2 3" vertical={false} />
        <XAxis
          dataKey="month"
          tickFormatter={monthTick}
          tick={AXIS_TICK}
          tickLine={false}
          axisLine={false}
          interval="preserveStartEnd"
          minTickGap={4}
        />
        <YAxis
          tickFormatter={axisMoney}
          tick={AXIS_TICK}
          tickLine={false}
          axisLine={false}
          width={58}
        />
        <Tooltip
          cursor={{ fill: 'var(--surface-2)', opacity: 0.7 }}
          content={({ active, payload }) => {
            if (!active || !payload?.length) return null;
            const point = payload[0]?.payload as DashboardMonthlyPointDto | undefined;
            if (!point) return null;
            return (
              <TooltipCard
                label={monthTitle(point.month)}
                rows={[
                  {
                    label: 'Receitas',
                    value: formatCents(point.incomeCents),
                    color: 'var(--income)',
                  },
                  {
                    label: 'Despesas',
                    value: formatCents(point.expenseCents),
                    color: 'var(--expense)',
                  },
                ]}
              />
            );
          }}
        />
        <Bar
          dataKey="incomeCents"
          name="Receitas"
          fill="var(--income)"
          radius={[3, 3, 0, 0]}
          maxBarSize={10}
          isAnimationActive={animate}
          animationDuration={ANIMATION_MS}
          animationEasing="ease-out"
        />
        <Bar
          dataKey="expenseCents"
          name="Despesas"
          fill="var(--expense)"
          radius={[3, 3, 0, 0]}
          maxBarSize={10}
          isAnimationActive={animate}
          animationDuration={ANIMATION_MS}
          animationEasing="ease-out"
        />
      </BarChart>
    </ResponsiveContainer>
  );
}
