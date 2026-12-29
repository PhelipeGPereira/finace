import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { formatCents, type DashboardBudgetPointDto } from '@finace/shared';
import { ChartEmpty, TooltipCard } from './chart-tooltip';
import {
  ANIMATION_MS,
  AXIS_TICK,
  GRID_STROKE,
  axisMoney,
  truncateLabel,
  useEntryAnimation,
} from './chart-utils';

const MAX_BARS = 8;

function prepareRows(data: readonly DashboardBudgetPointDto[]): DashboardBudgetPointDto[] {
  if (data.length <= MAX_BARS) return [...data];
  const top = data.slice(0, MAX_BARS - 1);
  const rest = data.slice(MAX_BARS - 1);
  return [
    ...top,
    {
      categoryId: 'other',
      name: `Outras (${rest.length})`,
      color: null,
      plannedCents: rest.reduce((total, item) => total + item.plannedCents, 0),
      actualCents: rest.reduce((total, item) => total + item.actualCents, 0),
    },
  ];
}

export function PlannedVsActualChart({
  data,
}: {
  data: readonly DashboardBudgetPointDto[] | null;
}) {
  const animate = useEntryAnimation();

  if (!data || data.length === 0) {
    return (
      <ChartEmpty>
        Nenhum orçamento definido para o período. Os orçamentos por categoria alimentam esta
        comparação.
      </ChartEmpty>
    );
  }

  const rows = prepareRows(data);

  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart
        data={rows}
        layout="vertical"
        margin={{ top: 2, right: 12, bottom: 0, left: 2 }}
        barCategoryGap={10}
        barGap={-16}
      >
        <CartesianGrid stroke={GRID_STROKE} strokeDasharray="2 3" horizontal={false} />
        <XAxis
          type="number"
          tickFormatter={axisMoney}
          tick={AXIS_TICK}
          tickLine={false}
          axisLine={false}
        />
        <YAxis
          type="category"
          dataKey="name"
          width={92}
          tick={AXIS_TICK}
          tickLine={false}
          axisLine={false}
          tickFormatter={(value: string) => truncateLabel(value, 14)}
        />
        <Tooltip
          cursor={{ fill: 'var(--surface-2)', opacity: 0.7 }}
          content={({ active, payload }) => {
            if (!active || !payload?.length) return null;
            const row = payload[0]?.payload as DashboardBudgetPointDto | undefined;
            if (!row) return null;
            const usage =
              row.plannedCents > 0
                ? `${((row.actualCents / row.plannedCents) * 100).toLocaleString('pt-BR', {
                    maximumFractionDigits: 0,
                  })}%`
                : '—';
            return (
              <TooltipCard
                label={row.name}
                rows={[
                  {
                    label: 'Planejado',
                    value: formatCents(row.plannedCents),
                    color: 'var(--fg-muted)',
                    muted: true,
                  },
                  {
                    label: 'Realizado',
                    value: formatCents(row.actualCents),
                    color: 'var(--accent)',
                  },
                ]}
                footer={`Uso do orçamento: ${usage}`}
              />
            );
          }}
        />
        <Bar
          dataKey="plannedCents"
          name="Planejado"
          fill="var(--fg-muted)"
          fillOpacity={0.25}
          radius={[0, 4, 4, 0]}
          barSize={16}
          isAnimationActive={animate}
          animationDuration={ANIMATION_MS}
          animationEasing="ease-out"
        />
        <Bar
          dataKey="actualCents"
          name="Realizado"
          fill="var(--accent)"
          radius={[0, 4, 4, 0]}
          barSize={16}
          isAnimationActive={animate}
          animationDuration={ANIMATION_MS}
          animationEasing="ease-out"
        />
      </BarChart>
    </ResponsiveContainer>
  );
}
