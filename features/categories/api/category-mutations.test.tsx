import { act, waitFor } from "@testing-library/react";

import { billKeys } from "@/features/bills/api/keys";
import { budgetKeys } from "@/features/budgets/api/keys";
import { transactionKeys } from "@/features/transactions/api/keys";
import { ApiError, apiFetch } from "@/lib/api/client";
import type { CategoryDto } from "@/schemas/category";
import { renderHookWithProviders } from "@/test/render-with-providers";

import { categoryKeys } from "./keys";
import { useCategoryUsage } from "./use-category-usage";
import { useCreateCategory } from "./use-create-category";
import { useDeleteCategory } from "./use-delete-category";
import { useUpdateCategory } from "./use-update-category";

jest.mock("@/lib/api/client", () => ({
  ...jest.requireActual("@/lib/api/client"),
  apiFetch: jest.fn(),
}));

const fetchApi = jest.mocked(apiFetch);

const ID = "0b6e5f00-0000-4000-8000-000000000001";
const makan: CategoryDto = {
  id: ID,
  name: "Makan",
  type: "expense",
  icon: "utensils",
  isDefault: true,
};

// One cached query per place a category's name or icon shows up.
const KEYS = {
  categories: categoryKeys.all,
  transactions: transactionKeys.lists(),
  budgets: budgetKeys.month("2026-11"),
  bills: billKeys.list("2026-11-26"),
} as const;

function setup<Result>(hook: () => Result) {
  const utils = renderHookWithProviders(hook);
  for (const key of Object.values(KEYS)) {
    utils.queryClient.setQueryData(key, []);
  }
  const toast = () => utils.store.getState().toast.current;
  const invalidated = () =>
    Object.fromEntries(
      Object.entries(KEYS).map(([name, key]) => [
        name,
        utils.queryClient.getQueryState(key)?.isInvalidated ?? false,
      ]),
    );
  return { ...utils, toast, invalidated };
}

const serverError = () =>
  new ApiError({ status: 500, code: "unknown", message: "x" });

afterEach(() => fetchApi.mockReset());

describe("categoryKeys", () => {
  it("keeps the usage of a category under `all`", () => {
    expect(categoryKeys.usage(ID)).toStrictEqual(["categories", "usage", ID]);
  });
});

describe("useCreateCategory", () => {
  const input = { name: "Rumah", type: "expense", icon: "house" } as const;

  it("saves, confirms with a toast and reloads the categories", async () => {
    fetchApi.mockResolvedValueOnce({ ...makan, ...input, isDefault: false });
    const { result, toast, invalidated } = setup(() => useCreateCategory());

    act(() => result.current.mutate(input));

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(fetchApi).toHaveBeenCalledWith("/api/categories", {
      method: "POST",
      body: JSON.stringify(input),
    });
    expect(toast()?.message).toBe("Kategori ditambahkan");
    // A new category is not in any transaction, budget or bill yet.
    expect(invalidated()).toStrictEqual({
      categories: true,
      transactions: false,
      budgets: false,
      bills: false,
    });
  });

  it("leaves a failure to the form, without a toast", async () => {
    fetchApi.mockRejectedValueOnce(serverError());
    const { result, toast } = setup(() => useCreateCategory());

    act(() => result.current.mutate(input));

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(toast()).toBeNull();
  });
});

describe("useUpdateCategory", () => {
  it("saves, confirms with a toast and reloads everything that shows the name", async () => {
    fetchApi.mockResolvedValueOnce({ ...makan, name: "Jajan" });
    const { result, toast, invalidated } = setup(() => useUpdateCategory());

    act(() => result.current.mutate({ id: ID, patch: { name: "Jajan" } }));

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(fetchApi).toHaveBeenCalledWith(`/api/categories/${ID}`, {
      method: "PATCH",
      body: JSON.stringify({ name: "Jajan" }),
    });
    expect(toast()?.message).toBe("Kategori disimpan");
    expect(invalidated()).toStrictEqual({
      categories: true,
      transactions: true,
      budgets: true,
      bills: true,
    });
  });

  it("leaves a failure to the form, without a toast", async () => {
    fetchApi.mockRejectedValueOnce(serverError());
    const { result, toast } = setup(() => useUpdateCategory());

    act(() => result.current.mutate({ id: ID, patch: { icon: "car" } }));

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(toast()).toBeNull();
  });
});

describe("useCategoryUsage", () => {
  it("loads what deleting the category touches, under its own key", async () => {
    const usage = {
      transactions: 2,
      bills: 0,
      budget: null,
      lastOfType: false,
    };
    fetchApi.mockResolvedValueOnce(usage);
    const { result, queryClient } = renderHookWithProviders(() =>
      useCategoryUsage(ID),
    );

    await waitFor(() => expect(result.current.data).toStrictEqual(usage));
    expect(fetchApi).toHaveBeenCalledWith(`/api/categories/${ID}/usage`, {
      signal: expect.any(AbortSignal),
    });
    expect(queryClient.getQueryData(categoryKeys.usage(ID))).toStrictEqual(
      usage,
    );
  });

  it("asks nothing without a category", () => {
    const { result } = renderHookWithProviders(() => useCategoryUsage(null));
    expect(result.current.fetchStatus).toBe("idle");
    expect(fetchApi).not.toHaveBeenCalled();
  });
});

describe("useDeleteCategory", () => {
  const belanja: CategoryDto = { ...makan, id: "b1", name: "Belanja" };

  it("moves, deletes, says what moved and reloads everything", async () => {
    fetchApi.mockResolvedValueOnce({
      moved: { transactions: 40, bills: 1 },
      to: belanja,
    });
    const { result, toast, invalidated, queryClient } = setup(() =>
      useDeleteCategory(),
    );
    queryClient.setQueryData(categoryKeys.usage(ID), {
      transactions: 40,
      bills: 1,
      budget: null,
      lastOfType: false,
    });

    act(() => result.current.mutate({ category: makan, moveTo: "b1" }));

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(fetchApi).toHaveBeenCalledWith(`/api/categories/${ID}?moveTo=b1`, {
      method: "DELETE",
    });
    expect(toast()?.message).toBe(
      "Kategori dihapus. 40 transaksi dan 1 tagihan dipindah ke Belanja.",
    );
    // No Urungkan: moving back cannot be done cleanly.
    expect(toast()?.actionLabel).toBeUndefined();
    expect(invalidated()).toStrictEqual({
      categories: true,
      transactions: true,
      budgets: true,
      bills: true,
    });
    // The deleted category's usage is not asked again (it would be 404).
    expect(
      queryClient.getQueryState(categoryKeys.usage(ID))?.isInvalidated,
    ).toBe(false);
  });

  it("deletes an unused category without moveTo", async () => {
    fetchApi.mockResolvedValueOnce({
      moved: { transactions: 0, bills: 0 },
      to: null,
    });
    const { result, toast } = setup(() => useDeleteCategory());

    act(() => result.current.mutate({ category: makan }));

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(fetchApi).toHaveBeenCalledWith(`/api/categories/${ID}`, {
      method: "DELETE",
    });
    expect(toast()?.message).toBe("Kategori dihapus");
  });

  it("leaves a failure to the dialog, without a toast", async () => {
    fetchApi.mockRejectedValueOnce(serverError());
    const { result, toast } = setup(() => useDeleteCategory());

    act(() => result.current.mutate({ category: makan }));

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(toast()).toBeNull();
  });
});
