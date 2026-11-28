/**
 * @jest-environment node
 */
import { restoreBill } from "@/features/bills/server/bills-repo";
import { getCurrentUser } from "@/lib/session";
import type { BillSnapshot, BillStatus } from "@/schemas/bill";

import { POST } from "./route";

jest.mock("@/db", () => ({ db: { name: "app-db" } }));
jest.mock("@/lib/session", () => ({ getCurrentUser: jest.fn() }));
jest.mock("@/lib/date", () => ({
  ...jest.requireActual("@/lib/date"),
  todayInJakarta: () => "2026-11-28",
}));
jest.mock("@/features/bills/server/bills-repo", () => ({
  restoreBill: jest.fn(),
}));

const currentUser = jest.mocked(getCurrentUser);
const restore = jest.mocked(restoreBill);

const URL_ = "http://localhost/api/bills/restore";
const ID = "0b6e5f00-0000-4000-8000-000000000001";
const CATEGORY_ID = "3f1c2b4e-8a7d-4c5e-9f60-1a2b3c4d5e6f";
const snapshot: BillSnapshot = {
  id: ID,
  kind: "monthly",
  name: "Internet rumah",
  categoryId: CATEGORY_ID,
  amount: 330_000,
  dueDay: 5,
  firstPeriod: "2026-10",
  totalInstallments: null,
  paidBefore: 0,
  payments: [
    {
      transactionId: "7d2c9a10-0000-4000-8000-000000000002",
      period: "2026-10",
    },
  ],
};
const status: BillStatus = {
  id: ID,
  kind: "monthly",
  name: "Internet rumah",
  category: { id: CATEGORY_ID, name: "Tagihan", icon: "receipt" },
  amount: 330_000,
  dueDay: 5,
  firstPeriod: "2026-10",
  totalInstallments: null,
  paidBefore: 0,
  paidCount: 1,
  next: { period: "2026-11", dueDate: "2026-11-05", installment: null },
  overdueCount: 1,
  thisMonth: { period: "2026-11", dueDate: "2026-11-05", payment: null },
};

function postRequest(body: unknown, contentType = "application/json") {
  return new Request(URL_, {
    method: "POST",
    headers: { "content-type": contentType },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  jest.clearAllMocks();
  currentUser.mockResolvedValue({
    id: "alice",
    name: "Alice",
    email: "alice@example.test",
    isDemo: false,
  });
});

describe("POST /api/bills/restore", () => {
  it("answers 401 without a session", async () => {
    currentUser.mockResolvedValue(null);
    const response = await POST(postRequest(snapshot));
    expect(response.status).toBe(401);
    expect(restore).not.toHaveBeenCalled();
  });

  it("brings the bill back for the session's user and answers 201", async () => {
    restore.mockResolvedValue({ ok: true, data: status });

    const response = await POST(postRequest(snapshot));

    expect(response.status).toBe(201);
    expect(await response.json()).toEqual(status);
    expect(restore).toHaveBeenCalledWith(
      { name: "app-db" },
      "alice",
      snapshot,
      "2026-11-28",
    );
  });

  it("answers 400 with field errors for an invalid snapshot", async () => {
    const response = await POST(
      postRequest({ ...snapshot, id: "123", firstPeriod: "" }),
    );
    expect(response.status).toBe(400);
    const { error } = await response.json();
    expect(Object.keys(error.fieldErrors).sort()).toEqual([
      "firstPeriod",
      "id",
    ]);
    expect(restore).not.toHaveBeenCalled();
  });

  it("refuses a userId in the body instead of using it", async () => {
    const response = await POST(postRequest({ ...snapshot, userId: "bob" }));
    expect(response.status).toBe(400);
    expect(restore).not.toHaveBeenCalled();
  });

  it("answers 415 for a body that is not JSON", async () => {
    const response = await POST(postRequest(snapshot, "text/plain"));
    expect(response.status).toBe(415);
    expect(restore).not.toHaveBeenCalled();
  });

  it("reports a category problem on the category field", async () => {
    restore.mockResolvedValue({ ok: false, reason: "category_not_found" });

    const response = await POST(postRequest(snapshot));

    expect(response.status).toBe(400);
    expect((await response.json()).error.fieldErrors).toEqual({
      categoryId: ["Kategori tidak ditemukan"],
    });
  });

  it("answers 409 when the bill is already back", async () => {
    restore.mockResolvedValue({ ok: false, reason: "already_exists" });

    const response = await POST(postRequest(snapshot));

    expect(response.status).toBe(409);
    expect((await response.json()).error).toStrictEqual({
      code: "conflict",
      message: "Tagihan ini sudah dikembalikan",
      fieldErrors: { id: ["Tagihan ini sudah dikembalikan"] },
      formErrors: [],
    });
  });
});
