/**
 * @jest-environment node
 */
import {
  deleteCategory,
  updateCategory,
} from "@/features/categories/server/categories-repo";
import { getCurrentUser } from "@/lib/session";
import type { CategoryDto } from "@/schemas/category";

import { DELETE, PATCH } from "./route";

jest.mock("@/db", () => ({ db: { name: "app-db" } }));
jest.mock("@/lib/session", () => ({ getCurrentUser: jest.fn() }));
jest.mock("@/features/categories/server/categories-repo", () => ({
  updateCategory: jest.fn(),
  deleteCategory: jest.fn(),
}));

const currentUser = jest.mocked(getCurrentUser);
const update = jest.mocked(updateCategory);
const remove = jest.mocked(deleteCategory);

const ID = "0b6e5f00-0000-4000-8000-000000000001";
const MOVE_TO = "3f1c2b4e-8a7d-4c5e-9f60-1a2b3c4d5e6f";
const URL_ = `http://localhost/api/categories/${ID}`;
const dto: CategoryDto = {
  id: ID,
  name: "Makan",
  type: "expense",
  icon: "utensils",
  isDefault: true,
};

const ctx = (id = ID) => ({ params: Promise.resolve({ id }) });

function patchRequest(body: unknown, contentType = "application/json") {
  return new Request(URL_, {
    method: "PATCH",
    headers: { "content-type": contentType },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

const deleteRequest = (query = "") =>
  new Request(`${URL_}${query}`, { method: "DELETE" });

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
    ["PATCH", () => PATCH(patchRequest({ name: "Jajan" }), ctx())],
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
    ["PATCH", () => PATCH(patchRequest({ name: "Jajan" }), ctx("makan"))],
    ["DELETE", () => DELETE(deleteRequest(), ctx("makan"))],
  ])("%s answers 404 without a query", async (_method, call) => {
    const response = await call();
    expect(response.status).toBe(404);
    expect(update).not.toHaveBeenCalled();
    expect(remove).not.toHaveBeenCalled();
  });
});

describe("PATCH /api/categories/[id]", () => {
  it("renames the category and answers with it", async () => {
    update.mockResolvedValue({ ok: true, data: { ...dto, name: "Jajan" } });

    const response = await PATCH(patchRequest({ name: " Jajan " }), ctx());

    expect(response.status).toBe(200);
    expect(await response.json()).toStrictEqual({ ...dto, name: "Jajan" });
    expect(update).toHaveBeenCalledWith({ name: "app-db" }, "alice", ID, {
      name: "Jajan",
    });
  });

  it("answers 415 for a body that is not JSON", async () => {
    const response = await PATCH(
      patchRequest("name=Jajan", "text/plain"),
      ctx(),
    );
    expect(response.status).toBe(415);
    expect(update).not.toHaveBeenCalled();
  });

  it("answers 400 when nothing changes or the type is sent", async () => {
    const empty = await PATCH(patchRequest({}), ctx());
    expect(empty.status).toBe(400);
    expect(await empty.json()).toStrictEqual({
      error: {
        code: "validation_error",
        message: "Data tidak valid",
        fieldErrors: {},
        formErrors: ["Tidak ada perubahan"],
      },
    });

    const typed = await PATCH(patchRequest({ type: "income" }), ctx());
    expect(typed.status).toBe(400);
    expect(update).not.toHaveBeenCalled();
  });

  it("answers 404 for a category the user does not have", async () => {
    update.mockResolvedValue({ ok: false, reason: "not_found" });

    const response = await PATCH(patchRequest({ name: "Jajan" }), ctx());

    expect(response.status).toBe(404);
  });

  it("answers 409 on the name when another category of the type has it", async () => {
    update.mockResolvedValue({
      ok: false,
      reason: "duplicate",
      type: "income",
    });

    const response = await PATCH(patchRequest({ name: "Gaji" }), ctx());

    const message = "Nama ini sudah dipakai kategori pemasukan lain";
    expect(response.status).toBe(409);
    expect(await response.json()).toStrictEqual({
      error: {
        code: "conflict",
        message,
        fieldErrors: { name: [message] },
        formErrors: [],
      },
    });
  });
});

describe("DELETE /api/categories/[id]", () => {
  it("deletes an unused category", async () => {
    const result = { moved: { transactions: 0, bills: 0 }, to: null };
    remove.mockResolvedValue({ ok: true, data: result });

    const response = await DELETE(deleteRequest(), ctx());

    expect(response.status).toBe(200);
    expect(await response.json()).toStrictEqual(result);
    expect(remove).toHaveBeenCalledWith(
      { name: "app-db" },
      "alice",
      ID,
      undefined,
    );
  });

  it("passes the replacement on and answers with what moved", async () => {
    const result = {
      moved: { transactions: 40, bills: 1 },
      to: { ...dto, id: MOVE_TO, name: "Belanja", icon: "shopping-bag" },
    };
    remove.mockResolvedValue({ ok: true, data: result });

    const response = await DELETE(deleteRequest(`?moveTo=${MOVE_TO}`), ctx());

    expect(response.status).toBe(200);
    expect(await response.json()).toStrictEqual(result);
    expect(remove).toHaveBeenCalledWith(
      { name: "app-db" },
      "alice",
      ID,
      MOVE_TO,
    );
  });

  it("answers 400 when moveTo is not a category id", async () => {
    const response = await DELETE(deleteRequest("?moveTo=belanja"), ctx());

    expect(response.status).toBe(400);
    expect(await response.json()).toStrictEqual({
      error: {
        code: "validation_error",
        message: "Data tidak valid",
        fieldErrors: { moveTo: ["Pilih kategori pengganti"] },
        formErrors: [],
      },
    });
    expect(remove).not.toHaveBeenCalled();
  });

  it("answers 404 for a category the user does not have", async () => {
    remove.mockResolvedValue({ ok: false, reason: "not_found" });

    const response = await DELETE(deleteRequest(), ctx());

    expect(response.status).toBe(404);
  });

  it("answers 409 on moveTo when the category is used", async () => {
    remove.mockResolvedValue({ ok: false, reason: "in_use" });

    const response = await DELETE(deleteRequest(), ctx());

    const message = "Kategori ini masih dipakai. Pilih kategori pengganti.";
    expect(response.status).toBe(409);
    expect(await response.json()).toStrictEqual({
      error: {
        code: "conflict",
        message,
        fieldErrors: { moveTo: [message] },
        formErrors: [],
      },
    });
  });

  it.each([
    [
      "expense",
      "Ini satu-satunya kategori pengeluaran. Tambah kategori pengeluaran lain dulu.",
    ],
    [
      "income",
      "Ini satu-satunya kategori pemasukan. Tambah kategori pemasukan lain dulu.",
    ],
  ] as const)(
    "answers 409 for the last %s category, for the whole form",
    async (type, message) => {
      remove.mockResolvedValue({ ok: false, reason: "last_of_type", type });

      const response = await DELETE(deleteRequest(), ctx());

      expect(response.status).toBe(409);
      expect(await response.json()).toStrictEqual({
        error: {
          code: "conflict",
          message,
          fieldErrors: {},
          formErrors: [message],
        },
      });
    },
  );

  it("answers 400 on moveTo for a replacement of another type or user", async () => {
    remove.mockResolvedValue({ ok: false, reason: "move_target_invalid" });

    const response = await DELETE(deleteRequest(`?moveTo=${MOVE_TO}`), ctx());

    expect(response.status).toBe(400);
    expect(await response.json()).toStrictEqual({
      error: {
        code: "validation_error",
        message: "Data tidak valid",
        fieldErrors: {
          moveTo: ["Pilih kategori pengganti dengan tipe yang sama"],
        },
        formErrors: [],
      },
    });
  });
});
