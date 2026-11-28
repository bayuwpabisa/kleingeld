// Bills and installments. No database imports, so the browser can use this.

/** A bill every month until deleted, or a fixed number of installments. */
export const BILL_KINDS = ["monthly", "installment"] as const;
export type BillKind = (typeof BILL_KINDS)[number];
