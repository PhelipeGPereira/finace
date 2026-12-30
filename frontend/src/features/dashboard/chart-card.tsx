import type { ReactNode } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/cn';

export interface ChartLegendItem {
  label: string;
  color: string;
  /** Linha tracejada (projeção) em vez de bloco. */
  dashed?: boolean;
  /** Bloco vazado (trilho planejado). */
  outlined?: boolean;
  /** Marca em 40% de opacidade, como a linha de projeção. */
  dim?: boolean;
}

export interface ChartCardProps {
  title: string;
  /** Regime sempre explícito no subtítulo. */
  regime?: string;
  description?: string;
  legend?: readonly ChartLegendItem[];
  action?: ReactNode;
  loading?: boolean;
  className?: string;
  children: ReactNode;
}

/** Card de gráfico com altura fixa: evita layout shift e mantém o regime visível. */
export function ChartCard({
  title,
  regime = 'Pela data do lançamento',
  description,
  legend,
  action,
  loading = false,
  className,
  children,
}: ChartCardProps) {
  return (
    <Card className={cn('flex flex-col', className)}>
      <CardHeader className="flex-row flex-wrap items-start justify-between gap-2 space-y-0 pb-2">
        <div className="min-w-0">
          <CardTitle className="text-sm font-semibold">{title}</CardTitle>
          <CardDescription className="mt-0.5 text-xs">
            {regime}
            {description ? ` · ${description}` : ''}
          </CardDescription>
        </div>
        {action && <div className="shrink-0 text-[11px]">{action}</div>}
      </CardHeader>

      <CardContent className="flex flex-1 flex-col gap-3 pt-1">
        {legend && legend.length > 0 && (
          <ul className="flex flex-wrap items-center gap-x-4 gap-y-1" aria-label="Legenda">
            {legend.map((item) => (
              <li key={item.label} className="flex items-center gap-1.5 text-xs text-fg-muted">
                {item.dashed ? (
                  <span
                    className={cn('h-0 w-4 border-t-2 border-dashed', item.dim && 'opacity-40')}
                    style={{ borderColor: item.color }}
                    aria-hidden
                  />
                ) : item.outlined ? (
                  <span
                    className={cn(
                      'size-2.5 rounded-sm border bg-transparent',
                      item.dim && 'opacity-60',
                    )}
                    style={{ borderColor: item.color }}
                    aria-hidden
                  />
                ) : (
                  <span
                    className={cn('size-2.5 rounded-sm', item.dim && 'opacity-40')}
                    style={{ backgroundColor: item.color }}
                    aria-hidden
                  />
                )}
                {item.label}
              </li>
            ))}
          </ul>
        )}

        <div className="h-64 w-full">
          {loading ? <Skeleton className="h-full w-full" /> : children}
        </div>
      </CardContent>
    </Card>
  );
}
