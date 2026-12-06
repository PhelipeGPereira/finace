import { Prisma } from '@prisma/client';

interface CategorySeed {
  name: string;
  kind: 'INCOME' | 'EXPENSE';
  color: string;
  icon: string;
  children: string[];
}

/**
 * Árvore inicial de categorias em pt-BR.
 * O usuário edita depois; isto só evita começar com o app vazio e sem sentido.
 */
export const DEFAULT_CATEGORY_TREE: CategorySeed[] = [
  {
    name: 'Moradia',
    kind: 'EXPENSE',
    color: '#6366f1',
    icon: 'house',
    children: ['Aluguel', 'Condomínio', 'Energia', 'Água', 'Internet', 'Gás'],
  },
  {
    name: 'Alimentação',
    kind: 'EXPENSE',
    color: '#f59e0b',
    icon: 'utensils',
    children: ['Mercado', 'Restaurantes', 'Delivery', 'Cafés'],
  },
  {
    name: 'Transporte',
    kind: 'EXPENSE',
    color: '#0ea5e9',
    icon: 'car',
    children: ['Combustível', 'Transporte público', 'Aplicativos', 'Estacionamento', 'Manutenção'],
  },
  {
    name: 'Saúde',
    kind: 'EXPENSE',
    color: '#10b981',
    icon: 'heart-pulse',
    children: ['Plano de saúde', 'Farmácia', 'Consultas', 'Academia'],
  },
  {
    name: 'Educação',
    kind: 'EXPENSE',
    color: '#8b5cf6',
    icon: 'graduation-cap',
    children: ['Cursos', 'Livros', 'Material'],
  },
  {
    name: 'Lazer',
    kind: 'EXPENSE',
    color: '#ec4899',
    icon: 'ticket',
    children: ['Streaming', 'Viagens', 'Hobbies', 'Bares'],
  },
  {
    name: 'Compras',
    kind: 'EXPENSE',
    color: '#f43f5e',
    icon: 'shopping-bag',
    children: ['Vestuário', 'Eletrônicos', 'Casa'],
  },
  {
    name: 'Assinaturas',
    kind: 'EXPENSE',
    color: '#14b8a6',
    icon: 'repeat',
    children: ['Software', 'Serviços'],
  },
  {
    name: 'Impostos e taxas',
    kind: 'EXPENSE',
    color: '#64748b',
    icon: 'landmark',
    children: ['Impostos', 'Tarifas bancárias', 'Anuidade'],
  },
  {
    name: 'Outros',
    kind: 'EXPENSE',
    color: '#71717a',
    icon: 'circle-ellipsis',
    children: [],
  },
  {
    name: 'Salário',
    kind: 'INCOME',
    color: '#22c55e',
    icon: 'wallet',
    children: ['Salário', '13º salário', 'Férias'],
  },
  {
    name: 'Freelance',
    kind: 'INCOME',
    color: '#84cc16',
    icon: 'laptop',
    children: ['Projetos', 'Consultoria'],
  },
  {
    name: 'Investimentos',
    kind: 'INCOME',
    color: '#06b6d4',
    icon: 'trending-up',
    children: ['Dividendos', 'Juros', 'Rendimentos'],
  },
  {
    name: 'Reembolsos',
    kind: 'INCOME',
    color: '#3b82f6',
    icon: 'rotate-ccw',
    children: [],
  },
  {
    name: 'Outros',
    kind: 'INCOME',
    color: '#71717a',
    icon: 'circle-ellipsis',
    children: [],
  },
];

export async function seedDefaultCategories(
  tx: Prisma.TransactionClient,
  workspaceId: string,
): Promise<void> {
  let sortOrder = 0;

  for (const parent of DEFAULT_CATEGORY_TREE) {
    const created = await tx.category.create({
      data: {
        workspaceId,
        name: parent.name,
        kind: parent.kind,
        color: parent.color,
        icon: parent.icon,
        sortOrder: sortOrder++,
      },
    });

    for (const childName of parent.children) {
      await tx.category.create({
        data: {
          workspaceId,
          parentId: created.id,
          name: childName,
          kind: parent.kind,
          color: parent.color,
          sortOrder: sortOrder++,
        },
      });
    }
  }
}
