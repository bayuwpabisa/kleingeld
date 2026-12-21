"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { CircleAlert } from "lucide-react";
import { useId, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import type { z } from "zod";

import { AmountInput } from "@/components/ui/amount-input";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Money } from "@/components/ui/money";
import { monthLabel } from "@/features/transactions/periods";
import { ApiError } from "@/lib/api/client";
import {
  billPaymentSchema,
  type BillNext,
  type BillStatus,
} from "@/schemas/bill";

import { usePayBill } from "../api/use-pay-bill";
import { afterPaymentNote } from "../bill-overview";
import { kindLabel } from "../bill-schedule";
import { DateBlock } from "./date-block";

// The month is not a field: it is always the oldest unpaid one.
const payFormSchema = billPaymentSchema.pick({ amount: true, date: true });
type FormValues = z.input<typeof payFormSchema>;
type FormOutput = z.output<typeof payFormSchema>;

// The fields that can be wrong, top to bottom as they appear.
const FIELD_ORDER = ["amount", "date"] as const;

type PayBillDialogProps = {
  /** The bill to pay; null keeps the dialog closed. */
  bill: BillStatus | null;
  /** "YYYY-MM-DD" in Jakarta: the default payment date. */
  today: string;
  onClose: () => void;
  /**
   * Right before the dialog closes after a payment went through, with the
   * bill's id. The bills have loaded again by then (usePayBill waits).
   */
  onPaid: (billId: string) => void;
  /**
   * After the toast's Urungkan took the payment back and the bills have
   * loaded again, with the bill's id (the dialog is closed by then).
   */
  onUndone: (billId: string) => void;
};

/**
 * "Tandai sudah dibayar?" (wireframe 12): the bill and the month it pays
 * (the oldest unpaid one, so a late month comes first), the expense it adds,
 * the amount (the bill's, can be changed: an electricity bill differs every
 * month) and the date paid (today). Not optimistic: Tandai dibayar stays
 * busy until the server answers; then the dialog closes and the toast offers
 * Urungkan, or the dialog says what went wrong.
 */
export function PayBillDialog({
  bill,
  today,
  onClose,
  onPaid,
  onUndone,
}: PayBillDialogProps) {
  return (
    <Dialog
      open={bill !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title="Tandai sudah dibayar?"
    >
      {/* Mounted only while open, so every opening starts a fresh form. */}
      {bill?.next && (
        <PayBillForm
          key={`${bill.id}-${bill.next.period}`}
          bill={bill}
          next={bill.next}
          today={today}
          onClose={onClose}
          onPaid={onPaid}
          onUndone={onUndone}
        />
      )}
    </Dialog>
  );
}

function PayBillForm({
  bill,
  next,
  today,
  onClose,
  onPaid,
  onUndone,
}: {
  bill: BillStatus;
  next: BillNext;
  today: string;
  onClose: () => void;
  onPaid: (billId: string) => void;
  onUndone: (billId: string) => void;
}) {
  // On the hook, not the call: Urungkan comes after this form has gone.
  const pay = usePayBill({ onUndone });
  const previewId = useId();
  const [failure, setFailure] = useState<string | null>(null);
  const {
    control,
    register,
    handleSubmit,
    setError,
    setFocus,
    formState: { errors },
  } = useForm<FormValues, unknown, FormOutput>({
    resolver: zodResolver(payFormSchema),
    defaultValues: { amount: bill.amount, date: today },
    mode: "onSubmit",
    reValidateMode: "onChange",
    // Focus in visual order (the amount's Controller registers last).
    shouldFocusError: false,
  });

  function showFailure(error: unknown) {
    if (error instanceof ApiError && error.status < 500) {
      const wrong = FIELD_ORDER.flatMap((name) => {
        const message = error.fieldErrors[name]?.[0];
        return message ? [{ name, message }] : [];
      });
      for (const { name, message } of wrong) setError(name, { message });
      const first = wrong[0];
      if (first) {
        setFocus(first.name);
        return;
      }
      // E.g. 409 on the month: paid meanwhile, or no longer the next one.
      setFailure(
        error.fieldErrors.period?.[0] ?? error.formErrors[0] ?? error.message,
      );
      return;
    }
    setFailure(
      "Tagihan gagal ditandai dibayar. Periksa koneksi lalu coba lagi.",
    );
  }

  function save(values: FormOutput) {
    setFailure(null);
    // On the call, not the hook: they only matter while the dialog is shown.
    pay.mutate(
      { billId: bill.id, payment: { period: next.period, ...values } },
      {
        onSuccess: () => {
          onPaid(bill.id);
          onClose();
        },
        onError: showFailure,
      },
    );
  }

  return (
    <form
      noValidate
      onSubmit={handleSubmit(save, (invalid) => {
        const first = FIELD_ORDER.find((name) => name in invalid);
        if (first) setFocus(first);
      })}
      className="flex flex-col gap-5"
    >
      <div className="flex items-center gap-3 border-b border-border pb-4">
        <DateBlock date={next.dueDate} />
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium" title={bill.name}>
            {bill.name}
          </p>
          {/* The month it pays comes first and wraps rather than being
              cut off ("November 2…" at 390px, measured). */}
          <p className="text-sm text-fg-muted">
            {`${monthLabel(next.period)} · ${kindLabel(bill)}`}
          </p>
        </div>
        <Money amount={bill.amount} className="shrink-0" />
      </div>

      <section
        aria-labelledby={previewId}
        className="rounded-lg bg-surface-muted p-4 text-sm"
      >
        <h3 id={previewId} className="font-medium text-fg-muted">
          Transaksi yang akan dibuat
        </h3>
        <dl className="mt-2 flex flex-col gap-1">
          <div className="flex justify-between gap-3">
            <dt className="text-fg-muted">Tipe</dt>
            <dd className="font-medium">Pengeluaran</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-fg-muted">Kategori</dt>
            <dd className="min-w-0 truncate font-medium">
              {bill.category.name}
            </dd>
          </div>
        </dl>
      </section>

      <Controller
        control={control}
        name="amount"
        // An emptied amount is NaN, not undefined (see TransactionForm).
        render={({ field }) => (
          <AmountInput
            label="Nominal"
            ref={field.ref}
            name={field.name}
            value={Number.isNaN(field.value) ? undefined : field.value}
            onChange={(value) => field.onChange(value ?? Number.NaN)}
            onBlur={field.onBlur}
            error={errors.amount?.message}
          />
        )}
      />

      <Input
        type="date"
        label="Tanggal bayar"
        error={errors.date?.message}
        {...register("date")}
      />

      <p className="text-sm text-fg-muted">{afterPaymentNote(bill, today)}</p>

      {failure && (
        <p
          role="alert"
          className="flex items-start gap-1.5 text-sm text-danger"
        >
          <CircleAlert
            aria-hidden
            className="mt-0.5 size-4 shrink-0"
            strokeWidth={1.75}
          />
          {failure}
        </p>
      )}

      {/* Batal · Tandai dibayar on desktop; phones stack it reversed so the
          action is on top, like DialogActions. */}
      <div className="flex flex-col-reverse gap-3 lg:flex-row lg:justify-end">
        <Button type="button" variant="secondary" onClick={onClose}>
          Batal
        </Button>
        <Button type="submit" busy={pay.isPending}>
          Tandai dibayar
        </Button>
      </div>
    </form>
  );
}
