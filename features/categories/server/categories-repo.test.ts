/**
 * @jest-environment node
 */
import { and, eq } from "drizzle-orm";

import { bills, budgets, categories, transactions } from "@/db/schema";
import {
  createTestDb,
  createTestUser,
  resetTestDb,
  TEST_DB_TIMEOUT,
  type TestDb,
} from "@/db/testing/test-db";

import {
  categoryUsage,
  createCategory,
  deleteCategory,
  listCategories,
  updateCategory,
} from "./categories-repo";

// Real SQL (PGlite): a missing `userId` condition or a move outside the
// database transaction would pass a mocked test, but fails here.

let db: TestDb;

beforeAll(async () => {
  db = await createTestDb();
}, TEST_DB_TIMEOUT);

afterAll(async () => {
  await db.close();
});

type TestUser = Awaited<ReturnType<typeof createTestUser>>;
let alice: TestUser;
let bob: TestUser;

beforeEach(async () => {
  await resetTestDb(db);
  alice = await createTestUser(db, "alice");
  bob = await createTestUser(db, "bob");
});

const MISSING_ID = "3f1c2b4e-8a7d-4c5e-9f60-1a2b3c4d5e6f";

async function spend(user: TestUser, categoryId: string, amount = 50_000) {
  const [row] = await db
    .insert(transactions)
    .values({
      userId: user.id,
      categoryId,
      type: "expense",
      amount,
      date: "2026-11-10",
    })
    .returning();
  if (!row) throw new Error("insert failed");
  return row;
}

/** A monthly bill in `categoryId` with October paid. */
async function billWithPayment(user: TestUser, categoryId: string) {
  const [bill] = await db
    .insert(bills)
    .values({
      userId: user.id,
      categoryId,
      kind: "monthly",
      name: "Listrik",
      amount: 300_000,
      dueDay: 5,
      firstPeriod: "2026-10",
    })
    .returning();
  if (!bill) throw new Error("insert failed");
  const [payment] = await db
    .insert(transactions)
    .values({
      userId: user.id,
      categoryId,
      type: "expense",
      amount: 300_000,
      date: "2026-10-05",
      billId: bill.id,
      billPeriod: "2026-10",
    })
    .returning();
  if (!payment) throw new Error("insert failed");
  return { bill, payment };
}

async function addBudget(user: TestUser, categoryId: string, amount: number) {
  await db.insert(budgets).values({ userId: user.id, categoryId, amount });
}

async function categoryRow(id: string) {
  const [row] = await db.select().from(categories).where(eq(categories.id, id));
  return row;
}

async function categoryIdsOf(table: typeof transactions | typeof bills) {
  const rows = await db
    .select({ id: table.id, categoryId: table.categoryId })
    .from(table);
  return Object.fromEntries(rows.map((row) => [row.id, row.categoryId]));
}

async function budgetOf(categoryId: string) {
  const [row] = await db
    .select({ amount: budgets.amount })
    .from(budgets)
    .where(eq(budgets.categoryId, categoryId));
  return row?.amount ?? null;
}

/** Leaves `user` with only one income category, Gaji. */
async function keepOnlyGaji(user: TestUser) {
  for (const name of ["Freelance", "Lainnya"]) {
    await db
      .delete(categories)
      .where(
        and(
          eq(categories.userId, user.id),
          eq(categories.id, user.byName(name).id),
        ),
      );
  }
}

describe("listCategories", () => {
  it("lists only the user's own categories, expenses first, then by name", async () => {
    await db.insert(categories).values({
      userId: "alice",
      name: "Kopi & jajan",
      type: "expense",
      icon: "coffee",
    });

    const list = await listCategories(db, "alice");

    expect(list.every((c) => c.id && c.name && c.icon)).toBe(true);
    expect(list.map((c) => `${c.type}:${c.name}`)).toEqual([
      "expense:Belanja",
      "expense:Hiburan",
      "expense:Kesehatan",
      "expense:Kopi & jajan",
      "expense:Makan",
      "expense:Tagihan",
      "expense:Transport",
      "income:Freelance",
      "income:Gaji",
      "income:Lainnya",
    ]);
  });

  it("says which categories are defaults and returns nothing else", async () => {
    await createCategory(db, "alice", {
      name: "Rumah",
      type: "expense",
      icon: "house",
    });

    const list = await listCategories(db, "alice");

    expect(Object.keys(list[0] ?? {}).sort()).toEqual([
      "icon",
      "id",
      "isDefault",
      "name",
      "type",
    ]);
    expect(list.find((c) => c.name === "Makan")?.isDefault).toBe(true);
    expect(list.find((c) => c.name === "Rumah")?.isDefault).toBe(false);
  });

  it("returns nothing for a user without categories", async () => {
    expect(await listCategories(db, "nobody")).toEqual([]);
  });
});

describe("createCategory", () => {
  it("adds a category of the user's own", async () => {
    const result = await createCategory(db, "alice", {
      name: "Rumah",
      type: "expense",
      icon: "house",
    });

    expect(result).toStrictEqual({
      ok: true,
      data: {
        id: expect.any(String),
        name: "Rumah",
        type: "expense",
        icon: "house",
        isDefault: false,
      },
    });
    const names = (await listCategories(db, "alice")).map((c) => c.name);
    expect(names).toContain("Rumah");
    expect((await listCategories(db, "bob")).map((c) => c.name)).not.toContain(
      "Rumah",
    );
  });

  it("refuses a name the type already has, in any letter case", async () => {
    for (const name of ["Makan", "makan", "MAKAN"]) {
      expect(
        await createCategory(db, "alice", {
          name,
          type: "expense",
          icon: "house",
        }),
      ).toStrictEqual({ ok: false, reason: "duplicate", type: "expense" });
    }
    const makan = (await listCategories(db, "alice")).filter(
      (c) => c.name.toLowerCase() === "makan",
    );
    expect(makan).toHaveLength(1);
  });

  it("allows the same name in the other type and for another user", async () => {
    const income = await createCategory(db, "alice", {
      name: "Makan",
      type: "income",
      icon: "utensils",
    });
    expect(income.ok).toBe(true);

    await createCategory(db, "alice", {
      name: "Rumah",
      type: "expense",
      icon: "house",
    });
    const bobs = await createCategory(db, "bob", {
      name: "Rumah",
      type: "expense",
      icon: "house",
    });
    expect(bobs.ok).toBe(true);
  });
});

describe("updateCategory", () => {
  it("changes the name and the icon", async () => {
    const makan = alice.byName("Makan");

    const result = await updateCategory(db, "alice", makan.id, {
      name: "Makan di luar",
      icon: "coffee",
    });

    expect(result).toStrictEqual({
      ok: true,
      data: {
        id: makan.id,
        name: "Makan di luar",
        type: "expense",
        icon: "coffee",
        isDefault: true,
      },
    });
    expect(await categoryRow(makan.id)).toMatchObject({
      name: "Makan di luar",
      icon: "coffee",
    });
  });

  it("lets a category change the letter case of its own name", async () => {
    const result = await updateCategory(db, "alice", alice.byName("Makan").id, {
      name: "MAKAN",
    });
    expect(result).toMatchObject({ ok: true, data: { name: "MAKAN" } });
  });

  it("refuses the name of another category of the same type", async () => {
    const makan = alice.byName("Makan");

    expect(
      await updateCategory(db, "alice", makan.id, { name: "transport" }),
    ).toStrictEqual({ ok: false, reason: "duplicate", type: "expense" });
    expect((await categoryRow(makan.id))?.name).toBe("Makan");

    expect(
      await updateCategory(db, "alice", makan.id, { name: "Gaji" }),
    ).toMatchObject({ ok: true, data: { name: "Gaji" } });
  });

  it("keeps an icon from before the curated list when only the name changes", async () => {
    const [old] = await db
      .insert(categories)
      .values({ userId: "alice", name: "Film", type: "expense", icon: "film" })
      .returning();
    if (!old) throw new Error("insert failed");

    const result = await updateCategory(db, "alice", old.id, {
      name: "Bioskop",
    });

    expect(result).toMatchObject({
      ok: true,
      data: { name: "Bioskop", icon: "film" },
    });
  });

  it("treats another user's category like one that does not exist", async () => {
    const bobsMakan = bob.byName("Makan");

    expect(
      await updateCategory(db, "alice", bobsMakan.id, { name: "Punyaku" }),
    ).toStrictEqual({ ok: false, reason: "not_found" });
    expect((await categoryRow(bobsMakan.id))?.name).toBe("Makan");
    expect(
      await updateCategory(db, "alice", MISSING_ID, { name: "Punyaku" }),
    ).toStrictEqual({ ok: false, reason: "not_found" });
  });
});

describe("categoryUsage", () => {
  it("counts the user's transactions, bills and budget in the category", async () => {
    const makan = alice.byName("Makan");
    await spend(alice, makan.id);
    await spend(alice, makan.id);
    await billWithPayment(alice, makan.id);
    await addBudget(alice, makan.id, 1_500_000);
    await spend(bob, bob.byName("Makan").id);

    expect(await categoryUsage(db, "alice", makan.id)).toStrictEqual({
      transactions: 3,
      bills: 1,
      budget: 1_500_000,
      lastOfType: false,
    });
  });

  it("reports an unused category", async () => {
    expect(
      await categoryUsage(db, "alice", alice.byName("Hiburan").id),
    ).toStrictEqual({
      transactions: 0,
      bills: 0,
      budget: null,
      lastOfType: false,
    });
  });

  it("says when the category is the last of its type", async () => {
    await keepOnlyGaji(alice);
    expect(
      await categoryUsage(db, "alice", alice.byName("Gaji").id),
    ).toMatchObject({ lastOfType: true });
    expect(await categoryUsage(db, "bob", bob.byName("Gaji").id)).toMatchObject(
      {
        lastOfType: false,
      },
    );
  });

  it("returns null for another user's category or a missing one", async () => {
    expect(await categoryUsage(db, "alice", bob.byName("Makan").id)).toBeNull();
    expect(await categoryUsage(db, "alice", MISSING_ID)).toBeNull();
  });
});

describe("deleteCategory", () => {
  it("deletes an unused category together with its budget", async () => {
    const hiburan = alice.byName("Hiburan");
    await addBudget(alice, hiburan.id, 200_000);

    expect(await deleteCategory(db, "alice", hiburan.id)).toStrictEqual({
      ok: true,
      data: { moved: { transactions: 0, bills: 0 }, to: null },
    });
    expect(await categoryRow(hiburan.id)).toBeUndefined();
    expect(await budgetOf(hiburan.id)).toBeNull();
  });

  it("refuses to delete a used category without a replacement", async () => {
    const makan = alice.byName("Makan");
    const spent = await spend(alice, makan.id);
    await addBudget(alice, makan.id, 1_500_000);

    expect(await deleteCategory(db, "alice", makan.id)).toStrictEqual({
      ok: false,
      reason: "in_use",
    });
    expect(await categoryRow(makan.id)).toBeDefined();
    expect((await categoryIdsOf(transactions))[spent.id]).toBe(makan.id);
    expect(await budgetOf(makan.id)).toBe(1_500_000);
  });

  it("refuses a category used only by a bill", async () => {
    const tagihan = alice.byName("Tagihan");
    await db.insert(bills).values({
      userId: "alice",
      categoryId: tagihan.id,
      kind: "monthly",
      name: "Internet",
      amount: 400_000,
      dueDay: 10,
      firstPeriod: "2026-11",
    });

    expect(await deleteCategory(db, "alice", tagihan.id)).toStrictEqual({
      ok: false,
      reason: "in_use",
    });
  });

  it("moves transactions and bills to the replacement, keeping bill payments linked", async () => {
    const tagihan = alice.byName("Tagihan");
    const belanja = alice.byName("Belanja");
    const spent = await spend(alice, tagihan.id);
    const { bill, payment } = await billWithPayment(alice, tagihan.id);
    await addBudget(alice, tagihan.id, 900_000);
    await addBudget(alice, belanja.id, 700_000);
    const bobsSpent = await spend(bob, bob.byName("Tagihan").id);

    const result = await deleteCategory(db, "alice", tagihan.id, belanja.id);

    expect(result).toStrictEqual({
      ok: true,
      data: {
        moved: { transactions: 2, bills: 1 },
        to: {
          id: belanja.id,
          name: "Belanja",
          type: "expense",
          icon: "shopping-bag",
          isDefault: true,
        },
      },
    });
    expect(await categoryRow(tagihan.id)).toBeUndefined();
    const transactionCategories = await categoryIdsOf(transactions);
    expect(transactionCategories[spent.id]).toBe(belanja.id);
    expect(transactionCategories[payment.id]).toBe(belanja.id);
    expect(transactionCategories[bobsSpent.id]).toBe(bob.byName("Tagihan").id);
    expect((await categoryIdsOf(bills))[bill.id]).toBe(belanja.id);
    const [link] = await db
      .select({
        billId: transactions.billId,
        billPeriod: transactions.billPeriod,
      })
      .from(transactions)
      .where(eq(transactions.id, payment.id));
    expect(link).toStrictEqual({ billId: bill.id, billPeriod: "2026-10" });
    expect(await budgetOf(tagihan.id)).toBeNull();
    expect(await budgetOf(belanja.id)).toBe(700_000);
  });

  it("refuses a replacement that is not another category of the same type of the user's own", async () => {
    const makan = alice.byName("Makan");
    const spent = await spend(alice, makan.id);
    const targets = {
      income: alice.byName("Gaji").id,
      itself: makan.id,
      bobs: bob.byName("Transport").id,
      missing: MISSING_ID,
    };

    for (const [why, moveTo] of Object.entries(targets)) {
      expect([
        why,
        await deleteCategory(db, "alice", makan.id, moveTo),
      ]).toStrictEqual([why, { ok: false, reason: "move_target_invalid" }]);
    }
    expect(await categoryRow(makan.id)).toBeDefined();
    expect((await categoryIdsOf(transactions))[spent.id]).toBe(makan.id);
  });

  it("checks the replacement of an unused category too", async () => {
    const hiburan = alice.byName("Hiburan");

    expect(
      await deleteCategory(db, "alice", hiburan.id, alice.byName("Gaji").id),
    ).toStrictEqual({ ok: false, reason: "move_target_invalid" });
    expect(await categoryRow(hiburan.id)).toBeDefined();
  });

  it("refuses to delete the last category of a type, used or not", async () => {
    await keepOnlyGaji(alice);
    const gaji = alice.byName("Gaji");

    expect(await deleteCategory(db, "alice", gaji.id)).toStrictEqual({
      ok: false,
      reason: "last_of_type",
      type: "income",
    });
    await db.insert(transactions).values({
      userId: "alice",
      categoryId: gaji.id,
      type: "income",
      amount: 8_000_000,
      date: "2026-11-25",
    });
    expect(
      await deleteCategory(db, "alice", gaji.id, alice.byName("Makan").id),
    ).toStrictEqual({ ok: false, reason: "last_of_type", type: "income" });
    expect(await categoryRow(gaji.id)).toBeDefined();
  });

  it("treats another user's category like one that does not exist", async () => {
    const bobsHiburan = bob.byName("Hiburan");

    expect(await deleteCategory(db, "alice", bobsHiburan.id)).toStrictEqual({
      ok: false,
      reason: "not_found",
    });
    expect(await categoryRow(bobsHiburan.id)).toBeDefined();
    expect(await deleteCategory(db, "alice", MISSING_ID)).toStrictEqual({
      ok: false,
      reason: "not_found",
    });
  });
});
