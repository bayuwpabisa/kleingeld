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
import type { BillStatus } from "@/schemas/bill";

import { billKeys } from "../api/keys";
import { createBill } from "./bills-repo";
import { prefetchBills } from "./prefetch-bills";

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

describe("prefetchBills", () => {
  it("hands over the bills as of today under the key the page reads", async () => {
    const alice = await createTestUser(db, "alice");
    const created = await createBill(
      db,
      alice.id,
      {
        kind: "monthly",
        name: "Internet rumah",
        categoryId: alice.byName("Tagihan").id,
        amount: 330_000,
        dueDay: 5,
        totalInstallments: null,
        paidBefore: 0,
      },
      "2026-11-01",
    );
    expect(created.ok).toBe(true);

    // Four weeks later November's month is late.
    const state = await prefetchBills(db, alice.id, "2026-11-29");

    const client = new QueryClient();
    hydrate(client, state);
    const data = client.getQueryData<BillStatus[]>(billKeys.list("2026-11-29"));
    expect(
      data?.map((b) => [b.name, b.next?.period, b.overdueCount]),
    ).toStrictEqual([["Internet rumah", "2026-11", 1]]);
  });

  it(
    "hands over nothing and logs the error when the database fails",
    async () => {
      const broken = await createTestDb();
      await broken.close();
      const log = jest.spyOn(console, "error").mockImplementation(() => {});

      const state = await prefetchBills(broken, "alice", "2026-11-29");

      expect(state.queries).toStrictEqual([]);
      expect(log).toHaveBeenCalledTimes(1);
      expect(log.mock.calls[0]?.[0]).toBe("Tagihan prefetch failed");
      log.mockRestore();
    },
    TEST_DB_TIMEOUT,
  );
});
