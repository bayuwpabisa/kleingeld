import { useMutation, useQueryClient } from "@tanstack/react-query";

import { useToast } from "@/components/ui/toast";
import type { TransactionDto, TransactionInput } from "@/schemas/transaction";

import { insertTransaction } from "./cache";
import {
  cachedCategory,
  failureToast,
  listsRefetched,
  refetchAfterChange,
  restoreLists,
  snapshotLists,
  updateLists,
} from "./optimistic";
import { createTransaction } from "./requests";

let optimisticCount = 0;

type CreateOptions = {
  successMessage?: string;
  /**
   * After the save settled and the lists have loaded again, with the
   * server's copy (undefined when it failed). The rows then carry the
   * server's id, not the temporary one. It does not wait for the totals,
   * budgets and bills, which may come later; the mutation itself settles
   * only once those are back too.
   */
  onRefetched?: (saved: TransactionDto | undefined) => void;
};

/**
 * Adds a transaction. It appears in the lists at once (with a temporary
 * "optimistic-" id) and is replaced by the server's copy on the refetch.
 * The callbacks live on the mutation, so they still run when the form that
 * started it has already closed.
 */
export function useCreateTransaction({
  successMessage = "Transaksi disimpan",
  onRefetched,
}: CreateOptions = {}) {
  const queryClient = useQueryClient();
  const toast = useToast();

  const mutation = useMutation({
    mutationFn: createTransaction,
    async onMutate(input: TransactionInput) {
      const snapshot = await snapshotLists(queryClient);
      optimisticCount += 1;
      const now = new Date().toISOString();
      const optimistic: TransactionDto = {
        id: `optimistic-${optimisticCount}`,
        type: input.type,
        amount: input.amount,
        date: input.date,
        note: input.note ?? null,
        category: cachedCategory(queryClient, input.categoryId),
        // The transaction form never pays a bill (that is POST
        // /api/bills/[id]/payments).
        bill: null,
        createdAt: now,
        updatedAt: now,
      };
      updateLists(queryClient, (page, query) =>
        insertTransaction(page, optimistic, query),
      );
      return { snapshot };
    },
    onError(error, input, context) {
      if (context) restoreLists(queryClient, context.snapshot);
      toast.show(failureToast("disimpan", error, () => mutation.mutate(input)));
    },
    onSuccess() {
      toast.show({ message: successMessage });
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
