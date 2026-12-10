import { useQuery } from '@tanstack/react-query';
import { Archive, ArchiveRestore, Pencil, Plus, RefreshCw, Tag, TriangleAlert } from 'lucide-react';
import { useState, type CSSProperties } from 'react';
import { toast } from 'sonner';
import type { CategoryDto, CategoryKind } from '@finace/shared';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { useUpdateCategory } from '@/features/finance/hooks';
import { categoriesQueryOptions } from '@/features/finance/queries';
import { cn } from '@/lib/cn';
import { CategoryDialog } from './category-dialog';

const KIND_LABEL: Record<CategoryKind, string> = {
  EXPENSE: 'Despesas',
  INCOME: 'Receitas',
};

const KIND_HINT: Record<CategoryKind, string> = {
  EXPENSE: 'Para onde o dinheiro vai.',
  INCOME: 'De onde o dinheiro vem.',
};

interface DialogState {
  category?: CategoryDto | null;
  parent?: CategoryDto | null;
  kind: CategoryKind;
}

function colorDot(color: string | null): CSSProperties | undefined {
  return color ? { backgroundColor: color } : undefined;
}

function CategoryRow({
  category,
  depth,
  onEdit,
  onAddChild,
}: {
  category: CategoryDto;
  depth: number;
  onEdit: (category: CategoryDto) => void;
  onAddChild: (parent: CategoryDto) => void;
}) {
  const update = useUpdateCategory();

  async function toggleArchived(): Promise<void> {
    const next = !category.archived;
    try {
      await update.mutateAsync({ id: category.id, input: { archived: next } });
      toast(next ? 'Categoria arquivada.' : 'Categoria restaurada.', {
        description: category.name,
      });
    } catch {
      toast.error('Não foi possível alterar o arquivamento agora.');
    }
  }

  return (
    <div
      className={cn(
        'flex items-center gap-2 border-b px-3 py-2 last:border-b-0',
        depth > 0 && 'bg-surface-2/30 pl-8',
        category.archived && 'opacity-55',
      )}
    >
      <span
        className="size-2.5 shrink-0 rounded-full bg-fg-muted/40"
        style={colorDot(category.color)}
        aria-hidden
      />
      <span className="min-w-0 flex-1 truncate text-[13px] text-fg">{category.name}</span>
      {category.archived && (
        <Badge variant="outline" className="shrink-0">
          Arquivada
        </Badge>
      )}

      <div className="flex shrink-0 items-center">
        {depth === 0 && (
          <Button
            variant="ghost"
            size="icon"
            className="size-7"
            aria-label={`Adicionar subcategoria em ${category.name}`}
            onClick={() => onAddChild(category)}
          >
            <Plus aria-hidden />
          </Button>
        )}
        <Button
          variant="ghost"
          size="icon"
          className="size-7"
          aria-label={`Editar ${category.name}`}
          onClick={() => onEdit(category)}
        >
          <Pencil aria-hidden />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className="size-7"
          aria-label={
            category.archived ? `Restaurar ${category.name}` : `Arquivar ${category.name}`
          }
          loading={update.isPending}
          onClick={() => void toggleArchived()}
        >
          {category.archived ? <ArchiveRestore aria-hidden /> : <Archive aria-hidden />}
        </Button>
      </div>
    </div>
  );
}

export function CategoriesSection() {
  const categories = useQuery(categoriesQueryOptions({ includeArchived: true }));
  const [dialog, setDialog] = useState<DialogState | null>(null);

  const items = categories.data?.items ?? [];

  function openCreate(kind: CategoryKind): void {
    setDialog({ category: null, parent: null, kind });
  }

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-fg">Categorias</h2>
          <p className="text-[13px] text-fg-muted">
            Dois níveis no máximo: um grupo e suas subcategorias. Arquivar preserva o histórico.
          </p>
        </div>
      </div>

      {categories.isPending ? (
        <div className="grid gap-4 md:grid-cols-2">
          <Skeleton className="h-48" />
          <Skeleton className="h-48" />
        </div>
      ) : categories.isError ? (
        <div className="rounded-lg border border-dashed">
          <EmptyState
            icon={TriangleAlert}
            title="Não foi possível carregar as categorias"
            description="Verifique a conexão com a API e tente novamente."
            action={
              <Button variant="secondary" size="sm" onClick={() => void categories.refetch()}>
                <RefreshCw aria-hidden />
                Tentar novamente
              </Button>
            }
          />
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {(['EXPENSE', 'INCOME'] as CategoryKind[]).map((kind) => {
            const roots = items.filter((category) => category.kind === kind);
            return (
              <div key={kind} className="rounded-lg border bg-surface">
                <div className="flex items-center justify-between gap-2 border-b px-3 py-2.5">
                  <div className="flex items-center gap-2">
                    <Tag className="size-4 text-fg-muted" aria-hidden />
                    <div>
                      <p className="text-[13px] font-medium text-fg">{KIND_LABEL[kind]}</p>
                      <p className="text-xs text-fg-muted">{KIND_HINT[kind]}</p>
                    </div>
                  </div>
                  <Button variant="secondary" size="sm" onClick={() => openCreate(kind)}>
                    <Plus aria-hidden />
                    Nova
                  </Button>
                </div>

                {roots.length === 0 ? (
                  <p className="px-3 py-6 text-center text-[13px] text-fg-muted">
                    Nenhuma categoria de {KIND_LABEL[kind].toLowerCase()}.
                  </p>
                ) : (
                  <div>
                    {roots.map((root) => (
                      <div key={root.id}>
                        <CategoryRow
                          category={root}
                          depth={0}
                          onEdit={(category) => setDialog({ category, kind })}
                          onAddChild={(parent) =>
                            setDialog({ category: null, parent, kind: parent.kind })
                          }
                        />
                        {(root.children ?? []).map((child) => (
                          <CategoryRow
                            key={child.id}
                            category={child}
                            depth={1}
                            onEdit={(category) => setDialog({ category, kind })}
                            onAddChild={() => undefined}
                          />
                        ))}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <CategoryDialog
        open={Boolean(dialog)}
        onOpenChange={(open) => {
          if (!open) setDialog(null);
        }}
        category={dialog?.category}
        parent={dialog?.parent}
        defaultKind={dialog?.kind ?? 'EXPENSE'}
      />
    </section>
  );
}
