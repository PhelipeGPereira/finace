import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { CATEGORY_KINDS, type CategoryDto, type CategoryKind } from '@finace/shared';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { cn } from '@/lib/cn';
import { ApiError } from '@/lib/api';
import { useCreateCategory, useUpdateCategory } from '@/features/finance/hooks';

const KIND_LABELS: Record<CategoryKind, string> = {
  EXPENSE: 'Despesa',
  INCOME: 'Receita',
};

const COLORS = [
  '#6366f1',
  '#0ea5e9',
  '#10b981',
  '#f59e0b',
  '#f43f5e',
  '#8b5cf6',
  '#14b8a6',
  '#64748b',
] as const;

export interface CategoryDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Categoria em edição. */
  category?: CategoryDto | null;
  /** Grupo pai ao criar uma subcategoria. */
  parent?: CategoryDto | null;
  defaultKind?: CategoryKind;
}

export function CategoryDialog({
  open,
  onOpenChange,
  category = null,
  parent = null,
  defaultKind = 'EXPENSE',
}: CategoryDialogProps) {
  const editing = Boolean(category);
  const create = useCreateCategory();
  const update = useUpdateCategory();

  const [name, setName] = useState('');
  const [kind, setKind] = useState<CategoryKind>(defaultKind);
  const [color, setColor] = useState<string>('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setName(category?.name ?? '');
    setKind(category?.kind ?? parent?.kind ?? defaultKind);
    setColor(category?.color ?? parent?.color ?? '');
    setError(null);
  }, [open, category, parent, defaultKind]);

  const lockKind = editing || Boolean(parent);

  async function handleSubmit(): Promise<void> {
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Informe o nome da categoria.');
      return;
    }

    try {
      if (category) {
        await update.mutateAsync({
          id: category.id,
          input: { name: trimmed, color: color || undefined },
        });
        toast.success('Categoria atualizada.');
      } else {
        await create.mutateAsync({
          name: trimmed,
          kind,
          parentId: parent?.id ?? null,
          color: color || undefined,
        });
        toast.success(parent ? 'Subcategoria criada.' : 'Categoria criada.');
      }
      onOpenChange(false);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.problem.detail ?? err.problem.title ?? 'Não foi possível salvar.');
      } else {
        setError('Não foi possível salvar agora. Tente de novo.');
      }
    }
  }

  const title = category
    ? 'Editar categoria'
    : parent
      ? `Nova subcategoria em ${parent.name}`
      : 'Nova categoria';

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            Categorias têm dois níveis: um grupo e suas subcategorias. Nomes iguais só fazem sentido
            dentro de grupos diferentes.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="category-name">Nome</Label>
            <Input
              id="category-name"
              autoFocus
              value={name}
              invalid={Boolean(error)}
              placeholder={kind === 'INCOME' ? 'Salário, Freelance…' : 'Mercado, Transporte…'}
              onChange={(event) => {
                setName(event.target.value);
                setError(null);
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  void handleSubmit();
                }
              }}
            />
          </div>

          {!lockKind && (
            <div className="space-y-1.5">
              <Label htmlFor="category-kind">Tipo</Label>
              <Select
                id="category-kind"
                value={kind}
                onChange={(event) => setKind(event.target.value as CategoryKind)}
              >
                {CATEGORY_KINDS.map((value) => (
                  <option key={value} value={value}>
                    {KIND_LABELS[value]}
                  </option>
                ))}
              </Select>
            </div>
          )}

          <div className="space-y-1.5">
            <Label>Cor</Label>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                aria-label="Sem cor"
                aria-pressed={color === ''}
                onClick={() => setColor('')}
                className={cn(
                  'size-7 rounded-full border-2 bg-surface-2',
                  color === '' ? 'border-fg' : 'border-transparent',
                )}
              />
              {COLORS.map((value) => (
                <button
                  key={value}
                  type="button"
                  aria-label={`Cor ${value}`}
                  aria-pressed={color === value}
                  onClick={() => setColor(value)}
                  style={{ backgroundColor: value }}
                  className={cn(
                    'size-7 rounded-full border-2 transition-transform hover:scale-105',
                    color === value ? 'border-fg' : 'border-transparent',
                  )}
                />
              ))}
            </div>
          </div>

          {error && <p className="text-xs text-danger">{error}</p>}
        </div>

        <DialogFooter>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button
            loading={create.isPending || update.isPending}
            onClick={() => void handleSubmit()}
          >
            {editing ? 'Salvar alterações' : 'Criar'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
