import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatCents, type DashboardCategorySpendDto } from '@finace/shared';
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

function prepareRows(data: readonly DashboardCategorySpendDto[]): DashboardCategorySpendDto[] {
  if (data.length <= MAX_BARS) return [...data];
  const top = data.slice(0, MAX_BARS - 1);
  const rest = data.slice(MAX_BARS - 1);
  const restTotal = rest.reduce((total, item) => total + item.amountCents, 0);
  return [
    ...top,
    {
      categoryId: null,
      name: `Outras (${rest.length})`,
      color: null,
      amountCents: restTotal,
    },
  ];
}

function barColor(row: DashboardCategorySpendDto, index: number): string {
  if (row.color) return row.color;
  return row.categoryId === null && index === MAX_BARS - 1 ? 'var(--fg-muted)' : 'var(--accent)';
}

export function CategorySpendChart({ data }: { data: readonly DashboardCategorySpendDto[] }) {
  const animate = useEntryAnimation();

  if (data.length === 0) {
    return (
      <ChartEmpty>
        Nenhuma despesa no período. Registre um gasto para ver onde o dinheiro está indo.
      </ChartEmpty>
    );
  }

  const rows = prepareRows(data);
  const totalExpense = data.reduce((total, item) => total + item.amountCents, 0);

  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart
        data={rows}
        layout="vertical"
        margin={{ top: 2, right: 12, bottom: 0, left: 2 }}
        barCategoryGap={8}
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
            const row = payload[0]?.payload as DashboardCategorySpendDto | undefined;
            if (!row) return null;
            const share = totalExpense > 0 ? (row.amountCents / totalExpense) * 100 : 0;
            return (
              <TooltipCard
                label={row.name}
                rows={[
                  {
                    label: 'Gasto',
                    value: formatCents(row.amountCents),
                    color: row.color ?? 'var(--accent)',
                  },
                  {
                    label: 'Participação',
                    value: `${share.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`,
                    muted: true,
                  },
                ]}
              />
            );
          }}
        />
        <Bar
          dataKey="amountCents"
          name="Gasto"
          radius={[0, 3, 3, 0]}
          maxBarSize={16}
          isAnimationActive={animate}
          animationDuration={ANIMATION_MS}
          animationEasing="ease-out"
        >
          {rows.map((row, index) => (
            <Cell key={`${row.categoryId ?? 'other'}-${index}`} fill={barColor(row, index)} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}
