import type { Account, Prisma } from '@prisma/client';
import {
  deriveStatus,
  toISO,
  type AccountDto,
  type AccountRefDto,
  type TransactionDto,
} from '@finace/shared';

/**
 * Formato único de conta devolvido pela API. O saldo nunca é coluna: vem do
 * saldo inicial + todos os lançamentos vivos. Uma conta arquivada continua
 * com saldo calculado — arquivar não apaga histórico.
 */
export function toAccountDto(account: Account, balanceCents: number): AccountDto {
  return {
    id: account.id,
    name: account.name,
    type: account.type,
    institution: account.institution,
    openingBalanceCents: Number(account.openingBalanceCents),
    openingDate: toISO(account.openingDate),
    color: account.color,
    icon: account.icon,
    sortOrder: account.sortOrder,
    archived: account.archivedAt !== null,
    balanceCents,
    createdAt: account.createdAt.toISOString(),
    updatedAt: account.updatedAt.toISOString(),
  };
}

/** Relações mínimas para exibir um lançamento sem N+1. */
export const transactionInclude = {
  account: { select: { id: true, name: true, type: true, color: true } },
  destinationAccount: { select: { id: true, name: true, type: true, color: true } },
  category: { select: { id: true, name: true, color: true, parentId: true } },
  tags: { include: { tag: { select: { id: true, name: true, color: true } } } },
} satisfies Prisma.TransactionInclude;

export type TransactionWithRelations = Prisma.TransactionGetPayload<{
  include: typeof transactionInclude;
}>;

function toAccountRef(
  account: { id: string; name: string; type: string; color: string | null } | null,
): AccountRefDto | null {
  if (!account) return null;
  return {
    id: account.id,
    name: account.name,
    type: account.type as AccountRefDto['type'],
    color: account.color,
  };
}

export function toTransactionDto(tx: TransactionWithRelations, today: Date): TransactionDto {
  return {
    id: tx.id,
    type: tx.type,
    description: tx.description,
    amountCents: Number(tx.amountCents),
    date: toISO(tx.date),
    dueDate: tx.dueDate ? toISO(tx.dueDate) : null,
    paidAt: tx.paidAt ? tx.paidAt.toISOString() : null,
    status: deriveStatus({ paidAt: tx.paidAt, dueDate: tx.dueDate, date: tx.date }, today),
    accountId: tx.accountId,
    destinationAccountId: tx.destinationAccountId,
    account: toAccountRef(tx.account) as AccountRefDto,
    destinationAccount: toAccountRef(tx.destinationAccount),
    category: tx.category
      ? {
          id: tx.category.id,
          name: tx.category.name,
          color: tx.category.color,
          parentId: tx.category.parentId,
        }
      : null,
    paymentMethod: tx.paymentMethod,
    notes: tx.notes,
    installmentNumber: tx.installmentNumber,
    installmentTotal: tx.installmentTotal,
    tags: tx.tags.map(({ tag }) => ({ id: tag.id, name: tag.name, color: tag.color })),
    createdAt: tx.createdAt.toISOString(),
    updatedAt: tx.updatedAt.toISOString(),
  };
}
