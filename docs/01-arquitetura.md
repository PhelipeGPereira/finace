# 01 — Arquitetura técnica

> Define **como** será construído. Escopo: `00-visao-e-escopo.md`.

---

## 1. Comparação de alternativas

| Critério (peso) | A. Next.js fullstack | **B. Monorepo React + NestJS** | C. .NET + React |
|---|---|---|---|
| Separação front/back (alto) | Fraca (route handlers no mesmo app) | **Forte** | Forte |
| Velocidade de entrega solo (alto) | **Muito alta** | Alta | Média |
| Planilha interativa pesada (alto) | Atrito com Server Components | **Natural (SPA)** | Natural |
| Tipagem ponta a ponta (alto) | Boa | **Boa (contratos Zod compartilhados)** | Média |
| Testabilidade do domínio (alto) | Média | **Alta** | Alta |
| Ecossistema / contratação (médio) | **Excelente** | Excelente | Bom |
| Deploy simples (médio) | **1 container** | 2 containers | 2 containers |
| Risco de acoplamento futuro (médio) | **Alto** | Baixo | Baixo |

**Decisão: B.** O produto tem um núcleo de regras financeiras denso (faturas, ciclos, parcelas, recorrência) que precisa de testes isolados, e uma tela de planilha que é essencialmente um SPA. Separar API e web é a escolha que envelhece melhor — e o custo extra (2 containers, 1 `docker-compose`) é baixo.

> Se o prazo fosse de 1 semana e o app fosse só CRUD, A venceria. Não é o caso.

---

## 2. Stack

| Camada | Escolha | Racional |
|---|---|---|
| Runtime | Node.js 24 LTS | Já instalado; ecossistema único no monorepo |
| API | **NestJS 11 + Fastify** | Módulos, DI, guards e pipes já dão a estrutura "limpa e modular" pedida; Fastify por throughput |
| ORM | **Prisma 6** | Schema declarativo, migrations versionadas, tipos gerados |
| Banco | **PostgreSQL 16** (Docker) | `numeric`/`bigint`, índices parciais, janelas SQL para relatórios, paridade com produção |
| Validação | **Zod** em `packages/shared` | Um schema serve API + formulário; sem duplicar contrato |
| Frontend | **React 19 + Vite 6 + TypeScript** | SPA rápido, HMR instantâneo, sem overhead de SSR |
| Roteamento | TanStack Router | Rotas tipadas, loaders, search params como fonte de verdade dos filtros |
| Estado servidor | **TanStack Query** | Cache, invalidação, optimistic update (essencial para planilha) |
| Estado UI | Zustand | Só o que é local (sidebar, tema, seleção do grid) |
| UI | **Tailwind 4 + shadcn/ui (Radix)** | Componentes acessíveis, controle total do visual, sem "cara de template" |
| Planilha | **TanStack Table + @tanstack/react-virtual** | Headless, MIT, virtualização real; controle fino de célula |
| Gráficos | **Recharts** | Boa API declarativa, acessível, temas claros/escuros |
| Formulários | react-hook-form + zodResolver | Performance em formulários grandes |
| Testes | **Vitest** (unidade), **Supertest** (API), **Testcontainers** (PG real), **Playwright** (E2E), **fast-check** (propriedades) | Pirâmide completa |
| PWA | vite-plugin-pwa (Workbox) | Instalável + shell offline |
| Observabilidade | pino (JSON) + request-id | Log estruturado, rastreável |
| Deploy | Docker multi-stage + compose | Reprodutível local e em produção |

---

## 3. Estrutura do monorepo

```
finace/
├─ backend/                      # API (NestJS)
│  ├─ src/
│  │  ├─ core/                   # infraestrutura transversal
│  │  │  ├─ prisma/
│  │  │  ├─ auth/                # sessão, hashing, guards, RBAC
│  │  │  ├─ http/                # filtros, interceptors, paginação
│  │  │  ├─ money/               # Cents, formatação, arredondamento
│  │  │  ├─ dates/               # calendário civil, ciclos, competência
│  │  │  └─ audit/
│  │  ├─ modules/
│  │  │  ├─ accounts/            # controller · service · repository
│  │  │  ├─ categories/
│  │  │  ├─ transactions/
│  │  │  ├─ transfers/
│  │  │  ├─ credit-cards/
│  │  │  ├─ invoices/
│  │  │  ├─ recurrences/
│  │  │  ├─ budgets/
│  │  │  ├─ reports/
│  │  │  ├─ imports/
│  │  │  └─ workspace/
│  │  └─ main.ts
│  ├─ prisma/{schema.prisma, migrations/, seed.ts}
│  └─ test/                      # integração + testcontainers
├─ frontend/                     # SPA (React)
│  └─ src/
│     ├─ app/                    # rotas, providers, shell
│     ├─ features/               # accounts, transactions, spreadsheet, ...
│     ├─ components/ui/           # design system (shadcn + próprios)
│     ├─ lib/                    # api client, money, dates, formatters
│     └─ styles/
├─ packages/
│  └─ shared/                    # contratos + regras puras (isomórficas)
│     └─ src/{schemas, types, money, dates, invoices, installments}
├─ docs/
├─ docker-compose.yml
└─ package.json                  # npm workspaces
```

**Regra de dependência:** `frontend → shared ← backend`. Nada de `frontend → backend`. O `shared` não importa nada de runtime do Node além de tipos puros e testáveis.

---

## 4. Camadas do backend

```
HTTP (controller)  → valida com Zod, autoriza, delega. Sem regra de negócio.
      ↓
Service            → orquestra, aplica invariantes, abre transação. Onde vive o domínio.
      ↓
Repository         → só Prisma. Sem decisão, sem cálculo.
      ↓
PostgreSQL
```

- **Domínio puro** em `packages/shared` (funções sem I/O): ciclo de fatura, geração de parcelas, chave de ocorrência, delta de saldo, período de competência. Testadas por propriedade.
- **Serviço** nunca recebe `Request`; recebe DTO + `actorId` + `workspaceId`.
- **Escopo multi-tenant** garantido por um `WorkspaceScopedRepository` base: toda query recebe `workspaceId` obrigatoriamente (defesa em profundidade além do guard).
- **Toda escrita financeira** roda em `prisma.$transaction` (serializável quando toca fatura/saldo).

### Fluxo de uma requisição

```
request-id → logger → rate limit → auth guard → RBAC → Zod pipe
→ controller → service (transaction) → repository → audit log
→ resposta (problem+json em erro) → logger de saída
```

---

## 5. API

REST, versionada em `/api/v1`. Justificativa: exportável, cacheável, fácil de consumir por PWA/integrações externas.

Convenções:
- **Erros** no formato RFC 7807 (`application/problem+json`) com `code` estável + `details` por campo.
- **Paginação por cursor** (`?cursor=&limit=`) nas listagens grandes; `limit` máximo 200.
- **Filtros** como query params tipados: `period=2026-01`, `from`, `to`, `accountId[]`, `categoryId[]`, `type`, `status`, `q`.
- **Idempotência**: header `Idempotency-Key` obrigatório em `POST` de lançamento/importação.
- **Dinheiro** trafega como inteiro de centavos (`amountCents`) e o frontend formata. Nunca string "1.234,56" na API.
- **Datas** trafegam como `YYYY-MM-DD` (civil) e ISO-8601 com fuso só em `paidAt`/timestamps.
- **OpenAPI** gerado pelo NestJS para documentação e futuros clientes.

Exemplos de recursos como *sub-recursos* (evita endpoints "faz-tudo"):
```
POST   /accounts
GET    /accounts/:id/statement?from&to
POST   /credit-cards/:id/purchases
GET    /credit-cards/:id/invoices?year
POST   /invoices/:id/payments
POST   /transactions/:id/installments
POST   /recurrences/:id/materialize?months=12
GET    /reports/cash-flow?from&to&groupBy=month
```

---

## 6. Segurança

| Vetor | Controle |
|---|---|
| Senha | **Argon2id** (mín. 19 MiB, t=2), política de tamanho, bloqueio progressivo |
| Sessão | Token opaco de 32 bytes, hash SHA-256 no banco, cookie `HttpOnly; Secure; SameSite=Lax`, rotação no login, expiração absoluta + inatividade |
| CSRF | Double-submit token para métodos não-idempotentes + verificação de `Origin` |
| Autorização | Guard de sessão + `MembershipGuard` (papel por workspace) + repositório escopado |
| Injeção | Prisma parametrizado; nenhuma SQL concatenada (queries raw só com `$1` placeholders) |
| XSS | React escapa por padrão; nada de `dangerouslySetInnerHTML`; CSP restritiva |
| Upload | Limite de tamanho, *magic bytes* + allowlist MIME, `sha256`, nome randomizado, servido fora do domínio da API |
| Rate limit | 5 tentativas de login/min por IP+email; 100 req/min por sessão |
| Logs | Nunca logar senha, token, valor de cookie ou payload de cartão; PII mascarada |
| Headers | `helmet` (HSTS, nosniff, frame-deny, referrer-policy) |
| Segredos | `.env` fora do git, `.env.example` versionado, validação de env no boot (falha rápido) |

---

## 7. Estratégia de testes

```
          /  E2E (Playwright)  \           5 fluxos-âncora
         /  Integração (PG real) \         services + repositories + rotas
        /   Domínio puro (Vitest) \        fatura, parcela, recorrência, saldo
       /     Propriedades (fast-check)\    invariantes de dinheiro/arredondamento
```

- **Domínio ≥ 90% de cobertura** (é onde bugs financeiros nascem).
- **Invariantes como testes de propriedade**, não exemplos soltos:
  - soma das parcelas == total da compra (sem perder centavo no arredondamento);
  - pagar fatura cheia ⇒ dívida do cartão == 0;
  - despesa no cartão aparece **exatamente uma vez** em relatório de competência;
  - reprocessar recorrência N vezes ⇒ mesma quantidade de lançamentos;
  - transferência não altera patrimônio total (só distribui entre contas).
- **Contratos**: os mesmos schemas Zod validam request e response nos testes de API.
- **Seed determinístico** para E2E (workspace `demo` com 3 meses de dados).

---

## 8. Orçamento de performance

| Alvo | Meta |
|---|---|
| `GET /transactions` (página 100) | p95 < 150 ms |
| Dashboard completo (8 KPIs + 4 gráficos) | p95 < 400 ms, 1 round-trip por painel |
| Scroll da planilha com 5.000 linhas | 60 fps (virtualização) |
| Edição de célula (optimistic) | feedback < 50 ms |
| Export 50k linhas | stream, memória constante |
| Bundle inicial do frontend | < 200 kB gzip |

Táticas: agregações em SQL (nunca somar em JS), índices compostos, `select` explícito no Prisma, code-split por rota, `staleTime` coerente no Query, virtualização, `content-visibility`.

---

## 9. Ambientes e operação

```yaml
# docker-compose.yml (serviços)
db:        postgres:16-alpine  (volume persistente, healthcheck)
api:       build ./backend     (depende de db, roda migrate deploy no start)
web:       build ./frontend    (servido por nginx/caddy, proxy /api → api)
```

- **Dev**: `docker compose up db` + `npm run dev` (api e web em watch). Seed sob demanda.
- **Migrações**: sempre versionadas; `prisma migrate deploy` no boot; nunca `db push` em produção.
- **Backup**: script `pg_dump` diário + export JSON por workspace (funcionalidade do produto).
- **Health**: `/health` (liveness) e `/ready` (checa banco).
- **CI**: typecheck → lint → testes de domínio → integração (PG service) → build → E2E headless.

---

## 10. Decisões de arquitetura registradas (ADRs resumidos)

| ID | Decisão | Alternativa descartada | Motivo |
|---|---|---|---|
| ADR-1 | Cartão = conta-passivo | Cartão como entidade fora do plano de contas | Elimina dupla contagem por construção |
| ADR-2 | Dinheiro em centavos `BIGINT` | `Decimal`/`float` | Zero erro de ponto flutuante; soma exata |
| ADR-3 | Datas financeiras `DATE` | `timestamptz` | Data de vencimento é civil, não instante |
| ADR-4 | Saldo calculado | Coluna `balance` mantida por incremento | Correção > micro-otimização; sem drift |
| ADR-5 | Transferência em linha única | Duas linhas espelhadas | Sem meia-transferência possível |
| ADR-6 | Status atrasado derivado | Coluna atualizada por cron | Nunca fica obsoleto |
| ADR-7 | Contratos Zod compartilhados | Codegen de OpenAPI | Menos build, mesma segurança de tipos |
| ADR-8 | REST versionado | tRPC/GraphQL | Exportável, PWA-friendly, cacheável |
