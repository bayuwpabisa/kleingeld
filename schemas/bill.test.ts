import {
  billInputSchema,
  billListQuerySchema,
  billPaymentSchema,
  billRestoreSchema,
  billUpdateSchema,
  MAX_BILL_NAME_LENGTH,
  MAX_INSTALLMENTS,
} from "./bill";

const CATEGORY_ID = "3f1c2b4e-8a7d-4c5e-9f60-1a2b3c4d5e6f";
const monthly = {
  kind: "monthly",
  name: "Internet rumah",
  categoryId: CATEGORY_ID,
  amount: 330_000,
  dueDay: 5,
};
const installment = {
  kind: "installment",
  name: "Cicilan laptop",
  categoryId: CATEGORY_ID,
  amount: 600_000,
  dueDay: 12,
  totalInstallments: 12,
  paidBefore: 3,
};

function fieldErrors(result: { error?: { issues: unknown[] } }) {
  return result.error?.issues.map((issue) => {
    const { path, message } = issue as { path: PropertyKey[]; message: string };
    return [path.join("."), message];
  });
}

describe("billInputSchema", () => {
  it("accepts a monthly bill, without installments", () => {
    expect(billInputSchema.parse(monthly)).toStrictEqual({
      ...monthly,
      totalInstallments: null,
      paidBefore: 0,
    });
  });

  it("accepts an installment", () => {
    expect(billInputSchema.parse(installment)).toStrictEqual(installment);
  });

  it("ignores installment fields on a monthly bill, as a form sends them", () => {
    expect(
      billInputSchema.parse({
        ...monthly,
        totalInstallments: 12,
        paidBefore: 3,
      }),
    ).toStrictEqual({ ...monthly, totalInstallments: null, paidBefore: 0 });
    expect(
      billInputSchema.parse({
        ...monthly,
        totalInstallments: null,
        paidBefore: null,
      }),
    ).toStrictEqual({ ...monthly, totalInstallments: null, paidBefore: 0 });
  });

  it("trims the name and asks for one", () => {
    expect(billInputSchema.parse({ ...monthly, name: "  PLN  " }).name).toBe(
      "PLN",
    );
    expect(
      fieldErrors(billInputSchema.safeParse({ ...monthly, name: "   " })),
    ).toEqual([["name", "Isi nama tagihan"]]);
    expect(
      fieldErrors(
        billInputSchema.safeParse({
          ...monthly,
          name: "x".repeat(MAX_BILL_NAME_LENGTH + 1),
        }),
      ),
    ).toEqual([["name", `Nama maksimal ${MAX_BILL_NAME_LENGTH} karakter`]]);
  });

  it("asks for the kind", () => {
    expect(
      fieldErrors(billInputSchema.safeParse({ ...monthly, kind: "weekly" })),
    ).toEqual([["kind", "Pilih jenis tagihan"]]);
  });

  it("uses the transaction amount and category rules", () => {
    expect(
      fieldErrors(billInputSchema.safeParse({ ...monthly, amount: 0 })),
    ).toEqual([["amount", "Nominal harus lebih dari 0"]]);
    expect(
      fieldErrors(billInputSchema.safeParse({ ...monthly, categoryId: "" })),
    ).toEqual([["categoryId", "Pilih kategori"]]);
  });

  it.each([0, 32, 1.5, Number.NaN, undefined])(
    "refuses the due day %p",
    (dueDay) => {
      expect(
        fieldErrors(billInputSchema.safeParse({ ...monthly, dueDay })),
      ).toEqual([["dueDay", "Pilih tanggal jatuh tempo 1–31"]]);
    },
  );

  it("accepts due days 1 and 31", () => {
    expect(billInputSchema.parse({ ...monthly, dueDay: 1 }).dueDay).toBe(1);
    expect(billInputSchema.parse({ ...monthly, dueDay: 31 }).dueDay).toBe(31);
  });

  it("asks an installment for its count", () => {
    expect(
      fieldErrors(
        billInputSchema.safeParse({
          ...installment,
          totalInstallments: undefined,
        }),
      ),
    ).toEqual([["totalInstallments", "Isi jumlah angsuran"]]);
    expect(
      fieldErrors(
        billInputSchema.safeParse({ ...installment, totalInstallments: NaN }),
      ),
    ).toEqual([["totalInstallments", "Isi jumlah angsuran"]]);
    expect(
      fieldErrors(
        billInputSchema.safeParse({ ...installment, totalInstallments: 1 }),
      ),
    ).toEqual([["totalInstallments", "Cicilan minimal 2 angsuran"]]);
    expect(
      fieldErrors(
        billInputSchema.safeParse({
          ...installment,
          totalInstallments: MAX_INSTALLMENTS + 1,
        }),
      ),
    ).toEqual([
      ["totalInstallments", `Cicilan maksimal ${MAX_INSTALLMENTS} angsuran`],
    ]);
  });

  it("says so when the count is not a number", () => {
    expect(
      fieldErrors(
        billInputSchema.safeParse({ ...installment, totalInstallments: "12" }),
      ),
    ).toEqual([["totalInstallments", "Jumlah angsuran harus berupa angka"]]);
  });

  it.each([["text"], [null], [[monthly]]])(
    "asks for an object instead of %j",
    (body) => {
      expect(fieldErrors(billInputSchema.safeParse(body))).toEqual([
        ["", "Data harus berupa objek JSON"],
      ]);
    },
  );

  it("counts an empty paid-before field as none paid", () => {
    expect(
      billInputSchema.parse({ ...installment, paidBefore: NaN }).paidBefore,
    ).toBe(0);
    expect(
      billInputSchema.parse({ ...installment, paidBefore: undefined })
        .paidBefore,
    ).toBe(0);
  });

  it("keeps paid-before below the count", () => {
    expect(
      fieldErrors(
        billInputSchema.safeParse({ ...installment, paidBefore: 12 }),
      ),
    ).toEqual([["paidBefore", "Harus kurang dari jumlah angsuran (12)"]]);
    expect(
      fieldErrors(
        billInputSchema.safeParse({ ...installment, paidBefore: -1 }),
      ),
    ).toEqual([["paidBefore", "Tidak boleh kurang dari 0"]]);
    expect(
      billInputSchema.parse({ ...installment, paidBefore: 11 }).paidBefore,
    ).toBe(11);
  });

  it("refuses unknown fields such as userId", () => {
    expect(
      fieldErrors(billInputSchema.safeParse({ ...monthly, userId: "bob" })),
    ).toEqual([["", "Field tidak dikenal: userId"]]);
  });
});

describe("billUpdateSchema", () => {
  it("changes any field except the kind", () => {
    expect(billUpdateSchema.parse({ name: "PLN", dueDay: 20 })).toStrictEqual({
      name: "PLN",
      dueDay: 20,
    });
    expect(
      fieldErrors(billUpdateSchema.safeParse({ kind: "installment" })),
    ).toEqual([["", "Field tidak dikenal: kind"]]);
  });

  it("needs at least one change", () => {
    expect(fieldErrors(billUpdateSchema.safeParse({}))).toEqual([
      ["", "Tidak ada perubahan"],
    ]);
  });

  it("keeps paid-before below the count when both change", () => {
    expect(
      fieldErrors(
        billUpdateSchema.safeParse({ totalInstallments: 6, paidBefore: 6 }),
      ),
    ).toEqual([["paidBefore", "Harus kurang dari jumlah angsuran (6)"]]);
  });
});

describe("billPaymentSchema", () => {
  const payment = { period: "2026-11", date: "2026-11-05", amount: 330_000 };

  it("accepts a month, a date and an amount", () => {
    expect(billPaymentSchema.parse(payment)).toStrictEqual(payment);
  });

  it("checks each field", () => {
    expect(
      fieldErrors(
        billPaymentSchema.safeParse({ ...payment, period: "2026-13" }),
      ),
    ).toEqual([["period", "Bulan tagihan tidak valid"]]);
    expect(
      fieldErrors(billPaymentSchema.safeParse({ ...payment, date: "" })),
    ).toEqual([["date", "Pilih tanggal"]]);
    expect(
      fieldErrors(billPaymentSchema.safeParse({ ...payment, amount: NaN })),
    ).toEqual([["amount", "Isi nominal"]]);
    expect(
      fieldErrors(billPaymentSchema.safeParse({ ...payment, note: "x" })),
    ).toEqual([["", "Field tidak dikenal: note"]]);
  });
});

describe("billListQuerySchema", () => {
  it("needs today's date", () => {
    expect(billListQuerySchema.parse({ date: "2026-11-28" })).toEqual({
      date: "2026-11-28",
    });
    expect(
      fieldErrors(billListQuerySchema.safeParse({ date: "2026-11" })),
    ).toEqual([["date", "Tanggal tidak valid"]]);
  });
});

describe("billRestoreSchema", () => {
  const BILL_ID = "0b6e5f00-0000-4000-8000-000000000001";
  const payments = [
    {
      transactionId: "7d2c9a10-0000-4000-8000-000000000002",
      period: "2026-10",
    },
    {
      transactionId: "7d2c9a10-0000-4000-8000-000000000003",
      period: "2026-11",
    },
  ];
  const monthlySnapshot = {
    id: BILL_ID,
    ...monthly,
    firstPeriod: "2026-10",
    totalInstallments: null,
    paidBefore: 0,
    payments,
  };
  const installmentSnapshot = {
    id: BILL_ID,
    ...installment,
    firstPeriod: "2026-10",
    payments,
  };

  it("accepts what DELETE /api/bills/[id] answers", () => {
    expect(billRestoreSchema.parse(monthlySnapshot)).toStrictEqual(
      monthlySnapshot,
    );
    expect(billRestoreSchema.parse(installmentSnapshot)).toStrictEqual(
      installmentSnapshot,
    );
  });

  it("accepts a paid-off installment", () => {
    const paidOff = {
      ...installmentSnapshot,
      totalInstallments: 5,
      paidBefore: 3,
    };
    expect(billRestoreSchema.parse(paidOff)).toStrictEqual(paidOff);
  });

  it("refuses installment fields on a monthly bill", () => {
    expect(
      fieldErrors(
        billRestoreSchema.safeParse({
          ...monthlySnapshot,
          totalInstallments: 12,
          paidBefore: 3,
        }),
      ),
    ).toEqual([
      ["totalInstallments", "Hanya untuk cicilan"],
      ["paidBefore", "Hanya untuk cicilan"],
    ]);
  });

  it("checks the installments like a new installment", () => {
    expect(
      fieldErrors(
        billRestoreSchema.safeParse({ ...installmentSnapshot, paidBefore: 12 }),
      ),
    ).toEqual([["paidBefore", "Harus kurang dari jumlah angsuran (12)"]]);
  });

  it("refuses a bad id, first month or payment", () => {
    expect(
      fieldErrors(
        billRestoreSchema.safeParse({
          ...monthlySnapshot,
          id: "123",
          firstPeriod: "2026-13",
          payments: [{ transactionId: "x", period: "2026-10" }],
        }),
      ),
    ).toEqual([
      ["id", "Tagihan tidak valid"],
      ["firstPeriod", "Bulan pertama tidak valid"],
      ["payments.0.transactionId", "Pembayaran tidak valid"],
    ]);
  });

  it("refuses two payments for one month or one transaction", () => {
    const first = {
      transactionId: "7d2c9a10-0000-4000-8000-000000000002",
      period: "2026-10",
    };
    expect(
      fieldErrors(
        billRestoreSchema.safeParse({
          ...monthlySnapshot,
          payments: [
            first,
            { ...first, transactionId: "7d2c9a10-0000-4000-8000-000000000009" },
          ],
        }),
      ),
    ).toEqual([["payments", "Pembayaran ganda"]]);
    expect(
      fieldErrors(
        billRestoreSchema.safeParse({
          ...monthlySnapshot,
          payments: [first, { ...first, period: "2026-12" }],
        }),
      ),
    ).toEqual([["payments", "Pembayaran ganda"]]);
  });

  it("refuses unknown fields", () => {
    expect(
      fieldErrors(
        billRestoreSchema.safeParse({ ...monthlySnapshot, userId: "bob" }),
      ),
    ).toEqual([["", "Field tidak dikenal: userId"]]);
  });
});
