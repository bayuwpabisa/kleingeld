import { apiFetch } from "@/lib/api/client";
import type {
  BillInput,
  BillPaymentInput,
  BillSnapshot,
  BillStatus,
  BillUpdate,
} from "@/schemas/bill";
import type { TransactionDto } from "@/schemas/transaction";

// The calls of the bills API, used by the query and mutation hooks.

/** GET /api/bills?date=YYYY-MM-DD */
export function fetchBills(today: string, signal?: AbortSignal) {
  const params = new URLSearchParams({ date: today });
  return apiFetch<BillStatus[]>(`/api/bills?${params}`, { signal });
}

export function createBill(input: BillInput) {
  return apiFetch<BillStatus>("/api/bills", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function updateBill(id: string, values: BillUpdate) {
  return apiFetch<BillStatus>(`/api/bills/${id}`, {
    method: "PATCH",
    body: JSON.stringify(values),
  });
}

/** Answers what the bill was, for Urungkan (`restoreBill`). */
export function deleteBill(id: string) {
  return apiFetch<BillSnapshot>(`/api/bills/${id}`, { method: "DELETE" });
}

export function restoreBill(snapshot: BillSnapshot) {
  return apiFetch<BillStatus>("/api/bills/restore", {
    method: "POST",
    body: JSON.stringify(snapshot),
  });
}

/** Marks a month paid; answers the expense that pays it. */
export function payBill(billId: string, payment: BillPaymentInput) {
  return apiFetch<TransactionDto>(`/api/bills/${billId}/payments`, {
    method: "POST",
    body: JSON.stringify(payment),
  });
}
