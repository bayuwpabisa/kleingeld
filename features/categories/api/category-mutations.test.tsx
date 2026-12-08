import { act, waitFor } from "@testing-library/react";

import { billKeys } from "@/features/bills/api/keys";
import { budgetKeys } from "@/features/budgets/api/keys";
import { transactionKeys } from "@/features/transactions/api/keys";
import { ApiError, apiFetch } from "@/lib/api/client";
import type { CategoryDto } from "@/schemas/category";
import { renderHookWithProviders } from "@/test/render-with-providers";

import { categoryKeys } from "./keys";
import { useCreateCategory } from "./use-create-category";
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
