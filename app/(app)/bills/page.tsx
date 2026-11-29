import type { Metadata } from "next";
import { Suspense } from "react";

import { PageHeader } from "@/components/app-shell/page-header";
import { BillsSkeleton } from "@/features/bills/components/bills";
import { BillsSection } from "@/features/bills/components/bills-section";

export const metadata: Metadata = { title: "Tagihan" };

/**
 * The header is prerendered; the bills read the user's data on the server
 * and stream in behind a skeleton of the same shape.
 */
export default function BillsPage() {
  return (
    <>
      <PageHeader
        title="Tagihan & cicilan"
        description="Jangan sampai telat bayar."
      />
      <Suspense fallback={<BillsSkeleton />}>
        <BillsSection />
      </Suspense>
    </>
  );
}
