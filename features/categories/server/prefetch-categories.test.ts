/**
 * @jest-environment node
 */
import { hydrate, QueryClient } from "@tanstack/react-query";

import {
  createTestDb,
  createTestUser,
  resetTestDb,
  TEST_DB_TIMEOUT,
  type TestDb,
} from "@/db/testing/test-db";
import type { CategoryDto } from "@/schemas/category";

import { categoryKeys } from "../api/keys";
import { prefetchCategories } from "./prefetch-categories";

let db: TestDb;

beforeAll(async () => {
  db = await createTestDb();
}, TEST_DB_TIMEOUT);

afterAll(async () => {
  await db.close();
});

beforeEach(async () => {
  await resetTestDb(db);
});

describe("prefetchCategories", () => {
  it("hands over the user's categories under the key the pickers read", async () => {
    const alice = await createTestUser(db, "alice");
    await createTestUser(db, "bob");

    const state = await prefetchCategories(db, alice.id);

    const client = new QueryClient();
    hydrate(client, state);
    const data = client.getQueryData<CategoryDto[]>(categoryKeys.all);
    expect(data).toHaveLength(alice.categories.length);
    expect(data?.[0]).toStrictEqual({
      id: alice.byName("Belanja").id,
      name: "Belanja",
      type: "expense",
      icon: "shopping-bag",
      isDefault: true,
    });
  });

  it(
    "hands over nothing and logs the error when the database fails",
    async () => {
      const broken = await createTestDb();
      await broken.close();
      const log = jest.spyOn(console, "error").mockImplementation(() => {});

      const state = await prefetchCategories(broken, "alice");

      expect(state.queries).toStrictEqual([]);
      expect(log).toHaveBeenCalledTimes(1);
      expect(log.mock.calls[0]?.[0]).toBe("Kategori prefetch failed");
      log.mockRestore();
    },
    TEST_DB_TIMEOUT,
  );
});
