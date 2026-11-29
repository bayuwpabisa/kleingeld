"use client";

import { CircleAlert, CircleCheck, ReceiptText, WifiOff } from "lucide-react";
import type { ReactNode } from "react";

import { summaryFrameClasses, SummaryItem } from "@/components/summary-item";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Money } from "@/components/ui/money";
import { Skeleton } from "@/components/ui/skeleton";
import { balanceSize } from "@/features/dashboard/balance-size";
import { summaryLayout } from "@/features/transactions/summary-layout";
import { cn } from "@/lib/cn";
import type { BillStatus } from "@/schemas/bill";

import { useBills } from "../api/use-bills";
import {
  billSections,
  billTotals,
  paidNote,
  type BillSections,
} from "../bill-overview";
import { dueLabel, installmentProgress, kindLabel } from "../bill-schedule";
import { BillDialogs } from "./bill-dialogs";
import { CreateBillButton, useBillEditor } from "./bill-editor";
import { DateBlock } from "./date-block";
import { useFocusAfterPayment } from "./use-focus-after-payment";

/** How many rows and cards the skeleton shows before the bills are known. */
const SKELETON_UNPAID = 3;
const SKELETON_PAID = 2;

/**
 * The Bills page's content as of `today` (wireframe 06, without its chips):
 * the month's totals, then the bills still to pay, this month's payments and
 * the installments. The page hands the server's bills to the query cache, so
 * they show at once; they load again after any bill or transaction change.
 * A bill's name opens its "Ubah tagihan" dialog. Needs a BillEditorProvider
 * above it.
 */
export function Bills({ today }: { today: string }) {
  return (
    <>
      <BillsContent today={today} />
      <BillDialogs today={today} />
    </>
  );
}

const payButtonId = (billId: string) => `bayar-${billId}`;
const paidNameId = (billId: string) => `dibayar-${billId}`;

/**
 * Where the focus goes after paying: the bill's Bayar while it still has a
 * month to pay (a late one), else its name under this month's payments.
 */
function focusAfterPayment(billId: string, bills: readonly BillStatus[]) {
  const { unpaid, paidThisMonth } = billSections(bills);
  if (unpaid.some((bill) => bill.id === billId)) return payButtonId(billId);
  if (paidThisMonth.some((bill) => bill.id === billId)) {
    return paidNameId(billId);
  }
  return null;
}

function BillsContent({ today }: { today: string }) {
  const { data, isError, isFetching, fetchStatus, refetch } = useBills(today);
  useFocusAfterPayment(data, focusAfterPayment);

  if (data) {
    if (data.length === 0) {
      return (
        <EmptyState
          icon={ReceiptText}
          message="Belum ada tagihan. Catat tagihan rutin dan cicilan supaya tidak telat bayar."
          action={<CreateBillButton />}
        />
      );
    }
    return (
      <>
        <BillSummary bills={data} busy={isFetching} />
        <BillBoard
          sections={billSections(data)}
          today={today}
          busy={isFetching}
        />
      </>
    );
  }
  if (isError) {
    return (
      <ErrorState
        message="Tagihan gagal dimuat. Periksa koneksi lalu coba lagi."
        onRetry={() => refetch()}
        retrying={isFetching}
      />
    );
  }
  if (fetchStatus === "paused") {
    // TanStack Query waits for the connection instead of failing.
    return (
      <EmptyState
        icon={WifiOff}
        message="Kamu sedang offline. Tagihan dimuat otomatis saat koneksi kembali."
      />
    );
  }
  return <BillsSkeleton />;
}

/** The same summary and sections while the bills load. */
export function BillsSkeleton() {
  return (
    <>
      <BillSummary bills={undefined} busy />
      <BillBoard sections={undefined} today="" busy />
    </>
  );
}

/**
 * Jatuh tempo bulan ini, Sudah dibayar and Cicilan aktif: one filled card on
 * phones (wireframe mobile 06), three cards from lg, like the Budget page.
 */
function BillSummary({
  bills,
  busy,
}: {
  bills: BillStatus[] | undefined;
  busy: boolean;
}) {
  const totals = bills && billTotals(bills);
  // Both amounts share one size, so they line up.
  const largest = totals ? Math.max(totals.dueAmount, totals.paidAmount) : 0;
  const layout = summaryLayout(largest);

  return (
    <section
      aria-labelledby="ringkasan-tagihan"
      aria-busy={busy}
      className={cn(layout.grid, summaryFrameClasses)}
    >
      <h2 id="ringkasan-tagihan" className="sr-only">
        Ringkasan tagihan
      </h2>
      <SummaryItem
        label="Jatuh tempo bulan ini"
        amount={totals?.dueAmount}
        amountClass={cn("h-9 lg:h-8", balanceSize(largest))}
        note={
          totals &&
          (totals.dueCount > 0
            ? `${totals.dueCount} tagihan belum dibayar`
            : "Semua sudah dibayar")
        }
        className="col-span-full lg:col-span-1"
      />
      <SummaryItem
        label="Sudah dibayar"
        amount={totals?.paidAmount}
        amountClass={cn("h-7 lg:h-8", layout.amount)}
        note={totals && `${totals.paidCount} dari ${totals.monthCount} tagihan`}
      />
      <SummaryItem
        label="Cicilan aktif"
        amount={totals?.activeInstallments}
        unit="cicilan"
        amountClass={cn("h-7 lg:h-8", layout.amount)}
        note={
          totals &&
          (totals.activeInstallments > 0 ? (
            <>
              sisa <Money amount={totals.installmentsLeft} />
            </>
          ) : (
            "Tidak ada sisa cicilan"
          ))
        }
      />
    </section>
  );
}

/**
 * The three sections. From 1280px the lists of bills sit on the left and
 * the installments on the right (wireframe 06); below that they stack. The
 * DOM order is the reading order at every width.
 */
function BillBoard({
  sections,
  today,
  busy,
}: {
  sections: BillSections | undefined;
  today: string;
  busy: boolean;
}) {
  return (
    <div className="grid grid-cols-1 items-start gap-6 min-[1280px]:grid-cols-[minmax(0,1fr)_minmax(0,24rem)]">
      <div className="flex min-w-0 flex-col gap-6">
        <BillSection
          id="belum-dibayar"
          title="Belum dibayar"
          busy={busy}
          empty="Semua tagihan bulan ini sudah dibayar."
          items={sections?.unpaid.map((bill) => (
            <UnpaidRow key={bill.id} bill={bill} today={today} />
          ))}
          skeleton={Array.from({ length: SKELETON_UNPAID }, (_, index) => (
            <BillRowSkeleton key={index} withAction />
          ))}
        />
        <BillSection
          id="sudah-dibayar"
          title="Sudah dibayar bulan ini"
          busy={busy}
          empty="Belum ada tagihan yang dibayar bulan ini."
          items={sections?.paidThisMonth.map((bill) => (
            <PaidRow key={bill.id} bill={bill} today={today} />
          ))}
          skeleton={Array.from({ length: SKELETON_PAID }, (_, index) => (
            <BillRowSkeleton key={index} />
          ))}
        />
      </div>
      <BillSection
        id="cicilan"
        title="Cicilan"
        busy={busy}
        empty="Belum ada cicilan."
        listClassName="grid grid-cols-1 gap-3 min-[640px]:grid-cols-2 min-[1280px]:grid-cols-1"
        items={sections?.installments.map((bill) => (
          <InstallmentCard key={bill.id} bill={bill} today={today} />
        ))}
        skeleton={<InstallmentCardSkeleton />}
      />
    </div>
  );
}

/**
 * A card with a heading and a list, or a line saying the list is empty.
 * Without items (loading) it shows the skeleton in the same list.
 */
function BillSection({
  id,
  title,
  busy,
  empty,
  items,
  skeleton,
  listClassName = "divide-y divide-border",
}: {
  id: string;
  title: string;
  busy: boolean;
  empty: string;
  items: ReactNode[] | undefined;
  skeleton: ReactNode;
  listClassName?: string;
}) {
  const headingId = `${id}-judul`;
  return (
    <section
      aria-labelledby={headingId}
      aria-busy={busy}
      className="min-w-0 lg:rounded-xl lg:border lg:border-border lg:bg-surface lg:p-6"
    >
      <h2 id={headingId} className="text-lg font-semibold lg:text-xl">
        {title}
      </h2>
      {items && items.length === 0 ? (
        <p className="mt-3 text-fg-muted">{empty}</p>
      ) : (
        <ul aria-labelledby={headingId} className={cn("mt-3", listClassName)}>
          {items ?? skeleton}
        </ul>
      )}
    </section>
  );
}

/**
 * When the next month is due ("Jatuh tempo 5 Des"); a late one in red with
 * an icon ("Terlambat 19 hari"), so lateness is not told by colour only.
 * It is never cut off: where the line is too narrow it wraps instead
 * (measured: "Terlambat 19 hari" beside the amount at 320px). `className`
 * says how it shares its line, see the callers.
 */
function DueStatus({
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

/**
 * A bill's name as the heading of its row or card, and the button that opens
 * "Ubah tagihan" (the row also gets a Bayar button, so the name is the
 * button rather than the whole row). `nameId` sits on the name alone, for a
 * meter named after the bill; `buttonId` on the button.
 */
function BillName({
  bill,
  nameId,
  buttonId,
}: {
  bill: BillStatus;
  nameId?: string;
  buttonId?: string;
}) {
  const { openEdit } = useBillEditor();
  return (
    <h3 className="min-w-0 font-medium">
      <button
        id={buttonId}
        type="button"
        aria-label={`Ubah tagihan ${bill.name}`}
        title={bill.name}
        onClick={() => openEdit(bill)}
        className="block max-w-full truncate text-left hover:underline"
      >
        <span id={nameId}>{bill.name}</span>
      </button>
    </h3>
  );
}

function RowFrame({
  date,
  bill,
  nameButtonId,
  note,
  amount,
  action,
}: {
  date: string;
  bill: BillStatus;
  nameButtonId?: string;
  note: ReactNode;
  amount: number;
  /** Under the amount (wireframe 06): Bayar. */
  action?: ReactNode;
}) {
  return (
    <li className="flex items-center gap-3 py-3">
      <DateBlock date={date} />
      <div className="min-w-0 flex-1">
        <BillName bill={bill} buttonId={nameButtonId} />
        <div className="flex min-w-0 items-center gap-1 text-sm">{note}</div>
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1">
        <Money amount={amount} />
        {action}
      </div>
    </li>
  );
}

/** DESIGN.md › Baris tagihan: "Bayar", primary sm, named after the bill. */
function PayButton({ bill }: { bill: BillStatus }) {
  const { openPay } = useBillEditor();
  return (
    <Button
      id={payButtonId(bill.id)}
      size="sm"
      aria-label={`Bayar ${bill.name}`}
      onClick={() => openPay(bill)}
    >
      Bayar
    </Button>
  );
}

/** A bill still to pay: its oldest unpaid month, then the kind. */
function UnpaidRow({ bill, today }: { bill: BillStatus; today: string }) {
  const next = bill.next;
  if (!next) return null;
  return (
    <RowFrame
      date={next.dueDate}
      bill={bill}
      amount={bill.amount}
      action={<PayButton bill={bill} />}
      note={
        <>
          {/* The status keeps its width and the kind gives way; only a
              line narrower than the status makes it wrap (max-w-full).
              Shrinking both by weight still took a few pixels from the
              status and wrapped it at 390px (measured). */}
          <DueStatus
            bill={bill}
            today={today}
            className="max-w-full shrink-0"
          />
          <p className="min-w-0 truncate text-fg-muted">
            <span aria-hidden>· </span>
            {kindLabel(bill)}
          </p>
        </>
      }
    />
  );
}

/** A bill paid this month: when, and what was paid. */
function PaidRow({ bill, today }: { bill: BillStatus; today: string }) {
  const month = bill.thisMonth;
  if (!month?.payment) return null;
  return (
    <RowFrame
      date={month.dueDate}
      bill={bill}
      nameButtonId={paidNameId(bill.id)}
      amount={month.payment.amount}
      note={<p className="truncate text-fg-muted">{paidNote(bill, today)}</p>}
    />
  );
}

/**
 * A row the same height as a bill row: the 48px block sets it, or in the
 * unpaid list the amount over its Bayar button (24 + 4 + 32px).
 */
function BillRowSkeleton({ withAction = false }: { withAction?: boolean }) {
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

const installmentCardClasses =
  "flex min-w-0 flex-col gap-3 rounded-xl border border-border bg-surface p-4";

const pairClasses =
  "flex min-h-5 min-w-0 items-center justify-between gap-3 text-sm";

/**
 * One installment: name and "66% lunas" (or "Lunas"), its meter, how many
 * are paid and what is left, then the next one's due date and amount.
 */
function InstallmentCard({ bill, today }: { bill: BillStatus; today: string }) {
  const progress = installmentProgress(bill);
  if (!progress) return null;
  const nameId = `cicilan-${bill.id}`;
  const paidOff = bill.next === null;
  const label = paidOff ? "Lunas" : `${progress.percent}% lunas`;
  return (
    <li className={installmentCardClasses}>
      <div className="flex h-6 items-center justify-between gap-3">
        <BillName bill={bill} nameId={nameId} />
        <p className="flex shrink-0 items-center gap-1 text-sm text-fg-muted">
          {paidOff && (
            <CircleCheck
              aria-hidden
              className="size-4 shrink-0 text-primary"
              strokeWidth={1.75}
            />
          )}
          <span>{label}</span>
        </p>
      </div>
      <div
        role="meter"
        aria-labelledby={nameId}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={progress.percent}
        aria-valuetext={label}
        className="h-2 overflow-hidden rounded-full bg-surface-muted"
      >
        <div
          className="h-full rounded-full bg-primary"
          style={{ width: `${progress.percent}%` }}
        />
      </div>
      <p className="truncate text-sm text-fg-muted">
        {progress.paid} dari {progress.total} angsuran dibayar
      </p>
      {/* Label left, amount right: an amount is never cut off. */}
      <div className={pairClasses}>
        <p className="text-fg-muted">Sisa</p>
        <Money amount={progress.remaining} className="shrink-0" />
      </div>
      <div className={pairClasses}>
        {paidOff ? (
          <p className="truncate text-fg-muted">Semua angsuran sudah dibayar</p>
        ) : (
          <>
            {/* The amount keeps its width; the status wraps if need be. */}
            <DueStatus bill={bill} today={today} className="min-w-0" />
            <Money amount={bill.amount} className="shrink-0" />
          </>
        )}
      </div>
    </li>
  );
}

/** A card the same height as an installment card. */
function InstallmentCardSkeleton() {
  return (
    <li aria-hidden className={installmentCardClasses}>
      <div className="flex h-6 items-center justify-between gap-3">
        <Skeleton className="h-4 w-1/3" />
        <Skeleton className="h-3.5 w-16" />
      </div>
      <Skeleton className="h-2 rounded-full" />
      <div className="flex h-5 items-center">
        <Skeleton className="h-3.5 w-3/5" />
      </div>
      <div className={pairClasses}>
        <Skeleton className="h-3.5 w-10" />
        <Skeleton className="h-3.5 w-24" />
      </div>
      <div className={pairClasses}>
        <Skeleton className="h-3.5 w-2/5" />
        <Skeleton className="h-3.5 w-20" />
      </div>
    </li>
  );
}
