import type { InfiniteData } from "@tanstack/react-query";
import { act, waitFor } from "@testing-library/react";

import { billKeys } from "@/features/bills/api/keys";
import { budgetKeys } from "@/features/budgets/api/keys";
import { categoryKeys } from "@/features/categories/api/keys";
import { ApiError, apiFetch } from "@/lib/api/client";
import { runToastAction } from "@/lib/store/toast-slice";
import type { CategoryDto } from "@/schemas/category";
import type {
  TransactionDto,
  TransactionInput,
  TransactionPage,
  TransactionSummary,
} from "@/schemas/transaction";
import { renderHookWithProviders } from "@/test/render-with-providers";

import { DEFAULT_LIST_QUERY, filtersOf } from "../list-query-url";
import { transactionKeys } from "./keys";
import { useCreateTransaction } from "./use-create-transaction";
import { useDeleteTransaction } from "./use-delete-transaction";
import { useTransactionSummary } from "./use-transaction-summary";
import { useTransactions } from "./use-transactions";
import { useUpdateTransaction } from "./use-update-transaction";

jest.mock("@/lib/api/client", () => ({
  ...jest.requireActual("@/lib/api/client"),
  apiFetch: jest.fn(),
}));

const fetchApi = jest.mocked(apiFetch);

const MAKAN = "3f1c2b4e-8a7d-4c5e-9f60-1a2b3c4d5e6f";
const categories: CategoryDto[] = [
  {
    id: MAKAN,
    name: "Makan",
    type: "expense",
    icon: "utensils",
    isDefault: true,
  },
];

const existing: TransactionDto = {
  id: "0b6e5f00-0000-4000-8000-000000000001",
  type: "expense",
  amount: 35_000,
  date: "2026-11-01",
  note: "Makan siang",
  category: { id: MAKAN, name: "Makan", icon: "utensils" },
  bill: null,
  createdAt: "2026-11-01T05:00:00.000Z",
  updatedAt: "2026-11-01T05:00:00.000Z",
};

const listKey = transactionKeys.list(DEFAULT_LIST_QUERY);
const firstPage: TransactionPage = {
  data: [existing],
  page: 1,
  pageSize: 20,
  total: 1,
};

const input: TransactionInput = {
  type: "expense",
  categoryId: MAKAN,
  amount: 12_000,
  date: "2026-11-10",
  note: "Kopi",
};

function deferred<T>() {
  let resolve: (value: T) => void = () => {};
  let reject: (error: unknown) => void = () => {};
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function setup<Result>(hook: () => Result) {
  const utils = renderHookWithProviders(hook);
  utils.queryClient.setQueryData(listKey, firstPage);
  utils.queryClient.setQueryData(categoryKeys.all, categories);
  const list = () => utils.queryClient.getQueryData<TransactionPage>(listKey);
  const toast = () => utils.store.getState().toast.current;
  return { ...utils, list, toast };
}

const serverError = () =>
  new ApiError({ status: 500, code: "unknown", message: "x" });

afterEach(() => fetchApi.mockReset());

describe("useCreateTransaction", () => {
  it("shows the new transaction at once, then confirms with a toast", async () => {
    const request = deferred<TransactionDto>();
    fetchApi.mockReturnValue(request.promise);
    const { result, list, toast } = setup(() => useCreateTransaction());

    act(() => result.current.mutate(input));

    await waitFor(() => expect(list()?.total).toBe(2));
    expect(list()?.data[0]).toMatchObject({
      id: expect.stringMatching(/^optimistic-/),
      amount: 12_000,
      note: "Kopi",
      category: { id: MAKAN, name: "Makan", icon: "utensils" },
    });
    expect(fetchApi).toHaveBeenCalledWith("/api/transactions", {
      method: "POST",
      body: JSON.stringify(input),
    });

    await act(async () => request.resolve({ ...existing, id: "new" }));
    await waitFor(() => expect(toast()?.message).toBe("Transaksi disimpan"));
  });

  it("puts everything back and offers to try again when it fails", async () => {
    fetchApi.mockRejectedValueOnce(serverError());
    const { result, list, toast, store } = setup(() => useCreateTransaction());

    act(() => result.current.mutate(input));

    await waitFor(() =>
      expect(toast()?.message).toBe(
        "Transaksi gagal disimpan. Periksa koneksi lalu coba lagi.",
      ),
    );
    expect(list()).toEqual(firstPage);
    expect(toast()?.actionLabel).toBe("Coba lagi");

    fetchApi.mockResolvedValueOnce({ ...existing, id: "new" });
    act(() => {
      store.dispatch(runToastAction(toast()?.id ?? ""));
    });
    await waitFor(() => expect(fetchApi).toHaveBeenCalledTimes(2));
    expect(fetchApi).toHaveBeenLastCalledWith("/api/transactions", {
      method: "POST",
      body: JSON.stringify(input),
    });
  });

  it("says what the server refused, without a retry that cannot help", async () => {
    fetchApi.mockRejectedValueOnce(
      new ApiError({
        status: 400,
        code: "validation_error",
        message: "Data tidak valid",
        fieldErrors: { categoryId: ["Kategori tidak ditemukan"] },
      }),
    );
    const { result, toast } = setup(() => useCreateTransaction());

    act(() => result.current.mutate(input));

    await waitFor(() =>
      expect(toast()?.message).toBe(
        "Transaksi gagal disimpan. Kategori tidak ditemukan",
      ),
    );
    expect(toast()?.actionLabel).toBeUndefined();
  });
});

describe("useUpdateTransaction", () => {
  it("changes the row at once", async () => {
    fetchApi.mockReturnValue(new Promise(() => {}));
    const { result, list } = setup(() => useUpdateTransaction());

    act(() => result.current.mutate({ id: existing.id, values: { ...input } }));

    await waitFor(() => expect(list()?.data[0]?.amount).toBe(12_000));
    expect(list()?.data[0]).toMatchObject({ id: existing.id, note: "Kopi" });
    expect(fetchApi).toHaveBeenCalledWith(`/api/transactions/${existing.id}`, {
      method: "PATCH",
      body: JSON.stringify(input),
    });
  });

  it("puts the old row back when it fails", async () => {
    fetchApi.mockRejectedValueOnce(serverError());
    const { result, list, toast } = setup(() => useUpdateTransaction());

    act(() => result.current.mutate({ id: existing.id, values: input }));

    await waitFor(() =>
      expect(toast()?.message).toMatch(/^Transaksi gagal disimpan\./),
    );
    expect(list()).toEqual(firstPage);
  });

  it("sends the same change again with Coba lagi", async () => {
    fetchApi.mockRejectedValueOnce(serverError());
    const { result, toast, store } = setup(() => useUpdateTransaction());
    act(() => result.current.mutate({ id: existing.id, values: input }));
    await waitFor(() => expect(toast()?.actionLabel).toBe("Coba lagi"));

    fetchApi.mockResolvedValueOnce({ ...existing, ...input });
    act(() => {
      store.dispatch(runToastAction(toast()?.id ?? ""));
    });

    // Shorter than the test's own limit, so a retry that never comes
    // fails here and says so.
    await waitFor(() => expect(fetchApi).toHaveBeenCalledTimes(2), {
      timeout: 1000,
    });
    const patch = [
      `/api/transactions/${existing.id}`,
      { method: "PATCH", body: JSON.stringify(input) },
    ];
    expect(fetchApi.mock.calls).toStrictEqual([patch, patch]);
    await waitFor(() => expect(toast()?.message).toBe("Transaksi disimpan"));
  });
});

describe("useDeleteTransaction", () => {
  it("removes the row at once and can undo by adding it again", async () => {
    fetchApi.mockResolvedValueOnce(undefined);
    const { result, list, toast, store } = setup(() => useDeleteTransaction());

    act(() => result.current.mutate(existing.id));

    await waitFor(() => expect(toast()?.message).toBe("Transaksi dihapus"));
    expect(list()).toMatchObject({ data: [], total: 0 });
    expect(fetchApi).toHaveBeenCalledWith(`/api/transactions/${existing.id}`, {
      method: "DELETE",
    });
    expect(toast()?.actionLabel).toBe("Urungkan");

    fetchApi.mockResolvedValueOnce({ ...existing, id: "again" });
    act(() => {
      store.dispatch(runToastAction(toast()?.id ?? ""));
    });

    await waitFor(() =>
      expect(toast()?.message).toBe("Transaksi dikembalikan"),
    );
    expect(fetchApi).toHaveBeenLastCalledWith("/api/transactions", {
      method: "POST",
      body: JSON.stringify({
        type: existing.type,
        categoryId: existing.category.id,
        amount: existing.amount,
        date: existing.date,
        note: existing.note,
      }),
    });
  });

  // Nothing to put back: neither a list nor the detail held the row.
  it("offers no undo for a row it never had", async () => {
    const unknownId = "0b6e5f00-0000-4000-8000-0000000000ff";
    fetchApi.mockResolvedValueOnce(undefined);
    const { result, toast, queryClient } = setup(() => useDeleteTransaction());
    expect(
      queryClient.getQueryData(transactionKeys.detail(unknownId)),
    ).toBeUndefined();

    act(() => result.current.mutate(unknownId));

    await waitFor(() => expect(toast()?.message).toBe("Transaksi dihapus"));
    expect(toast()?.actionLabel).toBeUndefined();
  });

  it("brings the row back when deleting fails", async () => {
    fetchApi.mockRejectedValueOnce(serverError());
    const { result, list, toast } = setup(() => useDeleteTransaction());

    act(() => result.current.mutate(existing.id));

    await waitFor(() =>
      expect(toast()?.message).toBe(
        "Transaksi gagal dihapus. Periksa koneksi lalu coba lagi.",
      ),
    );
    expect(list()).toEqual(firstPage);
  });

  // The list shown gives the focus to the row that came back, but only once
  // the lists have loaded again: until then the row has a temporary id
  // (use-focus-after-transaction-restore.ts).
  it("names the row that came back once the lists have been refetched", async () => {
    const utils = await deleted();
    const seen = watchRestored(utils);

    fetchApi.mockResolvedValueOnce({ ...existing, id: "again" });
    utils.undo();

    await waitFor(() => expect(seen).toHaveLength(1));
    expect(seen).toStrictEqual([
      { restored: { id: "again" }, refetched: true },
    ]);
  });

  it("names no row when the undo fails", async () => {
    const utils = await deleted();
    const seen = watchRestored(utils);

    fetchApi.mockRejectedValueOnce(serverError());
    utils.undo();

    await waitFor(() => expect(seen).toHaveLength(1));
    expect(seen).toStrictEqual([{ restored: { id: null }, refetched: true }]);
  });
});

/**
 * Deletes `transaction` and waits until the delete has settled (its own
 * refetch included); `undo` presses the toast's Urungkan.
 */
async function deleted(transaction: TransactionDto = existing) {
  fetchApi.mockResolvedValueOnce(undefined);
  const utils = setup(() => useDeleteTransaction());
  utils.queryClient.setQueryData(listKey, {
    ...firstPage,
    data: [transaction],
  });
  act(() => utils.result.current.mutate(transaction.id));
  await waitFor(() => expect(utils.result.current.isSuccess).toBe(true));
  expect(utils.toast()?.message).toBe("Transaksi dihapus");
  // Fresh again, so `watchRestored` sees whether the undo refetched it.
  utils.queryClient.setQueryData(listKey, { ...firstPage, data: [], total: 0 });
  const undo = () =>
    act(() => {
      utils.store.dispatch(runToastAction(utils.toast()?.id ?? ""));
    });
  return { ...utils, undo };
}

/**
 * Every value `transactionEditor.restored` is set to, with whether the list
 * had been marked for a refetch by then.
 */
function watchRestored({
  store,
  queryClient,
}: Pick<ReturnType<typeof setup>, "store" | "queryClient">) {
  const seen: Array<{ restored: unknown; refetched: boolean | undefined }> = [];
  store.subscribe(() => {
    const { restored } = store.getState().transactionEditor;
    if (restored === null || restored === seen.at(-1)?.restored) return;
    seen.push({
      restored,
      refetched: queryClient.getQueryState(listKey)?.isInvalidated,
    });
  });
  return seen;
}

describe("linked to a bill", () => {
  // Deleting a bill's payment leaves that month unpaid. Urungkan pays the
  // same month again, so the transaction comes back linked to the bill.
  const BILL_ID = "0b6e5f00-0000-4000-8000-0000000000b1";
  const linked: TransactionDto = {
    ...existing,
    amount: 330_000,
    date: "2026-11-05",
    note: "Internet rumah",
    bill: { id: BILL_ID, period: "2026-11", name: "Internet rumah" },
  };
  const paymentsPath = `/api/bills/${BILL_ID}/payments`;
  const samePayment = {
    method: "POST",
    body: JSON.stringify({
      period: "2026-11",
      date: "2026-11-05",
      amount: 330_000,
    }),
  };

  async function deleteLinked() {
    fetchApi.mockResolvedValueOnce(undefined);
    const utils = setup(() => useDeleteTransaction());
    utils.queryClient.setQueryData(listKey, { ...firstPage, data: [linked] });
    act(() => utils.result.current.mutate(linked.id));
    await waitFor(() =>
      expect(utils.toast()?.message).toBe("Transaksi dihapus"),
    );
    const undo = () =>
      act(() => {
        utils.store.dispatch(runToastAction(utils.toast()?.id ?? ""));
      });
    return { ...utils, undo };
  }

  it("undoes by paying the same month of the bill again", async () => {
    const { toast, undo } = await deleteLinked();

    fetchApi.mockResolvedValueOnce({ ...linked, id: "again" });
    undo();

    await waitFor(() =>
      expect(toast()?.message).toBe("Transaksi dikembalikan"),
    );
    expect(fetchApi).toHaveBeenLastCalledWith(paymentsPath, samePayment);
    expect(fetchApi).not.toHaveBeenCalledWith(
      "/api/transactions",
      expect.anything(),
    );
  });

  it("says which month cannot be paid again when it is not the next one", async () => {
    const { toast, undo } = await deleteLinked();

    fetchApi.mockRejectedValueOnce(
      new ApiError({
        status: 409,
        code: "conflict",
        message: "Periode ini sudah dibayar atau bukan giliran berikutnya",
        fieldErrors: {
          period: ["Periode ini sudah dibayar atau bukan giliran berikutnya"],
        },
      }),
    );
    undo();

    await waitFor(() =>
      expect(toast()?.message).toBe(
        "Transaksi gagal disimpan. Internet rumah November 2026 bukan tagihan berikutnya yang harus dibayar. Cek halaman Tagihan.",
      ),
    );
    expect(toast()?.actionLabel).toBeUndefined();
  });

  it("says the bill is gone when it was deleted meanwhile", async () => {
    const { toast, undo } = await deleteLinked();

    fetchApi.mockRejectedValueOnce(
      new ApiError({
        status: 404,
        code: "not_found",
        message: "Data tidak ditemukan",
      }),
    );
    undo();

    await waitFor(() =>
      expect(toast()?.message).toBe(
        "Transaksi gagal disimpan. Tagihan Internet rumah sudah dihapus.",
      ),
    );
    expect(toast()?.actionLabel).toBeUndefined();
  });

  it("offers to try the undo again after a network failure", async () => {
    const { toast, undo } = await deleteLinked();

    fetchApi.mockRejectedValueOnce(serverError());
    undo();
    await waitFor(() =>
      expect(toast()?.message).toBe(
        "Transaksi gagal disimpan. Periksa koneksi lalu coba lagi.",
      ),
    );

    fetchApi.mockResolvedValueOnce({ ...linked, id: "again" });
    undo();
    await waitFor(() =>
      expect(toast()?.message).toBe("Transaksi dikembalikan"),
    );
    expect(fetchApi).toHaveBeenLastCalledWith(paymentsPath, samePayment);
  });

  it("names the payment that came back once the lists have been refetched", async () => {
    const utils = await deleted(linked);
    const seen = watchRestored(utils);

    fetchApi.mockResolvedValueOnce({ ...linked, id: "again" });
    utils.undo();

    await waitFor(() => expect(seen).toHaveLength(1));
    expect(seen).toStrictEqual([
      { restored: { id: "again" }, refetched: true },
    ]);
    expect(fetchApi).toHaveBeenLastCalledWith(paymentsPath, samePayment);
  });

  it("names no row when paying the month again fails", async () => {
    const utils = await deleted(linked);
    const seen = watchRestored(utils);

    fetchApi.mockRejectedValueOnce(serverError());
    utils.undo();

    await waitFor(() => expect(seen).toHaveLength(1));
    expect(seen).toStrictEqual([{ restored: { id: null }, refetched: true }]);
  });
});

// On the page, Urungkan loads the list and its summary again. The list names
// the row that came back as soon as the lists are back, so a slow summary
// does not leave the focus on the page meanwhile (U2c); and neither of them
// is requested twice for it.
describe("Urungkan beside a list and its summary", () => {
  const BILL_ID = "0b6e5f00-0000-4000-8000-0000000000b1";
  const payment: TransactionDto = {
    ...existing,
    amount: 330_000,
    date: "2026-11-05",
    note: "Internet rumah",
    bill: { id: BILL_ID, period: "2026-11", name: "Internet rumah" },
  };
  const summary: TransactionSummary = {
    income: { total: 0, count: 0 },
    expense: { total: 35_000, count: 1 },
    balance: -35_000,
  };

  /**
   * The delete hook beside an active list and summary, as on the page, with
   * `transaction` deleted and that delete settled. The fake API keeps the
   * list's rows. `undo(answer)` holds every summary request from then on,
   * presses Urungkan with `answer` as the server's reply to the restore,
   * and returns every value `restored` is set to, with the ids the cached
   * list held at that moment. `release()` lets the summary through and waits
   * until everything has settled.
   */
  async function deletedOnScreen(transaction: TransactionDto) {
    let rows = [transaction];
    let held: Promise<void> | null = null;
    let releaseHeld = () => {};
    let answer = async (): Promise<TransactionDto> => transaction;
    const requests: string[] = [];
    fetchApi.mockImplementation(async (path, init) => {
      const method = init?.method ?? "GET";
      requests.push(`${method} ${path}`);
      if (method === "DELETE") {
        rows = [];
        return undefined;
      }
      if (method === "POST") {
        const saved = await answer();
        rows = [saved];
        return saved;
      }
      if (path === "/api/transactions/summary") {
        await held;
        return summary;
      }
      if (path === "/api/transactions") {
        return { data: rows, page: 1, pageSize: 20, total: rows.length };
      }
      throw new Error(`unexpected request: ${method} ${path}`);
    });

    const utils = setup(() => {
      useTransactions(DEFAULT_LIST_QUERY);
      useTransactionSummary(filtersOf(DEFAULT_LIST_QUERY));
      return useDeleteTransaction();
    });
    const settled = () =>
      waitFor(() => {
        expect(utils.queryClient.isFetching()).toBe(0);
        expect(utils.queryClient.isMutating()).toBe(0);
      });
    await settled();
    act(() => utils.result.current.mutate(transaction.id));
    await waitFor(() => expect(utils.result.current.isSuccess).toBe(true));
    await settled();

    const undo = (reply: () => Promise<TransactionDto>) => {
      answer = reply;
      held = new Promise((resolve) => {
        releaseHeld = resolve;
      });
      requests.length = 0;
      const seen: Array<{ restored: unknown; rows: string[] | undefined }> = [];
      utils.store.subscribe(() => {
        const { restored } = utils.store.getState().transactionEditor;
        if (restored === null || restored === seen.at(-1)?.restored) return;
        seen.push({
          restored,
          rows: utils.list()?.data.map((t) => t.id),
        });
      });
      act(() => {
        utils.store.dispatch(runToastAction(utils.toast()?.id ?? ""));
      });
      return seen;
    };
    const release = async () => {
      releaseHeld();
      await settled();
    };
    return { undo, release, requests };
  }

  describe.each([
    ["a transaction", existing, "POST /api/transactions"],
    ["a bill's payment", payment, `POST /api/bills/${BILL_ID}/payments`],
  ])("for %s", (_name, transaction, restoreRequest) => {
    const saved = async () => ({ ...transaction, id: "again" });
    const refused = async (): Promise<TransactionDto> => {
      throw serverError();
    };
    // The fake API answers at once, so 1 s is plenty, and a failure then
    // reads as one (waitFor's 5 s equals the test's own limit).
    const named = (seen: unknown[]) =>
      waitFor(() => expect(seen).toHaveLength(1), { timeout: 1000 });

    it("names the row as soon as the lists are back, while the summary still loads", async () => {
      const page = await deletedOnScreen(transaction);
      const seen = page.undo(saved);

      await named(seen);
      expect(seen).toStrictEqual([
        { restored: { id: "again" }, rows: ["again"] },
      ]);
      await page.release();
    });

    it("loads the list and the summary once each", async () => {
      const page = await deletedOnScreen(transaction);
      page.undo(saved);

      await waitFor(() =>
        expect(page.requests).toContain("GET /api/transactions/summary"),
      );
      await page.release();
      expect([...page.requests].sort()).toStrictEqual(
        [
          restoreRequest,
          "GET /api/transactions",
          "GET /api/transactions/summary",
        ].sort(),
      );
    });

    it("names no row as soon as the lists are back when the undo fails", async () => {
      const page = await deletedOnScreen(transaction);
      const seen = page.undo(refused);

      await named(seen);
      expect(seen).toStrictEqual([{ restored: { id: null }, rows: [] }]);
      await page.release();
    });
  });
});

describe("budgets and bills", () => {
  // A budget's spending comes from the transactions, and a bill's months are
  // paid by them, so every change must refetch both too (their pages and the
  // dashboard cards).
  const budgetKey = budgetKeys.month("2026-11");
  const billKey = billKeys.list("2026-11-29");

  function setupWithBudgets<Result>(hook: () => Result) {
    fetchApi.mockResolvedValueOnce({ ...existing, id: "saved" });
    const utils = setup(hook);
    utils.queryClient.setQueryData(budgetKey, []);
    utils.queryClient.setQueryData(billKey, []);
    const refetched = () =>
      waitFor(() => {
        expect(utils.queryClient.getQueryState(budgetKey)?.isInvalidated).toBe(
          true,
        );
        expect(utils.queryClient.getQueryState(billKey)?.isInvalidated).toBe(
          true,
        );
      });
    return { ...utils, refetched };
  }

  it("refetches them after adding a transaction", async () => {
    const { result, refetched } = setupWithBudgets(() =>
      useCreateTransaction(),
    );
    act(() => result.current.mutate(input));
    await refetched();
  });

  it("refetches them after editing a transaction", async () => {
    const { result, refetched } = setupWithBudgets(() =>
      useUpdateTransaction(),
    );
    act(() => result.current.mutate({ id: existing.id, values: input }));
    await refetched();
  });

  it("refetches them after deleting a transaction", async () => {
    const { result, refetched } = setupWithBudgets(() =>
      useDeleteTransaction(),
    );
    act(() => result.current.mutate(existing.id));
    await refetched();
  });
});

describe("filtered and phone lists", () => {
  const GAJI = "9a1c2b4e-8a7d-4c5e-9f60-1a2b3c4d5e6f";
  const makanKey = transactionKeys.list({
    ...DEFAULT_LIST_QUERY,
    category: MAKAN,
  });
  const incomeKey = transactionKeys.list({
    ...DEFAULT_LIST_QUERY,
    type: "income",
  });
  const salary: TransactionDto = {
    ...existing,
    id: "0b6e5f00-0000-4000-8000-000000000002",
    type: "income",
    amount: 8_500_000,
    category: { id: GAJI, name: "Gaji", icon: "wallet" },
  };
  const incomePage: TransactionPage = { ...firstPage, data: [salary] };
  const phoneKey = transactionKeys.infinite({
    sort: DEFAULT_LIST_QUERY.sort,
    order: DEFAULT_LIST_QUERY.order,
    pageSize: DEFAULT_LIST_QUERY.pageSize,
  });
  const phoneList: InfiniteData<TransactionPage, number> = {
    pages: [firstPage],
    pageParams: [1],
  };

  function setupFiltered<Result>(hook: () => Result) {
    const utils = setup(hook);
    utils.queryClient.setQueryData(makanKey, firstPage);
    utils.queryClient.setQueryData(incomeKey, incomePage);
    utils.queryClient.setQueryData(phoneKey, phoneList);
    const get = (key: readonly unknown[]) =>
      utils.queryClient.getQueryData(key);
    return { ...utils, get };
  }

  it("adds the new transaction only to the lists it matches", async () => {
    fetchApi.mockReturnValue(new Promise(() => {}));
    const { result, get } = setupFiltered(() => useCreateTransaction());

    act(() => result.current.mutate(input));

    await waitFor(() => expect(get(makanKey)).toMatchObject({ total: 2 }));
    expect(get(incomeKey)).toEqual(incomePage);
    expect(get(phoneKey)).toMatchObject({
      pages: [{ total: 2, data: [{ note: "Kopi" }, { id: existing.id }] }],
    });
  });

  it("puts every list back, phone lists too, when it fails", async () => {
    fetchApi.mockRejectedValueOnce(serverError());
    const { result, get, toast } = setupFiltered(() => useCreateTransaction());

    act(() => result.current.mutate(input));

    await waitFor(() =>
      expect(toast()?.message).toMatch(/^Transaksi gagal disimpan\./),
    );
    expect(get(makanKey)).toEqual(firstPage);
    expect(get(incomeKey)).toEqual(incomePage);
    expect(get(phoneKey)).toEqual(phoneList);
  });

  it("takes an edited row out of a list it no longer matches", async () => {
    fetchApi.mockReturnValue(new Promise(() => {}));
    const { result, get } = setupFiltered(() => useUpdateTransaction());

    act(() =>
      result.current.mutate({
        id: existing.id,
        values: { ...input, type: "income", categoryId: GAJI },
      }),
    );

    await waitFor(() =>
      expect(get(makanKey)).toMatchObject({ data: [], total: 0 }),
    );
  });

  it("deletes the row from the phone list as well", async () => {
    fetchApi.mockResolvedValueOnce(undefined);
    const { result, get, toast } = setupFiltered(() => useDeleteTransaction());

    act(() => result.current.mutate(existing.id));

    await waitFor(() => expect(toast()?.message).toBe("Transaksi dihapus"));
    expect(get(phoneKey)).toMatchObject({ pages: [{ data: [], total: 0 }] });
  });
});
