import { useMutation, useQueryClient } from "@tanstack/react-query";

import { useToast } from "@/components/ui/toast";
import type { CategoryUpdate } from "@/schemas/category";

import { refreshAfterCategoryChange } from "./refresh";
import { updateCategory } from "./requests";

type UpdateVariables = { id: string; patch: CategoryUpdate };

/**
 * Renames a category or changes its icon. Not optimistic; a failure is left
 * to the form. The transactions, budgets and bills load again as well, so
 * the new name shows everywhere without a reload.
 */
export function useUpdateCategory() {
  const queryClient = useQueryClient();
  const toast = useToast();

  return useMutation({
    mutationFn: ({ id, patch }: UpdateVariables) => updateCategory(id, patch),
    onSuccess() {
      toast.show({ message: "Kategori disimpan" });
    },
    onSettled() {
      return refreshAfterCategoryChange(queryClient);
    },
  });
}
