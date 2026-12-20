import { z } from "zod";

import { CATEGORY_ICON_NAMES } from "./category-icons";
import {
  bodyOptions,
  TRANSACTION_TYPES,
  type TransactionType,
} from "./transaction";

// Categories: shared by the route handlers and the category form; no
// database imports, so the browser can use it.

export const MAX_CATEGORY_NAME_LENGTH = 30;

const nameField = z
  .string({ error: "Isi nama kategori" })
  .trim()
  .min(1, { error: "Isi nama kategori" })
  .max(MAX_CATEGORY_NAME_LENGTH, {
    error: `Nama maksimal ${MAX_CATEGORY_NAME_LENGTH} karakter`,
  });

const iconField = z.enum(CATEGORY_ICON_NAMES, { error: "Pilih ikon" });

/** POST /api/categories */
export const categoryInputSchema = z.strictObject(
  {
    name: nameField,
    type: z.enum(TRANSACTION_TYPES, {
      error: "Pilih pemasukan atau pengeluaran",
    }),
    icon: iconField,
  },
  bodyOptions,
);

/**
 * PATCH /api/categories/[id]: the name, the icon or both. The type stays:
 * the category's transactions, budget and bills depend on it.
 */
export const categoryUpdateSchema = z
  .strictObject({ name: nameField, icon: iconField }, bodyOptions)
  .partial()
  .refine((patch) => Object.values(patch).some((v) => v !== undefined), {
    error: "Tidak ada perubahan",
    // Zod runs a refine even when a field failed; one message is enough.
    when: (payload) => payload.issues.length === 0,
  });

/**
 * DELETE /api/categories/[id]?moveTo=<id>: where the category's transactions
 * and bills go. Needed only when the category is used.
 */
export const categoryDeleteQuerySchema = z.object({
  moveTo: z.uuid({ error: "Pilih kategori pengganti" }).optional(),
});

export type CategoryInput = z.infer<typeof categoryInputSchema>;
export type CategoryUpdate = z.infer<typeof categoryUpdateSchema>;
export type CategoryDeleteQuery = z.infer<typeof categoryDeleteQuerySchema>;

/** A category as the API returns it, for pickers, labels and Pengaturan. */
export type CategoryDto = {
  id: string;
  name: string;
  type: TransactionType;
  /**
   * A lucide-react icon name (components/ui/category-icon.tsx). Usually one
   * of CATEGORY_ICON_NAMES; older rows may hold another name.
   */
  icon: string;
  /** Copied from the default categories at sign-up; only a label. */
  isDefault: boolean;
};

/** GET /api/categories/[id]/usage: what deleting the category touches. */
export type CategoryUsage = {
  transactions: number;
  bills: number;
  /** The category's monthly budget in whole rupiah, or null without one. */
  budget: number | null;
  /** The only category of its type: it cannot be deleted. */
  lastOfType: boolean;
};

/** DELETE /api/categories/[id]: what moved where. */
export type CategoryDeleteResult = {
  moved: { transactions: number; bills: number };
  /** The replacement, or null when nothing was asked to move. */
  to: CategoryDto | null;
};
