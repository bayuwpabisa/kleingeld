import type { QueryClient } from "@tanstack/react-query";

import { refetchAfterChange } from "@/features/transactions/api/optimistic";

import { categoryKeys } from "./keys";

/**
 * After a category was renamed, given another icon or deleted: its name and
 * icon also show in the transactions, budgets and bills, so those load
 * again too (refetchAfterChange), not only the categories.
 */
export function refreshAfterCategoryChange(queryClient: QueryClient) {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: categoryKeys.all }),
    refetchAfterChange(queryClient),
  ]);
}
