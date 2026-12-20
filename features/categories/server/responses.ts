import { apiError, conflict, invalidFields, notFound } from "@/lib/api/http";
import type { TransactionType } from "@/schemas/transaction";

import type { CategoryProblem } from "./categories-repo";

const typeName: Record<TransactionType, string> = {
  expense: "pengeluaran",
  income: "pemasukan",
};

/**
 * Why a category could not be added, changed or deleted. Each message sits
 * where the form or the delete dialog shows it: on the name, on the
 * replacement, or for the whole dialog.
 */
export function categoryProblem(problem: CategoryProblem): Response {
  switch (problem.reason) {
    case "not_found":
      return notFound();
    case "duplicate":
      return conflict(
        "name",
        `Nama ini sudah dipakai kategori ${typeName[problem.type]} lain`,
      );
    case "in_use":
      return conflict(
        "moveTo",
        "Kategori ini masih dipakai. Pilih kategori pengganti.",
      );
    case "last_of_type": {
      const type = typeName[problem.type];
      const message = `Ini satu-satunya kategori ${type}. Tambah kategori ${type} lain dulu.`;
      return apiError(409, "conflict", message, {
        fieldErrors: {},
        formErrors: [message],
      });
    }
    case "move_target_invalid":
      return invalidFields({
        moveTo: ["Pilih kategori pengganti dengan tipe yang sama"],
      });
  }
}
