import { useMutation, useQueryClient } from "@tanstack/react-query";

import { useToast } from "@/components/ui/toast";
import { transactionKeys } from "@/features/transactions/api/keys";
import {
  failureToast,
  listsRefetched,
  refetchAfterChange,
} from "@/features/transactions/api/optimistic";
import { deleteTransaction } from "@/features/transactions/api/requests";
import { monthLabel } from "@/features/transactions/periods";
import { ApiError } from "@/lib/api/client";
import type { BillPaymentInput } from "@/schemas/bill";
import type { TransactionDto } from "@/schemas/transaction";

import { payBill } from "./requests";

type PayVariables = { billId: string; payment: BillPaymentInput };
type UndoVariables = { transactionId: string; billId: string };

type PayBillOptions = {
  /**
   * After an Urungkan went through and the bills have loaded again, with
   * the bill's id: the page may give the focus to its Bayar, since the paid
   * name that held it is gone (useFocusAfterPayment).
   */
  onUndone?: (billId: string) => void;
};

/**
 * Marks a bill's month paid, which adds the expense that pays it. Not
 * optimistic: the pay dialog shows it busy until the server answers, and a
 * failure (409 when the month is not the next one) is left to the dialog.
 * The toast's "Urungkan" deletes that expense, so the month is unpaid again.
 */
export function usePayBill({ onUndone }: PayBillOptions = {}) {
  const queryClient = useQueryClient();
  const toast = useToast();

  const undo = useMutation({
    mutationFn: ({ transactionId }: UndoVariables) =>
      deleteTransaction(transactionId),
    onError(error, variables) {
      toast.show(failureToast("dihapus", error, () => undo.mutate(variables)));
    },
    onSuccess(_data, { transactionId }) {
      queryClient.removeQueries({
        queryKey: transactionKeys.detail(transactionId),
      });
      toast.show({ message: "Tagihan kembali belum dibayar" });
    },
    async onSettled(_data, error, { billId }) {
      await refetchAfterChange(queryClient);
      if (!error) onUndone?.(billId);
    },
  });

  return useMutation({
    mutationFn: ({ billId, payment }: PayVariables) => payBill(billId, payment),
    onSuccess(transaction, { billId }) {
      toast.show({
        message: "Tagihan ditandai dibayar. Transaksi dibuat.",
        action: {
          label: "Urungkan",
          onClick: () => undo.mutate({ transactionId: transaction.id, billId }),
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
export function useRestoreBillPayment({
  onRefetched,
}: {
  /**
   * After it settled and the lists have loaded again (not the totals,
   * budgets and bills), with the new payment (undefined when it failed), as
   * for useCreateTransaction.
   */
  onRefetched?: (saved: TransactionDto | undefined) => void;
} = {}) {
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
    async onSettled(saved) {
      const done = refetchAfterChange(queryClient);
      if (onRefetched) {
        await listsRefetched(queryClient);
        onRefetched(saved);
      }
      await done;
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
