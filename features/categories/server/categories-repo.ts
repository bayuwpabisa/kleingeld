import { and, count, eq } from "drizzle-orm";

import { bills, budgets, categories, transactions } from "@/db/schema";
import type { AppDb, AppTx, DbExecutor } from "@/db/types";
import type {
  CategoryDeleteResult,
  CategoryDto,
  CategoryInput,
  CategoryUpdate,
  CategoryUsage,
} from "@/schemas/category";
import type { TransactionType } from "@/schemas/transaction";

// Server only, scoped to the signed-in user like every other query: another
// user's category looks exactly like one that does not exist.
//
// Every write first locks the user's categories of the type it touches
// (`lockType`), so two requests at the same time cannot both take a name,
// both delete the last two categories of a type, or delete a category while
// it is the other one's replacement.

/**
 * Why a write was refused. The two that depend on the type carry it, so the
 * message can name it ("… kategori pengeluaran lain").
 */
export type CategoryProblem =
  | { reason: "not_found" }
  | { reason: "duplicate"; type: TransactionType }
  | { reason: "in_use" }
  | { reason: "last_of_type"; type: TransactionType }
  | { reason: "move_target_invalid" };

type Refused<Reason extends CategoryProblem["reason"]> = {
  ok: false;
} & Extract<CategoryProblem, { reason: Reason }>;

export type CategoryWriteResult<
  Reason extends CategoryProblem["reason"],
  Data = CategoryDto,
> = { ok: true; data: Data } | Refused<Reason>;

const typeOrder = { expense: 0, income: 1 } as const;
const byName = new Intl.Collator("id-ID").compare;

const dtoColumns = {
  id: categories.id,
  name: categories.name,
  type: categories.type,
  icon: categories.icon,
  isDefault: categories.isDefault,
};

const ownedBy = (userId: string, id: string) =>
  and(eq(categories.id, id), eq(categories.userId, userId));

/** Names are unique per user and type, whatever the letter case. */
const sameName = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/** The user's categories of `type`, locked until the transaction ends. */
function lockType(
  tx: AppTx,
  userId: string,
  type: TransactionType,
): Promise<CategoryDto[]> {
  return tx
    .select(dtoColumns)
    .from(categories)
    .where(and(eq(categories.userId, userId), eq(categories.type, type)))
    .for("update");
}

/** How many of the user's transactions and bills are in the category. */
async function countUses(
  tx: DbExecutor,
  userId: string,
  id: string,
): Promise<{ transactions: number; bills: number }> {
  const [[used], [billed]] = await Promise.all([
    tx
      .select({ n: count() })
      .from(transactions)
      .where(
        and(eq(transactions.userId, userId), eq(transactions.categoryId, id)),
      ),
    tx
      .select({ n: count() })
      .from(bills)
      .where(and(eq(bills.userId, userId), eq(bills.categoryId, id))),
  ]);
  return { transactions: used?.n ?? 0, bills: billed?.n ?? 0 };
}

/** The type of one of the user's categories, or null. */
async function typeOf(
  tx: DbExecutor,
  userId: string,
  id: string,
): Promise<TransactionType | null> {
  const [row] = await tx
    .select({ type: categories.type })
    .from(categories)
    .where(ownedBy(userId, id))
    .limit(1);
  return row?.type ?? null;
}

/**
 * The user's categories: expenses first (most transactions are expenses),
 * then by name. Sorted here, not in SQL, so the order does not depend on the
 * database's collation (Neon and PGlite differ).
 */
export async function listCategories(
  db: AppDb,
  userId: string,
): Promise<CategoryDto[]> {
  const rows = await db
    .select(dtoColumns)
    .from(categories)
    .where(eq(categories.userId, userId));

  return rows.sort(
    (a, b) => typeOrder[a.type] - typeOrder[b.type] || byName(a.name, b.name),
  );
}

/** Adds a category; its name may not be taken in its type yet. */
export function createCategory(
  db: AppDb,
  userId: string,
  input: CategoryInput,
): Promise<CategoryWriteResult<"duplicate">> {
  return db.transaction(async (tx) => {
    const sameType = await lockType(tx, userId, input.type);
    if (sameType.some((c) => sameName(c.name, input.name))) {
      return { ok: false, reason: "duplicate", type: input.type };
    }

    // The unique (user, type, name) constraint stays the last guard.
    const [created] = await tx
      .insert(categories)
      .values({ userId, ...input })
      .onConflictDoNothing({
        target: [categories.userId, categories.type, categories.name],
      })
      .returning(dtoColumns);
    if (!created) return { ok: false, reason: "duplicate", type: input.type };
    return { ok: true, data: created };
  });
}

/** Renames a category or changes its icon; the type stays. */
export function updateCategory(
  db: AppDb,
  userId: string,
  id: string,
  patch: CategoryUpdate,
): Promise<CategoryWriteResult<"not_found" | "duplicate">> {
  return db.transaction(async (tx) => {
    const type = await typeOf(tx, userId, id);
    if (!type) return { ok: false, reason: "not_found" };

    const sameType = await lockType(tx, userId, type);
    // Deleted between the two queries.
    if (!sameType.some((c) => c.id === id)) {
      return { ok: false, reason: "not_found" };
    }
    const { name } = patch;
    if (
      name !== undefined &&
      sameType.some((c) => c.id !== id && sameName(c.name, name))
    ) {
      return { ok: false, reason: "duplicate", type };
    }

    const [updated] = await tx
      .update(categories)
      .set(patch)
      .where(ownedBy(userId, id))
      .returning(dtoColumns);
    if (!updated) return { ok: false, reason: "not_found" };
    return { ok: true, data: updated };
  });
}

/** What deleting one of the user's categories touches, or null. */
export async function categoryUsage(
  db: AppDb,
  userId: string,
  id: string,
): Promise<CategoryUsage | null> {
  const type = await typeOf(db, userId, id);
  if (!type) return null;

  const [uses, [budget], [ofType]] = await Promise.all([
    countUses(db, userId, id),
    db
      .select({ amount: budgets.amount })
      .from(budgets)
      .where(and(eq(budgets.userId, userId), eq(budgets.categoryId, id)))
      .limit(1),
    db
      .select({ n: count() })
      .from(categories)
      .where(and(eq(categories.userId, userId), eq(categories.type, type))),
  ]);

  return {
    ...uses,
    budget: budget?.amount ?? null,
    lastOfType: (ofType?.n ?? 0) <= 1,
  };
}

/**
 * Deletes one of the user's categories; its budget goes with it. A used
 * category needs `moveTo`, another of the user's categories of the same
 * type: its transactions and bills move there in the same database
 * transaction (bill payments stay linked to their bill). The last category
 * of a type stays, so a transaction of that type can always be recorded.
 */
export function deleteCategory(
  db: AppDb,
  userId: string,
  id: string,
  moveTo?: string,
): Promise<
  CategoryWriteResult<
    "not_found" | "in_use" | "last_of_type" | "move_target_invalid",
    CategoryDeleteResult
  >
> {
  return db.transaction(async (tx) => {
    const type = await typeOf(tx, userId, id);
    if (!type) return { ok: false, reason: "not_found" };

    const sameType = await lockType(tx, userId, type);
    if (!sameType.some((c) => c.id === id)) {
      return { ok: false, reason: "not_found" };
    }
    if (sameType.length <= 1) {
      return { ok: false, reason: "last_of_type", type };
    }

    const uses = await countUses(tx, userId, id);
    const inUse = uses.transactions > 0 || uses.bills > 0;
    if (inUse && moveTo === undefined) return { ok: false, reason: "in_use" };

    let to: CategoryDto | null = null;
    if (moveTo !== undefined) {
      to = sameType.find((c) => c.id === moveTo && c.id !== id) ?? null;
      if (!to) return { ok: false, reason: "move_target_invalid" };
    }

    let moved = { transactions: 0, bills: 0 };
    if (to && inUse) {
      const [movedTransactions, movedBills] = await Promise.all([
        tx
          .update(transactions)
          .set({ categoryId: to.id })
          .where(
            and(
              eq(transactions.userId, userId),
              eq(transactions.categoryId, id),
            ),
          )
          .returning({ id: transactions.id }),
        tx
          .update(bills)
          .set({ categoryId: to.id })
          .where(and(eq(bills.userId, userId), eq(bills.categoryId, id)))
          .returning({ id: bills.id }),
      ]);
      moved = {
        transactions: movedTransactions.length,
        bills: movedBills.length,
      };
    }

    await tx.delete(categories).where(ownedBy(userId, id));
    return { ok: true, data: { moved, to } };
  });
}
