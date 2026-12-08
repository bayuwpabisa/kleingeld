import { HydrationBoundary } from "@tanstack/react-query";

import { db } from "@/db";
import { requireUser } from "@/lib/session";

import { prefetchCategories } from "../server/prefetch-categories";
import { CategorySettings } from "./category-settings";

/**
 * Server Component: reads the signed-in user's categories and hands them to
 * CategorySettings through the query cache. Render it inside <Suspense>
 * with CategorySettingsSkeleton.
 */
export async function CategorySettingsSection() {
  const user = await requireUser();
  const state = await prefetchCategories(db, user.id);

  return (
    <HydrationBoundary state={state}>
      <CategorySettings />
    </HydrationBoundary>
  );
}
