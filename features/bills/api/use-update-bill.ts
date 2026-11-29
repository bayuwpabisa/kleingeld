import { useMutation, useQueryClient } from "@tanstack/react-query";

import { useToast } from "@/components/ui/toast";
import { refetchAfterChange } from "@/features/transactions/api/optimistic";
import type { BillUpdate } from "@/schemas/bill";

import { updateBill } from "./requests";

type UpdateVariables = { id: string; values: BillUpdate };

/**
 * Saves a bill's changes. Not optimistic; a failure is left to the form
 * (`mutation.error`), which stays open to show it. Refetches the
 * transactions too: a payment shows its bill's current name.
 */
export function useUpdateBill() {
  const queryClient = useQueryClient();
  const toast = useToast();

  return useMutation({
    mutationFn: ({ id, values }: UpdateVariables) => updateBill(id, values),
    onSuccess() {
      toast.show({ message: "Tagihan disimpan" });
    },
    onSettled() {
      return refetchAfterChange(queryClient);
    },
  });
}
