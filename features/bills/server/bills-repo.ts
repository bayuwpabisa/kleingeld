import { and, eq } from "drizzle-orm";

import { bills, categories, transactions } from "@/db/schema";
import type { AppDb, DbExecutor } from "@/db/types";
import { getTransaction } from "@/features/transactions/server/transactions-repo";
import type {
  BillInput,
  BillPayment,
  BillPaymentInput,
  BillStatus,
  BillUpdate,
} from "@/schemas/bill";
import type { TransactionDto } from "@/schemas/transaction";

import {
  billSchedule,
  byDueDate,
  firstPeriodFor,
  lastPeriodOf,
} from "../bill-schedule";

// Server only. Every function takes the signed-in user's id and scopes each
// query to it; another user's bill looks exactly like one that does not
// exist. A payment is the transaction that points to a bill and a month
// (`transactions.billId` + `billPeriod`); there is no payments table.

export type CategoryProblem = "category_not_found" | "category_not_expense";

export type UpdateProblem =
  | "not_found"
  | CategoryProblem
  /** Installment fields sent for a monthly bill. */
  | "not_installment"
  /** As many installments paid before as there are in all. */
  | "paid_before_too_high"
  /** Fewer installments than the months already paid here. */
  | "below_payments";

export type PayProblem =
  | "not_found"
  /** The month is paid already, or an older one is still unpaid. */
  | "not_next"
  | "paid_off";

export type WriteResult<Data, Reason extends string> =
  { ok: true; data: Data } | { ok: false; reason: Reason };

const statusColumns = {
  id: bills.id,
  kind: bills.kind,
  name: bills.name,
  category: {
    id: categories.id,
    name: categories.name,
    icon: categories.icon,
  },
  amount: bills.amount,
  dueDay: bills.dueDay,
  firstPeriod: bills.firstPeriod,
  totalInstallments: bills.totalInstallments,
  paidBefore: bills.paidBefore,
};

const ownedBy = (userId: string, id: string) =>
  and(eq(bills.id, id), eq(bills.userId, userId));

/**
 * The user's payments per bill id, of one bill or of all. Both sides are
 * scoped to the user, so a row that somehow links another user's
 * transaction is never counted.
 */
async function paymentsByBill(
  db: DbExecutor,
  userId: string,
  onlyBill?: string,
): Promise<Map<string, BillPayment[]>> {
  const rows = await db
    .select({
      billId: transactions.billId,
      period: transactions.billPeriod,
      transactionId: transactions.id,
      amount: transactions.amount,
      date: transactions.date,
    })
    .from(transactions)
    .innerJoin(bills, eq(bills.id, transactions.billId))
    .where(
      and(
        eq(transactions.userId, userId),
        eq(bills.userId, userId),
        onlyBill ? eq(bills.id, onlyBill) : undefined,
      ),
    );

  const byBill = new Map<string, BillPayment[]>();
  for (const { billId, period, ...payment } of rows) {
    // The join and the `transactions_bill_link` check set both; this only
    // narrows the column types.
    if (!billId || !period) continue;
    const payments = byBill.get(billId) ?? [];
    payments.push({ period, ...payment });
    byBill.set(billId, payments);
  }
  return byBill;
}

async function findStatus(
  db: DbExecutor,
  userId: string,
  id: string,
  today: string,
): Promise<BillStatus | null> {
  const [row] = await db
    .select(statusColumns)
    .from(bills)
    .innerJoin(categories, eq(categories.id, bills.categoryId))
    .where(ownedBy(userId, id))
    .limit(1);
  if (!row) return null;
  const payments = (await paymentsByBill(db, userId, id)).get(id) ?? [];
  return { ...row, ...billSchedule(row, payments, today) };
}

/** A bill's category must be one of the user's expense categories. */
async function checkCategory(
  db: DbExecutor,
  userId: string,
  categoryId: string,
): Promise<CategoryProblem | null> {
  const [category] = await db
    .select({ type: categories.type })
    .from(categories)
    .where(and(eq(categories.id, categoryId), eq(categories.userId, userId)))
    .limit(1);
  if (!category) return "category_not_found";
  if (category.type !== "expense") return "category_not_expense";
  return null;
}

/**
 * The user's bills with their schedule on `today` ("YYYY-MM-DD"): earliest
 * due first, paid-off installments last (`byDueDate`).
 */
export async function listBillStatus(
  db: AppDb,
  userId: string,
  today: string,
): Promise<BillStatus[]> {
  const [rows, payments] = await Promise.all([
    db
      .select(statusColumns)
      .from(bills)
      .innerJoin(categories, eq(categories.id, bills.categoryId))
      .where(eq(bills.userId, userId)),
    paymentsByBill(db, userId),
  ]);
  return byDueDate(
    rows.map((row) => ({
      ...row,
      ...billSchedule(row, payments.get(row.id) ?? [], today),
    })),
  );
}

/**
 * Adds a bill. Its first month is the one whose due date is next from
 * `today` (the form has no start month).
 */
export function createBill(
  db: AppDb,
  userId: string,
  input: BillInput,
  today: string,
): Promise<WriteResult<BillStatus, CategoryProblem>> {
  return db.transaction(async (tx) => {
    const problem = await checkCategory(tx, userId, input.categoryId);
    if (problem) return { ok: false, reason: problem };

    const [created] = await tx
      .insert(bills)
      .values({
        userId,
        categoryId: input.categoryId,
        kind: input.kind,
        name: input.name,
        amount: input.amount,
        dueDay: input.dueDay,
        firstPeriod: firstPeriodFor(input.dueDay, today),
        totalInstallments: input.totalInstallments,
        paidBefore: input.paidBefore,
      })
      .returning({ id: bills.id });
    const data = created && (await findStatus(tx, userId, created.id, today));
    if (!data) throw new Error("The new bill could not be read back");
    return { ok: true, data };
  });
}

/**
 * Changes the given fields of one of the user's bills; the kind and the
 * first month stay. An installment must keep every month already paid here.
 */
export function updateBill(
  db: AppDb,
  userId: string,
  id: string,
  patch: BillUpdate,
  today: string,
): Promise<WriteResult<BillStatus, UpdateProblem>> {
  return db.transaction(async (tx) => {
    // Lock the row so the checks and the update see the same values.
    const [current] = await tx
      .select({
        kind: bills.kind,
        dueDay: bills.dueDay,
        firstPeriod: bills.firstPeriod,
        totalInstallments: bills.totalInstallments,
        paidBefore: bills.paidBefore,
      })
      .from(bills)
      .where(ownedBy(userId, id))
      .limit(1)
      .for("update");
    if (!current) return { ok: false, reason: "not_found" };

    if (patch.categoryId !== undefined) {
      const problem = await checkCategory(tx, userId, patch.categoryId);
      if (problem) return { ok: false, reason: problem };
    }

    const changesInstallments =
      patch.totalInstallments !== undefined || patch.paidBefore !== undefined;
    if (changesInstallments && current.kind === "monthly") {
      return { ok: false, reason: "not_installment" };
    }
    if (changesInstallments) {
      const plan = {
        ...current,
        totalInstallments: patch.totalInstallments ?? current.totalInstallments,
        paidBefore: patch.paidBefore ?? current.paidBefore,
      };
      if (
        plan.totalInstallments !== null &&
        plan.paidBefore >= plan.totalInstallments
      ) {
        return { ok: false, reason: "paid_before_too_high" };
      }
      // By month, not by count: a deleted payment leaves a gap, and the
      // months after it are still paid.
      const last = lastPeriodOf(plan);
      const payments = (await paymentsByBill(tx, userId, id)).get(id) ?? [];
      if (last !== null && payments.some((p) => p.period > last)) {
        return { ok: false, reason: "below_payments" };
      }
    }

    // Drizzle leaves out keys whose value is undefined, so only the given
    // fields change.
    await tx
      .update(bills)
      .set({
        name: patch.name,
        categoryId: patch.categoryId,
        amount: patch.amount,
        dueDay: patch.dueDay,
        totalInstallments: patch.totalInstallments,
        paidBefore: patch.paidBefore,
      })
      .where(ownedBy(userId, id));

    const data = await findStatus(tx, userId, id, today);
    if (!data) throw new Error("The updated bill could not be read back");
    return { ok: true, data };
  });
}

/**
 * True when a bill was deleted; false when the user has no such bill. Its
 * payments stay as plain transactions.
 */
export function deleteBill(
  db: AppDb,
  userId: string,
  id: string,
): Promise<boolean> {
  return db.transaction(async (tx) => {
    const [current] = await tx
      .select({ id: bills.id })
      .from(bills)
      .where(ownedBy(userId, id))
      .limit(1)
      .for("update");
    if (!current) return false;

    // The foreign key has no ON DELETE action, so the links go first.
    await tx
      .update(transactions)
      .set({ billId: null, billPeriod: null })
      .where(and(eq(transactions.billId, id), eq(transactions.userId, userId)));
    await tx.delete(bills).where(ownedBy(userId, id));
    return true;
  });
}

/**
 * Marks one month of a bill paid: adds an expense in the bill's category,
 * linked to the bill and the month. Only the oldest unpaid month can be
 * paid, so months are paid in order.
 */
export function payBill(
  db: AppDb,
  userId: string,
  id: string,
  input: BillPaymentInput,
): Promise<WriteResult<TransactionDto, PayProblem>> {
  return db.transaction(async (tx) => {
    // Locked, so two payments at once see each other's month.
    const [bill] = await tx
      .select({
        kind: bills.kind,
        name: bills.name,
        categoryId: bills.categoryId,
        dueDay: bills.dueDay,
        firstPeriod: bills.firstPeriod,
        totalInstallments: bills.totalInstallments,
        paidBefore: bills.paidBefore,
      })
      .from(bills)
      .where(ownedBy(userId, id))
      .limit(1)
      .for("update");
    if (!bill) return { ok: false, reason: "not_found" };

    const payments = (await paymentsByBill(tx, userId, id)).get(id) ?? [];
    // Which month is next does not depend on the date.
    const { next } = billSchedule(bill, payments, input.date);
    if (!next) return { ok: false, reason: "paid_off" };
    if (next.period !== input.period) return { ok: false, reason: "not_next" };

    const note =
      next.installment === null
        ? bill.name
        : `${bill.name} (angsuran ${next.installment}/${bill.totalInstallments})`;

    // The unique (billId, billPeriod) constraint is the last word.
    const [created] = await tx
      .insert(transactions)
      .values({
        userId,
        type: "expense",
        categoryId: bill.categoryId,
        amount: input.amount,
        date: input.date,
        note,
        billId: id,
        billPeriod: input.period,
      })
      .onConflictDoNothing({
        target: [transactions.billId, transactions.billPeriod],
      })
      .returning({ id: transactions.id });
    if (!created) return { ok: false, reason: "not_next" };

    const data = await getTransaction(tx, userId, created.id);
    if (!data) throw new Error("The payment could not be read back");
    return { ok: true, data };
  });
}
