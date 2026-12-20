/**
 * @jest-environment node
 */
import {
  createCategory,
  listCategories,
} from "@/features/categories/server/categories-repo";
import { getCurrentUser } from "@/lib/session";
import type { CategoryDto } from "@/schemas/category";

import { GET, POST } from "./route";

jest.mock("@/db", () => ({ db: { name: "app-db" } }));
jest.mock("@/lib/session", () => ({ getCurrentUser: jest.fn() }));
jest.mock("@/features/categories/server/categories-repo", () => ({
  listCategories: jest.fn(),
  createCategory: jest.fn(),
}));

const currentUser = jest.mocked(getCurrentUser);
const list = jest.mocked(listCategories);
const create = jest.mocked(createCategory);

const dto: CategoryDto = {
  id: "c1",
  name: "Makan",
  type: "expense",
  icon: "utensils",
  isDefault: true,
};

function postRequest(body: unknown, contentType = "application/json") {
  return new Request("http://localhost/api/categories", {
    method: "POST",
    headers: { "content-type": contentType },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

const input = { name: "Rumah", type: "expense", icon: "house" } as const;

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
    ["GET", () => GET()],
    ["POST", () => POST(postRequest(input))],
  ])("%s answers 401", async (_method, call) => {
    const response = await call();
    expect(response.status).toBe(401);
    expect(list).not.toHaveBeenCalled();
    expect(create).not.toHaveBeenCalled();
  });
});

describe("GET /api/categories", () => {
  it("lists the signed-in user's categories", async () => {
    list.mockResolvedValue([dto]);

    const response = await GET();

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual([dto]);
    expect(list).toHaveBeenCalledWith({ name: "app-db" }, "alice");
  });
});

describe("POST /api/categories", () => {
  it("adds the category and answers 201 with it", async () => {
    const created = { ...dto, id: "c2", ...input, isDefault: false };
    create.mockResolvedValue({ ok: true, data: created });

    const response = await POST(postRequest({ ...input, name: " Rumah " }));

    expect(response.status).toBe(201);
    expect(await response.json()).toStrictEqual(created);
    expect(create).toHaveBeenCalledWith({ name: "app-db" }, "alice", input);
  });

  it("answers 415 for a body that is not JSON", async () => {
    const response = await POST(postRequest("name=Rumah", "text/plain"));
    expect(response.status).toBe(415);
    expect(create).not.toHaveBeenCalled();
  });

  it("answers 400 with the field problems", async () => {
    const response = await POST(
      postRequest({ ...input, name: " ", icon: "x" }),
    );

    expect(response.status).toBe(400);
    expect(await response.json()).toStrictEqual({
      error: {
        code: "validation_error",
        message: "Data tidak valid",
        fieldErrors: { name: ["Isi nama kategori"], icon: ["Pilih ikon"] },
        formErrors: [],
      },
    });
    expect(create).not.toHaveBeenCalled();
  });

  it.each([
    ["expense", "Nama ini sudah dipakai kategori pengeluaran lain"],
    ["income", "Nama ini sudah dipakai kategori pemasukan lain"],
  ] as const)(
    "answers 409 on the name when the %s type has it",
    async (type, message) => {
      create.mockResolvedValue({ ok: false, reason: "duplicate", type });

      const response = await POST(postRequest({ ...input, type }));

      expect(response.status).toBe(409);
      expect(await response.json()).toStrictEqual({
        error: {
          code: "conflict",
          message,
          fieldErrors: { name: [message] },
          formErrors: [],
        },
      });
    },
  );
});
