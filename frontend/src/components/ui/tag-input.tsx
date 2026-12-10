import { X } from 'lucide-react';
import { useId, useState } from 'react';
import { cn } from '@/lib/cn';

export interface TagInputProps {
  id?: string;
  value: string[];
  onChange: (tags: string[]) => void;
  /** Nomes já conhecidos no espaço, usados como sugestão. */
  suggestions?: readonly string[];
  placeholder?: string;
  invalid?: boolean;
  'aria-describedby'?: string;
}

/**
 * Tags por nome. Enter ou vírgula vira chip; Backspace no campo vazio remove o
 * último. O servidor resolve os nomes em ids (`POST /tags/resolve`).
 */
export function TagInput({
  value,
  onChange,
  suggestions = [],
  placeholder = 'Adicionar tag e pressionar Enter',
  invalid = false,
  ...props
}: TagInputProps) {
  const listId = useId();
  const [text, setText] = useState('');

  function commit(raw: string): void {
    const parts = raw
      .split(',')
      .map((part) => part.trim())
      .filter(Boolean);
    if (parts.length === 0) return;

    const next = [...value];
    for (const part of parts) {
      if (!next.some((tag) => tag.toLowerCase() === part.toLowerCase())) next.push(part);
    }
    onChange(next.slice(0, 20));
    setText('');
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLInputElement>): void {
    if (event.key === 'Enter' || event.key === ',') {
      event.preventDefault();
      commit(text);
      return;
    }
    if (event.key === 'Backspace' && text === '' && value.length > 0) {
      onChange(value.slice(0, -1));
    }
  }

  const available = suggestions.filter(
    (suggestion) => !value.some((tag) => tag.toLowerCase() === suggestion.toLowerCase()),
  );

  return (
    <div
      className={cn(
        'flex min-h-9 w-full flex-wrap items-center gap-1.5 rounded-md border bg-surface px-2 py-1.5 transition-colors',
        'focus-within:border-accent',
        invalid && 'border-danger focus-within:border-danger',
      )}
    >
      {value.map((tag) => (
        <span
          key={tag}
          className="inline-flex items-center gap-1 rounded-full bg-surface-2 py-0.5 pl-2 pr-1 text-xs text-fg"
        >
          {tag}
          <button
            type="button"
            onClick={() => onChange(value.filter((item) => item !== tag))}
            aria-label={`Remover ${tag}`}
            className="rounded-full p-0.5 text-fg-muted transition-colors hover:bg-surface hover:text-fg"
          >
            <X className="size-3" aria-hidden />
          </button>
        </span>
      ))}

      <input
        {...props}
        list={available.length > 0 ? listId : undefined}
        value={text}
        placeholder={value.length === 0 ? placeholder : ''}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={handleKeyDown}
        onBlur={() => commit(text)}
        className="min-w-24 flex-1 bg-transparent text-sm text-fg outline-none placeholder:text-fg-muted/60"
      />

      {available.length > 0 && (
        <datalist id={listId}>
          {available.map((suggestion) => (
            <option key={suggestion} value={suggestion} />
          ))}
        </datalist>
      )}
    </div>
  );
}
