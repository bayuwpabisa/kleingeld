/**
 * Query keys for categories. `categoryKeys.all` is the list itself
 * (GET /api/categories) and the prefix of every category query; the
 * mutations reload the list alone (`exact`, features/categories/api/
 * refresh.ts), since the delete dialog asks for usage each time it opens.
 */
export const categoryKeys = {
  all: ["categories"] as const,
  /** GET /api/categories/[id]/usage, for the delete dialog. */
  usage: (id: string) => [...categoryKeys.all, "usage", id] as const,
};
