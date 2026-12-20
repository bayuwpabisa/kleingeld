/**
 * Query keys for bills. Every list sits under `billKeys.all`, which the bill
 * mutations and the transaction mutations invalidate: a bill's months are
 * paid by transactions, which can also be changed or deleted on their own.
 */
export const billKeys = {
  all: ["bills"] as const,
  /** GET /api/bills?date=: today ("YYYY-MM-DD"), which decides what is late. */
  list: (today: string) => [...billKeys.all, "list", today] as const,
};
