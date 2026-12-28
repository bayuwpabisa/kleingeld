"use client";

import { CircleCheck, ReceiptText, WifiOff } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { buttonClasses } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { useBills } from "@/features/bills/api/use-bills";
import { billSections } from "@/features/bills/bill-overview";
import {
  BillEditorProvider,
  useBillEditor,
} from "@/features/bills/components/bill-editor";
import {
  BillRow,
  BillRowSkeleton,
  PayButton,
  UnpaidNote,
} from "@/features/bills/components/bill-row";
import { PayBillDialog } from "@/features/bills/components/pay-bill-dialog";
import { useFocusAfterPayment } from "@/features/bills/components/use-focus-after-payment";
import type { BillStatus } from "@/schemas/bill";

// Unique on the whole document: the Bills page, hidden by <Activity> once
// left, keeps its own ids in the DOM next to the dashboard.
const HEADING_ID = "bill-dashboard";
const payButtonId = (billId: string) => `${HEADING_ID}-bayar-${billId}`;

/** How many bills the card shows; "Lihat semua" leads to the rest. */
const SHOWN = 3;

const upcoming = (bills: readonly BillStatus[]) =>
  billSections(bills).unpaid.slice(0, SHOWN);

/**
 * Where the focus goes after paying from the card: the bill's Bayar while it
 * is still on the card (a late month left), else the card's heading, as the
 * card has no list of payments to move it to.
 */
function focusAfterPayment(billId: string, bills: readonly BillStatus[]) {
  return upcoming(bills).some((bill) => bill.id === billId)
    ? payButtonId(billId)
    : HEADING_ID;
}

/**
 * "Tagihan terdekat" on the dashboard (wireframe 03): the three bills to pay
 * first (late ones first), each with Bayar and the pay dialog of the Bills
 * page. The page hands the server's bills to the query cache under the Bills
 * page's key, so they show at once and load again after any bill or
 * transaction change.
 */
export function BillOverview({ today }: { today: string }) {
  return (
    <BillEditorProvider>
      <BillOverviewContent today={today} />
    </BillEditorProvider>
  );
}

function BillOverviewContent({ today }: { today: string }) {
  const { data, isError, isFetching, fetchStatus, refetch } = useBills(today);
  const { paying, closePay, markPaid, markUnpaid } = useBillEditor();
  useFocusAfterPayment(data, focusAfterPayment);

  let content: ReactNode;
  if (data) {
    const shown = upcoming(data);
    if (data.length === 0) {
      content = (
        <EmptyState
          bare
          icon={ReceiptText}
          message="Belum ada tagihan."
          action={
            <Link href="/bills" className={buttonClasses()}>
              Catat tagihan
            </Link>
          }
        />
      );
    } else if (shown.length === 0) {
      content = (
        <EmptyState
          bare
          icon={CircleCheck}
          message="Semua tagihan bulan ini sudah dibayar."
        />
      );
    } else {
      content = (
        <BillItems>
          {shown.map((bill) => (
            <BillItem key={bill.id} bill={bill} today={today} />
          ))}
        </BillItems>
      );
    }
  } else if (isError) {
    content = (
      <ErrorState
        bare
        message="Tagihan gagal dimuat. Periksa koneksi lalu coba lagi."
        onRetry={() => refetch()}
        retrying={isFetching}
      />
    );
  } else if (fetchStatus === "paused") {
    // TanStack Query waits for the connection instead of failing.
    content = (
      <EmptyState
        bare
        icon={WifiOff}
        message="Kamu sedang offline. Tagihan dimuat otomatis saat koneksi kembali."
      />
    );
  } else {
    content = <ItemsSkeleton />;
  }

  return (
    <>
      <BillOverviewFrame busy={isFetching}>{content}</BillOverviewFrame>
      <PayBillDialog
        bill={paying}
        today={today}
        onClose={closePay}
        onPaid={markPaid}
        onUndone={markUnpaid}
      />
    </>
  );
}

/** The same card while the bills load, for the page's Suspense fallback. */
export function BillOverviewSkeleton() {
  return (
    <BillOverviewFrame busy>
      <ItemsSkeleton />
    </BillOverviewFrame>
  );
}

function BillOverviewFrame({
  busy,
  children,
}: {
  busy: boolean;
  children: ReactNode;
}) {
  return (
    <Card
      as="section"
      aria-labelledby={HEADING_ID}
      aria-busy={busy}
      className="flex min-w-0 flex-col gap-4"
    >
      <div className="flex items-center justify-between gap-3">
        {/* Takes the focus after a payment moved its bill off the card. */}
        <h2 id={HEADING_ID} tabIndex={-1} className="text-xl font-semibold">
          Tagihan terdekat
        </h2>
        <Link
          href="/bills"
          className={buttonClasses({ variant: "quiet-primary", size: "sm" })}
        >
          Lihat semua
        </Link>
      </div>
      {children}
    </Card>
  );
}

function BillItems({ children }: { children: ReactNode }) {
  return (
    <ul aria-labelledby={HEADING_ID} className="-my-3 divide-y divide-border">
      {children}
    </ul>
  );
}

function BillItem({ bill, today }: { bill: BillStatus; today: string }) {
  const next = bill.next;
  if (!next) return null;
  return (
    <BillRow
      date={next.dueDate}
      name={
        <h3 title={bill.name} className="truncate font-medium">
          {bill.name}
        </h3>
      }
      note={<UnpaidNote bill={bill} today={today} />}
      amount={bill.amount}
      action={<PayButton bill={bill} id={payButtonId(bill.id)} />}
    />
  );
}

function ItemsSkeleton() {
  return (
    <ul aria-hidden className="-my-3 divide-y divide-border">
      {Array.from({ length: SHOWN }, (_, index) => (
        <BillRowSkeleton key={index} withAction />
      ))}
    </ul>
  );
}
