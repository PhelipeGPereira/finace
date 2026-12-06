# 03 — Identidade visual e design system

> Referências: **Linear** (densidade, foco, precisão), **Notion** (calma, hierarquia), **Stripe Dashboard** (tabelas, dados, confiança).
> Regra-mãe: **o dado é o herói**. Nada de decoração competindo com o número.

---

## 1. Posicionamento visual

**Três adjetivos:** preciso, calmo, confiável.
**Anti-referências:** gradientes coloridos, glassmorphism decorativo, cards com sombra pesada, ilustrações 3D, emojis como ícones, excesso de acento.

**Decisão de cor mais importante:** o **acento da marca é indigo/violeta** — nunca verde. Verde e vermelho ficam **reservados exclusivamente para dinheiro** (receita/despesa). Assim o olho nunca confunde "elemento clicável" com "entrou dinheiro".

---

## 2. Tokens

### 2.1 Cor (OKLCH para previsibilidade em dark/light)

| Token | Light | Dark | Uso |
|---|---|---|---|
| `bg` | `oklch(99% 0 0)` | `oklch(14% 0.005 270)` | fundo da aplicação |
| `surface` | `oklch(100% 0 0)` | `oklch(18% 0.006 270)` | cards, painéis |
| `surface-2` | `oklch(97% 0.002 270)` | `oklch(22% 0.006 270)` | linhas alternadas, hover |
| `border` | `oklch(91% 0.003 270)` | `oklch(27% 0.008 270)` | divisórias 1px |
| `fg` | `oklch(18% 0.01 270)` | `oklch(96% 0.003 270)` | texto principal |
| `fg-muted` | `oklch(50% 0.01 270)` | `oklch(68% 0.008 270)` | texto secundário |
| `accent` | `oklch(55% 0.18 280)` | `oklch(70% 0.16 280)` | ações, links, seleção |
| `accent-subtle` | `oklch(96% 0.03 280)` | `oklch(26% 0.06 280)` | fundo de item ativo |
| `income` | `oklch(52% 0.14 155)` | `oklch(72% 0.15 155)` | receitas (verde) |
| `expense` | `oklch(53% 0.19 22)` | `oklch(70% 0.17 22)` | despesas (vermelho) |
| `pending` | `oklch(62% 0.14 75)` | `oklch(78% 0.14 75)` | pendente/atenção (âmbar) |
| `transfer` | `oklch(52% 0.02 270)` | `oklch(68% 0.02 270)` | transferência (neutro) |
| `danger` | `oklch(52% 0.2 25)` | `oklch(66% 0.19 25)` | erro/excluir |

Contraste mínimo **4.5:1** para texto, **3:1** para bordas de componente e ícones (§ WCAG 2.2 AA).

### 2.2 Tipografia

- **UI:** Inter (variable), fallback system-ui. Pesos 400/500/600.
- **Números:** Inter com `font-variant-numeric: tabular-nums` **sempre** em valores monetários — colunas alinham, leitura fica 2× mais rápida.
- **Mono (opcional):** JetBrains Mono para códigos/id, não para dinheiro.

| Estilo | Tamanho / altura | Uso |
|---|---|---|
| `display` | 32 / 38, -0.02em, 600 | valor grande do KPI principal |
| `h1` | 20 / 28, 600 | título de página |
| `h2` | 16 / 24, 600 | título de seção/card |
| `body` | 14 / 20, 400 | padrão |
| `sm` | 13 / 18, 400 | tabelas densas, metadados |
| `xs` | 11 / 16, 500, +0.02em | rótulos em caixa alta |
| `num-lg` | 24 / 30, 600, tabular | saldo no card |

### 2.3 Espaço, raio, elevação, movimento

- Grid **4 px**: `4 8 12 16 24 32 48 64`.
- Raio: `sm 6` (input, badge) · `md 8` (botão) · `lg 12` (card) · `full` (avatar, pill).
- Sombra: apenas 1 nível, quase invisível — no dark, sombra **não funciona**: usar borda + `surface` mais clara.
- Movimento: 120–180 ms, `cubic-bezier(.2,.8,.2,1)`. Só para **explicar mudança de estado** (abrir painel, reordenar, atualizar célula). Respeitar `prefers-reduced-motion`.
- Alturas: input 36 px · botão 36 px · linha de tabela **36 px** (compacta) / 44 px (confortável).

---

## 3. Layout

```
┌──────────┬──────────────────────────────────────────────────┐
│          │  Topbar: [período ▾]      [⌘K busca]   [tema] [user] │
│ Sidebar  ├──────────────────────────────────────────────────┤
│  240px   │                                                  │
│          │  Conteúdo  max-width 1440, gutter 24             │
│  (64px   │                                                  │
│  colaps.)│  grid 12 colunas, gap 16                        │
└──────────┴──────────────────────────────────────────────────┘
```

- **Sidebar**: logo, navegação agrupada (Visão geral · Movimentações · Planejamento · Análise), rodapé com conta/workspace. Colapsa para 64 px com tooltips. Em mobile vira *drawer*.
- **Topbar**: seletor de período é **global** — muda dashboard e relatórios, fica na URL (`?period=2026-11`), sobrevive ao refresh e é compartilhável.
- **Mobile**: uma coluna; KPIs em carrossel horizontal com *snap*; tabela vira lista de cartões; a planilha avisa "melhor no desktop" e oferece visão lista.

### Mapa de telas

| Rota | Tela |
|---|---|
| `/login`, `/register` | Acesso (layout centrado, sem sidebar) |
| `/onboarding` | 3 passos: conta inicial → cartão (opcional) → orçamento (opcional) |
| `/` | Dashboard |
| `/lancamentos` | Lista de lançamentos (tabela + drawer de detalhe) |
| `/planilha` | Grid estilo Excel |
| `/contas` | Contas + conciliação |
| `/contas/:id` | Extrato da conta |
| `/cartoes` | Cartões |
| `/cartoes/:id` | Faturas e limite |
| `/orcamentos` | Orçamento por categoria |
| `/metas` | Metas e reserva |
| `/relatorios` | Relatórios |
| `/config` | Preferências, categorias, tags, importação, backup |

---

## 4. Componentes

### 4.1 Inventário

| Componente | Especificação |
|---|---|
| `KpiCard` | Rótulo `xs` muted, valor `num-lg` tabular, delta vs. mês anterior com seta + cor semântica, *sparkline* opcional 40 px. **Sem ícone decorativo grande.** |
| `MoneyText` | Formata `Intl.NumberFormat('pt-BR', {style:'currency'})`, tabular, sinal e cor opcionais, `aria-label` completo ("menos mil e duzentos reais") |
| `PeriodSelector` | Mês | Trimestre | Ano | Personalizado. Atalhos: mês atual, anterior, últimos 12. |
| `AccountPill` | Bolinha de cor + nome, borda sutil; conta de cartão mostra limite usado |
| `CategoryBadge` | Ícone 14 px + nome; subcategoria em `fg-muted` após `›` |
| `StatusDot` | Pago (verde), Pendente (âmbar), Atrasado (vermelho) + texto — **nunca só cor** (daltonismo) |
| `TransactionTable` | Cabeçalho *sticky*, densidade alternável, ordenação, seleção, *bulk bar* flutuante ao selecionar |
| `SpreadsheetGrid` | Ver §5 |
| `ChartCard` | Título + subtítulo com o regime ("competência"), legenda, menu de export, área de gráfico com altura fixa (evita *layout shift*) |
| `BudgetBar` | Barra fina 6 px, planejado como trilho, realizado como preenchimento, número à direita, estado >100% com listra |
| `InvoiceCard` | Competência, total, vencimento, status, barra de pagamento parcial, botão "Pagar fatura" |
| `EmptyState` | Ícone linear 24 px, frase que ensina, **uma** ação primária. Nunca "Nenhum dado encontrado" seco. |
| `CommandPalette` (⌘K) | Lançamentos, contas, categorias, ações ("Novo lançamento", "Ir para planilha") |
| `Toast` | Canto inferior direito, 4 s, com "Desfazer" em exclusões |
| `Drawer` | Detalhe/edição lateral 480 px; não bloqueia a lista (permite editar vários em sequência) |

### 4.2 Gráficos (Recharts)

| Gráfico | Forma | Notas |
|---|---|---|
| Receitas × Despesas | barras agrupadas, 12 meses | verde/vermelho, grid só horizontal |
| Gastos por categoria | barras horizontais ordenadas (não pizza) | pizza só com ≤ 5 fatias; barras leem melhor |
| Evolução do saldo | área com linha de projeção tracejada | projeção em `accent` 40% |
| Planejado × Realizado | barras sobrepostas por categoria | trilho claro = planejado |
| Fluxo de caixa | barras divergentes por dia/semana | entradas acima, saídas abaixo |

Regras: eixos em `fg-muted` 11 px, sem linha vertical de grade, tooltip único e legível, animação de entrada **uma vez** (600 ms), sem animação em re-render.

---

## 5. Planilha — especificação de interação

O diferencial do produto. Tratada como editor, não como tabela.

**Estrutura:** cabeçalho fixo, coluna de seleção, colunas fixas (data, descrição) com `position: sticky`, rodapé de totais fixo.

**Navegação por teclado**
| Tecla | Ação |
|---|---|
| `↑ ↓ ← →` | move célula ativa |
| `Enter` | entra em edição / confirma e desce |
| `Tab` / `Shift+Tab` | próxima/anterior célula editável |
| `Esc` | cancela edição |
| `Delete` | limpa célula (com confirmação para valor) |
| `Ctrl/Cmd+C / V` | copiar/colar (inclusive bloco de células) |
| `Ctrl/Cmd+Z` | desfazer última alteração em lote |
| `Shift+Click` | seleciona intervalo |
| `Ctrl/Cmd+A` | seleciona tudo filtrado |

**Edição**
- Célula entra em modo edição ao digitar (como Excel) ou duplo clique.
- Tipos por coluna: texto, dinheiro (máscara BRL, aceita "1.234,56", "1234.56", "1234"), data (`dd/mm/aaaa`, aceita `hoje`, `+1m`), enum (dropdown), categoria (autocomplete na árvore).
- Validação **na célula**: borda `expense` + mensagem curta; não bloqueia saída da célula, marca a linha como "com erro" e impede salvar em lote.
- **Optimistic update** com debounce de 400 ms e indicador sutil de "salvando" na linha; falha ⇒ reverte a célula e mostra toast com o motivo.
- Nova linha no fim = rascunho; só persiste ao preencher campos obrigatórios.

**Performance**
- Virtualização de linhas (`react-virtual`), célula ativa fora do React state global (ref + assinatura), memória constante.
- Colunas com largura arrastável e persistida por workspace.

**Bulk**
- Barra flutuante: "12 selecionados · alterar categoria · alterar conta · marcar pago · excluir".
- Alteração em lote = uma transação no servidor + um item de undo.

**Totais no rodapé**: receitas, despesas, resultado e saldo **das linhas filtradas** (não de toda a base) — e um rótulo dizendo isso.

**Cores**: receita verde, despesa vermelho (texto do valor), linha pendente com fundo `pending/6%`, atrasada com `expense/8%` + dot. Valores alinhados à direita, tabulares.

---

## 6. Estados e microcopy (pt-BR)

- **Vazio:** "Nenhum lançamento em novembro. Comece registrando uma despesa ou importe seu extrato." → `[Novo lançamento]` `[Importar extrato]`
- **Carregando:** *skeleton* com a forma real do conteúdo (não spinner de tela inteira).
- **Erro:** "Não foi possível carregar seus lançamentos. Verifique a conexão." → `[Tentar de novo]`, com `request-id` copiável.
- **Confirmação destrutiva:** "Excluir este lançamento? O saldo será recalculado. Você poderá desfazer por alguns segundos."
- **Sucesso:** curto, sem exclamação: "Lançamento salvo." "Fatura paga." "12 lançamentos atualizados."
- **Regime sempre explícito:** todo painel de despesa tem o subtítulo "competência" ou "caixa". Nunca deixar o usuário adivinhar.

---

## 7. Acessibilidade e responsividade

- Foco visível de 2 px em `accent` com *offset* 2 px; nunca `outline: none` sem substituto.
- Navegação completa por teclado, incluindo a planilha.
- `aria-live="polite"` para toasts e totais recalculados.
- Status nunca só por cor (dot + texto).
- Tabelas com `<table>` semântica ou `role="grid"` + `aria-rowcount/colcount` no grid.
- Breakpoints: `sm 640 · md 768 · lg 1024 · xl 1280 · 2xl 1536`.
- Alvos de toque ≥ 44 px no mobile.

---

## 8. Navegação e atalhos

`N` novo lançamento · `⌘K` busca global · `G D` dashboard · `G L` lançamentos · `G P` planilha · `G O` orçamentos · `?` ajuda de atalhos.
