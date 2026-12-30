import { BarChart3, Target } from 'lucide-react';
import { PlaceholderPage } from '@/components/layout/placeholder-page';

export function BudgetsPage() {
  return (
    <PlaceholderPage
      title="Orçamentos"
      description="Planejar por categoria e comparar com o realizado."
      icon={Target}
      phase="F6"
      planned={[
        'Orçamento mensal e plano anual por categoria',
        'Consumo por competência e alertas configuráveis',
        'Rollover opcional de sobra',
        'Comparação planejado × realizado',
        'Sugestão a partir da média dos últimos meses',
      ]}
    />
  );
}

export function ReportsPage() {
  return (
    <PlaceholderPage
      title="Relatórios"
      description="A mesma consulta para tela, relatório e exportação."
      icon={BarChart3}
      phase="F6"
      planned={[
        'Fluxo de caixa por mês e por categoria',
        'Regime explícito: competência × caixa',
        'Evolução patrimonial e composição de gastos',
        'Comparação entre períodos',
        'Exportação em CSV e Excel fiel ao filtro',
      ]}
    />
  );
}
