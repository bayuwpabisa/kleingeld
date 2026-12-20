/**
 * @jest-environment node
 */
import { deleteBill, updateBill } from "@/features/bills/server/bills-repo";
import { getCurrentUser } from "@/lib/session";
import type { BillSnapshot, BillStatus } from "@/schemas/bill";

import { DELETE, PATCH } from "./route";

jest.mock("@/db", () => ({ db: { name: "app-db" } }));
jest.mock("@/lib/session", () => ({ getCurrentUser: jest.fn() }));
jest.mock("@/lib/date", () => ({
  ...jest.requireActual("@/lib/date"),
  todayInJakarta: () => "2026-11-28",
}));
jest.mock("@/features/bills/server/bills-repo", () => ({
  updateBill: jest.fn(),
  deleteBill: jest.fn(),
}));

const currentUser = jest.mocked(getCurrentUser);
const update = jest.mocked(updateBill);
const remove = jest.mocked(deleteBill);

const ID = "0b6e5f00-0000-4000-8000-000000000001";
const URL_ = `http://localhost/api/bills/${ID}`;
const status: BillStatus = {
  id: ID,
  kind: "installment",
  name: "Cicilan laptop",
  category: {
    id: "3f1c2b4e-8a7d-4c5e-9f60-1a2b3c4d5e6f",
    name: "Belanja",
    icon: "shopping-bag",
  },
  amount: 600_000,
  dueDay: 12,
  firstPeriod: "2026-10",
  totalInstallments: 12,
  paidBefore: 3,
  paidCount: 5,
  next: { period: "2026-12", dueDate: "2026-12-12", installment: 6 },
  overdueCount: 0,
  thisMonth: null,
};

const ctx = (id = ID) => ({ params: Promise.resolve({ id }) });

function patchRequest(body: unknown, contentType = "application/json") {
  return new Request(URL_, {
    method: "PATCH",
    headers: { "content-type": contentType },
    body: JSON.stringify(body),
  });
}

const deleteRequest = () => new Request(URL_, { method: "DELETE" });

beforeEach(() => {
  jest.clearAllMocks();
  currentUser.mockResolvedValue({
    id: "alice",
    name: "Alice",
    email: "alice@example.test",
    isDemo: false,
  });
});

describe("without a session", () => {
  beforeEach(() => currentUser.mockResolvedValue(null));

  it.each([
    ["PATCH", () => PATCH(patchRequest({ amount: 1 }), ctx())],
    ["DELETE", () => DELETE(deleteRequest(), ctx())],
  ])("%s answers 401", async (_method, call) => {
    const response = await call();
    expect(response.status).toBe(401);
    expect(update).not.toHaveBeenCalled();
    expect(remove).not.toHaveBeenCalled();
  });
});

describe("an id that is not a uuid", () => {
  it.each([
    ["PATCH", () => PATCH(patchRequest({ amount: 1 }), ctx("123"))],
    ["DELETE", () => DELETE(deleteRequest(), ctx("123"))],
  ])("%s answers 404 without a query", async (_method, call) => {
    const response = await call();
    expect(response.status).toBe(404);
    expect(update).not.toHaveBeenCalled();
    expect(remove).not.toHaveBeenCalled();
  });
});

describe("PATCH /api/bills/[id]", () => {
  it("changes the given fields as of today", async () => {
    update.mockResolvedValue({
      ok: true,
      data: { ...status, amount: 650_000 },
    });

    const response = await PATCH(patchRequest({ amount: 650_000 }), ctx());

    expect(response.status).toBe(200);
    expect((await response.json()).amount).toBe(650_000);
    expect(update).toHaveBeenCalledWith(
      { name: "app-db" },
      "alice",
      ID,
      { amount: 650_000 },
      "2026-11-28",
    );
  });

  it("answers 404 when the user has no such bill", async () => {
    update.mockResolvedValue({ ok: false, reason: "not_found" });
    const response = await PATCH(patchRequest({ amount: 1 }), ctx());
    expect(response.status).toBe(404);
    expect((await response.json()).error.code).toBe("not_found");
  });

  it("refuses a new kind", async () => {
    const response = await PATCH(
      patchRequest({ kind: "monthly", amount: 1 }),
      ctx(),
    );
    expect(response.status).toBe(400);
    expect((await response.json()).error.formErrors).toEqual([
      "Field tidak dikenal: kind",
    ]);
    expect(update).not.toHaveBeenCalled();
  });

  it("answers 400 for an empty body", async () => {
    const response = await PATCH(patchRequest({}), ctx());
    expect(response.status).toBe(400);
    expect((await response.json()).error.formErrors).toEqual([
      "Tidak ada perubahan",
    ]);
    expect(update).not.toHaveBeenCalled();
  });

  it("answers 415 for a body that is not JSON", async () => {
    const response = await PATCH(
      patchRequest({ amount: 1 }, "text/plain"),
      ctx(),
    );
    expect(response.status).toBe(415);
    expect(update).not.toHaveBeenCalled();
  });

  it.each([
    ["category_not_found", "categoryId", "Kategori tidak ditemukan"],
    [
      "category_not_expense",
      "categoryId",
      "Tagihan hanya untuk kategori pengeluaran",
    ],
    ["not_installment", "totalInstallments", "Hanya untuk cicilan"],
    ["paid_before_too_high", "paidBefore", "Harus kurang dari jumlah angsuran"],
  ] as const)("answers 400 for %s on %s", async (reason, field, message) => {
    update.mockResolvedValue({ ok: false, reason });

    const response = await PATCH(patchRequest({ amount: 1 }), ctx());

    expect(response.status).toBe(400);
    expect((await response.json()).error).toStrictEqual({
      code: "validation_error",
      message: "Data tidak valid",
      fieldErrors: { [field]: [message] },
      formErrors: [],
    });
  });

  it("answers 409 when the installments are fewer than those paid", async () => {
    update.mockResolvedValue({ ok: false, reason: "below_payments" });

    const response = await PATCH(patchRequest({ totalInstallments: 4 }), ctx());

    expect(response.status).toBe(409);
    expect((await response.json()).error).toStrictEqual({
      code: "conflict",
      message: "Lebih sedikit dari angsuran yang sudah dibayar",
      fieldErrors: {
        totalInstallments: ["Lebih sedikit dari angsuran yang sudah dibayar"],
      },
      formErrors: [],
    });
  });
});

describe("DELETE /api/bills/[id]", () => {
  it("answers 200 with what Urungkan needs to bring it back", async () => {
    const snapshot: BillSnapshot = {
      id: ID,
      kind: "installment",
      name: "Cicilan laptop",
      categoryId: status.category.id,
      amount: 600_000,
      dueDay: 12,
      firstPeriod: "2026-10",
      totalInstallments: 12,
      paidBefore: 3,
      payments: [
        {
          transactionId: "7d2c9a10-0000-4000-8000-000000000002",
          period: "2026-10",
        },
      ],
    };
    remove.mockResolvedValue(snapshot);

    const response = await DELETE(deleteRequest(), ctx());

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(snapshot);
    expect(remove).toHaveBeenCalledWith({ name: "app-db" }, "alice", ID);
  });

  it("answers 404 when the user has no such bill", async () => {
    remove.mockResolvedValue(null);
    const response = await DELETE(deleteRequest(), ctx());
    expect(response.status).toBe(404);
  });
});
