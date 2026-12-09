import type { CategoryDeleteResult, CategoryUsage } from "@/schemas/category";

// The words of the delete dialog and its toast. Pure, so both say counts the
// same way.

/** "40 transaksi dan 1 tagihan", leaving out a zero; null when both are. */
export function usageCount({
  transactions,
  bills,
}: Pick<CategoryUsage, "transactions" | "bills">): string | null {
  const parts = [
    transactions > 0 ? `${transactions} transaksi` : null,
    bills > 0 ? `${bills} tagihan` : null,
  ].filter((part) => part !== null);
  return parts.length > 0 ? parts.join(" dan ") : null;
}

/** The toast after a delete: what moved where, when anything did. */
export function deletedMessage({ moved, to }: CategoryDeleteResult): string {
  const count = usageCount(moved);
  return count && to
    ? `Kategori dihapus. ${count} dipindah ke ${to.name}.`
    : "Kategori dihapus";
}
