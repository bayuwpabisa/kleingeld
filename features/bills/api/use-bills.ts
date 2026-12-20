import { useQuery } from "@tanstack/react-query";

import { billKeys } from "./keys";
import { fetchBills } from "./requests";

/**
 * The user's bills with their schedule as of `today` ("YYYY-MM-DD", from
 * `todayInJakarta` on the server). Refetched after every bill or transaction
 * change (`billKeys.all`).
 */
export function useBills(today: string) {
  return useQuery({
    queryKey: billKeys.list(today),
    queryFn: ({ signal }) => fetchBills(today, signal),
  });
}
