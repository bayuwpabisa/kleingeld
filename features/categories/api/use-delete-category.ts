import { useMutation, useQueryClient } from "@tanstack/react-query";

import { useToast } from "@/components/ui/toast";
import type { CategoryDto } from "@/schemas/category";

import { deletedMessage } from "../category-usage-text";
import { refreshAfterCategoryChange } from "./refresh";
import { deleteCategory } from "./requests";

type DeleteVariables = { category: CategoryDto; moveTo?: string };

/**
 * Deletes a category once the server agrees (not optimistic), moving its
 * transactions and bills to `moveTo` when it is used. The toast says what
 * moved where and has no Urungkan: the move cannot be undone cleanly. It
 * replaces any toast still open, so an Urungkan of an earlier delete that
 * would send this category's id is dropped with it. A failure is left to
 * the dialog. Everything that shows a category loads again.
 */
export function useDeleteCategory() {
  const queryClient = useQueryClient();
  const toast = useToast();

  return useMutation({
    mutationFn: ({ category, moveTo }: DeleteVariables) =>
      deleteCategory(category.id, moveTo),
    onSuccess(result) {
      toast.show({ message: deletedMessage(result) });
      return refreshAfterCategoryChange(queryClient);
    },
  });
}
