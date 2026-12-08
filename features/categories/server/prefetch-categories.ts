import { dehydrate, type DehydratedState } from "@tanstack/react-query";

import type { AppDb } from "@/db/types";
import { prefetchQueryClient } from "@/lib/prefetch-client";

import { categoryKeys } from "../api/keys";
import { listCategories } from "./categories-repo";

/**
 * Server only. The user's categories as query cache state under the key
 * `useCategories` reads, for <HydrationBoundary>. Used by Pengaturan.
 */
export async function prefetchCategories(
  db: AppDb,
  userId: string,
): Promise<DehydratedState> {
  const queryClient = prefetchQueryClient("Kategori");
  await queryClient.prefetchQuery({
    queryKey: categoryKeys.all,
    queryFn: () => listCategories(db, userId),
  });
  return dehydrate(queryClient);
}
