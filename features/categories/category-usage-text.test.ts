import { deletedMessage, usageCount } from "./category-usage-text";

const MAKAN = {
  id: "3f1c2b4e-8a7d-4c5e-9f60-1a2b3c4d5e6f",
  name: "Makan",
  type: "expense",
  icon: "utensils",
  isDefault: true,
} as const;

describe("usageCount", () => {
  it.each([
    [{ transactions: 40, bills: 1 }, "40 transaksi dan 1 tagihan"],
    [{ transactions: 3, bills: 0 }, "3 transaksi"],
    [{ transactions: 0, bills: 2 }, "2 tagihan"],
    [{ transactions: 0, bills: 0 }, null],
  ])("names what %o counts", (uses, text) => {
    expect(usageCount(uses)).toBe(text);
  });
});

describe("deletedMessage", () => {
  it("says only that it was deleted when nothing moved", () => {
    expect(
      deletedMessage({ moved: { transactions: 0, bills: 0 }, to: null }),
    ).toBe("Kategori dihapus");
    expect(
      deletedMessage({ moved: { transactions: 0, bills: 0 }, to: MAKAN }),
    ).toBe("Kategori dihapus");
  });

  it("says what moved where", () => {
    expect(
      deletedMessage({ moved: { transactions: 40, bills: 1 }, to: MAKAN }),
    ).toBe("Kategori dihapus. 40 transaksi dan 1 tagihan dipindah ke Makan.");
    expect(
      deletedMessage({ moved: { transactions: 0, bills: 2 }, to: MAKAN }),
    ).toBe("Kategori dihapus. 2 tagihan dipindah ke Makan.");
  });
});
