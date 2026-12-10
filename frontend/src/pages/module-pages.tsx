import { BarChart3, CreditCard, PiggyBank, Table2, Target } from 'lucide-react';
import { PlaceholderPage } from '@/components/layout/placeholder-page';

export function SpreadsheetPage() {
  return (
    <PlaceholderPage
      title="Planilha"
      description="Edição em linha, no ritmo de uma planilha — mas com regras de verdade."
      icon={Table2}
      phase="F5"
      planned={[
        'Grade com edição inline, teclado e seleção em intervalo',
        'Cálculo de saldo por linha e por mês',
        'Colar do Excel com prévia e validação',
        'Ordenação, filtros e colunas configuráveis',
        'Undo/redo e salvamento com concorrência otimista',
        'Exportação fiel ao que está na tela',
      ]}
    />
  );
}

export function CardsPage() {
  return (
    <PlaceholderPage
      title="Cartões"
      description="Faturas que fecham e vencem na data certa, inclusive em fevereiro."
      icon={CreditCard}
      phase="F2"
      planned={[
        'Ciclo de fatura com dia de fechamento e vencimento',
        'Compra no dia do fechamento entra na fatura correta',
        'Pagamento de fatura como transferência, não despesa',
        'Limite disponível e projeção da próxima fatura',
        'Parcelas futuras visíveis por mês',
      ]}
    />
  );
}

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

export function GoalsPage() {
  return (
    <PlaceholderPage
      title="Metas"
      description="Reserva de emergência, viagem, entrada do apartamento."
      icon={PiggyBank}
      phase="F6"
      planned={[
        'Meta com valor-alvo e data opcional',
        'Aportes vinculados a uma conta',
        'Projeção de conclusão pelo ritmo atual',
        'Reserva de emergência em meses de despesa',
        'Progresso sem esconder o que já foi resgatado',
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
