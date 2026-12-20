import { HydrationBoundary } from "@tanstack/react-query";

import { db } from "@/db";
import { todayInJakarta } from "@/lib/date";
import { requireUser } from "@/lib/session";

import { prefetchBills } from "../server/prefetch-bills";
import { Bills } from "./bills";

/**
 * Server Component: reads the signed-in user's bills as of today in Jakarta
 * and hands them to Bills through the query cache. Render it inside
 * <Suspense> with BillsSkeleton.
 */
export async function BillsSection() {
  const user = await requireUser();
  const today = todayInJakarta();
  const state = await prefetchBills(db, user.id, today);

  return (
    <HydrationBoundary state={state}>
      <Bills today={today} />
    </HydrationBoundary>
  );
}
