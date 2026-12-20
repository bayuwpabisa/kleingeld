import { z } from "zod";

import {
  amountField,
  bodyOptions,
  categoryIdField,
  dateField,
  monthField,
} from "./transaction";

// Bills and installments. Shared by the route handlers and the bill forms; no
// database imports, so the browser can use it.

/** A bill every month until deleted, or a fixed number of installments. */
export const BILL_KINDS = ["monthly", "installment"] as const;
export type BillKind = (typeof BILL_KINDS)[number];

export const MAX_BILL_NAME_LENGTH = 60;
/** Ten years of monthly installments. */
export const MAX_INSTALLMENTS = 120;

const DUE_DAY_ERROR = "Pilih tanggal jatuh tempo 1–31";

const nameField = z
  .string({ error: "Isi nama tagihan" })
  .trim()
  .min(1, { error: "Isi nama tagihan" })
  .max(MAX_BILL_NAME_LENGTH, {
    error: `Nama maksimal ${MAX_BILL_NAME_LENGTH} karakter`,
  });

// Day of the month; in a shorter month the bill is due on its last day.
const dueDayField = z
  .number({ error: DUE_DAY_ERROR })
  .int({ error: DUE_DAY_ERROR })
  .min(1, { error: DUE_DAY_ERROR })
  .max(31, { error: DUE_DAY_ERROR });

const installmentsField = z
  .number({
    // An empty number field in the form gives undefined or NaN.
    error: (issue) =>
      issue.input == null || Number.isNaN(issue.input)
        ? "Isi jumlah angsuran"
        : "Jumlah angsuran harus berupa angka",
  })
  .int({ error: "Jumlah angsuran harus bilangan bulat" })
  .min(2, { error: "Cicilan minimal 2 angsuran" })
  .max(MAX_INSTALLMENTS, {
    error: `Cicilan maksimal ${MAX_INSTALLMENTS} angsuran`,
  });

const paidBeforeNumber = z
  .number({ error: "Jumlah yang sudah dibayar harus berupa angka" })
  .int({ error: "Jumlah yang sudah dibayar harus bilangan bulat" })
  .min(0, { error: "Tidak boleh kurang dari 0" });

// Installments paid before the bill was added here. An empty field means
// none.
const paidBeforeField = z.preprocess(
  (value) =>
    value == null || (typeof value === "number" && Number.isNaN(value))
      ? 0
      : value,
  paidBeforeNumber,
);

const common = {
  name: nameField,
  categoryId: categoryIdField,
  amount: amountField,
  dueDay: dueDayField,
};

// The checks across fields below run only when every field is valid on its
// own, so a field shows one message, not a second one that follows from it.
const whenFieldsAreValid = {
  when: (payload: z.core.ParsePayload) => payload.issues.length === 0,
};

function paidBeforeBelowTotal(
  bill: { totalInstallments?: number; paidBefore?: number },
  ctx: z.RefinementCtx,
) {
  const { totalInstallments, paidBefore } = bill;
  if (totalInstallments === undefined || paidBefore === undefined) return;
  if (paidBefore < totalInstallments) return;
  ctx.addIssue({
    code: "custom",
    message: `Harus kurang dari jumlah angsuran (${totalInstallments})`,
    path: ["paidBefore"],
  });
}

// A monthly bill ignores the installment fields the form may still send
// (they are hidden, not removed, when the kind changes).
const monthlyInput = z
  .strictObject(
    {
      kind: z.literal("monthly"),
      ...common,
      totalInstallments: z.unknown().optional(),
      paidBefore: z.unknown().optional(),
    },
    bodyOptions,
  )
  .transform((bill) => ({
    kind: bill.kind,
    name: bill.name,
    categoryId: bill.categoryId,
    amount: bill.amount,
    dueDay: bill.dueDay,
    totalInstallments: null,
    paidBefore: 0,
  }));

const installmentInput = z
  .strictObject(
    {
      kind: z.literal("installment"),
      ...common,
      totalInstallments: installmentsField,
      paidBefore: paidBeforeField,
    },
    bodyOptions,
  )
  .superRefine(paidBeforeBelowTotal, whenFieldsAreValid);

// A body without a known `kind` is a union problem; one that is not an
// object at all is not.
const kindOptions = {
  error: (issue: z.core.$ZodRawIssue) =>
    issue.code === "invalid_union"
      ? "Pilih jenis tagihan"
      : "Data harus berupa objek JSON",
};

/** POST /api/bills */
export const billInputSchema = z.discriminatedUnion(
  "kind",
  [monthlyInput, installmentInput],
  kindOptions,
);

/**
 * PATCH /api/bills/[id]: any field but the kind (a different kind is a new
 * bill). The data access checks the installment fields against the bill.
 */
export const billUpdateSchema = z
  .strictObject(
    {
      ...common,
      totalInstallments: installmentsField,
      paidBefore: paidBeforeNumber,
    },
    bodyOptions,
  )
  .partial()
  .refine((patch) => Object.values(patch).some((v) => v !== undefined), {
    error: "Tidak ada perubahan",
    ...whenFieldsAreValid,
  })
  .superRefine(paidBeforeBelowTotal, whenFieldsAreValid);

/** POST /api/bills/[id]/payments: which month, paid when, and how much. */
export const billPaymentSchema = z.strictObject(
  {
    period: monthField("Bulan tagihan tidak valid"),
    date: dateField,
    amount: amountField,
  },
  bodyOptions,
);

/** A hundred years of monthly payments: more than any bill can have. */
export const MAX_RESTORED_PAYMENTS = 1200;

const ONLY_INSTALLMENTS = "Hanya untuk cicilan";
const PAYMENT_ERROR = "Pembayaran tidak valid";

const restoredPayments = z
  .array(
    z.strictObject(
      {
        transactionId: z.uuid({ error: PAYMENT_ERROR }),
        period: monthField(PAYMENT_ERROR),
      },
      bodyOptions,
    ),
    { error: PAYMENT_ERROR },
  )
  .max(MAX_RESTORED_PAYMENTS, { error: PAYMENT_ERROR })
  .refine(
    (payments) =>
      new Set(payments.map((p) => p.period)).size === payments.length &&
      new Set(payments.map((p) => p.transactionId)).size === payments.length,
    { error: "Pembayaran ganda", ...whenFieldsAreValid },
  );

const restoreCommon = {
  id: z.uuid({ error: "Tagihan tidak valid" }),
  ...common,
  firstPeriod: monthField("Bulan pertama tidak valid"),
  payments: restoredPayments,
};

/**
 * POST /api/bills/restore: a deleted bill as DELETE /api/bills/[id] answered
 * it, for Urungkan. Unlike a new bill it keeps its id, first month and
 * installments paid before, and names the transactions to link again.
 */
export const billRestoreSchema = z.discriminatedUnion(
  "kind",
  [
    z.strictObject(
      {
        kind: z.literal("monthly"),
        ...restoreCommon,
        totalInstallments: z.null({ error: ONLY_INSTALLMENTS }),
        paidBefore: z.literal(0, { error: ONLY_INSTALLMENTS }),
      },
      bodyOptions,
    ),
    z
      .strictObject(
        {
          kind: z.literal("installment"),
          ...restoreCommon,
          totalInstallments: installmentsField,
          paidBefore: paidBeforeNumber,
        },
        bodyOptions,
      )
      .superRefine(paidBeforeBelowTotal, whenFieldsAreValid),
  ],
  kindOptions,
);

/** GET /api/bills?date=YYYY-MM-DD: today, which decides what is late. */
export const billListQuerySchema = z.object({
  date: z.iso.date({ error: "Tanggal tidak valid" }),
});

export type BillInput = z.output<typeof billInputSchema>;
export type BillUpdate = z.output<typeof billUpdateSchema>;
export type BillPaymentInput = z.output<typeof billPaymentSchema>;
export type BillListQuery = z.output<typeof billListQuerySchema>;
/** What DELETE /api/bills/[id] answers and POST /api/bills/restore takes. */
export type BillSnapshot = z.output<typeof billRestoreSchema>;

/** The transaction that paid one month ("YYYY-MM") of a bill. */
export type BillPayment = {
  period: string;
  transactionId: string;
  amount: number;
  date: string;
};

/** The month to pay next: the oldest unpaid one. */
export type BillNext = {
  period: string;
  dueDate: string;
  /** Installments: its number, counting those paid before. */
  installment: number | null;
};

/** One bill of GET /api/bills, with its schedule as of the asked date. */
export type BillStatus = {
  id: string;
  kind: BillKind;
  name: string;
  category: { id: string; name: string; icon: string };
  /** Whole rupiah per month. */
  amount: number;
  dueDay: number;
  firstPeriod: string;
  totalInstallments: number | null;
  paidBefore: number;
  /** Months paid, plus the installments paid before. */
  paidCount: number;
  /** Null once an installment is paid off. */
  next: BillNext | null;
  /** Unpaid months whose due date has passed. */
  overdueCount: number;
  /** This month's due date and payment; null when the bill has no month now. */
  thisMonth: {
    period: string;
    dueDate: string;
    payment: BillPayment | null;
  } | null;
};
