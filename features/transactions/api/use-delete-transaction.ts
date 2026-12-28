import { useMutation, useQueryClient } from "@tanstack/react-query";

import { useToast } from "@/components/ui/toast";
import { useRestoreBillPayment } from "@/features/bills/api/use-pay-bill";
import { useAppDispatch } from "@/lib/store/hooks";
import {
  deleteConfirmed,
  deleteFailed,
  restoreSettled,
} from "@/lib/store/transaction-editor-slice";
import type { TransactionDto } from "@/schemas/transaction";

import { removeTransaction } from "./cache";
import { transactionKeys } from "./keys";
import {
  failureToast,
  findCachedTransaction,
  refetchAfterChange,
  restoreLists,
  snapshotLists,
  toInput,
  updateLists,
} from "./optimistic";
import { deleteTransaction } from "./requests";
import { useCreateTransaction } from "./use-create-transaction";

/**
 * Deletes a transaction: the row disappears at once, and the toast offers
 * "Urungkan", which adds the same transaction again (with a new id). A bill's
 * payment comes back by paying that month again, so it stays linked.
 *
 * A failure tells the editor slice, so the list can give the focus to the
 * row that comes back (lib/use-focus-after-delete.ts). It sits here, not on
 * `mutate()`: the phone's edit page is hidden by then, and `mutate()`
 * callbacks only run while a component still listens.
 *
 * Urungkan tells the slice too, once the lists have loaded again: the
 * control that held the focus may go when the row comes back (the empty
 * list's action), so the list gives the focus to that row
 * (use-focus-after-transaction-restore.ts).
 */
export function useDeleteTransaction() {
  const queryClient = useQueryClient();
  const toast = useToast();
  const dispatch = useAppDispatch();
  const onRefetched = (saved: TransactionDto | undefined) =>
    dispatch(restoreSettled(saved?.id ?? null));
  const restore = useCreateTransaction({
    successMessage: "Transaksi dikembalikan",
    onRefetched,
  });
  const restorePayment = useRestoreBillPayment({ onRefetched });

  const mutation = useMutation({
    mutationFn: deleteTransaction,
    async onMutate(id: string) {
      const snapshot = await snapshotLists(queryClient);
      const removed = findCachedTransaction(queryClient, id);
      updateLists(queryClient, (page) => removeTransaction(page, id));
      return { snapshot, removed };
    },
    onError(error, id, context) {
      if (context) restoreLists(queryClient, context.snapshot);
      dispatch(deleteFailed(id));
      toast.show(
        failureToast("dihapus", error, () => {
          // Confirmed again: once the row goes, the one in its place gets
          // the focus.
          dispatch(deleteConfirmed(id));
          mutation.mutate(id);
        }),
      );
    },
    onSuccess(_data, id, context) {
      queryClient.removeQueries({ queryKey: transactionKeys.detail(id) });
      const removed = context?.removed;
      toast.show({
        message: "Transaksi dihapus",
        action: removed
          ? {
              label: "Urungkan",
              onClick: () => {
                const { bill } = removed;
                if (bill) restorePayment.mutate({ ...removed, bill });
                else restore.mutate(toInput(removed));
              },
            }
          : undefined,
      });
    },
    onSettled() {
      return refetchAfterChange(queryClient);
    },
  });

  return mutation;
}
