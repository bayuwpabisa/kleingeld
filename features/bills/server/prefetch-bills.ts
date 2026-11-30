import { dehydrate, type DehydratedState } from "@tanstack/react-query";

import type { AppDb } from "@/db/types";
import { prefetchQueryClient } from "@/lib/prefetch-client";

import { billKeys } from "../api/keys";
import { listBillStatus } from "./bills-repo";

/**
 * Server only. The user's bills with their schedule as of `today`
 * ("YYYY-MM-DD"), as query cache state under the key `useBills` reads, for
 * <HydrationBoundary>. Used by the Bills page and the dashboard's card.
 */
export async function prefetchBills(
  db: AppDb,
  userId: string,
  today: string,
): Promise<DehydratedState> {
  const queryClient = prefetchQueryClient("Tagihan");
  await queryClient.prefetchQuery({
    queryKey: billKeys.list(today),
    queryFn: () => listBillStatus(db, userId, today),
  });
  return dehydrate(queryClient);
}
