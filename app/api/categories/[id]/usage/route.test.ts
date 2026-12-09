/**
 * @jest-environment node
 */
import { categoryUsage } from "@/features/categories/server/categories-repo";
import { getCurrentUser } from "@/lib/session";

import { GET } from "./route";

jest.mock("@/db", () => ({ db: { name: "app-db" } }));
jest.mock("@/lib/session", () => ({ getCurrentUser: jest.fn() }));
jest.mock("@/features/categories/server/categories-repo", () => ({
  categoryUsage: jest.fn(),
}));

const currentUser = jest.mocked(getCurrentUser);
const usage = jest.mocked(categoryUsage);

const ID = "0b6e5f00-0000-4000-8000-000000000001";
const request = () =>
  new Request(`http://localhost/api/categories/${ID}/usage`);
const ctx = (id = ID) => ({ params: Promise.resolve({ id }) });

beforeEach(() => {
  jest.clearAllMocks();
  currentUser.mockResolvedValue({
    id: "alice",
    name: "Alice",
    email: "alice@example.test",
    isDemo: false,
  });
});

describe("GET /api/categories/[id]/usage", () => {
  it("answers 401 without a session", async () => {
    currentUser.mockResolvedValue(null);
    const response = await GET(request(), ctx());
    expect(response.status).toBe(401);
    expect(usage).not.toHaveBeenCalled();
  });

  it("answers 404 for an id that is not a uuid, without a query", async () => {
    const response = await GET(request(), ctx("makan"));
    expect(response.status).toBe(404);
    expect(usage).not.toHaveBeenCalled();
  });

  it("answers with what deleting the category touches", async () => {
    const found = {
      transactions: 40,
      bills: 1,
      budget: 1_500_000,
      lastOfType: false,
    };
    usage.mockResolvedValue(found);

    const response = await GET(request(), ctx());

    expect(response.status).toBe(200);
    expect(await response.json()).toStrictEqual(found);
    expect(usage).toHaveBeenCalledWith({ name: "app-db" }, "alice", ID);
  });

  it("answers 404 for a category the user does not have", async () => {
    usage.mockResolvedValue(null);
    const response = await GET(request(), ctx());
    expect(response.status).toBe(404);
  });
});
