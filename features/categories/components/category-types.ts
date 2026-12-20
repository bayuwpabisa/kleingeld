import type { SegmentedOption } from "@/components/ui/segmented-control";
import type { TransactionType } from "@/schemas/transaction";

/** The card's tab and the form's type: expenses first, as in the list. */
export const CATEGORY_TYPE_OPTIONS: readonly SegmentedOption<TransactionType>[] =
  [
    { value: "expense", label: "Pengeluaran" },
    { value: "income", label: "Pemasukan" },
  ];

export const categoryTypeLabel: Record<TransactionType, string> = {
  expense: "Pengeluaran",
  income: "Pemasukan",
};
