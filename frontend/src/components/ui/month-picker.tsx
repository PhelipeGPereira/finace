import { ChevronLeft, ChevronRight } from 'lucide-react';
import {
  addMonths,
  formatMonthYear,
  startOfMonth,
  todayCivil,
  type CivilDate,
} from '@finace/shared';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/cn';

export interface MonthPickerProps {
  /** `null` significa "todo o período". */
  value: CivilDate | null;
  onChange: (value: CivilDate | null) => void;
  className?: string;
  /** Exibe o botão "Tudo" (todo o histórico). */
  showAllToggle?: boolean;
}

/** Navegação de competência mensal com opção de ver todo o histórico. */
export function MonthPicker({
  value,
  onChange,
  className,
  showAllToggle = true,
}: MonthPickerProps) {
  const label = value ? formatMonthYear(value) : 'Todo o período';

  return (
    <div className={cn('flex items-center gap-1.5', className)}>
      <div className="flex">
        <Button
          variant="secondary"
          size="icon"
          className="rounded-r-none border-r-0"
          aria-label="Mês anterior"
          disabled={!value}
          onClick={() => value && onChange(addMonths(startOfMonth(value), -1))}
        >
          <ChevronLeft aria-hidden />
        </Button>
        <div className="flex h-9 min-w-[8.5rem] items-center justify-center border-y bg-surface px-2 text-[13px] text-fg">
          <span className="inline-block first-letter:uppercase">{label}</span>
        </div>
        <Button
          variant="secondary"
          size="icon"
          className="rounded-l-none border-l-0"
          aria-label="Próximo mês"
          disabled={!value}
          onClick={() => value && onChange(addMonths(startOfMonth(value), 1))}
        >
          <ChevronRight aria-hidden />
        </Button>
      </div>
      {showAllToggle && (
        <Button
          variant="ghost"
          size="sm"
          onClick={() => onChange(value ? null : startOfMonth(todayCivil()))}
        >
          {value ? 'Tudo' : 'Mês atual'}
        </Button>
      )}
    </div>
  );
}
