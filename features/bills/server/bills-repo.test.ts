/**
 * @jest-environment node
 */
import { eq, inArray } from "drizzle-orm";

import { bills, transactions } from "@/db/schema";
import {
  createTestDb,
  createTestUser,
  resetTestDb,
  TEST_DB_TIMEOUT,
  type TestDb,
} from "@/db/testing/test-db";
import {
  createTransaction,
  deleteTransaction,
  listTransactions,
  updateTransaction,
} from "@/features/transactions/server/transactions-repo";
import type { BillInput, BillStatus } from "@/schemas/bill";

import {
  createBill,
  deleteBill,
  listBillStatus,
  payBill,
  restoreBill,
  updateBill,
} from "./bills-repo";

// Real SQL (PGlite): a missing `userId` condition or a payment check that
// only works in a mock fails here.

let db: TestDb;

beforeAll(async () => {
  db = await createTestDb();
}, TEST_DB_TIMEOUT);

afterAll(async () => {
  await db.close();
});

let alice: Awaited<ReturnType<typeof createTestUser>>;
let bob: Awaited<ReturnType<typeof createTestUser>>;

beforeEach(async () => {
  await resetTestDb(db);
  alice = await createTestUser(db, "alice");
  bob = await createTestUser(db, "bob");
});

const TAGIHAN = { name: "Tagihan", icon: "receipt" };

function internet(user: typeof alice): BillInput {
  return {
    kind: "monthly",
    name: "Internet rumah",
    categoryId: user.byName("Tagihan").id,
    amount: 330_000,
    dueDay: 5,
    totalInstallments: null,
    paidBefore: 0,
  };
}

function laptop(user: typeof alice, totalInstallments = 12): BillInput {
  return {
    kind: "installment",
    name: "Cicilan laptop",
    categoryId: user.byName("Belanja").id,
    amount: 600_000,
    dueDay: 12,
    totalInstallments,
    paidBefore: 3,
  };
}

/** Adds a bill as if it was added on `today`. */
async function bill(
  user: typeof alice,
  input: BillInput,
  today = "2026-10-01",
): Promise<BillStatus> {
  const result = await createBill(db, user.id, input, today);
  if (!result.ok) throw new Error(`create failed: ${result.reason}`);
  return result.data;
}

async function pay(
  user: typeof alice,
  id: string,
  period: string,
  amount = 330_000,
) {
  const result = await payBill(db, user.id, id, {
    period,
    date: `${period}-06`,
    amount,
  });
  if (!result.ok) throw new Error(`pay failed: ${result.reason}`);
  return result.data;
}

async function billRow(id: string) {
  const [row] = await db.select().from(bills).where(eq(bills.id, id));
  return row;
}

async function statusOf(user: typeof alice, id: string, today: string) {
  const rows = await listBillStatus(db, user.id, today);
  return rows.find((row) => row.id === id);
}

describe("listBillStatus", () => {
  it("lists the user's bills with their schedule", async () => {
    const created = await bill(alice, internet(alice), "2026-11-03");

    expect(await listBillStatus(db, alice.id, "2026-11-03")).toStrictEqual([
      {
        id: created.id,
        kind: "monthly",
        name: "Internet rumah",
        category: { id: alice.byName("Tagihan").id, ...TAGIHAN },
        amount: 330_000,
        dueDay: 5,
        firstPeriod: "2026-11",
        totalInstallments: null,
        paidBefore: 0,
        paidCount: 0,
        next: { period: "2026-11", dueDate: "2026-11-05", installment: null },
        overdueCount: 0,
        thisMonth: { period: "2026-11", dueDate: "2026-11-05", payment: null },
      },
    ]);
  });

  it("counts the payments linked to each bill", async () => {
    const created = await bill(alice, internet(alice));
    const october = await pay(alice, created.id, "2026-10", 335_000);

    const inOctober = await statusOf(alice, created.id, "2026-10-20");
    expect(inOctober).toMatchObject({
      paidCount: 1,
      next: { period: "2026-11" },
      thisMonth: {
        period: "2026-10",
        payment: {
          period: "2026-10",
          transactionId: october.id,
          amount: 335_000,
          date: "2026-10-06",
        },
      },
    });

    // November's due date has passed without a payment.
    const inDecember = await statusOf(alice, created.id, "2026-12-01");
    expect(inDecember).toMatchObject({
      paidCount: 1,
      next: { period: "2026-11", dueDate: "2026-11-05" },
      overdueCount: 1,
      thisMonth: { period: "2026-12", payment: null },
    });
  });

  it("shows only the user's own bills and payments", async () => {
    const alices = await bill(alice, internet(alice));
    await bill(bob, internet(bob));
    // The API never links another user's transaction to a bill; the query
    // must still not count such a row.
    await db.insert(transactions).values({
      userId: bob.id,
      categoryId: bob.byName("Tagihan").id,
      type: "expense",
      amount: 330_000,
      date: "2026-10-05",
      billId: alices.id,
      billPeriod: "2026-10",
    });

    const rows = await listBillStatus(db, alice.id, "2026-10-20");
    expect(rows.map((row) => [row.id, row.paidCount])).toEqual([
      [alices.id, 0],
    ]);
  });

  it("lists the earliest due first", async () => {
    await bill(alice, laptop(alice));
    await bill(alice, internet(alice));
    const rows = await listBillStatus(db, alice.id, "2026-10-01");
    expect(rows.map((row) => row.name)).toEqual([
      "Internet rumah",
      "Cicilan laptop",
    ]);
  });
});

describe("createBill", () => {
  it.each([
    // The due date is still ahead this month.
    [30, "2026-11"],
    [28, "2026-11"],
    // It has passed, so the first month is the next one.
    [5, "2026-12"],
  ])("starts a bill due on day %i in %s", async (dueDay, firstPeriod) => {
    const created = await bill(
      alice,
      { ...internet(alice), dueDay },
      "2026-11-28",
    );
    expect(created.firstPeriod).toBe(firstPeriod);
    expect((await billRow(created.id))?.firstPeriod).toBe(firstPeriod);
  });

  it("adds an installment that counts those paid before", async () => {
    const result = await createBill(db, alice.id, laptop(alice), "2026-11-28");
    expect(result).toStrictEqual({
      ok: true,
      data: {
        id: expect.any(String),
        kind: "installment",
        name: "Cicilan laptop",
        category: {
          id: alice.byName("Belanja").id,
          name: "Belanja",
          icon: "shopping-bag",
        },
        amount: 600_000,
        dueDay: 12,
        firstPeriod: "2026-12",
        totalInstallments: 12,
        paidBefore: 3,
        paidCount: 3,
        next: { period: "2026-12", dueDate: "2026-12-12", installment: 4 },
        overdueCount: 0,
        thisMonth: null,
      },
    });
    expect((await billRow(result.ok ? result.data.id : ""))?.userId).toBe(
      "alice",
    );
  });

  it.each([
    ["another user's category", () => bob.byName("Tagihan").id],
    [
      "a category that does not exist",
      () => "0b6e5f00-0000-4000-8000-0000000000aa",
    ],
  ])("refuses %s", async (_name, categoryId) => {
    const result = await createBill(
      db,
      alice.id,
      { ...internet(alice), categoryId: categoryId() },
      "2026-11-28",
    );
    expect(result).toStrictEqual({ ok: false, reason: "category_not_found" });
    expect(await db.select().from(bills)).toHaveLength(0);
  });

  it("refuses an income category", async () => {
    const result = await createBill(
      db,
      alice.id,
      { ...internet(alice), categoryId: alice.byName("Gaji").id },
      "2026-11-28",
    );
    expect(result).toStrictEqual({ ok: false, reason: "category_not_expense" });
    expect(await db.select().from(bills)).toHaveLength(0);
  });
});

describe("updateBill", () => {
  it("changes the given fields and keeps the kind and first month", async () => {
    const created = await bill(alice, internet(alice));
    const result = await updateBill(
      db,
      alice.id,
      created.id,
      {
        name: "Internet kantor",
        amount: 350_000,
        dueDay: 31,
        categoryId: alice.byName("Hiburan").id,
      },
      "2026-11-28",
    );

    expect(result).toStrictEqual({
      ok: true,
      data: {
        ...created,
        name: "Internet kantor",
        amount: 350_000,
        dueDay: 31,
        category: {
          id: alice.byName("Hiburan").id,
          name: "Hiburan",
          icon: "clapperboard",
        },
        // As of 28 Nov: October is late, November is due on the 30th.
        next: { period: "2026-10", dueDate: "2026-10-31", installment: null },
        overdueCount: 1,
        thisMonth: { period: "2026-11", dueDate: "2026-11-30", payment: null },
      },
    });
    expect(await billRow(created.id)).toMatchObject({
      kind: "monthly",
      firstPeriod: "2026-10",
      name: "Internet kantor",
    });
  });

  it("changes the installments of an installment", async () => {
    const created = await bill(alice, laptop(alice));
    const result = await updateBill(
      db,
      alice.id,
      created.id,
      { totalInstallments: 24, paidBefore: 5 },
      "2026-10-01",
    );
    expect(result.ok && result.data).toMatchObject({
      totalInstallments: 24,
      paidBefore: 5,
      paidCount: 5,
      next: { period: "2026-10", installment: 6 },
    });
  });

  it("does not touch another user's bill", async () => {
    const bobs = await bill(bob, internet(bob));
    const result = await updateBill(
      db,
      alice.id,
      bobs.id,
      { amount: 1 },
      "2026-11-28",
    );
    expect(result).toStrictEqual({ ok: false, reason: "not_found" });
    expect((await billRow(bobs.id))?.amount).toBe(330_000);
  });

  it.each([
    ["another user's", () => bob.byName("Tagihan").id, "category_not_found"],
    ["an income", () => alice.byName("Gaji").id, "category_not_expense"],
  ])("refuses %s category", async (_name, categoryId, reason) => {
    const created = await bill(alice, internet(alice));
    const result = await updateBill(
      db,
      alice.id,
      created.id,
      { categoryId: categoryId() },
      "2026-11-28",
    );
    expect(result).toStrictEqual({ ok: false, reason });
    expect((await billRow(created.id))?.categoryId).toBe(
      alice.byName("Tagihan").id,
    );
  });

  it.each([
    ["totalInstallments", { totalInstallments: 12 }],
    ["paidBefore", { paidBefore: 0 }],
  ])("refuses %s on a monthly bill", async (_field, patch) => {
    const created = await bill(alice, internet(alice));
    const result = await updateBill(
      db,
      alice.id,
      created.id,
      patch,
      "2026-11-28",
    );
    expect(result).toStrictEqual({ ok: false, reason: "not_installment" });
    expect(await billRow(created.id)).toMatchObject({
      totalInstallments: null,
      paidBefore: 0,
    });
  });

  it.each([
    ["more paid before than the saved total", { paidBefore: 12 }],
    ["a total at the saved paid before", { totalInstallments: 3 }],
  ])("refuses %s", async (_name, patch) => {
    const created = await bill(alice, laptop(alice));
    const result = await updateBill(
      db,
      alice.id,
      created.id,
      patch,
      "2026-11-28",
    );
    expect(result).toStrictEqual({
      ok: false,
      reason: "paid_before_too_high",
    });
    expect(await billRow(created.id)).toMatchObject({
      totalInstallments: 12,
      paidBefore: 3,
    });
  });

  it.each([
    // 3 paid before + October and November paid here = 5.
    ["a total below what is paid", { totalInstallments: 4 }],
    // 9 + 2 = 11 of 10.
    [
      "a paid before that pushes past the total",
      {
        totalInstallments: 10,
        paidBefore: 9,
      },
    ],
  ])("refuses %s", async (_name, patch) => {
    const created = await bill(alice, laptop(alice));
    await pay(alice, created.id, "2026-10", 600_000);
    await pay(alice, created.id, "2026-11", 600_000);

    const result = await updateBill(
      db,
      alice.id,
      created.id,
      patch,
      "2026-11-28",
    );
    expect(result).toStrictEqual({ ok: false, reason: "below_payments" });
    expect(await billRow(created.id)).toMatchObject({
      totalInstallments: 12,
      paidBefore: 3,
    });
  });

  it("counts the months up to the last payment, not the payments", async () => {
    const created = await bill(alice, laptop(alice));
    await pay(alice, created.id, "2026-10", 600_000);
    const november = await pay(alice, created.id, "2026-11", 600_000);
    await pay(alice, created.id, "2026-12", 600_000);
    await deleteTransaction(db, alice.id, november.id);

    // 3 + 2 payments = 5, but December would be the 6th installment.
    const result = await updateBill(
      db,
      alice.id,
      created.id,
      { totalInstallments: 5 },
      "2026-12-20",
    );
    expect(result).toStrictEqual({ ok: false, reason: "below_payments" });
  });

  it("allows a total that the payments just fill", async () => {
    const created = await bill(alice, laptop(alice));
    await pay(alice, created.id, "2026-10", 600_000);
    await pay(alice, created.id, "2026-11", 600_000);

    const result = await updateBill(
      db,
      alice.id,
      created.id,
      { totalInstallments: 5 },
      "2026-11-28",
    );
    expect(result.ok && result.data).toMatchObject({
      paidCount: 5,
      next: null,
    });
  });
});

describe("deleteBill", () => {
  it("removes the bill and keeps its payments without the link", async () => {
    const created = await bill(alice, internet(alice));
    const october = await pay(alice, created.id, "2026-10");

    expect(await deleteBill(db, alice.id, created.id)).toStrictEqual({
      id: created.id,
      kind: "monthly",
      name: "Internet rumah",
      categoryId: alice.byName("Tagihan").id,
      amount: 330_000,
      dueDay: 5,
      firstPeriod: "2026-10",
      totalInstallments: null,
      paidBefore: 0,
      payments: [{ transactionId: october.id, period: "2026-10" }],
    });

    expect(await billRow(created.id)).toBeUndefined();
    const [row] = await db
      .select()
      .from(transactions)
      .where(eq(transactions.id, october.id));
    expect(row).toMatchObject({
      amount: 330_000,
      note: "Internet rumah",
      billId: null,
      billPeriod: null,
    });
  });

  it("gives the payments oldest month first, whatever order they were made in", async () => {
    const created = await bill(alice, internet(alice));
    const first = await pay(alice, created.id, "2026-10");
    const november = await pay(alice, created.id, "2026-11");
    // October again, after November: its row is the newest.
    await deleteTransaction(db, alice.id, first.id);
    const october = await pay(alice, created.id, "2026-10");

    const snapshot = await deleteBill(db, alice.id, created.id);

    expect(snapshot?.payments).toStrictEqual([
      { transactionId: october.id, period: "2026-10" },
      { transactionId: november.id, period: "2026-11" },
    ]);
  });

  it("does not touch another user's bill or its payments", async () => {
    const bobs = await bill(bob, internet(bob));
    const payment = await pay(bob, bobs.id, "2026-10");

    expect(await deleteBill(db, alice.id, bobs.id)).toBeNull();

    expect(await billRow(bobs.id)).toBeDefined();
    const [row] = await db
      .select()
      .from(transactions)
      .where(eq(transactions.id, payment.id));
    expect(row).toMatchObject({ billId: bobs.id, billPeriod: "2026-10" });
  });

  it("gives an installment's snapshot with its installments", async () => {
    const created = await bill(alice, laptop(alice));
    const snapshot = await deleteBill(db, alice.id, created.id);
    expect(snapshot).toMatchObject({
      kind: "installment",
      totalInstallments: 12,
      paidBefore: 3,
      payments: [],
    });
  });
});

describe("restoreBill", () => {
  /** Deletes the bill and gives what Urungkan sends back. */
  async function deleted(user: typeof alice, id: string) {
    const snapshot = await deleteBill(db, user.id, id);
    if (!snapshot) throw new Error("delete failed");
    return snapshot;
  }

  it("brings a deleted bill back as it was, with its payments", async () => {
    const created = await bill(alice, internet(alice));
    const october = await pay(alice, created.id, "2026-10");
    // November is late, December not yet due.
    const before = await statusOf(alice, created.id, "2026-12-01");
    const snapshot = await deleted(alice, created.id);

    const result = await restoreBill(db, alice.id, snapshot, "2026-12-01");

    expect(result).toStrictEqual({ ok: true, data: before });
    expect(before).toMatchObject({ overdueCount: 1, paidCount: 1 });
    const [row] = await db
      .select()
      .from(transactions)
      .where(eq(transactions.id, october.id));
    expect(row).toMatchObject({ billId: created.id, billPeriod: "2026-10" });
  });

  it("brings back a paid-off installment", async () => {
    // 3 paid before, October is the last one.
    const created = await bill(alice, laptop(alice, 4));
    await pay(alice, created.id, "2026-10", 600_000);
    const snapshot = await deleted(alice, created.id);

    const result = await restoreBill(db, alice.id, snapshot, "2026-11-28");
    expect(result.ok && result.data).toMatchObject({
      paidCount: 4,
      next: null,
    });
  });

  it("leaves out a payment deleted in the meantime", async () => {
    const created = await bill(alice, internet(alice));
    const october = await pay(alice, created.id, "2026-10");
    await pay(alice, created.id, "2026-11");
    const snapshot = await deleted(alice, created.id);
    await deleteTransaction(db, alice.id, october.id);

    const result = await restoreBill(db, alice.id, snapshot, "2026-11-28");
    expect(result.ok && result.data).toMatchObject({
      paidCount: 1,
      next: { period: "2026-10" },
    });
  });

  it("links only the user's own transactions that pay no other bill", async () => {
    const created = await bill(alice, internet(alice));
    const october = await pay(alice, created.id, "2026-10");
    const snapshot = await deleted(alice, created.id);
    const other = await bill(alice, { ...internet(alice), name: "Listrik" });
    const othersPayment = await pay(alice, other.id, "2026-10");
    const bobs = await bill(bob, internet(bob));
    const bobsPayment = await pay(bob, bobs.id, "2026-10");
    await deleteBill(db, bob.id, bobs.id);

    const result = await restoreBill(
      db,
      alice.id,
      {
        ...snapshot,
        payments: [
          { transactionId: october.id, period: "2026-10" },
          { transactionId: othersPayment.id, period: "2026-11" },
          { transactionId: bobsPayment.id, period: "2026-12" },
        ],
      },
      "2026-12-20",
    );

    expect(result.ok && result.data.paidCount).toBe(1);
    const rows = await db
      .select({
        id: transactions.id,
        billId: transactions.billId,
        billPeriod: transactions.billPeriod,
      })
      .from(transactions);
    expect(rows).toEqual(
      expect.arrayContaining([
        { id: october.id, billId: created.id, billPeriod: "2026-10" },
        { id: othersPayment.id, billId: other.id, billPeriod: "2026-10" },
        { id: bobsPayment.id, billId: null, billPeriod: null },
      ]),
    );
  });

  it("links no month outside the installment", async () => {
    // 3 paid before + 2 months: October and November.
    const created = await bill(alice, laptop(alice, 5));
    const october = await pay(alice, created.id, "2026-10", 600_000);
    const snapshot = await deleted(alice, created.id);
    async function spare(date: string) {
      const result = await createTransaction(db, alice.id, {
        type: "expense",
        categoryId: alice.byName("Belanja").id,
        amount: 600_000,
        date,
        note: null,
      });
      if (!result.ok) throw new Error("create failed");
      return result.data.id;
    }
    const before = await spare("2026-09-12");
    const after = await spare("2026-12-12");

    const result = await restoreBill(
      db,
      alice.id,
      {
        ...snapshot,
        payments: [
          { transactionId: before, period: "2026-09" },
          { transactionId: october.id, period: "2026-10" },
          { transactionId: after, period: "2026-12" },
        ],
      },
      "2026-12-20",
    );

    expect(result.ok && result.data.paidCount).toBe(4);
    const rows = await db
      .select({ billId: transactions.billId })
      .from(transactions)
      .where(inArray(transactions.id, [before, after]));
    expect(rows).toEqual([{ billId: null }, { billId: null }]);
  });

  it("refuses to restore the same bill twice", async () => {
    const created = await bill(alice, internet(alice));
    const snapshot = await deleted(alice, created.id);
    await restoreBill(db, alice.id, snapshot, "2026-11-28");

    const again = await restoreBill(db, alice.id, snapshot, "2026-11-28");

    expect(again).toStrictEqual({ ok: false, reason: "already_exists" });
    expect(await db.select().from(bills)).toHaveLength(1);
  });

  it("does not take the id of another user's bill", async () => {
    const created = await bill(alice, internet(alice));
    const snapshot = await deleted(alice, created.id);
    const bobs = await bill(bob, internet(bob));

    const result = await restoreBill(
      db,
      alice.id,
      { ...snapshot, id: bobs.id },
      "2026-11-28",
    );

    expect(result).toStrictEqual({ ok: false, reason: "already_exists" });
    expect((await billRow(bobs.id))?.userId).toBe("bob");
  });

  it.each([
    ["another user's", () => bob.byName("Tagihan").id, "category_not_found"],
    ["an income", () => alice.byName("Gaji").id, "category_not_expense"],
  ])("refuses %s category", async (_name, categoryId, reason) => {
    const created = await bill(alice, internet(alice));
    const snapshot = await deleted(alice, created.id);

    const result = await restoreBill(
      db,
      alice.id,
      { ...snapshot, categoryId: categoryId() },
      "2026-11-28",
    );

    expect(result).toStrictEqual({ ok: false, reason });
    expect(await db.select().from(bills)).toHaveLength(0);
  });
});

describe("payBill", () => {
  it("records the oldest unpaid month as a linked expense", async () => {
    const created = await bill(alice, internet(alice));
    const result = await payBill(db, alice.id, created.id, {
      period: "2026-10",
      date: "2026-10-07",
      amount: 335_000,
    });

    expect(result).toStrictEqual({
      ok: true,
      data: {
        id: expect.any(String),
        type: "expense",
        amount: 335_000,
        date: "2026-10-07",
        note: "Internet rumah",
        category: { id: alice.byName("Tagihan").id, ...TAGIHAN },
        bill: { id: created.id, period: "2026-10", name: "Internet rumah" },
        createdAt: expect.any(String),
        updatedAt: expect.any(String),
      },
    });
    const [row] = await db
      .select()
      .from(transactions)
      .where(eq(transactions.billId, created.id));
    expect(row?.userId).toBe("alice");
  });

  it("names the installment in the note", async () => {
    const created = await bill(alice, laptop(alice));
    await pay(alice, created.id, "2026-10", 600_000);
    const november = await pay(alice, created.id, "2026-11", 600_000);
    expect(november.note).toBe("Cicilan laptop (angsuran 5/12)");
  });

  it.each([
    ["a later month while an older one is unpaid", "2026-11"],
    ["a month before the first one", "2026-09"],
  ])("refuses %s", async (_name, period) => {
    const created = await bill(alice, internet(alice));
    const result = await payBill(db, alice.id, created.id, {
      period,
      date: "2026-11-06",
      amount: 330_000,
    });
    expect(result).toStrictEqual({ ok: false, reason: "not_next" });
    expect(await db.select().from(transactions)).toHaveLength(0);
  });

  it("refuses a month that is already paid", async () => {
    const created = await bill(alice, internet(alice));
    await pay(alice, created.id, "2026-10");
    const result = await payBill(db, alice.id, created.id, {
      period: "2026-10",
      date: "2026-10-08",
      amount: 330_000,
    });
    expect(result).toStrictEqual({ ok: false, reason: "not_next" });
    expect(await db.select().from(transactions)).toHaveLength(1);
  });

  it("refuses a paid-off installment", async () => {
    // 3 paid before, so only October is left.
    const created = await bill(alice, laptop(alice, 4));
    await pay(alice, created.id, "2026-10", 600_000);
    const result = await payBill(db, alice.id, created.id, {
      period: "2026-11",
      date: "2026-11-06",
      amount: 600_000,
    });
    expect(result).toStrictEqual({ ok: false, reason: "paid_off" });
    expect(await db.select().from(transactions)).toHaveLength(1);
  });

  it("records one payment when the same month is paid twice at once", async () => {
    const created = await bill(alice, internet(alice));
    const payment = {
      period: "2026-10",
      date: "2026-10-06",
      amount: 330_000,
    };
    const results = await Promise.all([
      payBill(db, alice.id, created.id, payment),
      payBill(db, alice.id, created.id, payment),
    ]);
    expect(results.map((r) => r.ok).sort()).toEqual([false, true]);
    expect(await db.select().from(transactions)).toHaveLength(1);
  });

  it("does not pay another user's bill", async () => {
    const bobs = await bill(bob, internet(bob));
    const result = await payBill(db, alice.id, bobs.id, {
      period: "2026-10",
      date: "2026-10-06",
      amount: 330_000,
    });
    expect(result).toStrictEqual({ ok: false, reason: "not_found" });
    expect(await db.select().from(transactions)).toHaveLength(0);
  });
});

describe("a payment as a transaction", () => {
  it("shows its bill in the transaction list", async () => {
    const created = await bill(alice, internet(alice));
    await pay(alice, created.id, "2026-10");
    const page = await listTransactions(db, alice.id, {
      sort: "date",
      order: "desc",
      page: 1,
      pageSize: 20,
    });
    expect(page.data.map((t) => t.bill)).toEqual([
      { id: created.id, period: "2026-10", name: "Internet rumah" },
    ]);
  });

  it("shows the bill's current name", async () => {
    const created = await bill(alice, internet(alice));
    const october = await pay(alice, created.id, "2026-10");
    await updateBill(
      db,
      alice.id,
      created.id,
      { name: "Internet kantor" },
      "2026-11-28",
    );
    const page = await listTransactions(db, alice.id, {
      sort: "date",
      order: "desc",
      page: 1,
      pageSize: 20,
    });
    expect(page.data.find((t) => t.id === october.id)?.bill?.name).toBe(
      "Internet kantor",
    );
  });

  it("keeps its bill when the transaction changes", async () => {
    const created = await bill(alice, internet(alice));
    const october = await pay(alice, created.id, "2026-10");
    const result = await updateTransaction(db, alice.id, october.id, {
      amount: 340_000,
      note: "Internet Oktober",
    });
    expect(result.ok && result.data.bill).toEqual({
      id: created.id,
      period: "2026-10",
      name: "Internet rumah",
    });
  });

  it("makes its month unpaid again when deleted", async () => {
    const created = await bill(alice, internet(alice));
    const october = await pay(alice, created.id, "2026-10");
    await pay(alice, created.id, "2026-11");

    expect(await deleteTransaction(db, alice.id, october.id)).toBe(true);

    expect(await statusOf(alice, created.id, "2026-11-20")).toMatchObject({
      paidCount: 1,
      next: { period: "2026-10" },
      overdueCount: 1,
    });
    // The same month can be paid again, e.g. by undoing the delete.
    await expect(pay(alice, created.id, "2026-10")).resolves.toMatchObject({
      bill: { id: created.id, period: "2026-10" },
    });
  });
});
