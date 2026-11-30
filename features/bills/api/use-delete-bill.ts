import { useMutation, useQueryClient } from "@tanstack/react-query";

import { useToast } from "@/components/ui/toast";
import {
  failureToast,
  refetchAfterChange,
} from "@/features/transactions/api/optimistic";
import type { BillSnapshot } from "@/schemas/bill";

import { deleteBill, restoreBill } from "./requests";

/**
 * Deletes a bill once the server agrees (not optimistic); its payments stay
 * as plain expenses. The server answers what the bill was, and the toast's
 * "Urungkan" sends that back (POST /api/bills/restore): the same bill, with
 * its id, its months (late ones still late) and its payments linked again.
 */
export function useDeleteBill() {
  const queryClient = useQueryClient();
  const toast = useToast();

  const restore = useMutation({
    mutationFn: (snapshot: BillSnapshot) => restoreBill(snapshot),
    onError(error, snapshot) {
      toast.show(
        failureToast(
          "disimpan",
          error,
          () => restore.mutate(snapshot),
          "Tagihan",
        ),
      );
    },
    onSuccess() {
      toast.show({ message: "Tagihan dikembalikan" });
    },
    onSettled() {
      return refetchAfterChange(queryClient);
    },
  });

  const mutation = useMutation({
    mutationFn: (id: string) => deleteBill(id),
    onError(error, id) {
      toast.show(
        failureToast("dihapus", error, () => mutation.mutate(id), "Tagihan"),
      );
    },
    onSuccess(snapshot) {
      toast.show({
        message: "Tagihan dihapus",
        action: { label: "Urungkan", onClick: () => restore.mutate(snapshot) },
      });
    },
    onSettled() {
      return refetchAfterChange(queryClient);
    },
  });

  return mutation;
}
