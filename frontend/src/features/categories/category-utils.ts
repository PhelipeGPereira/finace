import type { CategoryDto, CategoryKind } from '@finace/shared';

export interface FlatCategory {
  category: CategoryDto;
  depth: number;
  parentName: string | null;
}

/**
 * Achata a árvore de dois níveis preservando a ordem e a profundidade.
 *
 * A API devolve grupos com `children`; o formulário e os filtros precisam de
 * uma lista linear. O `depth` vira recuo visual — não um terceiro nível.
 */
export function flattenCategories(roots: readonly CategoryDto[]): FlatCategory[] {
  const result: FlatCategory[] = [];

  for (const root of roots) {
    result.push({ category: root, depth: 0, parentName: null });
    for (const child of root.children ?? []) {
      result.push({ category: child, depth: 1, parentName: root.name });
    }
  }

  return result;
}

export function categoriesForKind(
  roots: readonly CategoryDto[],
  kind: CategoryKind,
): FlatCategory[] {
  return flattenCategories(roots).filter((item) => item.category.kind === kind);
}

export function findCategoryKind(
  roots: readonly CategoryDto[],
  id: string | null | undefined,
): CategoryKind | null {
  if (!id) return null;
  const found = flattenCategories(roots).find((item) => item.category.id === id);
  return found?.category.kind ?? null;
}
