import { apiFetch } from "@/lib/api/client";
import type {
  CategoryDeleteResult,
  CategoryDto,
  CategoryInput,
  CategoryUpdate,
  CategoryUsage,
} from "@/schemas/category";

// The calls of the categories API, used by the query and mutation hooks.

/** GET /api/categories */
export function fetchCategories(signal?: AbortSignal) {
  return apiFetch<CategoryDto[]>("/api/categories", { signal });
}

export function createCategory(input: CategoryInput) {
  return apiFetch<CategoryDto>("/api/categories", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function updateCategory(id: string, patch: CategoryUpdate) {
  return apiFetch<CategoryDto>(`/api/categories/${id}`, {
    method: "PATCH",
    body: JSON.stringify(patch),
  });
}

/** GET /api/categories/[id]/usage */
export function fetchCategoryUsage(id: string, signal?: AbortSignal) {
  return apiFetch<CategoryUsage>(`/api/categories/${id}/usage`, { signal });
}

/** DELETE /api/categories/[id], with `moveTo` when the category is used. */
export function deleteCategory(id: string, moveTo?: string) {
  const query = moveTo ? `?${new URLSearchParams({ moveTo })}` : "";
  return apiFetch<CategoryDeleteResult>(`/api/categories/${id}${query}`, {
    method: "DELETE",
  });
}
