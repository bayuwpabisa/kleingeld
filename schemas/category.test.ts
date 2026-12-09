import {
  categoryDeleteQuerySchema,
  categoryInputSchema,
  categoryUpdateSchema,
  MAX_CATEGORY_NAME_LENGTH,
} from "./category";
import { CATEGORY_ICON_NAMES, CATEGORY_ICONS } from "./category-icons";

const MOVE_TO = "3f1c2b4e-8a7d-4c5e-9f60-1a2b3c4d5e6f";
const valid = { name: "Rumah", type: "expense", icon: "house" } as const;

function fieldErrors(result: { error?: { issues: unknown[] } }) {
  return result.error?.issues.map((issue) => {
    const { path, message } = issue as { path: PropertyKey[]; message: string };
    return [path.join("."), message];
  });
}

describe("CATEGORY_ICONS", () => {
  it("offers 20 icons, each with a label and a unique name", () => {
    expect(CATEGORY_ICONS).toHaveLength(20);
    expect(new Set(CATEGORY_ICON_NAMES).size).toBe(20);
    expect(CATEGORY_ICONS.map((icon) => icon.name)).toEqual([
      ...CATEGORY_ICON_NAMES,
    ]);
    for (const icon of CATEGORY_ICONS) expect(icon.label).not.toBe("");
  });
});

describe("categoryInputSchema", () => {
  it("accepts a name, a type and an icon, and trims the name", () => {
    expect(
      categoryInputSchema.parse({ ...valid, name: "  Rumah tangga  " }),
    ).toEqual({ ...valid, name: "Rumah tangga" });
  });

  it("asks for a name when it is missing or only spaces", () => {
    expect(
      fieldErrors(categoryInputSchema.safeParse({ ...valid, name: "   " })),
    ).toEqual([["name", "Isi nama kategori"]]);
    expect(
      fieldErrors(categoryInputSchema.safeParse({ ...valid, name: undefined })),
    ).toEqual([["name", "Isi nama kategori"]]);
  });

  it("allows 30 characters after trimming, not 31", () => {
    const longest = "a".repeat(MAX_CATEGORY_NAME_LENGTH);
    expect(MAX_CATEGORY_NAME_LENGTH).toBe(30);
    expect(
      categoryInputSchema.parse({ ...valid, name: ` ${longest} ` }).name,
    ).toBe(longest);
    expect(
      fieldErrors(
        categoryInputSchema.safeParse({ ...valid, name: `${longest}a` }),
      ),
    ).toEqual([["name", "Nama maksimal 30 karakter"]]);
  });

  it("accepts only the curated icons", () => {
    expect(
      fieldErrors(categoryInputSchema.safeParse({ ...valid, icon: "rocket" })),
    ).toEqual([["icon", "Pilih ikon"]]);
    expect(
      fieldErrors(categoryInputSchema.safeParse({ ...valid, icon: undefined })),
    ).toEqual([["icon", "Pilih ikon"]]);
  });

  it("asks for income or expense", () => {
    expect(
      fieldErrors(categoryInputSchema.safeParse({ ...valid, type: "saving" })),
    ).toEqual([["type", "Pilih pemasukan atau pengeluaran"]]);
  });

  it("rejects unknown fields and non-objects", () => {
    expect(
      fieldErrors(categoryInputSchema.safeParse({ ...valid, isDefault: true })),
    ).toEqual([["", "Field tidak dikenal: isDefault"]]);
    expect(fieldErrors(categoryInputSchema.safeParse("Rumah"))).toEqual([
      ["", "Data harus berupa objek JSON"],
    ]);
  });
});

describe("categoryUpdateSchema", () => {
  it("changes the name, the icon or both", () => {
    expect(categoryUpdateSchema.parse({ name: " Rumah " })).toStrictEqual({
      name: "Rumah",
    });
    expect(categoryUpdateSchema.parse({ icon: "car" })).toStrictEqual({
      icon: "car",
    });
    expect(
      categoryUpdateSchema.parse({ name: "Mobil", icon: "car" }),
    ).toStrictEqual({ name: "Mobil", icon: "car" });
  });

  it("needs at least one change", () => {
    expect(fieldErrors(categoryUpdateSchema.safeParse({}))).toEqual([
      ["", "Tidak ada perubahan"],
    ]);
  });

  it("keeps the type fixed", () => {
    expect(
      fieldErrors(categoryUpdateSchema.safeParse({ type: "income" })),
    ).toEqual([["", "Field tidak dikenal: type"]]);
  });

  it("uses the same name and icon rules as a new category", () => {
    expect(fieldErrors(categoryUpdateSchema.safeParse({ name: " " }))).toEqual([
      ["name", "Isi nama kategori"],
    ]);
    expect(
      fieldErrors(categoryUpdateSchema.safeParse({ icon: "rocket" })),
    ).toEqual([["icon", "Pilih ikon"]]);
  });
});

describe("categoryDeleteQuerySchema", () => {
  it("takes an optional category to move to", () => {
    expect(categoryDeleteQuerySchema.parse({})).toStrictEqual({});
    expect(categoryDeleteQuerySchema.parse({ moveTo: MOVE_TO })).toStrictEqual({
      moveTo: MOVE_TO,
    });
  });

  it("asks for a replacement when moveTo is not a category id", () => {
    expect(
      fieldErrors(categoryDeleteQuerySchema.safeParse({ moveTo: "makan" })),
    ).toEqual([["moveTo", "Pilih kategori pengganti"]]);
    expect(
      fieldErrors(categoryDeleteQuerySchema.safeParse({ moveTo: "" })),
    ).toEqual([["moveTo", "Pilih kategori pengganti"]]);
  });
});
