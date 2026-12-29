/**
 * Seed de demonstração do Finace.
 *
 * Cria um usuário (`demo@finace.app` / `finace@2026`), um workspace com
 * contas, cartão, categorias padrão, doze meses de lançamentos coerentes,
 * orçamentos mensais e uma meta.
 *
 * O seed é *resetável*: apaga o workspace demo antes de recriar. Nunca use
 * em produção.
 *
 * Tudo que é dinheiro passa por `splitInstallments` e `invoiceCycle` do
 * pacote compartilhado — o seed não inventa regra financeira própria.
 */
import { randomUUID } from 'node:crypto';
import { PrismaClient, type Prisma } from '@prisma/client';
import { hash } from '@node-rs/argon2';
import {
  addDays,
  addMonths,
  clampDay,
  civil,
  invoiceCycle,
  monthKey,
  splitInstallments,
  startOfMonth,
  toISO,
  todayCivil,
  type CivilDate,
} from '@finace/shared';
import { seedDefaultCategories } from '../src/core/default-categories';

const prisma = new PrismaClient();

const DEMO_EMAIL = 'demo@finace.app';
const DEMO_PASSWORD = 'finace@2026';

type TxDraft = Prisma.TransactionUncheckedCreateInput;

function cents(value: number): bigint {
  return BigInt(Math.round(value));
}

function dayOf(month: CivilDate, day: number): CivilDate {
  const y = month.getUTCFullYear();
  const m = month.getUTCMonth() + 1;
  return civil(y, m, clampDay(y, m, day));
}

function noon(date: CivilDate): Date {
  return new Date(date.getTime() + 12 * 60 * 60 * 1000);
}

/** PRNG determinístico para o volume de demonstração ser sempre o mesmo. */
function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

async function resetDemoData(): Promise<void> {
  const users = await prisma.user.findMany({
    where: { email: DEMO_EMAIL },
    select: { id: true, memberships: { select: { workspaceId: true } } },
  });

  for (const user of users) {
    for (const membership of user.memberships) {
      await prisma.workspace
        .delete({ where: { id: membership.workspaceId } })
        .catch(() => undefined);
    }
    await prisma.user.delete({ where: { id: user.id } });
  }
}

async function main(): Promise<void> {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Seed de demonstração não roda em produção.');
  }

  await resetDemoData();

  const passwordHash = await hash(DEMO_PASSWORD);
  const today = todayCivil();
  const currentMonth = startOfMonth(today);
  // As contas abrem um mês antes da janela de 12 meses do painel.
  const openingDate = addMonths(currentMonth, -12);

  const { workspace, checking, wallet, savings, cardAccount, card } = await prisma.$transaction(
    async (tx) => {
      const user = await tx.user.create({
        data: { name: 'Maria Silva', email: DEMO_EMAIL, passwordHash },
      });

      const workspace = await tx.workspace.create({
        data: { name: 'Finanças de Maria' },
      });

      await tx.membership.create({
        data: { userId: user.id, workspaceId: workspace.id, role: 'OWNER' },
      });

      await seedDefaultCategories(tx, workspace.id);

      const accounts = await Promise.all([
        tx.account.create({
          data: {
            workspaceId: workspace.id,
            name: 'Conta corrente',
            type: 'CHECKING',
            institution: 'Nubank',
            openingBalanceCents: cents(250_000),
            openingDate,
            color: '#8b5cf6',
            icon: 'landmark',
            sortOrder: 0,
          },
        }),
        tx.account.create({
          data: {
            workspaceId: workspace.id,
            name: 'Carteira',
            type: 'WALLET',
            openingBalanceCents: cents(200_000),
            openingDate,
            color: '#0ea5e9',
            icon: 'wallet',
            sortOrder: 1,
          },
        }),
        tx.account.create({
          data: {
            workspaceId: workspace.id,
            name: 'Poupança',
            type: 'SAVINGS',
            institution: 'Nubank',
            openingBalanceCents: cents(800_000),
            openingDate,
            color: '#10b981',
            icon: 'piggy-bank',
            sortOrder: 2,
          },
        }),
        tx.account.create({
          data: {
            workspaceId: workspace.id,
            name: 'Cartão Nubank',
            type: 'CREDIT_CARD',
            institution: 'Nubank',
            openingBalanceCents: 0n,
            openingDate,
            color: '#a855f7',
            icon: 'credit-card',
            sortOrder: 3,
          },
        }),
      ]);

      const [checking, wallet, savings, cardAccount] = accounts;

      const card = await tx.creditCard.create({
        data: {
          accountId: cardAccount.id,
          brand: 'Mastercard',
          last4: '4821',
          limitCents: cents(800_000),
          closingDay: 5,
          dueDay: 12,
          color: '#a855f7',
        },
      });

      return { workspace, user, checking, wallet, savings, cardAccount, card };
    },
  );

  const categories = await prisma.category.findMany({
    where: { workspaceId: workspace.id },
  });

  const categoryId = (name: string, kind: 'INCOME' | 'EXPENSE' = 'EXPENSE'): string => {
    const match = categories.find((c) => c.name === name && c.kind === kind);
    if (!match) throw new Error(`Categoria de seed não encontrada: ${kind}/${name}`);
    return match.id;
  };

  const months = Array.from({ length: 12 }, (_, index) => addMonths(currentMonth, index - 11));

  const transactions: TxDraft[] = [];
  const invoiceTotals = new Map<
    string,
    { total: bigint; dueDate: CivilDate; closingDate: CivilDate }
  >();

  const ensureInvoice = async (purchaseDate: CivilDate): Promise<string> => {
    const cycle = invoiceCycle(card, purchaseDate);
    const referenceMonth = cycle.referenceMonth;

    const invoice = await prisma.invoice.upsert({
      where: {
        creditCardId_referenceMonth: { creditCardId: card.id, referenceMonth },
      },
      update: {},
      create: {
        creditCardId: card.id,
        referenceMonth,
        closingDate: cycle.closingDate,
        dueDate: cycle.dueDate,
      },
    });

    invoiceTotals.set(invoice.id, {
      total: invoiceTotals.get(invoice.id)?.total ?? 0n,
      dueDate: cycle.dueDate,
      closingDate: cycle.closingDate,
    });

    return invoice.id;
  };

  const addCardPurchase = async (
    description: string,
    amountCents: number,
    purchaseDate: CivilDate,
    installments = 1,
    category?: string,
  ): Promise<void> => {
    const parts = splitInstallments(amountCents, installments);
    const groupId = installments > 1 ? randomUUID() : null;

    for (let index = 0; index < parts.length; index += 1) {
      const date = addMonths(purchaseDate, index);
      const invoiceId = await ensureInvoice(date);
      const entry = invoiceTotals.get(invoiceId)!;
      entry.total += BigInt(parts[index]);

      transactions.push({
        workspaceId: workspace.id,
        type: 'EXPENSE',
        description:
          installments > 1 ? `${description} (${index + 1}/${installments})` : description,
        amountCents: BigInt(parts[index]),
        date,
        accountId: cardAccount.id,
        creditCardId: card.id,
        invoiceId,
        categoryId: category ? categoryId(category) : null,
        paymentMethod: 'CREDIT',
        installmentGroupId: groupId,
        installmentNumber: groupId ? index + 1 : null,
        installmentTotal: groupId ? installments : null,
      });
    }
  };

  // Recorrência real: Netflix todo dia 20.
  const netflixRule = await prisma.recurringRule.create({
    data: {
      workspaceId: workspace.id,
      type: 'EXPENSE',
      description: 'Netflix',
      amountCents: cents(3_990),
      accountId: checking.id,
      categoryId: categoryId('Streaming'),
      paymentMethod: 'CREDIT',
      frequency: 'MONTHLY',
      interval: 1,
      dayOfMonth: 20,
      startDate: dayOf(months[0], 20),
      nextRunAt: dayOf(addMonths(currentMonth, 1), 20),
      autoPost: true,
    },
  });

  for (const [index, month] of months.entries()) {
    const variation = index; // pequenas diferenças mês a mês

    transactions.push(
      {
        workspaceId: workspace.id,
        type: 'INCOME',
        description: 'Salário',
        amountCents: cents(850_000),
        date: dayOf(month, 5),
        paidAt: noon(dayOf(month, 5)),
        accountId: checking.id,
        categoryId: categoryId('Salário', 'INCOME'),
        paymentMethod: 'TRANSFER',
      },
      {
        workspaceId: workspace.id,
        type: 'EXPENSE',
        description: 'Aluguel',
        amountCents: cents(220_000),
        date: dayOf(month, 10),
        dueDate: dayOf(month, 10),
        paidAt: noon(dayOf(month, 9)),
        accountId: checking.id,
        categoryId: categoryId('Aluguel'),
        paymentMethod: 'PIX',
      },
      {
        workspaceId: workspace.id,
        type: 'EXPENSE',
        description: 'Energia elétrica',
        amountCents: cents(18_500 + variation * 1_320),
        date: dayOf(month, 15),
        dueDate: dayOf(month, 15),
        paidAt: noon(dayOf(month, 15)),
        accountId: checking.id,
        categoryId: categoryId('Energia'),
        paymentMethod: 'BOLETO',
      },
      {
        workspaceId: workspace.id,
        type: 'EXPENSE',
        description: 'Internet fibra',
        amountCents: cents(9_990),
        date: dayOf(month, 12),
        dueDate: dayOf(month, 12),
        paidAt: noon(dayOf(month, 11)),
        accountId: checking.id,
        categoryId: categoryId('Internet'),
        paymentMethod: 'BOLETO',
      },
      {
        workspaceId: workspace.id,
        type: 'EXPENSE',
        description: 'Netflix',
        amountCents: cents(3_990),
        date: dayOf(month, 20),
        paidAt: noon(dayOf(month, 20)),
        accountId: checking.id,
        categoryId: categoryId('Streaming'),
        paymentMethod: 'CREDIT',
        recurringRuleId: netflixRule.id,
        occurrenceKey: monthKey(month),
      },
      {
        workspaceId: workspace.id,
        type: 'EXPENSE',
        description: 'Mercado do mês',
        amountCents: cents(92_400 + variation * 3_150),
        date: dayOf(month, 7),
        paidAt: noon(dayOf(month, 7)),
        accountId: checking.id,
        categoryId: categoryId('Mercado'),
        paymentMethod: 'DEBIT',
      },
      {
        workspaceId: workspace.id,
        type: 'EXPENSE',
        description: 'Feira e padaria',
        amountCents: cents(14_800),
        date: dayOf(month, 14),
        paidAt: noon(dayOf(month, 14)),
        accountId: wallet.id,
        categoryId: categoryId('Mercado'),
        paymentMethod: 'CASH',
      },
      {
        workspaceId: workspace.id,
        type: 'EXPENSE',
        description: 'Combustível',
        amountCents: cents(22_000 + variation * 850),
        date: dayOf(month, 9),
        paidAt: noon(dayOf(month, 9)),
        accountId: checking.id,
        categoryId: categoryId('Combustível'),
        paymentMethod: 'DEBIT',
      },
      {
        workspaceId: workspace.id,
        type: 'EXPENSE',
        description: 'Restaurante',
        amountCents: cents(8_900),
        date: dayOf(month, 18),
        paidAt: noon(dayOf(month, 18)),
        accountId: checking.id,
        categoryId: categoryId('Restaurantes'),
        paymentMethod: 'CREDIT',
      },
      {
        workspaceId: workspace.id,
        type: 'EXPENSE',
        description: 'Delivery',
        amountCents: cents(6_250),
        date: dayOf(month, 24),
        paidAt: noon(dayOf(month, 24)),
        accountId: checking.id,
        categoryId: categoryId('Delivery'),
        paymentMethod: 'PIX',
      },
      {
        workspaceId: workspace.id,
        type: 'TRANSFER',
        description: 'Aporte na poupança',
        amountCents: cents(50_000),
        date: dayOf(month, 6),
        paidAt: noon(dayOf(month, 6)),
        accountId: checking.id,
        destinationAccountId: savings.id,
        paymentMethod: 'TRANSFER',
      },
    );

    // Contas pendentes no mês corrente: a lista e o dashboard precisam disso.
    if (index === months.length - 1) {
      transactions.push({
        workspaceId: workspace.id,
        type: 'EXPENSE',
        description: 'Condomínio',
        amountCents: cents(48_000),
        date: dayOf(month, 25),
        dueDate: dayOf(month, 25),
        accountId: checking.id,
        categoryId: categoryId('Condomínio'),
        paymentMethod: 'BOLETO',
      });
    }
  }

  // Compras no cartão: uma compra recorrente por mês + compras pontuais.
  for (const [index, month] of months.entries()) {
    await addCardPurchase(
      'Mercado no cartão',
      28_000 + index * 750,
      dayOf(month, 16),
      1,
      'Mercado',
    );
  }
  await addCardPurchase('Notebook', 359_900, dayOf(currentMonth, 8), 3, 'Eletrônicos');
  await addCardPurchase('Farmácia', 8_740, dayOf(currentMonth, 11), 1, 'Farmácia');
  await addCardPurchase(
    'Passagem aérea',
    124_900,
    dayOf(addMonths(currentMonth, -1), 3),
    4,
    'Viagens',
  );
  await addCardPurchase('Streaming de música', 2_190, dayOf(currentMonth, 2), 1, 'Serviços');

  await prisma.transaction.createMany({ data: transactions });

  // Fecha as faturas: total real e status coerente com o calendário.
  for (const [invoiceId, info] of invoiceTotals) {
    const paid = info.dueDate.getTime() < today.getTime();
    const closed = info.closingDate.getTime() < today.getTime();

    await prisma.invoice.update({
      where: { id: invoiceId },
      data: {
        totalCents: info.total,
        paidCents: paid ? info.total : 0n,
        status: paid ? 'PAID' : closed ? 'CLOSED' : 'OPEN',
        closedAt: closed ? noon(info.closingDate) : null,
      },
    });

    if (paid) {
      // Pagar fatura é transferência: nunca despesa.
      await prisma.transaction.create({
        data: {
          workspaceId: workspace.id,
          type: 'TRANSFER',
          description: 'Pagamento da fatura',
          amountCents: info.total,
          date: info.dueDate,
          paidAt: noon(info.dueDate),
          accountId: checking.id,
          destinationAccountId: cardAccount.id,
          invoiceId,
          paymentMethod: 'TRANSFER',
        },
      });
    }
  }

  // Volume para a planilha virtualizada (F5): completa o workspace em 5.000
  // lançamentos. São despesas comuns fora do cartão, para não alterar as
  // faturas já fechadas acima; receitas/transferências continuam as do plano.
  const currentCount = await prisma.transaction.count({
    where: { workspaceId: workspace.id },
  });
  const fillerCount = Math.max(0, 5_000 - currentCount);
  if (fillerCount > 0) {
    const random = mulberry32(20261228);
    const fillerCategories = [
      'Mercado',
      'Restaurantes',
      'Delivery',
      'Cafés',
      'Combustível',
      'Transporte público',
      'Aplicativos',
      'Farmácia',
      'Academia',
      'Streaming',
      'Bares',
      'Vestuário',
      'Eletrônicos',
      'Casa',
      'Serviços',
      'Livros',
      'Hobbies',
      'Viagens',
    ];
    const methods = ['PIX', 'DEBIT', 'CREDIT', 'CASH', 'BOLETO'] as const;
    const filler: TxDraft[] = [];

    for (let index = 0; index < fillerCount; index += 1) {
      const category = fillerCategories[Math.floor(random() * fillerCategories.length)];
      const method = methods[Math.floor(random() * methods.length)];
      const roll = random();
      const description = `Compra ${category.toLowerCase()} ${String(index + 1).padStart(4, '0')}`;
      const amountCents = BigInt(cents(700 + Math.floor(random() * 38_000)));

      if (roll >= 0.94) {
        // Pendente: vence daqui a alguns dias.
        filler.push({
          workspaceId: workspace.id,
          type: 'EXPENSE',
          description,
          amountCents,
          date: today,
          dueDate: addDays(today, 1 + Math.floor(random() * 10)),
          accountId: method === 'CASH' ? wallet.id : checking.id,
          categoryId: categoryId(category),
          paymentMethod: method,
        });
      } else if (roll >= 0.86) {
        // Atrasado: venceu em um mês anterior e segue sem pagamento.
        const date = dayOf(months[Math.floor(random() * 11)], 1 + Math.floor(random() * 20));
        filler.push({
          workspaceId: workspace.id,
          type: 'EXPENSE',
          description,
          amountCents,
          date,
          dueDate: date,
          accountId: method === 'CASH' ? wallet.id : checking.id,
          categoryId: categoryId(category),
          paymentMethod: method,
        });
      } else {
        const date = dayOf(
          months[Math.floor(random() * months.length)],
          1 + Math.floor(random() * 27),
        );
        filler.push({
          workspaceId: workspace.id,
          type: 'EXPENSE',
          description,
          amountCents,
          date,
          dueDate: date,
          paidAt: noon(date),
          accountId: method === 'CASH' || roll < 0.18 ? wallet.id : checking.id,
          categoryId: categoryId(category),
          paymentMethod: method,
        });
      }
    }

    await prisma.transaction.createMany({ data: filler });
  }

  // Orçamento mensal para cada mês da janela de 12 meses.
  const budgetPlan: Array<[string, number]> = [
    ['Moradia', 300_000],
    ['Alimentação', 130_000],
    ['Transporte', 60_000],
    ['Lazer', 45_000],
    ['Compras', 80_000],
    ['Saúde', 40_000],
  ];

  await prisma.budget.createMany({
    data: months.flatMap((month, index) =>
      budgetPlan.map(([name, planned]) => ({
        workspaceId: workspace.id,
        categoryId: categoryId(name),
        year: month.getUTCFullYear(),
        month: month.getUTCMonth() + 1,
        plannedCents: BigInt(Math.round(planned * (1 + index * 0.01))),
        alertAt: 80,
      })),
    ),
  });

  await prisma.goal.create({
    data: {
      workspaceId: workspace.id,
      name: 'Reserva de emergência',
      targetCents: cents(3_600_000),
      targetDate: addMonths(currentMonth, 12),
      accountId: savings.id,
      color: '#10b981',
      monthsOfExpenses: 6,
      contributions: {
        create: months.map((month) => ({
          amountCents: cents(150_000),
          date: dayOf(month, 6),
        })),
      },
    },
  });

  const totalTransactions = await prisma.transaction.count({
    where: { workspaceId: workspace.id },
  });
  const totalInvoices = await prisma.invoice.count({ where: { creditCardId: card.id } });

  console.log('Seed concluído.');
  console.log(`  Usuário:    ${DEMO_EMAIL}`);
  console.log(`  Senha:      ${DEMO_PASSWORD}`);
  console.log(`  Workspace:  ${workspace.name} (${workspace.id})`);
  console.log(`  Lançamentos: ${totalTransactions}`);
  console.log(`  Faturas:    ${totalInvoices}`);
  console.log(`  Hoje:       ${toISO(today)}`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
