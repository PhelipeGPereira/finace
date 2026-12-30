import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  addMonths,
  customPeriod,
  isWithin,
  lastTwelveMonthsPeriod,
  monthPeriod,
  parseCivil,
  periodLabel,
  quarterOf,
  quarterPeriod,
  shiftPeriod,
  todayCivil,
  toISO,
  yearPeriod,
  type PeriodKind,
} from '@finace/shared';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/cn';
import { useGlobalPeriod } from '@/features/period/use-global-period';

const MODES: Array<{ kind: PeriodKind; label: string }> = [
  { kind: 'month', label: 'Mês' },
  { kind: 'quarter', label: 'Trimestre' },
  { kind: 'year', label: 'Ano' },
  { kind: 'custom', label: 'Personalizado' },
];

function safeCivil(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  try {
    return parseCivil(value);
  } catch {
    return null;
  }
}

export function PeriodSelector({ className }: { className?: string }) {
  const { period, setPeriod } = useGlobalPeriod();
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<PeriodKind>(period.kind);
  const rootRef = useRef<HTMLDivElement>(null);

  const [customFrom, setCustomFrom] = useState(toISO(period.from));
  const [customTo, setCustomTo] = useState(toISO(period.to));
  const startISO = toISO(period.from);
  const endISO = toISO(period.to);

  useEffect(() => {
    setMode(period.kind);
    setCustomFrom(startISO);
    setCustomTo(endISO);
  }, [period.kind, startISO, endISO]);

  useEffect(() => {
    if (!open) return;

    function onPointerDown(event: MouseEvent | TouchEvent): void {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false);
    }
    function onKeyDown(event: KeyboardEvent): void {
      if (event.key === 'Escape') setOpen(false);
    }

    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('touchstart', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('touchstart', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const today = todayCivil();
  const anchor = isWithin(today, period.from, period.to) ? today : period.from;

  function chooseMode(kind: PeriodKind): void {
    setMode(kind);
    if (kind === period.kind) return;
    if (kind === 'month') setPeriod(monthPeriod(anchor).param);
    else if (kind === 'quarter')
      setPeriod(quarterPeriod(anchor.getUTCFullYear(), quarterOf(anchor)).param);
    else if (kind === 'year') setPeriod(yearPeriod(anchor.getUTCFullYear()).param);
    // Personalizado: mantém o intervalo atual até o usuário aplicar.
  }

  function step(delta: number): void {
    setPeriod(shiftPeriod(period, delta).param);
  }

  function applyCustom(): void {
    const from = safeCivil(customFrom);
    const to = safeCivil(customTo);
    if (!from || !to) return;
    setPeriod(customPeriod(from, to).param);
    setOpen(false);
  }

  const customValid = safeCivil(customFrom) !== null && safeCivil(customTo) !== null;

  return (
    <div ref={rootRef} className={cn('relative', className)}>
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`Período: ${periodLabel(period)}. Alterar período`}
        className="flex h-9 max-w-[10.5rem] items-center gap-1.5 rounded-md border bg-surface px-2.5 text-[13px] text-fg-muted transition-colors hover:bg-surface-2 hover:text-fg sm:max-w-none"
      >
        <CalendarDays className="size-3.5 shrink-0" aria-hidden />
        <span className="truncate first-letter:uppercase">{periodLabel(period)}</span>
        <ChevronDown className="size-3.5 shrink-0" aria-hidden />
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Selecionar período"
          className="fixed inset-x-4 top-16 z-50 rounded-lg border bg-surface p-3 shadow-xl animate-content-in sm:absolute sm:inset-x-auto sm:right-0 sm:top-11 sm:w-[21rem]"
        >
          <div className="grid grid-cols-4 gap-1 rounded-md bg-surface-2 p-0.5">
            {MODES.map((option) => (
              <button
                key={option.kind}
                type="button"
                aria-pressed={mode === option.kind}
                onClick={() => chooseMode(option.kind)}
                className={cn(
                  'rounded px-1.5 py-1.5 text-xs font-medium transition-colors',
                  mode === option.kind
                    ? 'bg-surface text-fg shadow-sm'
                    : 'text-fg-muted hover:text-fg',
                )}
              >
                {option.label}
              </button>
            ))}
          </div>

          {mode === 'custom' ? (
            <div className="mt-3 grid grid-cols-2 gap-2">
              <label className="space-y-1 text-xs text-fg-muted">
                <span>De</span>
                <input
                  type="date"
                  value={customFrom}
                  onChange={(event) => setCustomFrom(event.target.value)}
                  className="h-9 w-full rounded-md border bg-surface px-2 text-[13px] text-fg"
                />
              </label>
              <label className="space-y-1 text-xs text-fg-muted">
                <span>Até</span>
                <input
                  type="date"
                  value={customTo}
                  onChange={(event) => setCustomTo(event.target.value)}
                  className="h-9 w-full rounded-md border bg-surface px-2 text-[13px] text-fg"
                />
              </label>
              <div className="col-span-2 flex justify-end">
                <Button size="sm" onClick={applyCustom} disabled={!customValid}>
                  Aplicar intervalo
                </Button>
              </div>
            </div>
          ) : (
            <div className="mt-3 flex items-center justify-between gap-2">
              <Button
                variant="secondary"
                size="icon"
                aria-label="Período anterior"
                onClick={() => step(-1)}
              >
                <ChevronLeft aria-hidden />
              </Button>
              <p className="min-w-0 flex-1 truncate text-center text-[13px] font-medium first-letter:uppercase text-fg">
                {periodLabel(period)}
              </p>
              <Button
                variant="secondary"
                size="icon"
                aria-label="Próximo período"
                onClick={() => step(1)}
              >
                <ChevronRight aria-hidden />
              </Button>
            </div>
          )}

          <div className="mt-3 border-t pt-3">
            <p className="mb-1.5 text-xs font-medium uppercase tracking-wide text-fg-muted">
              Atalhos
            </p>
            <div className="flex flex-wrap gap-1.5">
              <Shortcut
                label="Mês atual"
                onClick={() => {
                  setPeriod(monthPeriod(today).param);
                  setOpen(false);
                }}
              />
              <Shortcut
                label="Mês anterior"
                onClick={() => {
                  setPeriod(monthPeriod(addMonths(today, -1)).param);
                  setOpen(false);
                }}
              />
              <Shortcut
                label="Últimos 12 meses"
                onClick={() => {
                  setPeriod(lastTwelveMonthsPeriod(today).param);
                  setOpen(false);
                }}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Shortcut({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="rounded-md border bg-surface px-2.5 py-1.5 text-xs text-fg-muted transition-colors hover:bg-surface-2 hover:text-fg"
    >
      {label}
    </button>
  );
}
