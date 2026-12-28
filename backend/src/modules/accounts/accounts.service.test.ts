import assert from 'node:assert/strict';
import { test } from 'vitest';
import { AccountsService } from './accounts.service';

type Row = Record<string, unknown>;

/** Avalia o subconjunto de `where` do Prisma que o extrato usa. */
function matches(row: Row, where: Row): boolean {
  return Object.entries(where).every(([key, cond]) => {
    if (key === 'AND') return (cond as Row[]).every((w) => matches(row, w));
    if (key === 'OR') return (cond as Row[]).some((w) => matches(row, w));
    const value = row[key] as never;
    if (cond && typeof cond === 'object' && !(cond instanceof Date)) {
      const { lt } = cond as { lt: never };
      assert.ok(lt !== undefined, `operador não suportado em ${key}`);
      return value < lt;
    }
    if (cond instanceof Date) return (row[key] as Date).getTime() === cond.getTime();
    return value === cond;
  });
}

function tx(id: string, accountId: string, day: number): Row {
  const date = new Date(Date.UTC(2026, 0, day));
  return {
    id,
    accountId,
    destinationAccountId: null,
    workspaceId: 'w',
    deletedAt: null,
    type: 'EXPENSE',
    amountCents: 100n,
    date,
    dueDate: null,
    paidAt: date,
    createdAt: date,
    updatedAt: date,
    description: id,
    notes: null,
    tags: [],
    account: { id: accountId, name: accountId, type: 'CHECKING', color: null, icon: null },
    destinationAccount: null,
    category: null,
  };
}

test('extrato: a segunda página continua só com a conta pedida', async () => {
  // Já em ordem de data decrescente, com as contas intercaladas.
  const rows = [tx('a3', 'A', 6), tx('b3', 'B', 5), tx('a2', 'A', 4), tx('b2', 'B', 3), tx('a1', 'A', 2)];

  const prisma = {
    account: {
      findFirst: async () => ({
        id: 'A',
        name: 'A',
        type: 'CHECKING',
        institution: null,
        openingBalanceCents: 0n,
        openingDate: new Date(Date.UTC(2026, 0, 1)),
        color: null,
        icon: null,
        sortOrder: 1,
        archivedAt: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      }),
    },
    transaction: {
      groupBy: async () => [],
      count: async () => 3,
      findMany: async ({ where, take }: { where: Row; take: number }) =>
        rows.filter((row) => matches(row, where)).slice(0, take),
    },
  };

  const service = new AccountsService(prisma as never);
  const auth = { workspaceId: 'w', workspaceTimezone: 'America/Sao_Paulo' } as never;

  const first = await service.statement(auth, 'A', { limit: 1 } as never);
  assert.deepEqual(first.items.map((i) => i.id), ['a3']);
  assert.ok(first.nextCursor);

  const second = await service.statement(auth, 'A', { limit: 2, cursor: first.nextCursor } as never);
  assert.deepEqual(second.items.map((i) => i.id), ['a2', 'a1']);
});
