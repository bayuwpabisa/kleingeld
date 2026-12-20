import { skipToken, useQuery } from "@tanstack/react-query";

import { categoryKeys } from "./keys";
import { fetchCategoryUsage } from "./requests";

/**
 * What deleting the category touches, for the delete dialog; nothing is
 * asked without a category. Always asked again when the dialog opens
 * (staleTime 0): a transaction may have been added meanwhile.
 */
export function useCategoryUsage(id: string | null) {
  return useQuery({
    queryKey: categoryKeys.usage(id ?? ""),
    queryFn: id ? ({ signal }) => fetchCategoryUsage(id, signal) : skipToken,
    staleTime: 0,
  });
}
