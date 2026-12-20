import { useMutation, useQueryClient } from "@tanstack/react-query";

import { useToast } from "@/components/ui/toast";
import { transactionKeys } from "@/features/transactions/api/keys";
import {
  failureToast,
  refetchAfterChange,
} from "@/features/transactions/api/optimistic";
import { deleteTransaction } from "@/features/transactions/api/requests";
import { monthLabel } from "@/features/transactions/periods";
import { ApiError } from "@/lib/api/client";
import type { BillPaymentInput } from "@/schemas/bill";
import type { TransactionDto } from "@/schemas/transaction";

import { payBill } from "./requests";

type PayVariables = { billId: string; payment: BillPaymentInput };

/**
 * Marks a bill's month paid, which adds the expense that pays it. Not
 * optimistic: the pay dialog shows it busy until the server answers, and a
 * failure (409 when the month is not the next one) is left to the dialog.
 * The toast's "Urungkan" deletes that expense, so the month is unpaid again.
 */
export function usePayBill() {
  const queryClient = useQueryClient();
  const toast = useToast();

  const undo = useMutation({
    mutationFn: (transactionId: string) => deleteTransaction(transactionId),
    onError(error, transactionId) {
      toast.show(
        failureToast("dihapus", error, () => undo.mutate(transactionId)),
      );
    },
    onSuccess(_data, transactionId) {
      queryClient.removeQueries({
        queryKey: transactionKeys.detail(transactionId),
      });
      toast.show({ message: "Tagihan kembali belum dibayar" });
    },
    onSettled() {
      return refetchAfterChange(queryClient);
    },
  });

  return useMutation({
    mutationFn: ({ billId, payment }: PayVariables) => payBill(billId, payment),
    onSuccess(transaction) {
      toast.show({
        message: "Tagihan ditandai dibayar. Transaksi dibuat.",
        action: {
          label: "Urungkan",
          onClick: () => undo.mutate(transaction.id),
        },
      });
    },
    onSettled() {
      return refetchAfterChange(queryClient);
    },
  });
}

type LinkedTransaction = TransactionDto & {
  bill: NonNullable<TransactionDto["bill"]>;
};

/**
 * Urungkan after deleting a transaction that paid a bill's month: pays that
 * month again with the same date and amount, so the new transaction is
 * linked to the bill (POST /api/transactions would leave it unlinked). It
 * fails when the month is no longer the next one to pay, e.g. paid again
 * meanwhile or an older month was unpaid since; the toast says which month.
 */
export function useRestoreBillPayment() {
  const queryClient = useQueryClient();
  const toast = useToast();

  const mutation = useMutation({
    mutationFn: ({ bill, date, amount }: LinkedTransaction) =>
      payBill(bill.id, { period: bill.period, date, amount }),
    onError(error, transaction) {
      toast.show(
        restoreFailureToast(error, transaction, () =>
          mutation.mutate(transaction),
        ),
      );
    },
    onSuccess() {
      toast.show({ message: "Transaksi dikembalikan" });
    },
    onSettled() {
      return refetchAfterChange(queryClient);
    },
  });

  return mutation;
}

function restoreFailureToast(
  error: unknown,
  { bill }: LinkedTransaction,
  retry: () => void,
) {
  const base = "Transaksi gagal disimpan.";
  if (error instanceof ApiError && error.status === 409) {
    return {
      message: `${base} ${bill.name} ${monthLabel(bill.period)} bukan tagihan berikutnya yang harus dibayar. Cek halaman Tagihan.`,
    };
  }
  if (error instanceof ApiError && error.status === 404) {
    return { message: `${base} Tagihan ${bill.name} sudah dihapus.` };
  }
  return failureToast("disimpan", error, retry);
}
