import type { Metadata } from "next";
import { Suspense } from "react";

import { PageHeader } from "@/components/app-shell/page-header";
import {
  BillEditorProvider,
  CreateBillButton,
} from "@/features/bills/components/bill-editor";
import { BillsSkeleton } from "@/features/bills/components/bills";
import { BillsSection } from "@/features/bills/components/bills-section";

export const metadata: Metadata = { title: "Tagihan" };

/**
 * The header is prerendered; the bills read the user's data on the server
 * and stream in behind a skeleton of the same shape. The provider lets the
 * header's "Tambah tagihan" open the dialog that the bills render.
 */
export default function BillsPage() {
  return (
    <BillEditorProvider>
      <PageHeader
        title="Tagihan & cicilan"
        description="Jangan sampai telat bayar."
        actions={<CreateBillButton />}
      />
      <Suspense fallback={<BillsSkeleton />}>
        <BillsSection />
      </Suspense>
    </BillEditorProvider>
  );
}
