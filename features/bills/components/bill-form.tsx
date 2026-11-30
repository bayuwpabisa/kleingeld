"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { CircleAlert, Info } from "lucide-react";
import { useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import type { z } from "zod";

import { AmountInput } from "@/components/ui/amount-input";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Select } from "@/components/ui/select";
import { ApiError } from "@/lib/api/client";
import {
  billInputSchema,
  type BillInput,
  type BillKind,
  type BillStatus,
  type BillUpdate,
} from "@/schemas/bill";
import type { CategoryDto } from "@/schemas/category";

import { useCreateBill } from "../api/use-create-bill";
import { useUpdateBill } from "../api/use-update-bill";

// What the fields hold (numbers can be empty) versus what Zod returns.
type FormValues = z.input<typeof billInputSchema>;

// The fields that can be wrong, top to bottom as they appear.
const FIELD_ORDER = [
  "name",
  "amount",
  "categoryId",
  "dueDay",
  "totalInstallments",
  "paidBefore",
] as const;

export const KIND_LABELS: Record<BillKind, string> = {
  monthly: "Tagihan bulanan",
  installment: "Cicilan",
};

const KIND_OPTIONS = [
  { value: "monthly", label: KIND_LABELS.monthly },
  { value: "installment", label: KIND_LABELS.installment },
] as const;

const DAYS = Array.from({ length: 31 }, (_, index) => index + 1);

/** From the 29th a shorter month has no such day (bill-schedule.ts). */
const LATE_DAY = 29;

// A number field's text as a number; empty is NaN, which Zod reports as
// missing (or, for "Sudah dibayar", reads as none).
const asNumber = (value: unknown) =>
  typeof value === "string"
    ? value.trim() === ""
      ? Number.NaN
      : Number(value)
    : value;

type BillFormProps = {
  /** The bill to change; without it the form adds a new one. */
  bill?: BillStatus;
  /** The user's expense categories. */
  categories: CategoryDto[];
  /** The server accepted it; the toast is shown by the mutation. */
  onSaved: () => void;
  onCancel: () => void;
  /** "Hapus tagihan", shown when changing a bill. */
  onDelete?: () => void;
};

/**
 * Add a monthly bill or an installment, or change one (wireframe 11).
 * Validated with the API's Zod schema; a changed bill keeps its kind. Not
 * optimistic: Simpan stays busy until the server answers; then the dialog
 * closes, or the form says what went wrong.
 */
export function BillForm({
  bill,
  categories,
  onSaved,
  onCancel,
  onDelete,
}: BillFormProps) {
  const create = useCreateBill();
  const update = useUpdateBill();
  const [failure, setFailure] = useState<string | null>(null);
  const {
    control,
    register,
    handleSubmit,
    setError,
    setFocus,
    formState: { errors },
  } = useForm<FormValues, unknown, BillInput>({
    resolver: zodResolver(billInputSchema),
    defaultValues: bill
      ? {
          kind: bill.kind,
          name: bill.name,
          amount: bill.amount,
          categoryId: bill.category.id,
          dueDay: bill.dueDay,
          totalInstallments: bill.totalInstallments ?? undefined,
          paidBefore: bill.paidBefore,
        }
      : { kind: "monthly", name: "", categoryId: "" },
    mode: "onSubmit",
    reValidateMode: "onChange",
    // Focus in visual order (the amount's Controller registers last).
    shouldFocusError: false,
  });

  const kind = useWatch({ control, name: "kind" });
  const dueDay = useWatch({ control, name: "dueDay" });
  const saving = create.isPending || update.isPending;

  function showFailure(error: unknown) {
    if (error instanceof ApiError && error.status < 500) {
      // A refusal on a field (e.g. 409 "Lebih sedikit dari angsuran yang
      // sudah dibayar") goes under that field; anything else above the
      // buttons.
      const wrong = FIELD_ORDER.flatMap((name) => {
        const message = error.fieldErrors[name]?.[0];
        return message ? [{ name, message }] : [];
      });
      for (const { name, message } of wrong) setError(name, { message });
      const first = wrong[0];
      if (first) setFocus(first.name);
      else setFailure(error.formErrors[0] ?? error.message);
      return;
    }
    setFailure("Tagihan gagal disimpan. Periksa koneksi lalu coba lagi.");
  }

  function save(values: BillInput) {
    setFailure(null);
    // On the call, not the hook: they only matter while the form is shown.
    const callbacks = { onSuccess: onSaved, onError: showFailure };
    if (bill) {
      update.mutate({ id: bill.id, values: changesOf(values) }, callbacks);
    } else {
      create.mutate(values, callbacks);
    }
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
      {bill ? (
        // A different kind is a new bill, so it is shown, not chosen.
        <div className="flex flex-col gap-1.5">
          <p className="text-sm font-medium text-fg">Jenis</p>
          <p>{KIND_LABELS[bill.kind]}</p>
        </div>
      ) : (
        <Controller
          control={control}
          name="kind"
          render={({ field }) => (
            <SegmentedControl
              legend="Jenis"
              name="bill-kind"
              options={KIND_OPTIONS}
              value={field.value}
              onChange={field.onChange}
            />
          )}
        />
      )}

      <Input
        label="Nama"
        autoComplete="off"
        error={errors.name?.message}
        {...register("name")}
      />

      <Controller
        control={control}
        name="amount"
        // An emptied amount is NaN, not undefined (see TransactionForm).
        render={({ field }) => (
          <AmountInput
            label="Nominal per bulan"
            ref={field.ref}
            name={field.name}
            value={Number.isNaN(field.value) ? undefined : field.value}
            onChange={(value) => field.onChange(value ?? Number.NaN)}
            onBlur={field.onBlur}
            error={errors.amount?.message}
          />
        )}
      />

      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-2 lg:gap-3">
        <Select
          label="Kategori"
          placeholder="Pilih kategori"
          error={errors.categoryId?.message}
          {...register("categoryId")}
        >
          {categories.map((category) => (
            <option key={category.id} value={category.id}>
              {category.name}
            </option>
          ))}
        </Select>
        <Select
          label="Jatuh tempo"
          placeholder="Pilih tanggal"
          hint={
            typeof dueDay === "number" && dueDay >= LATE_DAY
              ? "Di bulan yang lebih pendek, jatuh tempo di hari terakhir bulan itu."
              : undefined
          }
          error={errors.dueDay?.message}
          {...register("dueDay", { setValueAs: asNumber })}
        >
          {DAYS.map((day) => (
            <option key={day} value={day}>
              Setiap tanggal {day}
            </option>
          ))}
        </Select>
      </div>

      {kind === "installment" && (
        // Two columns at every width (wireframe 11); hidden fields keep
        // their values, which a monthly bill ignores (schemas/bill.ts).
        <div className="grid grid-cols-2 items-start gap-3">
          <Input
            label="Jumlah angsuran"
            inputMode="numeric"
            autoComplete="off"
            error={errors.totalInstallments?.message}
            {...register("totalInstallments", { setValueAs: asNumber })}
          />
          <Input
            label="Sudah dibayar"
            inputMode="numeric"
            autoComplete="off"
            placeholder="0"
            hint="Angsuran yang dibayar sebelum dicatat di sini."
            error={errors.paidBefore?.message}
            {...register("paidBefore", { setValueAs: asNumber })}
          />
        </div>
      )}

      <p className="flex items-start gap-2 rounded-lg bg-surface-muted p-3 text-sm text-fg-muted">
        <Info
          aria-hidden
          className="mt-0.5 size-4 shrink-0"
          strokeWidth={1.75}
        />
        Tidak ada pembayaran otomatis. Transaksi pengeluaran dibuat saat kamu
        menandai tagihan sudah dibayar.
      </p>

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

      {/* DOM order follows the desktop row (Hapus · Batal · Simpan); phones
          stack it reversed so Simpan is on top, like DialogActions. */}
      <div className="flex flex-col-reverse gap-3 lg:flex-row lg:items-center">
        {onDelete && (
          <Button
            type="button"
            variant="quiet-danger"
            onClick={onDelete}
            disabled={saving}
            className="lg:mr-auto"
          >
            Hapus tagihan
          </Button>
        )}
        <Button
          type="button"
          variant="secondary"
          onClick={onCancel}
          className={onDelete ? undefined : "lg:ml-auto"}
        >
          Batal
        </Button>
        <Button type="submit" busy={saving}>
          Simpan tagihan
        </Button>
      </div>
    </form>
  );
}

/**
 * PATCH /api/bills/[id] takes every field but the kind; a monthly bill has
 * no installment fields to send (the API refuses them).
 */
function changesOf(values: BillInput): BillUpdate {
  const { name, categoryId, amount, dueDay } = values;
  return values.kind === "installment"
    ? {
        name,
        categoryId,
        amount,
        dueDay,
        totalInstallments: values.totalInstallments,
        paidBefore: values.paidBefore,
      }
    : { name, categoryId, amount, dueDay };
}
