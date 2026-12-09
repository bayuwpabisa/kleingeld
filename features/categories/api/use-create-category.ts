import { useMutation, useQueryClient } from "@tanstack/react-query";

import { useToast } from "@/components/ui/toast";
import type { CategoryInput } from "@/schemas/category";

import { categoryKeys } from "./keys";
import { createCategory } from "./requests";

/**
 * Adds a category. Not optimistic: the form stays busy until the server
 * answers, and a failure is left to it (`mutation.error`). Only the
 * categories load again: a new category is in no transaction, budget or
 * bill yet. Also after a failure, so a name taken elsewhere shows up.
 */
export function useCreateCategory() {
  const queryClient = useQueryClient();
  const toast = useToast();

  return useMutation({
    mutationFn: (input: CategoryInput) => createCategory(input),
    onSuccess() {
      toast.show({ message: "Kategori ditambahkan" });
    },
    onSettled() {
      return queryClient.invalidateQueries({
        queryKey: categoryKeys.all,
        exact: true,
      });
    },
  });
}
