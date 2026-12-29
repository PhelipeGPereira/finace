import type { ReactNode } from 'react';

export interface TooltipRow {
  label: string;
  value: string;
  color?: string;
  muted?: boolean;
}

/** Tooltip único dos gráficos do painel: rótulo curto + linhas com valor formatado. */
export function TooltipCard({
  label,
  rows,
  footer,
}: {
  label: string;
  rows: readonly TooltipRow[];
  footer?: ReactNode;
}) {
  return (
    <div className="min-w-[9.5rem] rounded-md border bg-surface px-3 py-2 text-xs shadow-lg">
      <p className="mb-1.5 font-medium text-fg">{label}</p>
      <ul className="space-y-1">
        {rows.map((row) => (
          <li key={row.label} className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-fg-muted">
              {row.color && (
                <span
                  className="size-2 shrink-0 rounded-sm"
                  style={{ backgroundColor: row.color }}
                  aria-hidden
                />
              )}
              {row.label}
            </span>
            <span className={row.muted ? 'tabular text-fg-muted' : 'tabular font-medium text-fg'}>
              {row.value}
            </span>
          </li>
        ))}
      </ul>
      {footer && <p className="mt-1.5 border-t pt-1.5 text-[11px] text-fg-muted">{footer}</p>}
    </div>
  );
}

/** Estado vazio curto dentro da área fixa de um gráfico. */
export function ChartEmpty({ children }: { children: ReactNode }) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-1.5 px-6 text-center">
      <p className="max-w-xs text-[13px] leading-5 text-fg-muted">{children}</p>
    </div>
  );
}
