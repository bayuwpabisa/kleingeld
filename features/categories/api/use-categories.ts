import { useQuery } from "@tanstack/react-query";

import { categoryKeys } from "./keys";
import { fetchCategories } from "./requests";

/** The user's categories. They rarely change, so they stay fresh for 5 min. */
export function useCategories() {
  return useQuery({
    queryKey: categoryKeys.all,
    queryFn: ({ signal }) => fetchCategories(signal),
    staleTime: 5 * 60 * 1000,
  });
}
