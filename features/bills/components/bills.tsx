"use client";

import { CircleCheck, ReceiptText, WifiOff } from "lucide-react";
import { useRef, type ReactNode } from "react";

import { summaryFrameClasses, SummaryItem } from "@/components/summary-item";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Money } from "@/components/ui/money";
import { Skeleton } from "@/components/ui/skeleton";
import {
  meterFillClasses,
  meterTrackClasses,
} from "@/features/budgets/components/budget-meter";
import { balanceSize } from "@/features/dashboard/balance-size";
import { summaryLayout } from "@/features/transactions/summary-layout";
import { cn } from "@/lib/cn";
import { useFocusAfterDelete } from "@/lib/use-focus-after-delete";
import type { BillStatus } from "@/schemas/bill";

import { useBills } from "../api/use-bills";
import {
  billSections,
  billTotals,
  paidNote,
  type BillSections,
} from "../bill-overview";
import { installmentProgress } from "../bill-schedule";
import { BillDialogs } from "./bill-dialogs";
import { CreateBillButton, useBillEditor } from "./bill-editor";
import {
  BillRow,
  BillRowSkeleton,
  DueStatus,
  PayButton,
  UnpaidNote,
} from "./bill-row";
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
const installmentNameId = (billId: string) => `cicilan-ubah-${billId}`;

/**
 * Where the focus goes after paying: the bill's Bayar while it still has a
 * month to pay (a late one), else its name under this month's payments, else
 * its name under Cicilan: an installment paid off with a month that is not
 * this one (late, or paid ahead) is in neither of the first two.
 */
function focusAfterPayment(billId: string, bills: readonly BillStatus[]) {
  const { unpaid, paidThisMonth, installments } = billSections(bills);
  const isPaidBill = (bill: BillStatus) => bill.id === billId;
  if (unpaid.some(isPaidBill)) return payButtonId(billId);
  if (paidThisMonth.some(isPaidBill)) return paidNameId(billId);
  if (installments.some(isPaidBill)) return installmentNameId(billId);
  return null;
}

const NO_IDS: readonly string[] = [];

/** The sections a bill's name shows in; an installment shows in two. */
type BillPlace = "belum-dibayar" | "sudah-dibayar" | "cicilan";

/**
 * A name's `data-focus-id`: its section and bill, so each of an
 * installment's two names is its own, and a delete goes on from the one that
 * opened the form.
 */
const focusKey = (place: BillPlace, billId: string) => `${place}:${billId}`;

/** Every name's focusKey, in screen order. */
function screenOrder({ unpaid, paidThisMonth, installments }: BillSections) {
  return [
    ...unpaid.map((bill) => focusKey("belum-dibayar", bill.id)),
    ...paidThisMonth.map((bill) => focusKey("sudah-dibayar", bill.id)),
    ...installments.map((bill) => focusKey("cicilan", bill.id)),
  ];
}

function BillsContent({ today }: { today: string }) {
  const bills = useBills(today);
  useFocusAfterPayment(bills.data, focusAfterPayment);
  const content = useRef<HTMLDivElement>(null);
  const { deleting, deleted, clearDeleted } = useBillEditor();
  useFocusAfterDelete({
    ids: bills.data ? screenOrder(billSections(bills.data)) : NO_IDS,
    deletedId: deleted,
    onHandled: clearDeleted,
    container: content,
    // The confirmation stays open until the bills have loaded again.
    paused: deleting !== null,
  });

  // `contents`: a box to search for the next bill (or the empty page's
  // button) that adds nothing to the layout.
  return (
    <div ref={content} className="contents">
      <BillsState bills={bills} today={today} />
    </div>
  );
}

function BillsState({
  bills: { data, isError, isFetching, fetchStatus, refetch },
  today,
}: {
  bills: ReturnType<typeof useBills>;
  today: string;
}) {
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
  id: BillPlace;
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
 * A bill's name as the heading of its row or card, and the button that opens
 * "Ubah tagihan" (the row also gets a Bayar button, so the name is the
 * button rather than the whole row). `place` is the section it shows in.
 * `nameId` sits on the name alone, for a meter named after the bill;
 * `buttonId` on the button.
 */
function BillName({
  bill,
  place,
  nameId,
  buttonId,
}: {
  bill: BillStatus;
  place: BillPlace;
  nameId?: string;
  buttonId?: string;
}) {
  const { openEdit } = useBillEditor();
  const key = focusKey(place, bill.id);
  return (
    <h3 className="min-w-0 font-medium">
      <button
        id={buttonId}
        type="button"
        // Takes the focus when the name next to it on screen is deleted.
        data-focus-id={key}
        aria-label={`Ubah tagihan ${bill.name}`}
        title={bill.name}
        onClick={() => openEdit(bill, key)}
        className="block max-w-full truncate text-left hover:underline"
      >
        <span id={nameId}>{bill.name}</span>
      </button>
    </h3>
  );
}

/** A bill still to pay: its oldest unpaid month, then the kind; Bayar. */
function UnpaidRow({ bill, today }: { bill: BillStatus; today: string }) {
  const next = bill.next;
  if (!next) return null;
  return (
    <BillRow
      date={next.dueDate}
      name={<BillName bill={bill} place="belum-dibayar" />}
      amount={bill.amount}
      action={<PayButton bill={bill} id={payButtonId(bill.id)} />}
      note={<UnpaidNote bill={bill} today={today} />}
    />
  );
}

/** A bill paid this month: when, and what was paid. */
function PaidRow({ bill, today }: { bill: BillStatus; today: string }) {
  const month = bill.thisMonth;
  if (!month?.payment) return null;
  return (
    <BillRow
      date={month.dueDate}
      name={
        <BillName
          bill={bill}
          place="sudah-dibayar"
          buttonId={paidNameId(bill.id)}
        />
      }
      amount={month.payment.amount}
      note={<p className="truncate text-fg-muted">{paidNote(bill, today)}</p>}
    />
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
        <BillName
          bill={bill}
          place="cicilan"
          nameId={nameId}
          buttonId={installmentNameId(bill.id)}
        />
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
        className={meterTrackClasses}
      >
        <div
          className={cn(meterFillClasses, "bg-primary")}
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
