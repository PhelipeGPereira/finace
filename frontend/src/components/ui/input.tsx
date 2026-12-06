import { forwardRef, type InputHTMLAttributes } from 'react';
import { cn } from '@/lib/cn';

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  invalid?: boolean;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { className, invalid = false, ...props },
  ref,
) {
  return (
    <input
      ref={ref}
      aria-invalid={invalid || undefined}
      className={cn(
        'flex h-9 w-full rounded-md border bg-surface px-3 text-sm text-fg shadow-none outline-none transition-colors',
        'placeholder:text-fg-muted/60',
        'hover:border-fg-muted/40',
        'focus-visible:border-accent',
        'disabled:cursor-not-allowed disabled:opacity-50',
        invalid && 'border-danger focus-visible:border-danger',
        className,
      )}
      {...props}
    />
  );
});
