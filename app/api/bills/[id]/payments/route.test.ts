/**
 * @jest-environment node
 */
import { payBill } from "@/features/bills/server/bills-repo";
import { getCurrentUser } from "@/lib/session";
import type { TransactionDto } from "@/schemas/transaction";

import { POST } from "./route";

jest.mock("@/db", () => ({ db: { name: "app-db" } }));
jest.mock("@/lib/session", () => ({ getCurrentUser: jest.fn() }));
jest.mock("@/features/bills/server/bills-repo", () => ({
  payBill: jest.fn(),
}));

const currentUser = jest.mocked(getCurrentUser);
const pay = jest.mocked(payBill);

const ID = "0b6e5f00-0000-4000-8000-000000000001";
const URL_ = `http://localhost/api/bills/${ID}/payments`;
const payment = { period: "2026-11", date: "2026-11-06", amount: 335_000 };
const dto: TransactionDto = {
  id: "7d2c9a10-0000-4000-8000-000000000002",
  type: "expense",
  amount: 335_000,
  date: "2026-11-06",
  note: "Internet rumah",
  category: {
    id: "3f1c2b4e-8a7d-4c5e-9f60-1a2b3c4d5e6f",
    name: "Tagihan",
    icon: "receipt",
  },
  bill: { id: ID, period: "2026-11", name: "Internet rumah" },
  createdAt: "2026-11-06T05:00:00.000Z",
  updatedAt: "2026-11-06T05:00:00.000Z",
};

const ctx = (id = ID) => ({ params: Promise.resolve({ id }) });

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

describe("POST /api/bills/[id]/payments", () => {
  it("answers 401 without a session", async () => {
    currentUser.mockResolvedValue(null);
    const response = await POST(postRequest(payment), ctx());
    expect(response.status).toBe(401);
    expect(pay).not.toHaveBeenCalled();
  });

  it("answers 404 without a query for an id that is not a uuid", async () => {
    const response = await POST(postRequest(payment), ctx("123"));
    expect(response.status).toBe(404);
    expect(pay).not.toHaveBeenCalled();
  });

  it("records the payment and answers 201 with its transaction", async () => {
    pay.mockResolvedValue({ ok: true, data: dto });

    const response = await POST(postRequest(payment), ctx());

    expect(response.status).toBe(201);
    expect(await response.json()).toEqual(dto);
    expect(pay).toHaveBeenCalledWith({ name: "app-db" }, "alice", ID, payment);
  });

  it("answers 400 with field errors for invalid input", async () => {
    const response = await POST(
      postRequest({ period: "2026-13", date: "", amount: 0 }),
      ctx(),
    );
    expect(response.status).toBe(400);
    const { error } = await response.json();
    expect(error.fieldErrors).toEqual({
      period: ["Bulan tagihan tidak valid"],
      date: ["Pilih tanggal"],
      amount: ["Nominal harus lebih dari 0"],
    });
    expect(pay).not.toHaveBeenCalled();
  });

  it("refuses fields of the transaction it creates", async () => {
    const response = await POST(
      postRequest({ ...payment, categoryId: dto.category.id }),
      ctx(),
    );
    expect(response.status).toBe(400);
    expect((await response.json()).error.formErrors).toEqual([
      "Field tidak dikenal: categoryId",
    ]);
    expect(pay).not.toHaveBeenCalled();
  });

  it("answers 415 for a body that is not JSON", async () => {
    const response = await POST(postRequest(payment, "text/plain"), ctx());
    expect(response.status).toBe(415);
    expect(pay).not.toHaveBeenCalled();
  });

  it("answers 404 when the user has no such bill", async () => {
    pay.mockResolvedValue({ ok: false, reason: "not_found" });
    const response = await POST(postRequest(payment), ctx());
    expect(response.status).toBe(404);
    expect((await response.json()).error.code).toBe("not_found");
  });

  it.each([
    ["not_next", "Periode ini sudah dibayar atau bukan giliran berikutnya"],
    ["paid_off", "Cicilan ini sudah lunas"],
  ] as const)("answers 409 for %s on the period", async (reason, message) => {
    pay.mockResolvedValue({ ok: false, reason });

    const response = await POST(postRequest(payment), ctx());

    expect(response.status).toBe(409);
    expect((await response.json()).error).toStrictEqual({
      code: "conflict",
      message,
      fieldErrors: { period: [message] },
      formErrors: [],
    });
  });
});
