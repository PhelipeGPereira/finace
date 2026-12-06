import {
  ArrowLeftRight,
  BarChart3,
  CreditCard,
  PiggyBank,
  Table2,
  Target,
  Wallet,
} from 'lucide-react';
import { PlaceholderPage } from '@/components/layout/placeholder-page';

export function TransactionsPage() {
  return (
    <PlaceholderPage
      title="Lançamentos"
      description="Receitas, despesas e transferências com status, categoria e conta."
      icon={ArrowLeftRight}
      phase="F1"
      planned={[
        'Lista paginada com filtros por período, conta, categoria e status',
        'Criação e edição em drawer, com validação compartilhada',
        'Categorias em árvore de dois níveis, com arquivamento',
        'Transferências entre contas sem contar como despesa',
        'Estado derivado: pago, pendente e atrasado',
        'Ações em lote e desfazer com segurança',
      ]}
    />
  );
}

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

export function AccountsPage() {
  return (
    <PlaceholderPage
      title="Contas"
      description="Saldos confiáveis por conta, cartão e instituição."
      icon={Wallet}
      phase="F1"
      planned={[
        'Contas correntes, poupança, dinheiro e investimentos',
        'Saldo inicial e saldo derivado dos lançamentos',
        'Cartão de crédito como passivo, nunca como despesa',
        'Arquivar conta sem perder histórico',
        'Ajuste de saldo auditável',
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
