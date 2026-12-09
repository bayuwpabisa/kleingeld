import type { QueryClient } from "@tanstack/react-query";

import { refetchAfterChange } from "@/features/transactions/api/optimistic";

import { categoryKeys } from "./keys";

/**
 * After a category was renamed, given another icon or deleted: its name and
 * icon also show in the transactions, budgets and bills, so those load
 * again too (refetchAfterChange), not only the categories. Only the list
 * itself (`exact`): the usage of a category just deleted would answer 404,
 * and the delete dialog asks for usage again whenever it opens.
 */
export function refreshAfterCategoryChange(queryClient: QueryClient) {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: categoryKeys.all, exact: true }),
    refetchAfterChange(queryClient),
  ]);
}
