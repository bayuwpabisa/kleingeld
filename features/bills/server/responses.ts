import { conflict, invalidFields, notFound } from "@/lib/api/http";

import type {
  CategoryProblem,
  PayProblem,
  RestoreProblem,
  UpdateProblem,
} from "./bills-repo";

/** Why a bill could not be added, on the field of the form it concerns. */
export function categoryProblem(reason: CategoryProblem) {
  switch (reason) {
    case "category_not_found":
      return invalidFields({ categoryId: ["Kategori tidak ditemukan"] });
    case "category_not_expense":
      return invalidFields({
        categoryId: ["Tagihan hanya untuk kategori pengeluaran"],
      });
  }
}

/** Why a bill could not be changed. */
export function updateProblem(reason: UpdateProblem) {
  switch (reason) {
    case "not_found":
      return notFound();
    case "category_not_found":
    case "category_not_expense":
      return categoryProblem(reason);
    case "not_installment":
      return invalidFields({ totalInstallments: ["Hanya untuk cicilan"] });
    case "paid_before_too_high":
      return invalidFields({
        paidBefore: ["Harus kurang dari jumlah angsuran"],
      });
    case "below_payments":
      return conflict(
        "totalInstallments",
        "Lebih sedikit dari angsuran yang sudah dibayar",
      );
  }
}

/** Why a deleted bill could not be brought back. */
export function restoreProblem(reason: RestoreProblem) {
  switch (reason) {
    case "category_not_found":
    case "category_not_expense":
      return categoryProblem(reason);
    case "already_exists":
      return conflict("id", "Tagihan ini sudah dikembalikan");
  }
}

/** Why a month could not be marked paid, on the period. */
export function payProblem(reason: PayProblem) {
  switch (reason) {
    case "not_found":
      return notFound();
    case "not_next":
      return conflict(
        "period",
        "Periode ini sudah dibayar atau bukan giliran berikutnya",
      );
    case "paid_off":
      return conflict("period", "Cicilan ini sudah lunas");
  }
}
