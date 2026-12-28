/**
 * @jest-environment node
 */
import { ApiError } from "@/lib/api/client";

import { failureToast } from "./optimistic";

describe("failureToast", () => {
  // A refusal without field errors, e.g. one about the whole request.
  it("gives the form error of a refusal, without a retry", () => {
    const error = new ApiError({
      status: 409,
      code: "conflict",
      message: "Conflict",
      formErrors: ["Bulan ini sudah dibayar."],
    });

    expect(failureToast("disimpan", error, () => {})).toStrictEqual({
      message: "Transaksi gagal disimpan. Bulan ini sudah dibayar.",
    });
  });

  it("falls back to the refusal's message", () => {
    const error = new ApiError({
      status: 404,
      code: "not_found",
      message: "Transaksi tidak ditemukan.",
    });

    expect(failureToast("dihapus", error, () => {})).toStrictEqual({
      message: "Transaksi gagal dihapus. Transaksi tidak ditemukan.",
    });
  });
});
