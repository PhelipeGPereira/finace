import { formatCentsPlain, parseMoneyToCents } from '@finace/shared';
import { useEffect, useRef, useState } from 'react';
import { cn } from '@/lib/cn';
import { Input } from './input';

export interface MoneyInputProps {
  id?: string;
  name?: string;
  /** Valor em centavos. */
  value: number;
  onChange: (cents: number) => void;
  onBlur?: () => void;
  invalid?: boolean;
  disabled?: boolean;
  autoFocus?: boolean;
  placeholder?: string;
  /** Saldo inicial de cartão pode ser negativo (dívida). */
  allowNegative?: boolean;
  className?: string;
  'aria-describedby'?: string;
}

/**
 * Entrada de dinheiro em pt-BR.
 *
 * Enquanto o campo está focado, o texto é do usuário; ao sair, normaliza para
 * `1.234,56`. A conversão passa por `parseMoneyToCents` do pacote compartilhado,
 * então nada de `parseFloat` espalhado pela UI.
 */
export function MoneyInput({
  value,
  onChange,
  onBlur,
  allowNegative = false,
  placeholder = '0,00',
  className,
  ...props
}: MoneyInputProps) {
  const [focused, setFocused] = useState(false);
  const [text, setText] = useState(() => (value ? formatCentsPlain(value) : ''));
  const lastValue = useRef(value);

  useEffect(() => {
    if (focused) return;
    if (value !== lastValue.current) {
      setText(value ? formatCentsPlain(value) : '');
      lastValue.current = value;
    }
  }, [value, focused]);

  function handleFocus(): void {
    setFocused(true);
    setText(value ? formatCentsPlain(value) : '');
  }

  function handleBlur(): void {
    setFocused(false);
    setText(value ? formatCentsPlain(value) : '');
    onBlur?.();
  }

  function handleChange(raw: string): void {
    setText(raw);

    if (raw.trim() === '') {
      lastValue.current = 0;
      onChange(0);
      return;
    }

    try {
      const cents = parseMoneyToCents(raw);
      if (!allowNegative && cents < 0) return;
      lastValue.current = cents;
      onChange(cents);
    } catch {
      // Texto intermediário ("1,", "-"): mantém o que foi digitado.
    }
  }

  return (
    <div className="relative">
      <span
        className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-fg-muted"
        aria-hidden
      >
        R$
      </span>
      <Input
        {...props}
        inputMode="decimal"
        autoComplete="off"
        value={text}
        placeholder={placeholder}
        onFocus={handleFocus}
        onBlur={handleBlur}
        onChange={(event) => handleChange(event.target.value)}
        className={cn('pl-9 text-right tabular', className)}
      />
    </div>
  );
}
