import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatCents, type DashboardBalancePointDto } from '@finace/shared';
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

interface BalanceChartProps {
  data: readonly DashboardBalancePointDto[];
  projectionFrom: string | null;
}

export function BalanceEvolutionChart({ data, projectionFrom }: BalanceChartProps) {
  const animate = useEntryAnimation();
  const values = data
    .flatMap((point) => [point.balanceCents, point.projectedCents])
    .filter((value): value is number => value !== null);
  const hasValue = values.some((value) => value !== 0);

  if (values.length === 0 || !hasValue) {
    return (
      <ChartEmpty>
        Sem saldo em contas para mostrar a evolução. Cadastre uma conta com saldo inicial para
        acompanhar a projeção.
      </ChartEmpty>
    );
  }

  const rawMin = Math.min(0, ...values);
  const rawMax = Math.max(0, ...values);
  const pad = Math.max(100, Math.round((rawMax - rawMin) * 0.08));
  const domain: [number, number] = [rawMin < 0 ? rawMin - pad : 0, rawMax > 0 ? rawMax + pad : 100];

  return (
    <ResponsiveContainer width="100%" height="100%">
      <ComposedChart data={[...data]} margin={{ top: 6, right: 4, bottom: 0, left: -12 }}>
        <defs>
          <linearGradient id="balance-area-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--accent)" stopOpacity={0.22} />
            <stop offset="100%" stopColor="var(--accent)" stopOpacity={0.02} />
          </linearGradient>
        </defs>
        <CartesianGrid stroke={GRID_STROKE} strokeDasharray="2 3" vertical={false} />
        <XAxis
          dataKey="month"
          tickFormatter={monthTick}
          tick={AXIS_TICK}
          tickLine={false}
          axisLine={false}
          interval="preserveStartEnd"
          minTickGap={14}
        />
        <YAxis
          domain={domain}
          tickFormatter={axisMoney}
          tick={AXIS_TICK}
          tickLine={false}
          axisLine={false}
          width={58}
        />
        <Tooltip
          cursor={{ stroke: 'var(--border)' }}
          content={({ active, payload }) => {
            if (!active || !payload?.length) return null;
            const point = payload[0]?.payload as DashboardBalancePointDto | undefined;
            if (!point) return null;

            const rows = [];
            if (point.balanceCents !== null) {
              rows.push({
                label: 'Saldo real',
                value: formatCents(point.balanceCents),
                color: 'var(--accent)',
              });
            }
            if (point.balanceCents === null && point.projectedCents !== null) {
              rows.push({
                label: 'Saldo projetado',
                value: formatCents(point.projectedCents),
                color: 'var(--accent)',
                muted: true,
              });
            }

            return (
              <TooltipCard
                label={monthTitle(point.month)}
                rows={rows}
                footer={
                  projectionFrom && point.month === projectionFrom
                    ? 'Projeção a partir das recorrências ativas.'
                    : undefined
                }
              />
            );
          }}
        />
        <Area
          type="monotone"
          dataKey="balanceCents"
          name="Saldo real"
          stroke="var(--accent)"
          strokeWidth={2}
          fill="url(#balance-area-fill)"
          connectNulls={false}
          dot={false}
          activeDot={{ r: 3, fill: 'var(--accent)' }}
          isAnimationActive={animate}
          animationDuration={ANIMATION_MS}
          animationEasing="ease-out"
        />
        {projectionFrom && (
          <Line
            type="monotone"
            dataKey="projectedCents"
            name="Projeção"
            stroke="var(--accent)"
            strokeOpacity={0.4}
            strokeWidth={2}
            strokeDasharray="5 4"
            connectNulls
            dot={false}
            activeDot={{ r: 3, fill: 'var(--accent)', fillOpacity: 0.4 }}
            isAnimationActive={animate}
            animationDuration={ANIMATION_MS}
            animationEasing="ease-out"
          />
        )}
      </ComposedChart>
    </ResponsiveContainer>
  );
}
