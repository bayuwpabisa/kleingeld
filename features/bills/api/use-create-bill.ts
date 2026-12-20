import { useMutation, useQueryClient } from "@tanstack/react-query";

import { useToast } from "@/components/ui/toast";
import { refetchAfterChange } from "@/features/transactions/api/optimistic";
import type { BillInput } from "@/schemas/bill";

import { createBill } from "./requests";

/**
 * Adds a bill. Not optimistic: the caller shows it busy until the server
 * answers, and a failure is left to the form (`mutation.error`), which stays
 * open to show it. The callbacks live on the mutation, so they still run
 * when the form has already closed.
 */
export function useCreateBill() {
  const queryClient = useQueryClient();
  const toast = useToast();

  return useMutation({
    mutationFn: (input: BillInput) => createBill(input),
    onSuccess() {
      toast.show({ message: "Tagihan disimpan" });
    },
    onSettled() {
      return refetchAfterChange(queryClient);
    },
  });
}
