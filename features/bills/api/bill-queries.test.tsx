import { act, waitFor } from "@testing-library/react";

import { budgetKeys } from "@/features/budgets/api/keys";
import { transactionKeys } from "@/features/transactions/api/keys";
import { ApiError, apiFetch } from "@/lib/api/client";
import { runToastAction } from "@/lib/store/toast-slice";
import type { BillInput, BillSnapshot, BillStatus } from "@/schemas/bill";
import type { TransactionDto } from "@/schemas/transaction";
import { renderHookWithProviders } from "@/test/render-with-providers";

import { billKeys } from "./keys";
import { useBills } from "./use-bills";
import { useCreateBill } from "./use-create-bill";
import { useDeleteBill } from "./use-delete-bill";
import { usePayBill } from "./use-pay-bill";
import { useUpdateBill } from "./use-update-bill";

jest.mock("@/lib/api/client", () => ({
  ...jest.requireActual("@/lib/api/client"),
  apiFetch: jest.fn(),
}));

const fetchApi = jest.mocked(apiFetch);

const TODAY = "2026-11-29";
const TAGIHAN = "3f1c2b4e-8a7d-4c5e-9f60-1a2b3c4d5e6f";
const BILL_ID = "0b6e5f00-0000-4000-8000-000000000001";
const PAYMENT_ID = "0b6e5f00-0000-4000-8000-000000000002";

const bill: BillStatus = {
  id: BILL_ID,
  kind: "monthly",
  name: "Internet rumah",
  category: { id: TAGIHAN, name: "Tagihan", icon: "receipt" },
  amount: 330_000,
  dueDay: 5,
  firstPeriod: "2026-06",
  totalInstallments: null,
  paidBefore: 0,
  paidCount: 5,
  next: { period: "2026-11", dueDate: "2026-11-05", installment: null },
  overdueCount: 1,
  thisMonth: { period: "2026-11", dueDate: "2026-11-05", payment: null },
};

const snapshot: BillSnapshot = {
  id: BILL_ID,
  kind: "monthly",
  name: "Internet rumah",
  categoryId: TAGIHAN,
  amount: 330_000,
  dueDay: 5,
  firstPeriod: "2026-06",
  totalInstallments: null,
  paidBefore: 0,
  payments: [
    {
      transactionId: "0b6e5f00-0000-4000-8000-000000000010",
      period: "2026-06",
    },
  ],
};

const payment: TransactionDto = {
  id: PAYMENT_ID,
  type: "expense",
  amount: 330_000,
  date: "2026-11-29",
  note: "Internet rumah",
  category: { id: TAGIHAN, name: "Tagihan", icon: "receipt" },
  bill: { id: BILL_ID, period: "2026-11", name: "Internet rumah" },
  createdAt: "2026-11-29T05:00:00.000Z",
  updatedAt: "2026-11-29T05:00:00.000Z",
};

const listKey = billKeys.list(TODAY);
// A transaction list and a budget month: paying or changing a bill changes
// both (a new expense, or a bill's name on its payments).
const transactionListKey = transactionKeys.lists();
const budgetKey = budgetKeys.month("2026-11");

function setup<Result>(hook: () => Result) {
  const utils = renderHookWithProviders(hook);
  utils.queryClient.setQueryData(listKey, [bill]);
  utils.queryClient.setQueryData(transactionListKey, []);
  utils.queryClient.setQueryData(budgetKey, []);
  const toast = () => utils.store.getState().toast.current;
  const invalidated = (key: readonly unknown[]) =>
    utils.queryClient.getQueryState(key)?.isInvalidated;
  // Every bill change refetches the bills, the transactions and the budgets.
  const refetchedAll = () =>
    waitFor(() => {
      expect(invalidated(listKey)).toBe(true);
      expect(invalidated(transactionListKey)).toBe(true);
      expect(invalidated(budgetKey)).toBe(true);
    });
  const runAction = () =>
    act(() => {
      utils.store.dispatch(runToastAction(toast()?.id ?? ""));
    });
  return { ...utils, toast, refetchedAll, runAction };
}

const serverError = () =>
  new ApiError({ status: 500, code: "unknown", message: "x" });
const conflictOn = (field: string, message: string) =>
  new ApiError({
    status: 409,
    code: "conflict",
    message,
    fieldErrors: { [field]: [message] },
  });

afterEach(() => fetchApi.mockReset());

describe("billKeys", () => {
  it("keeps every list under `all`", () => {
    expect(listKey).toStrictEqual(["bills", "list", TODAY]);
    expect(listKey.slice(0, 1)).toStrictEqual(billKeys.all);
  });
});

describe("useBills", () => {
  it("loads the bills as of today under its own key", async () => {
    fetchApi.mockResolvedValueOnce([bill]);
    const { result, queryClient } = renderHookWithProviders(() =>
      useBills(TODAY),
    );

    await waitFor(() => expect(result.current.data).toEqual([bill]));
    expect(fetchApi).toHaveBeenCalledWith(`/api/bills?date=${TODAY}`, {
      signal: expect.any(AbortSignal),
    });
    expect(queryClient.getQueryData(listKey)).toEqual([bill]);
  });
});

describe("useCreateBill", () => {
  const input: BillInput = {
    kind: "monthly",
    name: "Internet rumah",
    categoryId: TAGIHAN,
    amount: 330_000,
    dueDay: 5,
    totalInstallments: null,
    paidBefore: 0,
  };

  it("saves, confirms with a toast and refetches", async () => {
    fetchApi.mockResolvedValueOnce(bill);
    const { result, toast, refetchedAll } = setup(() => useCreateBill());

    act(() => result.current.mutate(input));

    await waitFor(() => expect(toast()?.message).toBe("Tagihan disimpan"));
    expect(fetchApi).toHaveBeenCalledWith("/api/bills", {
      method: "POST",
      body: JSON.stringify(input),
    });
    await refetchedAll();
  });

  it("leaves a failure to the form, without a toast", async () => {
    fetchApi.mockRejectedValueOnce(serverError());
    const { result, toast } = setup(() => useCreateBill());

    act(() => result.current.mutate(input));

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(toast()).toBeNull();
  });
});

describe("useUpdateBill", () => {
  it("saves the changes and refetches", async () => {
    fetchApi.mockResolvedValueOnce({ ...bill, name: "Wifi" });
    const { result, toast, refetchedAll } = setup(() => useUpdateBill());

    act(() => result.current.mutate({ id: BILL_ID, values: { name: "Wifi" } }));

    await waitFor(() => expect(toast()?.message).toBe("Tagihan disimpan"));
    expect(fetchApi).toHaveBeenCalledWith(`/api/bills/${BILL_ID}`, {
      method: "PATCH",
      body: JSON.stringify({ name: "Wifi" }),
    });
    await refetchedAll();
  });

  it("leaves a failure to the form, without a toast", async () => {
    fetchApi.mockRejectedValueOnce(
      conflictOn(
        "totalInstallments",
        "Lebih sedikit dari angsuran yang sudah dibayar",
      ),
    );
    const { result, toast } = setup(() => useUpdateBill());

    act(() =>
      result.current.mutate({ id: BILL_ID, values: { totalInstallments: 2 } }),
    );

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error).toMatchObject({ status: 409 });
    expect(toast()).toBeNull();
  });
});

describe("useDeleteBill", () => {
  it("deletes, refetches and undoes with the snapshot the server gave", async () => {
    fetchApi.mockResolvedValueOnce(snapshot);
    const { result, toast, refetchedAll, runAction } = setup(() =>
      useDeleteBill(),
    );

    act(() => result.current.mutate(BILL_ID));

    await waitFor(() => expect(toast()?.message).toBe("Tagihan dihapus"));
    expect(fetchApi).toHaveBeenCalledWith(`/api/bills/${BILL_ID}`, {
      method: "DELETE",
    });
    expect(toast()?.actionLabel).toBe("Urungkan");
    await refetchedAll();

    fetchApi.mockResolvedValueOnce(bill);
    runAction();

    await waitFor(() => expect(toast()?.message).toBe("Tagihan dikembalikan"));
    expect(fetchApi).toHaveBeenLastCalledWith("/api/bills/restore", {
      method: "POST",
      body: JSON.stringify(snapshot),
    });
  });

  it("says why the undo was refused", async () => {
    fetchApi.mockResolvedValueOnce(snapshot);
    const { result, toast, runAction } = setup(() => useDeleteBill());
    act(() => result.current.mutate(BILL_ID));
    await waitFor(() => expect(toast()?.message).toBe("Tagihan dihapus"));

    fetchApi.mockRejectedValueOnce(
      conflictOn("id", "Tagihan ini sudah dikembalikan"),
    );
    runAction();

    await waitFor(() =>
      expect(toast()?.message).toBe(
        "Tagihan gagal disimpan. Tagihan ini sudah dikembalikan",
      ),
    );
    expect(toast()?.actionLabel).toBeUndefined();
  });

  it("sends the same snapshot again with Coba lagi when the undo fails", async () => {
    fetchApi.mockResolvedValueOnce(snapshot);
    const { result, toast, runAction } = setup(() => useDeleteBill());
    act(() => result.current.mutate(BILL_ID));
    await waitFor(() => expect(toast()?.message).toBe("Tagihan dihapus"));

    fetchApi.mockRejectedValueOnce(serverError());
    runAction();
    await waitFor(() => expect(toast()?.actionLabel).toBe("Coba lagi"));
    expect(toast()?.message).toBe(
      "Tagihan gagal disimpan. Periksa koneksi lalu coba lagi.",
    );

    fetchApi.mockResolvedValueOnce(bill);
    runAction();

    await waitFor(() => expect(fetchApi).toHaveBeenCalledTimes(3), {
      timeout: 1000,
    });
    expect(fetchApi).toHaveBeenLastCalledWith("/api/bills/restore", {
      method: "POST",
      body: JSON.stringify(snapshot),
    });
    await waitFor(() => expect(toast()?.message).toBe("Tagihan dikembalikan"));
  });

  it("offers to try again when deleting fails", async () => {
    fetchApi.mockRejectedValueOnce(serverError());
    const { result, toast, runAction } = setup(() => useDeleteBill());

    act(() => result.current.mutate(BILL_ID));

    await waitFor(() =>
      expect(toast()?.message).toBe(
        "Tagihan gagal dihapus. Periksa koneksi lalu coba lagi.",
      ),
    );
    expect(toast()?.actionLabel).toBe("Coba lagi");

    fetchApi.mockResolvedValueOnce(snapshot);
    runAction();
    await waitFor(() => expect(fetchApi).toHaveBeenCalledTimes(2));
    expect(fetchApi).toHaveBeenLastCalledWith(`/api/bills/${BILL_ID}`, {
      method: "DELETE",
    });
  });
});

describe("usePayBill", () => {
  const values = { period: "2026-11", date: "2026-11-29", amount: 330_000 };

  it("records the payment, refetches and undoes by deleting its transaction", async () => {
    fetchApi.mockResolvedValueOnce(payment);
    const { result, toast, refetchedAll, runAction, queryClient } = setup(() =>
      usePayBill(),
    );

    act(() => result.current.mutate({ billId: BILL_ID, payment: values }));

    await waitFor(() =>
      expect(toast()?.message).toBe(
        "Tagihan ditandai dibayar. Transaksi dibuat.",
      ),
    );
    expect(fetchApi).toHaveBeenCalledWith(`/api/bills/${BILL_ID}/payments`, {
      method: "POST",
      body: JSON.stringify(values),
    });
    expect(toast()?.actionLabel).toBe("Urungkan");
    await refetchedAll();

    queryClient.setQueryData(transactionKeys.detail(PAYMENT_ID), payment);
    fetchApi.mockResolvedValueOnce(undefined);
    runAction();

    await waitFor(() =>
      expect(toast()?.message).toBe("Tagihan kembali belum dibayar"),
    );
    expect(fetchApi).toHaveBeenLastCalledWith(
      `/api/transactions/${PAYMENT_ID}`,
      { method: "DELETE" },
    );
    expect(
      queryClient.getQueryData(transactionKeys.detail(PAYMENT_ID)),
    ).toBeUndefined();
    await refetchedAll();
  });

  it("leaves a refused payment to the dialog, without a toast", async () => {
    fetchApi.mockRejectedValueOnce(
      conflictOn(
        "period",
        "Periode ini sudah dibayar atau bukan giliran berikutnya",
      ),
    );
    const { result, toast } = setup(() => usePayBill());

    act(() => result.current.mutate({ billId: BILL_ID, payment: values }));

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error).toMatchObject({ status: 409 });
    expect(toast()).toBeNull();
  });

  it("offers to try the undo again when it fails", async () => {
    fetchApi.mockResolvedValueOnce(payment);
    const { result, toast, runAction } = setup(() => usePayBill());
    act(() => result.current.mutate({ billId: BILL_ID, payment: values }));
    await waitFor(() => expect(toast()?.actionLabel).toBe("Urungkan"));

    fetchApi.mockRejectedValueOnce(serverError());
    runAction();

    await waitFor(() =>
      expect(toast()?.message).toBe(
        "Transaksi gagal dihapus. Periksa koneksi lalu coba lagi.",
      ),
    );
    fetchApi.mockResolvedValueOnce(undefined);
    runAction();
    await waitFor(() =>
      expect(toast()?.message).toBe("Tagihan kembali belum dibayar"),
    );
    expect(fetchApi).toHaveBeenCalledTimes(3);
  });

  // The page may move the focus to the bill's Bayar, which shows only once
  // the bills have loaded again (the paid name that held it is gone then).
  it("names the bill unpaid again once the bills have been refetched", async () => {
    fetchApi.mockResolvedValueOnce(payment);
    const refetchedWhenCalled: Array<boolean | undefined> = [];
    const onUndone = jest.fn(() => {
      refetchedWhenCalled.push(
        queryClient.getQueryState(listKey)?.isInvalidated,
      );
    });
    const { result, toast, runAction, queryClient } = setup(() =>
      usePayBill({ onUndone }),
    );
    act(() => result.current.mutate({ billId: BILL_ID, payment: values }));
    await waitFor(() => expect(toast()?.actionLabel).toBe("Urungkan"));
    queryClient.setQueryData(listKey, [bill]);

    fetchApi.mockResolvedValueOnce(undefined);
    runAction();

    await waitFor(() => expect(onUndone).toHaveBeenCalledTimes(1));
    expect(onUndone).toHaveBeenCalledWith(BILL_ID);
    expect(refetchedWhenCalled).toStrictEqual([true]);
  });

  it("names no bill when the undo fails, until a retry goes through", async () => {
    fetchApi.mockResolvedValueOnce(payment);
    const onUndone = jest.fn();
    const { result, toast, runAction } = setup(() => usePayBill({ onUndone }));
    act(() => result.current.mutate({ billId: BILL_ID, payment: values }));
    await waitFor(() => expect(toast()?.actionLabel).toBe("Urungkan"));

    fetchApi.mockRejectedValueOnce(serverError());
    runAction();
    await waitFor(() => expect(toast()?.actionLabel).toBe("Coba lagi"));
    expect(onUndone).not.toHaveBeenCalled();

    fetchApi.mockResolvedValueOnce(undefined);
    runAction();
    await waitFor(() => expect(onUndone).toHaveBeenCalledTimes(1));
    expect(onUndone).toHaveBeenCalledWith(BILL_ID);
  });
});
