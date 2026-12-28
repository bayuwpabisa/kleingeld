"use client";

import { BackLink } from "@/components/app-shell/back-link";

import { useListHref } from "../use-list-href";

/** "‹ Transaksi" on the edit page, back to the list it was opened from. */
export function EditBackLink() {
  return <BackLink href={useListHref()} label="Transaksi" />;
}
