/**
 * @jest-environment node
 */
import { createBill, listBillStatus } from "@/features/bills/server/bills-repo";
import { getCurrentUser } from "@/lib/session";
import type { BillStatus } from "@/schemas/bill";

import { GET, POST } from "./route";

// The handlers are tested with the session and the data access mocked.
// The data access itself runs against real SQL in bills-repo.test.ts.
jest.mock("@/db", () => ({ db: { name: "app-db" } }));
jest.mock("@/lib/session", () => ({ getCurrentUser: jest.fn() }));
jest.mock("@/lib/date", () => ({
  ...jest.requireActual("@/lib/date"),
  todayInJakarta: () => "2026-11-28",
}));
jest.mock("@/features/bills/server/bills-repo", () => ({
  listBillStatus: jest.fn(),
  createBill: jest.fn(),
}));

const currentUser = jest.mocked(getCurrentUser);
const list = jest.mocked(listBillStatus);
const create = jest.mocked(createBill);

const URL_ = "http://localhost/api/bills";
const CATEGORY_ID = "3f1c2b4e-8a7d-4c5e-9f60-1a2b3c4d5e6f";
const status: BillStatus = {
  id: "0b6e5f00-0000-4000-8000-000000000001",
  kind: "monthly",
  name: "Internet rumah",
  category: { id: CATEGORY_ID, name: "Tagihan", icon: "receipt" },
  amount: 330_000,
  dueDay: 5,
  firstPeriod: "2026-12",
  totalInstallments: null,
  paidBefore: 0,
  paidCount: 0,
  next: { period: "2026-12", dueDate: "2026-12-05", installment: null },
  overdueCount: 0,
  thisMonth: null,
};
const input = {
  kind: "monthly",
  name: "Internet rumah",
  categoryId: CATEGORY_ID,
  amount: 330_000,
  dueDay: 5,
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

describe("GET /api/bills", () => {
  it("answers 401 without a session", async () => {
    currentUser.mockResolvedValue(null);
    const response = await GET(new Request(`${URL_}?date=2026-11-28`));
    expect(response.status).toBe(401);
    expect((await response.json()).error.code).toBe("unauthorized");
    expect(list).not.toHaveBeenCalled();
  });

  it("lists the user's bills as of the asked date", async () => {
    list.mockResolvedValue([status]);

    const response = await GET(new Request(`${URL_}?date=2026-11-20`));

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual([status]);
    expect(list).toHaveBeenCalledWith(
      { name: "app-db" },
      "alice",
      "2026-11-20",
    );
  });

  it.each([
    ["no date", ""],
    ["a bad date", "?date=2026-11-31"],
  ])("answers 400 for %s", async (_name, search) => {
    const response = await GET(new Request(`${URL_}${search}`));
    expect(response.status).toBe(400);
    expect((await response.json()).error.fieldErrors).toEqual({
      date: ["Tanggal tidak valid"],
    });
    expect(list).not.toHaveBeenCalled();
  });
});

describe("POST /api/bills", () => {
  it("answers 401 without a session", async () => {
    currentUser.mockResolvedValue(null);
    const response = await POST(postRequest(input));
    expect(response.status).toBe(401);
    expect(create).not.toHaveBeenCalled();
  });

  it("adds the bill for the session's user as of today and answers 201", async () => {
    create.mockResolvedValue({ ok: true, data: status });

    const response = await POST(postRequest(input));

    expect(response.status).toBe(201);
    expect(await response.json()).toEqual(status);
    expect(create).toHaveBeenCalledWith(
      { name: "app-db" },
      "alice",
      { ...input, totalInstallments: null, paidBefore: 0 },
      "2026-11-28",
    );
  });

  it("refuses a userId in the body instead of using it", async () => {
    const response = await POST(postRequest({ ...input, userId: "bob" }));
    expect(response.status).toBe(400);
    expect((await response.json()).error.formErrors).toEqual([
      "Field tidak dikenal: userId",
    ]);
    expect(create).not.toHaveBeenCalled();
  });

  it("answers 400 with field errors for invalid input", async () => {
    const response = await POST(
      postRequest({ ...input, name: "", dueDay: 32 }),
    );
    expect(response.status).toBe(400);
    const { error } = await response.json();
    expect(Object.keys(error.fieldErrors).sort()).toEqual(["dueDay", "name"]);
    expect(create).not.toHaveBeenCalled();
  });

  it("answers 415 for a body that is not JSON", async () => {
    const response = await POST(postRequest(input, "text/plain"));
    expect(response.status).toBe(415);
    expect(create).not.toHaveBeenCalled();
  });

  it.each([
    ["category_not_found", "Kategori tidak ditemukan"],
    ["category_not_expense", "Tagihan hanya untuk kategori pengeluaran"],
  ] as const)("reports %s on the category field", async (reason, message) => {
    create.mockResolvedValue({ ok: false, reason });

    const response = await POST(postRequest(input));

    expect(response.status).toBe(400);
    expect((await response.json()).error).toStrictEqual({
      code: "validation_error",
      message: "Data tidak valid",
      fieldErrors: { categoryId: [message] },
      formErrors: [],
    });
  });
});
