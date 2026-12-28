"use client";

import { useSearchParams } from "next/navigation";

import { listHref, parseListQuery } from "./list-query-url";

/**
 * Where the edit page goes back to: the list it was opened from, whose query
 * is in its own URL (editHref). Must sit inside Suspense (cacheComponents).
 */
export function useListHref(): string {
  return listHref(parseListQuery(useSearchParams()));
}
