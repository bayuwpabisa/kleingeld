import { HydrationBoundary } from "@tanstack/react-query";

import { db } from "@/db";
import { prefetchBills } from "@/features/bills/server/prefetch-bills";
import { todayInJakarta } from "@/lib/date";
import { requireUser } from "@/lib/session";

import { BillOverview } from "./bill-overview";

/**
 * Server Component: reads the signed-in user's bills as of today in Jakarta
 * (the Bills page's prefetch, same key) and hands them to BillOverview
 * through the query cache. Render it inside <Suspense> with
 * BillOverviewSkeleton.
 */
export async function BillOverviewSection() {
  const user = await requireUser();
  const today = todayInJakarta();
  const state = await prefetchBills(db, user.id, today);

  return (
    <HydrationBoundary state={state}>
      <BillOverview today={today} />
    </HydrationBoundary>
  );
}
