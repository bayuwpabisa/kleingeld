import { eq } from "drizzle-orm";

// Relative, not "@/": db/seed.ts runs this file with tsx, outside Next.
import { todayInJakarta } from "../../lib/date";
import { defaultCategoriesFor } from "../default-categories";
import { bills, budgets, categories, transactions, users } from "../schema";
import type { AppDb } from "../types";
import { buildDemoBills } from "./build-demo-bills";
import { buildDemoBudgets } from "./build-demo-budgets";
import { buildDemoTransactions } from "./build-demo-transactions";
import { DEMO_CUSTOM_CATEGORIES, DEMO_USER } from "./demo-user";

/**
 * Resets the demo account to fresh data: about six months of transactions
 * up to `today`, bills with the transactions that paid them, and budgets
 * sized from this month's spending. Safe to run again (the demo login and a
 * daily job will call it); the user row is kept, so its sessions survive a
 * reset.
 */
export async function seedDemoUser(db: AppDb, today = todayInJakarta()) {
  return db.transaction(async (tx) => {
    await tx
      .insert(users)
      .values({ ...DEMO_USER, emailVerified: true })
      .onConflictDoUpdate({
        target: users.id,
        set: { name: DEMO_USER.name, email: DEMO_USER.email },
      });

    // Payments before their bills, bills before their categories. Budgets go
    // with their categories (ON DELETE CASCADE).
    await tx.delete(transactions).where(eq(transactions.userId, DEMO_USER.id));
    await tx.delete(bills).where(eq(bills.userId, DEMO_USER.id));
    await tx.delete(categories).where(eq(categories.userId, DEMO_USER.id));

    const insertedCategories = await tx
      .insert(categories)
      .values([
        ...defaultCategoriesFor(DEMO_USER.id),
        ...DEMO_CUSTOM_CATEGORIES.map((c) => ({
          ...c,
          userId: DEMO_USER.id,
          isDefault: false,
        })),
      ])
      .returning({
        id: categories.id,
        name: categories.name,
        type: categories.type,
      });

    const rows = buildDemoTransactions({
      today,
      categories: insertedCategories,
    });
    const demoBills = buildDemoBills({
      today,
      categories: insertedCategories,
    });

    const insertedBills = await tx
      .insert(bills)
      .values(
        demoBills.bills.map((bill) => ({ ...bill, userId: DEMO_USER.id })),
      )
      .returning({ id: bills.id, name: bills.name });
    const billIdOf = new Map(insertedBills.map((b) => [b.name, b.id]));
    const payments = demoBills.payments.map(
      ({ billName, billPeriod, ...row }) => {
        const billId = billIdOf.get(billName);
        if (!billId) throw new Error(`Demo bill "${billName}" is missing`);
        return { ...row, billId, billPeriod };
      },
    );

    await tx
      .insert(transactions)
      .values(
        [...rows, ...payments].map((row) => ({ ...row, userId: DEMO_USER.id })),
      );

    const budgetRows = buildDemoBudgets({
      today,
      categories: insertedCategories,
      transactions: [...rows, ...demoBills.payments],
    });
    await tx
      .insert(budgets)
      .values(budgetRows.map((row) => ({ ...row, userId: DEMO_USER.id })));

    return {
      today,
      categories: insertedCategories.length,
      transactions: rows.length + payments.length,
      bills: insertedBills.length,
      budgets: budgetRows.length,
    };
  });
}
