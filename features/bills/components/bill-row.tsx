"use client";

import { CircleAlert } from "lucide-react";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Money } from "@/components/ui/money";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/cn";
import type { BillStatus } from "@/schemas/bill";

import { dueLabel, kindLabel } from "../bill-schedule";
import { useBillEditor } from "./bill-editor";
import { DateBlock } from "./date-block";

// DESIGN.md › Baris tagihan, shared by the Bills page and the dashboard's
// "Tagihan terdekat".

/**
 * One bill: the date block, its name (a button on the Bills page, plain on
 * the dashboard), a line under it, and the amount with Bayar under it
 * (wireframe 06).
 */
export function BillRow({
  date,
  name,
  note,
  amount,
  action,
}: {
  date: string;
  name: ReactNode;
  note: ReactNode;
  amount: number;
  action?: ReactNode;
}) {
  return (
    <li className="flex items-center gap-3 py-3">
      <DateBlock date={date} />
      <div className="min-w-0 flex-1">
        {name}
        <div className="flex min-w-0 items-center gap-1 text-sm">{note}</div>
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1">
        <Money amount={amount} />
        {action}
      </div>
    </li>
  );
}

/**
 * When the next month is due ("Jatuh tempo 5 Des"); a late one in red with
 * an icon ("Terlambat 19 hari"), so lateness is not told by colour only.
 * It is never cut off: where the line is too narrow it wraps instead
 * (measured: "Terlambat 19 hari" beside the amount at 320px). `className`
 * says how it shares its line, see the callers.
 */
export function DueStatus({
  bill,
  today,
  className,
}: {
  bill: BillStatus;
  today: string;
  className: string;
}) {
  const late = bill.overdueCount > 0;
  return (
    <p
      className={cn(
        "flex items-center gap-1",
        late ? "font-medium text-danger" : "text-fg-muted",
        className,
      )}
    >
      {late && (
        <CircleAlert
          aria-hidden
          className="size-4 shrink-0"
          strokeWidth={1.75}
        />
      )}
      <span>{dueLabel(bill, today)}</span>
    </p>
  );
}

/** Under a bill still to pay: when its oldest unpaid month is due, the kind. */
export function UnpaidNote({
  bill,
  today,
}: {
  bill: BillStatus;
  today: string;
}) {
  return (
    <>
      {/* The status keeps its width and the kind gives way; only a line
          narrower than the status makes it wrap (max-w-full). Shrinking
          both by weight still took a few pixels from the status and wrapped
          it at 390px (measured). */}
      <DueStatus bill={bill} today={today} className="max-w-full shrink-0" />
      <p className="min-w-0 truncate text-fg-muted">
        <span aria-hidden>· </span>
        {kindLabel(bill)}
      </p>
    </>
  );
}

/**
 * "Bayar", primary sm, named after the bill; opens the pay dialog of the
 * BillEditorProvider above it. `id` lets the focus come back after paying.
 */
export function PayButton({ bill, id }: { bill: BillStatus; id: string }) {
  const { openPay } = useBillEditor();
  return (
    <Button
      id={id}
      size="sm"
      aria-label={`Bayar ${bill.name}`}
      onClick={() => openPay(bill)}
    >
      Bayar
    </Button>
  );
}

/**
 * A row the same height as a bill row: the 48px block sets it, or with Bayar
 * the amount over its button (24 + 4 + 32px).
 */
export function BillRowSkeleton({
  withAction = false,
}: {
  withAction?: boolean;
}) {
  return (
    <li aria-hidden className="flex items-center gap-3 py-3">
      <Skeleton className="size-12 shrink-0 rounded-lg" />
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <Skeleton className="h-4 w-2/5" />
        <Skeleton className="h-3.5 w-3/5" />
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1">
        <div className="flex h-6 items-center">
          <Skeleton className="h-4 w-20" />
        </div>
        {withAction && <Skeleton className="h-8 w-16 rounded-lg" />}
      </div>
    </li>
  );
}
