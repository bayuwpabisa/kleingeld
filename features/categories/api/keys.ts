/**
 * Query keys for categories. `categoryKeys.all` is the list itself
 * (GET /api/categories) and the prefix of every category query, so the
 * category mutations refresh the list and any open usage at once.
 */
export const categoryKeys = {
  all: ["categories"] as const,
  /** GET /api/categories/[id]/usage, for the delete dialog. */
  usage: (id: string) => [...categoryKeys.all, "usage", id] as const,
};
