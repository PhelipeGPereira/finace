import type { LucideIcon } from 'lucide-react';
import {
  ArrowLeftRight,
  BarChart3,
  CreditCard,
  LayoutDashboard,
  PiggyBank,
  Repeat,
  Settings,
  Table2,
  Target,
  Wallet,
} from 'lucide-react';

/** Fonte única da navegação: sidebar, títulos da topbar e mapa de rotas. */
export const NAV_GROUPS = [
  {
    label: 'Visão geral',
    items: [
      { to: '/', label: 'Painel', icon: LayoutDashboard },
      { to: '/lancamentos', label: 'Lançamentos', icon: ArrowLeftRight },
      { to: '/recorrencias', label: 'Recorrências', icon: Repeat },
      { to: '/planilha', label: 'Planilha', icon: Table2 },
    ],
  },
  {
    label: 'Contas',
    items: [
      { to: '/contas', label: 'Contas', icon: Wallet },
      { to: '/cartoes', label: 'Cartões', icon: CreditCard },
    ],
  },
  {
    label: 'Planejamento',
    items: [
      { to: '/orcamentos', label: 'Orçamentos', icon: Target },
      { to: '/metas', label: 'Metas', icon: PiggyBank },
    ],
  },
  {
    label: 'Análise',
    items: [{ to: '/relatorios', label: 'Relatórios', icon: BarChart3 }],
  },
] as const;

export const SETTINGS_ITEM = { to: '/config', label: 'Configurações', icon: Settings } as const;

const TITLES: Record<string, string> = Object.fromEntries([
  ...NAV_GROUPS.flatMap((group) => group.items.map((item) => [item.to, item.label])),
  [SETTINGS_ITEM.to, SETTINGS_ITEM.label],
]);

export function titleForPath(pathname: string): string {
  if (TITLES[pathname]) return TITLES[pathname];
  const match = Object.keys(TITLES)
    .filter((path) => path !== '/')
    .find((path) => pathname.startsWith(`${path}/`));
  return match ? TITLES[match] : 'Finace';
}

export type NavIcon = LucideIcon;
