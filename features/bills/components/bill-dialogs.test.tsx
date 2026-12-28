import type { QueryClient } from "@tanstack/react-query";
import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { axe } from "jest-axe";
import { Activity } from "react";

import { ApiError, apiFetch } from "@/lib/api/client";
import {
  billInputSchema,
  billRestoreSchema,
  billUpdateSchema,
  type BillSnapshot,
  type BillStatus,
} from "@/schemas/bill";
import type { CategoryDto } from "@/schemas/category";
import {
  installmentBill,
  monthlyBill,
  paidThisMonth,
} from "@/test/bill-fixtures";
import { nextFrame } from "@/test/next-frame";
import { renderWithProviders } from "@/test/render-with-providers";

import { billKeys } from "../api/keys";
import { BillEditorProvider, CreateBillButton } from "./bill-editor";
import { Bills } from "./bills";

jest.mock("@/lib/api/client", () => ({
  ...jest.requireActual("@/lib/api/client"),
  apiFetch: jest.fn(),
}));

const fetchApi = jest.mocked(apiFetch);

const TODAY = "2026-11-29";
const LIST_PATH = `/api/bills?date=${TODAY}`;

const TAGIHAN = "3f1c2b4e-8a7d-4c5e-9f60-1a2b3c4d5e6f";
const KESEHATAN = "5b3e4d60-ac9f-4e70-b182-3c4d5e6f7081";
const GAJI = "9f7b8ca2-e03d-4cb4-85c6-708192a3b4c5";

const categories: CategoryDto[] = [
  {
    id: TAGIHAN,
    name: "Tagihan",
    type: "expense",
    icon: "receipt",
    isDefault: true,
  },
  {
    id: KESEHATAN,
    name: "Kesehatan",
    type: "expense",
    icon: "heart-pulse",
    isDefault: true,
  },
  { id: GAJI, name: "Gaji", type: "income", icon: "wallet", isDefault: true },
];

function categoryOf(id: string) {
  const found = categories.find((category) => category.id === id);
  if (!found) {
    throw new ApiError({
      status: 400,
      code: "validation_error",
      message: "Data tidak valid",
      fieldErrors: { categoryId: ["Kategori tidak ditemukan"] },
    });
  }
  return { id: found.id, name: found.name, icon: found.icon };
}

const INTERNET_ID = "0b6e5f00-0000-4000-8000-000000000001";
const LAPTOP_ID = "0b6e5f00-0000-4000-8000-000000000002";

let bills: BillStatus[];
let nextId: number;

const snapshotOf = (bill: BillStatus): BillSnapshot =>
  bill.kind === "monthly"
    ? {
        id: bill.id,
        kind: "monthly",
        name: bill.name,
        categoryId: bill.category.id,
        amount: bill.amount,
        dueDay: bill.dueDay,
        firstPeriod: bill.firstPeriod,
        totalInstallments: null,
        paidBefore: 0,
        payments: [],
      }
    : {
        id: bill.id,
        kind: "installment",
        name: bill.name,
        categoryId: bill.category.id,
        amount: bill.amount,
        dueDay: bill.dueDay,
        firstPeriod: bill.firstPeriod,
        totalInstallments: bill.totalInstallments ?? 0,
        paidBefore: bill.paidBefore,
        payments: [],
      };

// A tiny in-memory API, so refetches after a mutation return the new truth.
beforeEach(() => {
  nextId = 10;
  bills = [
    monthlyBill("Internet rumah", 5, {
      id: INTERNET_ID,
      amount: 330_000,
      category: categoryOf(TAGIHAN),
    }),
    installmentBill("Cicilan laptop", {
      id: LAPTOP_ID,
      category: categoryOf(TAGIHAN),
    }),
  ];
  const deleted = new Map<string, BillStatus>();
  fetchApi.mockImplementation(async (path, init) => {
    const method = init?.method ?? "GET";
    const body: unknown = init?.body
      ? JSON.parse(String(init.body))
      : undefined;
    if (path === "/api/categories") return categories;
    if (path === LIST_PATH) return bills;
    if (method === "POST" && path === "/api/bills") {
      const input = billInputSchema.parse(body);
      nextId += 1;
      const pad = (n: number) => String(n).padStart(2, "0");
      const created = monthlyBill(input.name, input.dueDay, {
        ...input,
        id: `00000000-0000-4000-8000-${String(nextId).padStart(12, "0")}`,
        category: categoryOf(input.categoryId),
        firstPeriod: "2026-12",
        paidCount: input.paidBefore,
        next: {
          period: "2026-12",
          dueDate: `2026-12-${pad(input.dueDay)}`,
          installment:
            input.kind === "installment" ? input.paidBefore + 1 : null,
        },
        thisMonth: null,
      });
      bills = [...bills, created];
      return created;
    }
    if (method === "POST" && path === "/api/bills/restore") {
      const snapshot = billRestoreSchema.parse(body);
      const bill = deleted.get(snapshot.id);
      if (!bill) throw new Error("Nothing to restore");
      bills = [...bills, bill];
      return bill;
    }
    const id = path.split("/")[3];
    const bill = bills.find((b) => b.id === id);
    if (method === "PATCH" && bill) {
      const patch = billUpdateSchema.parse(body);
      const changed: BillStatus = {
        ...bill,
        ...patch,
        category: patch.categoryId
          ? categoryOf(patch.categoryId)
          : bill.category,
      };
      bills = bills.map((b) => (b.id === id ? changed : b));
      return changed;
    }
    if (method === "DELETE" && bill) {
      bills = bills.filter((b) => b.id !== id);
      deleted.set(bill.id, bill);
      return snapshotOf(bill);
    }
    throw new Error(`Unexpected ${method} ${path}`);
  });
});

afterEach(() => fetchApi.mockReset());

function page({ header = true }: { header?: boolean } = {}) {
  return (
    <BillEditorProvider>
      {header && <CreateBillButton />}
      <Bills today={TODAY} />
    </BillEditorProvider>
  );
}

function setup(options?: { header?: boolean }) {
  return renderWithProviders(page(options));
}

/** A request the test answers later, to see the busy state in between. */
function holdNext(method: "POST" | "PATCH" | "DELETE") {
  const answer = fetchApi.getMockImplementation();
  let held: { release: () => void; fail: (error: unknown) => void } | null =
    null;
  fetchApi.mockImplementation((path, init) => {
    if ((init?.method ?? "GET") !== method || !answer) {
      return answer ? answer(path, init) : Promise.reject(new Error("none"));
    }
    return new Promise((resolve, reject) => {
      held = { release: () => resolve(answer(path, init)), fail: reject };
    });
  });
  function request() {
    if (!held) throw new Error(`No ${method} was sent`);
    return held;
  }
  return {
    release: () => request().release(),
    fail: (error: unknown) => request().fail(error),
  };
}

/** A DELETE the server carries out at once but answers later. */
function answerDeleteLater() {
  const answer = fetchApi.getMockImplementation();
  if (!answer) throw new Error("No API mock");
  let release: (() => void) | null = null;
  fetchApi.mockImplementation((path, init) => {
    if (init?.method !== "DELETE") return answer(path, init);
    const done = answer(path, init);
    return new Promise((resolve) => {
      release = () => resolve(done);
    });
  });
  return () => {
    if (!release) throw new Error("No DELETE was sent");
    release();
  };
}

/** Loads the bills again, as a change elsewhere would. */
const reload = (queryClient: QueryClient) =>
  act(() => queryClient.invalidateQueries({ queryKey: billKeys.all }));

const writes = (method: string) =>
  fetchApi.mock.calls.filter(([, init]) => init?.method === method);
const sent = (method: string) =>
  writes(method).map(([path, init]) => [path, JSON.parse(String(init?.body))]);

const headerButton = () =>
  screen.getByRole("button", { name: "Tambah tagihan" });
const editButtons = (name: string) =>
  screen.queryAllByRole("button", { name: `Ubah tagihan ${name}` });

async function openCreate() {
  await screen.findAllByRole("button", { name: "Ubah tagihan Internet rumah" });
  await userEvent.click(headerButton());
  const dialog = await screen.findByRole("dialog", { name: "Tambah tagihan" });
  await within(dialog).findByRole("combobox", { name: "Kategori" });
  return dialog;
}

async function openEdit(name: string) {
  const [button] = await screen.findAllByRole("button", {
    name: `Ubah tagihan ${name}`,
  });
  if (!button) throw new Error(`No button for ${name}`);
  await userEvent.click(button);
  const dialog = await screen.findByRole("dialog", { name: "Ubah tagihan" });
  return { dialog, button };
}

/**
 * "Hapus tagihan ini?", opened from the bill's form; `place` picks which of
 * an installment's two names opens it (0: Belum dibayar, 1: Cicilan).
 */
async function openDelete(name: string, place = 0) {
  await screen.findAllByRole("button", { name: `Ubah tagihan ${name}` });
  const button = editButtons(name)[place];
  if (!button) throw new Error(`No name ${place} for ${name}`);
  await userEvent.click(button);
  const dialog = await screen.findByRole("dialog", { name: "Ubah tagihan" });
  await userEvent.click(
    within(dialog).getByRole("button", { name: "Hapus tagihan" }),
  );
  return screen.findByRole("dialog", { name: "Hapus tagihan ini?" });
}

/** The bill's name button at `place` in screen order (an installment has two). */
const editButton = (name: string, place: number) =>
  editButtons(name)[place] ?? null;
const firstEditButton = (name: string) => editButton(name, 0);

/** The focus moves a frame after the bill goes; a miss fails fast. */
const expectFocusOn = (element: () => HTMLElement | null) =>
  waitFor(() => expect(element()).toHaveFocus(), { timeout: 1000 });

const field = {
  name: (dialog: HTMLElement) =>
    within(dialog).getByRole("textbox", { name: "Nama" }),
  amount: (dialog: HTMLElement) =>
    within(dialog).getByRole("textbox", { name: "Nominal per bulan" }),
  category: (dialog: HTMLElement) =>
    within(dialog).getByRole("combobox", { name: "Kategori" }),
  dueDay: (dialog: HTMLElement) =>
    within(dialog).getByRole("combobox", { name: "Jatuh tempo" }),
  total: (dialog: HTMLElement) =>
    within(dialog).queryByRole("textbox", { name: "Jumlah angsuran" }),
  paidBefore: (dialog: HTMLElement) =>
    within(dialog).queryByRole("textbox", { name: "Sudah dibayar" }),
};

async function fillMonthly(dialog: HTMLElement) {
  await userEvent.type(field.name(dialog), "Asuransi");
  await userEvent.type(field.amount(dialog), "250000");
  await userEvent.selectOptions(field.category(dialog), "Kesehatan");
  await userEvent.selectOptions(field.dueDay(dialog), "Setiap tanggal 20");
}

const save = (dialog: HTMLElement) =>
  userEvent.click(
    within(dialog).getByRole("button", { name: "Simpan tagihan" }),
  );

describe("Tambah tagihan", () => {
  it("starts as a monthly bill, with expense categories and every day", async () => {
    setup();
    const dialog = await openCreate();

    expect(
      within(dialog).getByRole("radio", { name: "Tagihan bulanan" }),
    ).toBeChecked();
    expect(field.total(dialog)).not.toBeInTheDocument();
    expect(field.paidBefore(dialog)).not.toBeInTheDocument();
    expect(
      within(field.category(dialog))
        .getAllByRole("option")
        .map((option) => option.textContent),
    ).toStrictEqual(["Pilih kategori", "Tagihan", "Kesehatan"]);
    const days = within(field.dueDay(dialog)).getAllByRole("option");
    expect(days).toHaveLength(32);
    expect(days[1]).toHaveTextContent("Setiap tanggal 1");
    expect(days[31]).toHaveTextContent("Setiap tanggal 31");
    expect(dialog).toHaveTextContent(
      "Tidak ada pembayaran otomatis. Transaksi pengeluaran dibuat saat kamu menandai tagihan sudah dibayar.",
    );
    expect(
      within(dialog).queryByRole("button", { name: "Hapus tagihan" }),
    ).not.toBeInTheDocument();
  });

  it("shows the installment fields only for an installment", async () => {
    setup();
    const dialog = await openCreate();

    await userEvent.click(
      within(dialog).getByRole("radio", { name: "Cicilan" }),
    );
    expect(field.total(dialog)).toBeInTheDocument();
    expect(field.paidBefore(dialog)).toHaveAccessibleDescription(
      "Angsuran yang dibayar sebelum dicatat di sini.",
    );

    await userEvent.click(
      within(dialog).getByRole("radio", { name: "Tagihan bulanan" }),
    );
    expect(field.total(dialog)).not.toBeInTheDocument();
    expect(field.paidBefore(dialog)).not.toBeInTheDocument();
  });

  it("explains a due day past the 28th", async () => {
    setup();
    const dialog = await openCreate();
    const hint =
      "Di bulan yang lebih pendek, jatuh tempo di hari terakhir bulan itu.";

    await userEvent.selectOptions(field.dueDay(dialog), "Setiap tanggal 28");
    expect(field.dueDay(dialog)).not.toHaveAccessibleDescription(hint);
    await userEvent.selectOptions(field.dueDay(dialog), "Setiap tanggal 29");
    expect(field.dueDay(dialog)).toHaveAccessibleDescription(hint);
  });

  it("checks the fields before sending anything", async () => {
    setup();
    const dialog = await openCreate();
    await save(dialog);

    await waitFor(() =>
      expect(field.name(dialog)).toHaveAccessibleDescription(
        "Isi nama tagihan",
      ),
    );
    expect(field.amount(dialog)).toHaveAccessibleDescription("Isi nominal");
    expect(field.category(dialog)).toHaveAccessibleDescription(
      "Pilih kategori",
    );
    expect(field.dueDay(dialog)).toHaveAccessibleDescription(
      "Pilih tanggal jatuh tempo 1–31",
    );
    expect(field.name(dialog)).toHaveFocus();
    expect(writes("POST")).toHaveLength(0);
  });

  it("checks the installment fields too", async () => {
    setup();
    const dialog = await openCreate();
    await userEvent.click(
      within(dialog).getByRole("radio", { name: "Cicilan" }),
    );
    await fillMonthly(dialog);
    await save(dialog);

    const total = field.total(dialog);
    await waitFor(() =>
      expect(total).toHaveAccessibleDescription("Isi jumlah angsuran"),
    );
    expect(total).toHaveFocus();

    if (!total) throw new Error("No installment count");
    await userEvent.type(total, "12");
    const paidBefore = field.paidBefore(dialog);
    if (!paidBefore) throw new Error("No paid-before field");
    await userEvent.type(paidBefore, "12");
    await save(dialog);
    await waitFor(() =>
      expect(paidBefore).toHaveAccessibleDescription(
        "Angsuran yang dibayar sebelum dicatat di sini. Harus kurang dari jumlah angsuran (12)",
      ),
    );
    expect(writes("POST")).toHaveLength(0);
  });

  it("saves a monthly bill, closes, lists it and returns focus to the button", async () => {
    setup();
    const dialog = await openCreate();
    await fillMonthly(dialog);
    await save(dialog);

    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
    expect(sent("POST")).toStrictEqual([
      [
        "/api/bills",
        {
          kind: "monthly",
          name: "Asuransi",
          categoryId: KESEHATAN,
          amount: 250_000,
          dueDay: 20,
          totalInstallments: null,
          paidBefore: 0,
        },
      ],
    ]);
    expect(await screen.findByText("Tagihan disimpan")).toBeInTheDocument();
    expect(
      await screen.findByRole("button", { name: "Ubah tagihan Asuransi" }),
    ).toBeInTheDocument();
    expect(headerButton()).toHaveFocus();
  });

  it("saves an installment with its count and the ones paid before", async () => {
    setup();
    const dialog = await openCreate();
    await userEvent.click(
      within(dialog).getByRole("radio", { name: "Cicilan" }),
    );
    await fillMonthly(dialog);
    const total = field.total(dialog);
    const paidBefore = field.paidBefore(dialog);
    if (!total || !paidBefore) throw new Error("No installment fields");
    await userEvent.type(total, "12");
    await userEvent.type(paidBefore, "3");
    await save(dialog);

    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
    expect(sent("POST")[0]?.[1]).toMatchObject({
      kind: "installment",
      totalInstallments: 12,
      paidBefore: 3,
    });
  });

  it("is busy until the server answers", async () => {
    setup();
    const dialog = await openCreate();
    await fillMonthly(dialog);
    const request = holdNext("POST");
    await save(dialog);

    const button = within(dialog).getByRole("button", {
      name: "Simpan tagihan",
    });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute("aria-busy", "true");

    request.release();
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
  });

  it("stays open and says why when saving fails", async () => {
    setup();
    const dialog = await openCreate();
    await fillMonthly(dialog);
    const request = holdNext("POST");
    await save(dialog);
    request.fail(new TypeError("Failed to fetch"));

    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "Tagihan gagal disimpan. Periksa koneksi lalu coba lagi.",
    );
    expect(screen.getByRole("dialog", { name: "Tambah tagihan" })).toBe(dialog);
    expect(field.name(dialog)).toHaveValue("Asuransi");
    expect(screen.queryByText("Tagihan disimpan")).not.toBeInTheDocument();
  });

  it("shows a refusal on the field it concerns", async () => {
    setup();
    const dialog = await openCreate();
    await fillMonthly(dialog);
    const request = holdNext("POST");
    await save(dialog);
    request.fail(
      new ApiError({
        status: 400,
        code: "validation_error",
        message: "Data tidak valid",
        fieldErrors: { categoryId: ["Kategori tidak ditemukan"] },
      }),
    );

    await waitFor(() =>
      expect(field.category(dialog)).toHaveAccessibleDescription(
        "Kategori tidak ditemukan",
      ),
    );
    expect(field.category(dialog)).toHaveFocus();
  });

  it("offers to try again when the categories fail to load", async () => {
    const answer = fetchApi.getMockImplementation();
    fetchApi.mockImplementation((path, init) => {
      if (path === "/api/categories") {
        return Promise.reject(
          new ApiError({ status: 500, code: "unknown", message: "x" }),
        );
      }
      return answer ? answer(path, init) : Promise.reject(new Error("none"));
    });
    setup();
    await screen.findAllByRole("button", {
      name: "Ubah tagihan Internet rumah",
    });
    await userEvent.click(headerButton());
    const dialog = await screen.findByRole("dialog", {
      name: "Tambah tagihan",
    });

    expect(
      await within(dialog).findByText(
        "Formulir tagihan gagal dimuat. Periksa koneksi lalu coba lagi.",
      ),
    ).toBeInTheDocument();

    if (answer) fetchApi.mockImplementation(answer);
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Coba lagi" }),
    );
    expect(
      await within(dialog).findByRole("combobox", { name: "Kategori" }),
    ).toBeInTheDocument();
  });

  it("closes with Batal without saving", async () => {
    setup();
    const dialog = await openCreate();
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Batal" }),
    );

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(headerButton()).toHaveFocus();
    expect(writes("POST")).toHaveLength(0);
  });

  it("closes with Tutup without saving", async () => {
    setup();
    const dialog = await openCreate();
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Tutup" }),
    );

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(writes("POST")).toHaveLength(0);
  });

  it("opens from the empty page as well", async () => {
    bills = [];
    setup({ header: false });
    await userEvent.click(
      await screen.findByRole("button", { name: "Tambah tagihan" }),
    );
    expect(
      await screen.findByRole("dialog", { name: "Tambah tagihan" }),
    ).toBeInTheDocument();
  });
});

describe("Ubah tagihan", () => {
  it("opens from the bill's name with its values, the kind fixed", async () => {
    setup();
    const { dialog } = await openEdit("Internet rumah");

    expect(within(dialog).queryByRole("radio")).not.toBeInTheDocument();
    expect(dialog).toHaveTextContent("JenisTagihan bulanan");
    expect(field.name(dialog)).toHaveValue("Internet rumah");
    expect(field.amount(dialog)).toHaveValue("330.000");
    expect(
      await within(dialog).findByRole("combobox", { name: "Kategori" }),
    ).toHaveValue(TAGIHAN);
    expect(field.dueDay(dialog)).toHaveValue("5");
    expect(field.total(dialog)).not.toBeInTheDocument();
  });

  it("saves the changes without the kind and returns focus to the name", async () => {
    setup();
    const { dialog, button } = await openEdit("Internet rumah");
    await within(dialog).findByRole("combobox", { name: "Kategori" });
    await userEvent.clear(field.name(dialog));
    await userEvent.type(field.name(dialog), "Wifi rumah");
    await save(dialog);

    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
    expect(sent("PATCH")).toStrictEqual([
      [
        `/api/bills/${INTERNET_ID}`,
        {
          name: "Wifi rumah",
          categoryId: TAGIHAN,
          amount: 330_000,
          dueDay: 5,
        },
      ],
    ]);
    expect(await screen.findByText("Tagihan disimpan")).toBeInTheDocument();
    expect(
      await screen.findByRole("button", { name: "Ubah tagihan Wifi rumah" }),
    ).toBeInTheDocument();
    expect(button).toHaveFocus();
  });

  it("sends an installment's count and paid ones, and shows a refusal on its field", async () => {
    setup();
    const { dialog } = await openEdit("Cicilan laptop");
    await within(dialog).findByRole("combobox", { name: "Kategori" });
    expect(dialog).toHaveTextContent("JenisCicilan");
    const total = field.total(dialog);
    if (!total) throw new Error("No installment count");
    expect(total).toHaveValue("12");
    expect(field.paidBefore(dialog)).toHaveValue("2");

    await userEvent.clear(total);
    await userEvent.type(total, "6");
    const request = holdNext("PATCH");
    await save(dialog);
    request.fail(
      new ApiError({
        status: 409,
        code: "conflict",
        message: "Lebih sedikit dari angsuran yang sudah dibayar",
        fieldErrors: {
          totalInstallments: ["Lebih sedikit dari angsuran yang sudah dibayar"],
        },
      }),
    );

    await waitFor(() =>
      expect(total).toHaveAccessibleDescription(
        "Lebih sedikit dari angsuran yang sudah dibayar",
      ),
    );
    expect(total).toHaveFocus();
    expect(sent("PATCH")[0]?.[1]).toMatchObject({
      totalInstallments: 6,
      paidBefore: 2,
    });
  });

  it("says why when the bill is gone, deleted in another tab", async () => {
    setup();
    const { dialog } = await openEdit("Internet rumah");
    await within(dialog).findByRole("combobox", { name: "Kategori" });
    const request = holdNext("PATCH");
    await save(dialog);
    request.fail(
      new ApiError({
        status: 404,
        code: "not_found",
        message: "Data tidak ditemukan",
      }),
    );

    expect(
      await within(dialog).findByRole("alert", {}, { timeout: 1000 }),
    ).toHaveTextContent("Data tidak ditemukan");
    expect(screen.getByRole("dialog", { name: "Ubah tagihan" })).toBe(dialog);
  });

  // An emptied amount must not turn back into the saved one, nor be saved.
  it("asks for the amount when it was emptied", async () => {
    setup();
    const { dialog } = await openEdit("Internet rumah");
    await within(dialog).findByRole("combobox", { name: "Kategori" });
    await userEvent.clear(field.amount(dialog));
    expect(field.amount(dialog)).toHaveValue("");

    await save(dialog);

    await waitFor(
      () =>
        expect(field.amount(dialog)).toHaveAccessibleDescription("Isi nominal"),
      { timeout: 1000 },
    );
    expect(field.amount(dialog)).toHaveFocus();
    expect(writes("PATCH")).toHaveLength(0);
  });

  it("deletes after confirming, and Urungkan brings the same bill back", async () => {
    const original = bills.find((bill) => bill.id === INTERNET_ID);
    if (!original) throw new Error("No Internet rumah");
    setup();
    const { dialog } = await openEdit("Internet rumah");
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Hapus tagihan" }),
    );

    const confirm = await screen.findByRole("dialog", {
      name: "Hapus tagihan ini?",
    });
    expect(
      screen.queryByRole("dialog", { name: "Ubah tagihan" }),
    ).not.toBeInTheDocument();
    expect(confirm).toHaveTextContent("Internet rumah");
    expect(confirm).toHaveTextContent("Tagihan bulanan · setiap tanggal 5");
    expect(within(confirm).getByText("330.000 rupiah")).toBeInTheDocument();
    expect(confirm).toHaveTextContent(
      "Pembayaran yang sudah tercatat tetap ada di Transaksi.",
    );

    await userEvent.click(
      within(confirm).getByRole("button", { name: "Hapus" }),
    );

    expect(await screen.findByText("Tagihan dihapus")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    await waitFor(() => expect(editButtons("Internet rumah")).toHaveLength(0));

    await userEvent.click(screen.getByRole("button", { name: "Urungkan" }));

    expect(await screen.findByText("Tagihan dikembalikan")).toBeInTheDocument();
    expect(sent("POST")).toStrictEqual([
      ["/api/bills/restore", snapshotOf(original)],
    ]);
    expect(
      await screen.findByRole("button", {
        name: "Ubah tagihan Internet rumah",
      }),
    ).toBeInTheDocument();
  });

  it("names an installment's progress in the confirmation", async () => {
    setup();
    const { dialog } = await openEdit("Cicilan laptop");
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Hapus tagihan" }),
    );
    const confirm = await screen.findByRole("dialog", {
      name: "Hapus tagihan ini?",
    });
    expect(confirm).toHaveTextContent("Cicilan · 7 dari 12 dibayar");
  });

  it("keeps the confirmation busy until the server answers", async () => {
    setup();
    const { dialog } = await openEdit("Internet rumah");
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Hapus tagihan" }),
    );
    const confirm = await screen.findByRole("dialog", {
      name: "Hapus tagihan ini?",
    });
    const request = holdNext("DELETE");
    await userEvent.click(
      within(confirm).getByRole("button", { name: "Hapus" }),
    );

    const remove = within(confirm).getByRole("button", { name: "Hapus" });
    expect(remove).toBeDisabled();
    expect(remove).toHaveAttribute("aria-busy", "true");

    request.release();
    expect(await screen.findByText("Tagihan dihapus")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("closes the confirmation and offers a retry when deleting fails", async () => {
    setup();
    const { dialog } = await openEdit("Internet rumah");
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Hapus tagihan" }),
    );
    const confirm = await screen.findByRole("dialog", {
      name: "Hapus tagihan ini?",
    });
    const request = holdNext("DELETE");
    await userEvent.click(
      within(confirm).getByRole("button", { name: "Hapus" }),
    );
    request.fail(new TypeError("Failed to fetch"));

    expect(
      await screen.findByText(
        "Tagihan gagal dihapus. Periksa koneksi lalu coba lagi.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(editButtons("Internet rumah").length).toBeGreaterThan(0);
  });

  it("keeps the bill when the confirmation is cancelled", async () => {
    setup();
    const { dialog } = await openEdit("Internet rumah");
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Hapus tagihan" }),
    );
    const confirm = await screen.findByRole("dialog", {
      name: "Hapus tagihan ini?",
    });
    await userEvent.click(
      within(confirm).getByRole("button", { name: "Batal" }),
    );

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(writes("DELETE")).toHaveLength(0);
  });

  it("keeps the bill when the confirmation is closed with Tutup", async () => {
    setup();
    const confirm = await openDelete("Internet rumah");
    await userEvent.click(
      within(confirm).getByRole("button", { name: "Tutup" }),
    );

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(writes("DELETE")).toHaveLength(0);
  });
});

// The name that opened the form is gone after a delete; without a move the
// focus falls to the page and Tab starts over from the top (audit F4).
describe("focus after a delete", () => {
  // Cicilan laptop shows under Belum dibayar and under Cicilan.
  it("focuses the next name in the same list", async () => {
    setup();
    const confirm = await openDelete("Internet rumah");
    await userEvent.click(
      within(confirm).getByRole("button", { name: "Hapus" }),
    );

    await waitFor(() => expect(editButtons("Internet rumah")).toHaveLength(0));
    expect(editButtons("Cicilan laptop")).toHaveLength(2);
    await expectFocusOn(() => firstEditButton("Cicilan laptop"));
  });

  // Next on screen after Sewa kos (Sudah dibayar) is Cicilan laptop under
  // Cicilan, not its first place higher up.
  it("focuses the name after the one that opened it, in a later section", async () => {
    bills = [
      ...bills,
      paidThisMonth(
        monthlyBill("Sewa kos", 1, { category: categoryOf(TAGIHAN) }),
      ),
    ];
    setup();
    const confirm = await openDelete("Sewa kos");
    await userEvent.click(
      within(confirm).getByRole("button", { name: "Hapus" }),
    );

    await waitFor(() => expect(editButtons("Sewa kos")).toHaveLength(0));
    await expectFocusOn(() => editButton("Cicilan laptop", 1));
  });

  // Opened from the Cicilan card, the focus stays among the cards.
  it("focuses the next installment card after one deleted from there", async () => {
    bills = [
      ...bills,
      installmentBill("Cicilan HP", { category: categoryOf(TAGIHAN) }),
    ];
    setup();
    // Same due date, so by name: Cicilan HP, then Cicilan laptop.
    const confirm = await openDelete("Cicilan HP", 1);
    await userEvent.click(
      within(confirm).getByRole("button", { name: "Hapus" }),
    );

    await waitFor(() => expect(editButtons("Cicilan HP")).toHaveLength(0));
    await expectFocusOn(() => editButton("Cicilan laptop", 1));
  });

  // The server sends Listrik first; the page sorts the bills by due date.
  it("follows the order on screen, not the server's", async () => {
    bills = [
      monthlyBill("Listrik", 20, { category: categoryOf(TAGIHAN) }),
      ...bills,
    ];
    setup();
    const confirm = await openDelete("Cicilan laptop");
    await userEvent.click(
      within(confirm).getByRole("button", { name: "Hapus" }),
    );

    await waitFor(() => expect(editButtons("Cicilan laptop")).toHaveLength(0));
    // Belum dibayar: Internet rumah (5), Cicilan laptop (12), Listrik (20).
    await expectFocusOn(() => firstEditButton("Listrik"));
  });

  it("focuses the empty page's button after the only bill", async () => {
    bills = bills.filter((bill) => bill.id === INTERNET_ID);
    // Without the header's button, the only "Tambah tagihan" is the empty page's.
    setup({ header: false });
    const confirm = await openDelete("Internet rumah");
    await userEvent.click(
      within(confirm).getByRole("button", { name: "Hapus" }),
    );

    await screen.findByText(/Belum ada tagihan/);
    await expectFocusOn(() =>
      screen.getByRole("button", { name: "Tambah tagihan" }),
    );
  });

  // The page behind a modal dialog is inert in the browser and cannot take
  // the focus; jsdom does not know that, so a move now would show here.
  it("waits for the confirmation to close before moving the focus", async () => {
    const { queryClient } = setup();
    const confirm = await openDelete("Internet rumah");
    const answer = answerDeleteLater();
    await userEvent.click(
      within(confirm).getByRole("button", { name: "Hapus" }),
    );
    // A load in between shows the bill gone behind the open confirmation.
    await reload(queryClient);
    await waitFor(() => expect(editButtons("Internet rumah")).toHaveLength(0));
    await nextFrame();
    expect(
      screen.getByRole("dialog", { name: "Hapus tagihan ini?" }),
    ).toBeInTheDocument();
    expect(firstEditButton("Cicilan laptop")).not.toHaveFocus();

    answer();

    expect(await screen.findByText("Tagihan dihapus")).toBeInTheDocument();
    await expectFocusOn(() => firstEditButton("Cicilan laptop"));
  });

  it("forgets the delete when it fails", async () => {
    const { queryClient } = setup();
    const confirm = await openDelete("Internet rumah");
    const request = holdNext("DELETE");
    await userEvent.click(
      within(confirm).getByRole("button", { name: "Hapus" }),
    );
    request.fail(new TypeError("Failed to fetch"));
    expect(
      await screen.findByText(
        "Tagihan gagal dihapus. Periksa koneksi lalu coba lagi.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    // Gone all the same later (deleted elsewhere): the focus stays put.
    bills = bills.filter((bill) => bill.id !== INTERNET_ID);
    await reload(queryClient);
    await waitFor(() => expect(editButtons("Internet rumah")).toHaveLength(0));
    await nextFrame();
    expect(firstEditButton("Cicilan laptop")).not.toHaveFocus();
  });

  // Not optimistic: the names never went, so the confirmation gives the
  // focus back to the one that opened the form (audit 22 Nov, A4).
  it("gives the focus back to the name that opened the form when it fails", async () => {
    setup();
    const confirm = await openDelete("Cicilan laptop", 1);
    const request = holdNext("DELETE");
    await userEvent.click(
      within(confirm).getByRole("button", { name: "Hapus" }),
    );
    request.fail(new TypeError("Failed to fetch"));
    expect(
      await screen.findByText(
        "Tagihan gagal dihapus. Periksa koneksi lalu coba lagi.",
      ),
    ).toBeInTheDocument();

    await expectFocusOn(() => editButton("Cicilan laptop", 1));
  });
});

// With cacheComponents, Next hides a page it leaves (<Activity>) and keeps
// its state; a dialog left open must not be open again on coming back.
describe("Bills page hidden and shown again", () => {
  function hiddenPage(mode: "visible" | "hidden") {
    return <Activity mode={mode}>{page()}</Activity>;
  }

  it("closes the form", async () => {
    const { rerender } = renderWithProviders(hiddenPage("visible"));
    await openEdit("Internet rumah");

    rerender(hiddenPage("hidden"));
    rerender(hiddenPage("visible"));

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("closes the delete confirmation", async () => {
    const { rerender } = renderWithProviders(hiddenPage("visible"));
    const { dialog } = await openEdit("Internet rumah");
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Hapus tagihan" }),
    );
    await screen.findByRole("dialog", { name: "Hapus tagihan ini?" });

    rerender(hiddenPage("hidden"));
    rerender(hiddenPage("visible"));

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  // Left with Back while deleting: on coming back the focus is wherever the
  // user put it, not pulled into the list.
  it("forgets a delete that ends while the page is hidden", async () => {
    const { rerender, queryClient } = renderWithProviders(
      hiddenPage("visible"),
    );
    const confirm = await openDelete("Internet rumah");
    const request = holdNext("DELETE");
    await userEvent.click(
      within(confirm).getByRole("button", { name: "Hapus" }),
    );

    rerender(hiddenPage("hidden"));
    request.release();
    expect(await screen.findByText("Tagihan dihapus")).toBeInTheDocument();
    rerender(hiddenPage("visible"));
    await reload(queryClient);
    await waitFor(() => expect(editButtons("Internet rumah")).toHaveLength(0));
    await nextFrame();

    expect(firstEditButton("Cicilan laptop")).not.toHaveFocus();
  });
});

describe("bill dialogs and axe", () => {
  it("has no violations in the open forms and the confirmation", async () => {
    const { container } = setup();
    const create = await openCreate();
    await userEvent.click(
      within(create).getByRole("radio", { name: "Cicilan" }),
    );
    expect(await axe(container)).toHaveNoViolations();
    await userEvent.click(
      within(create).getByRole("button", { name: "Batal" }),
    );

    const { dialog } = await openEdit("Cicilan laptop");
    await within(dialog).findByRole("combobox", { name: "Kategori" });
    expect(await axe(container)).toHaveNoViolations();
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Hapus tagihan" }),
    );
    await screen.findByRole("dialog", { name: "Hapus tagihan ini?" });
    expect(await axe(container)).toHaveNoViolations();
  });
});
