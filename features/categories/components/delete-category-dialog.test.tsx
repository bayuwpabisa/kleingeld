import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { axe } from "jest-axe";
import { Activity } from "react";

import { useToast } from "@/components/ui/toast";
import { ApiError, apiFetch } from "@/lib/api/client";
import type { CategoryDto, CategoryUsage } from "@/schemas/category";
import { renderWithProviders } from "@/test/render-with-providers";

import { CategorySettings } from "./category-settings";

jest.mock("@/lib/api/client", () => ({
  ...jest.requireActual("@/lib/api/client"),
  apiFetch: jest.fn(),
}));

const fetchApi = jest.mocked(apiFetch);

const BELANJA = "1a2b3c4d-0000-4000-8000-000000000001";
const KOPI = "1a2b3c4d-0000-4000-8000-000000000002";
const MAKAN = "1a2b3c4d-0000-4000-8000-000000000003";
const GAJI = "1a2b3c4d-0000-4000-8000-000000000004";

const category = (
  id: string,
  name: string,
  type: CategoryDto["type"],
  icon: string,
): CategoryDto => ({ id, name, type, icon, isDefault: true });

let rows: CategoryDto[];
let uses: Record<string, { transactions: number; bills: number }>;
let budgets: Record<string, number>;

const conflict = (
  message: string,
  fieldErrors = {},
  formErrors: string[] = [],
) =>
  new ApiError({
    status: 409,
    code: "conflict",
    message,
    fieldErrors,
    formErrors,
  });

function usageOf(id: string): CategoryUsage {
  const row = rows.find((r) => r.id === id);
  if (!row)
    throw new ApiError({ status: 404, code: "not_found", message: "x" });
  return {
    transactions: uses[id]?.transactions ?? 0,
    bills: uses[id]?.bills ?? 0,
    budget: budgets[id] ?? null,
    lastOfType: rows.filter((r) => r.type === row.type).length <= 1,
  };
}

// A tiny in-memory API, so the refetch after a delete returns the new truth.
beforeEach(() => {
  rows = [
    category(BELANJA, "Belanja", "expense", "shopping-bag"),
    category(KOPI, "Kopi & jajan", "expense", "coffee"),
    category(MAKAN, "Makan", "expense", "utensils"),
    category(GAJI, "Gaji", "income", "wallet"),
  ];
  uses = { [MAKAN]: { transactions: 40, bills: 1 } };
  budgets = { [BELANJA]: 200_000, [MAKAN]: 1_500_000 };
  fetchApi.mockImplementation(async (path, init) => {
    const method = init?.method ?? "GET";
    if (method === "GET" && path === "/api/categories") return [...rows];
    const [, , , id, rest] = path.split(/[/?]/);
    if (method === "GET" && rest === "usage" && id) return usageOf(id);
    if (method === "DELETE" && id) {
      const usage = usageOf(id);
      const moveTo = new URLSearchParams(path.split("?")[1]).get("moveTo");
      if (usage.lastOfType) {
        const message =
          "Ini satu-satunya kategori pengeluaran. Tambah kategori pengeluaran lain dulu.";
        throw conflict(message, {}, [message]);
      }
      const used = usage.transactions + usage.bills > 0;
      if (used && !moveTo) {
        const message = "Kategori ini masih dipakai. Pilih kategori pengganti.";
        throw conflict(message, { moveTo: [message] });
      }
      const to = rows.find((r) => r.id === moveTo) ?? null;
      rows = rows.filter((r) => r.id !== id);
      return {
        moved: used
          ? { transactions: usage.transactions, bills: usage.bills }
          : { transactions: 0, bills: 0 },
        to,
      };
    }
    throw new Error(`Unexpected ${method} ${path}`);
  });
});

afterEach(() => fetchApi.mockReset());

/** Shows a toast with Urungkan, as deleting a transaction does. */
function UndoToast() {
  const toast = useToast();
  return (
    <button
      type="button"
      onClick={() =>
        toast.show({
          message: "Transaksi dihapus",
          action: { label: "Urungkan", onClick: () => {} },
        })
      }
    >
      Hapus transaksi
    </button>
  );
}

function setup() {
  return renderWithProviders(
    <>
      <UndoToast />
      <CategorySettings />
    </>,
  );
}

function holdNextDelete() {
  const answer = fetchApi.getMockImplementation();
  if (!answer) throw new Error("No API mock");
  let release: (() => void) | null = null;
  fetchApi.mockImplementation((path, init) => {
    if (init?.method !== "DELETE") return answer(path, init);
    return new Promise((resolve, reject) => {
      release = () => answer(path, init).then(resolve, reject);
    });
  });
  return () => {
    if (!release) throw new Error("No DELETE was sent");
    release();
  };
}

const deletes = () =>
  fetchApi.mock.calls
    .filter(([, init]) => init?.method === "DELETE")
    .map(([path]) => path);

const TITLE = "Hapus kategori ini?";
const openDialog = () => screen.queryByRole("dialog", { name: TITLE });

async function openDelete(name: string) {
  await userEvent.click(
    await screen.findByRole("button", { name: `Hapus kategori ${name}` }),
  );
  return screen.findByRole("dialog", { name: TITLE });
}

const replacement = (dialog: HTMLElement) =>
  within(dialog).getByRole("combobox", { name: "Pindahkan ke" });

/** The focus moves a frame after the dialog closes; a miss fails fast. */
const expectFocusOn = (name: string) =>
  waitFor(() => expect(screen.getByRole("button", { name })).toHaveFocus(), {
    timeout: 1000,
  });

describe("an unused category", () => {
  it("is deleted after confirming, and the next row takes the focus", async () => {
    setup();
    const dialog = await openDelete("Kopi & jajan");

    expect(
      await within(dialog).findByText(
        "Kategori ini belum dipakai transaksi atau tagihan.",
      ),
    ).toBeInTheDocument();
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Hapus" }),
    );

    await waitFor(() => expect(openDialog()).toBeNull());
    expect(deletes()).toStrictEqual([`/api/categories/${KOPI}`]);
    expect(screen.queryByText("Kopi & jajan")).not.toBeInTheDocument();
    expect(screen.getByText("Kategori dihapus")).toBeInTheDocument();
    await expectFocusOn("Ubah kategori Makan");
  });

  it("says its budget goes with it", async () => {
    setup();
    const dialog = await openDelete("Belanja");

    expect(
      await within(dialog).findByText(
        "Budget Rp200.000 untuk kategori ini ikut dihapus.",
      ),
    ).toBeInTheDocument();
  });

  it("is kept when the dialog is cancelled", async () => {
    setup();
    const dialog = await openDelete("Kopi & jajan");
    await within(dialog).findByRole("button", { name: "Hapus" });

    await userEvent.click(
      within(dialog).getByRole("button", { name: "Batal" }),
    );

    expect(openDialog()).toBeNull();
    expect(deletes()).toStrictEqual([]);
    expect(
      screen.getByRole("button", { name: "Hapus kategori Kopi & jajan" }),
    ).toHaveFocus();
  });

  it("is kept when the dialog is closed with Tutup", async () => {
    setup();
    const dialog = await openDelete("Kopi & jajan");
    await within(dialog).findByRole("button", { name: "Hapus" });

    await userEvent.click(
      within(dialog).getByRole("button", { name: "Tutup" }),
    );

    expect(openDialog()).toBeNull();
    expect(deletes()).toStrictEqual([]);
  });

  it("says whether it came with the account or is the user's own", async () => {
    rows = rows.map((row) =>
      row.id === KOPI ? { ...row, isDefault: false } : row,
    );
    setup();

    const own = await openDelete("Kopi & jajan");
    expect(
      within(own).getByText("Pengeluaran · Buatan sendiri"),
    ).toBeInTheDocument();
    await userEvent.click(within(own).getByRole("button", { name: "Batal" }));

    expect(
      within(await openDelete("Belanja")).getByText("Pengeluaran · Bawaan"),
    ).toBeInTheDocument();
  });
});

describe("a used category", () => {
  it("asks where its transactions and bills go", async () => {
    setup();
    const dialog = await openDelete("Makan");

    expect(
      await within(dialog).findByText("Dipakai 40 transaksi dan 1 tagihan."),
    ).toBeInTheDocument();
    expect(
      within(replacement(dialog))
        .getAllByRole("option")
        .map((option) => option.textContent),
    ).toStrictEqual(["Pilih kategori", "Belanja", "Kopi & jajan"]);
    expect(
      within(dialog).getByText(
        "Transaksi dan tagihannya dipindah ke kategori itu. Tindakan ini tidak bisa diurungkan.",
      ),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText(
        "Budget Rp1.500.000 untuk kategori ini ikut dihapus.",
      ),
    ).toBeInTheDocument();
  });

  it("needs a replacement before sending anything", async () => {
    setup();
    const dialog = await openDelete("Makan");
    await within(dialog).findByText("Dipakai 40 transaksi dan 1 tagihan.");

    await userEvent.click(
      within(dialog).getByRole("button", { name: "Pindahkan dan hapus" }),
    );

    expect(
      within(dialog).getByText("Pilih kategori pengganti"),
    ).toBeInTheDocument();
    expect(replacement(dialog)).toHaveFocus();
    expect(replacement(dialog)).toHaveAttribute("aria-invalid", "true");
    expect(deletes()).toStrictEqual([]);
  });

  it("moves them, says so, and the row before takes the focus", async () => {
    setup();
    const dialog = await openDelete("Makan");
    await within(dialog).findByText("Dipakai 40 transaksi dan 1 tagihan.");

    await userEvent.selectOptions(replacement(dialog), "Belanja");
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Pindahkan dan hapus" }),
    );

    await waitFor(() => expect(openDialog()).toBeNull());
    expect(deletes()).toStrictEqual([
      `/api/categories/${MAKAN}?moveTo=${BELANJA}`,
    ]);
    expect(
      screen.getByText(
        "Kategori dihapus. 40 transaksi dan 1 tagihan dipindah ke Belanja.",
      ),
    ).toBeInTheDocument();
    await expectFocusOn("Ubah kategori Kopi & jajan");
  });

  it("has no axe violations", async () => {
    const { baseElement } = setup();
    const dialog = await openDelete("Makan");
    await within(dialog).findByText("Dipakai 40 transaksi dan 1 tagihan.");
    expect(await axe(baseElement)).toHaveNoViolations();
  });
});

describe("the last category of its type", () => {
  it("cannot be deleted, and the dialog says why", async () => {
    setup();
    await userEvent.click(
      await screen.findByRole("radio", { name: "Pemasukan" }),
    );
    const dialog = await openDelete("Gaji");

    expect(
      await within(dialog).findByText(
        "Ini satu-satunya kategori pemasukan. Tambah kategori pemasukan lain dulu sebelum menghapusnya.",
      ),
    ).toBeInTheDocument();
    expect(
      within(dialog)
        .getAllByRole("button")
        .map(
          (button) => button.textContent || button.getAttribute("aria-label"),
        ),
    ).toStrictEqual(["Tutup", "Oke"]);

    await userEvent.click(within(dialog).getByRole("button", { name: "Oke" }));
    expect(openDialog()).toBeNull();
    expect(deletes()).toStrictEqual([]);
  });
});

describe("when the server says no", () => {
  it("shows a use that appeared since the dialog opened, and asks for a replacement", async () => {
    setup();
    const dialog = await openDelete("Kopi & jajan");
    await within(dialog).findByRole("button", { name: "Hapus" });
    uses[KOPI] = { transactions: 2, bills: 0 };

    await userEvent.click(
      within(dialog).getByRole("button", { name: "Hapus" }),
    );

    expect(
      await within(dialog).findByText("Dipakai 2 transaksi."),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText(
        "Kategori ini masih dipakai. Pilih kategori pengganti.",
      ),
    ).toBeInTheDocument();
    expect(openDialog()).toBe(dialog);
  });

  it("shows that the category became the last of its type", async () => {
    setup();
    const dialog = await openDelete("Kopi & jajan");
    await within(dialog).findByRole("button", { name: "Hapus" });
    // Deleted in another tab meanwhile.
    rows = rows.filter((r) => r.id !== BELANJA && r.id !== MAKAN);

    await userEvent.click(
      within(dialog).getByRole("button", { name: "Hapus" }),
    );

    expect(
      await within(dialog).findByText(
        "Ini satu-satunya kategori pengeluaran. Tambah kategori pengeluaran lain dulu sebelum menghapusnya.",
      ),
    ).toBeInTheDocument();
    expect(within(dialog).queryByRole("button", { name: "Hapus" })).toBeNull();
  });

  // Its usage would answer 404 as well, so it is not asked for again.
  it("says why when the category is gone, deleted in another tab", async () => {
    setup();
    const dialog = await openDelete("Kopi & jajan");
    await within(dialog).findByText(
      "Kategori ini belum dipakai transaksi atau tagihan.",
    );
    fetchApi.mockRejectedValueOnce(
      new ApiError({
        status: 404,
        code: "not_found",
        message: "Data tidak ditemukan",
      }),
    );

    await userEvent.click(
      within(dialog).getByRole("button", { name: "Hapus" }),
    );

    expect(
      await within(dialog).findByRole("alert", undefined, { timeout: 1000 }),
    ).toHaveTextContent("Data tidak ditemukan");
    expect(deletes()).toStrictEqual([`/api/categories/${KOPI}`]);
    expect(
      fetchApi.mock.calls.filter(([path]) => path.endsWith("/usage")),
    ).toHaveLength(1);
    expect(openDialog()).toBe(dialog);
  });

  it("stays open and offers to try again when deleting fails", async () => {
    setup();
    const dialog = await openDelete("Kopi & jajan");
    await within(dialog).findByRole("button", { name: "Hapus" });
    fetchApi.mockRejectedValueOnce(
      new ApiError({ status: 500, code: "unknown", message: "x" }),
    );

    await userEvent.click(
      within(dialog).getByRole("button", { name: "Hapus" }),
    );

    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "Kategori gagal dihapus. Periksa koneksi lalu coba lagi.",
    );
    expect(
      screen.getByText("Kopi & jajan", { selector: "li *" }),
    ).toBeInTheDocument();
  });

  it("is busy until the server answers", async () => {
    setup();
    const dialog = await openDelete("Kopi & jajan");
    await within(dialog).findByRole("button", { name: "Hapus" });
    const release = holdNextDelete();

    await userEvent.click(
      within(dialog).getByRole("button", { name: "Hapus" }),
    );

    expect(
      within(dialog).getByRole("button", { name: "Hapus" }),
    ).toBeDisabled();
    act(() => release());
    await waitFor(() => expect(openDialog()).toBeNull());
  });
});

describe("loading what the category is used for", () => {
  it("offers to try again when it fails", async () => {
    setup();
    // The list loads first; the next request is the usage.
    await screen.findByText("Makan");
    fetchApi.mockRejectedValueOnce(
      new ApiError({ status: 500, code: "unknown", message: "x" }),
    );
    const dialog = await openDelete("Makan");

    expect(
      await within(dialog).findByText(
        "Pemakaian kategori gagal dimuat. Periksa koneksi lalu coba lagi.",
      ),
    ).toBeInTheDocument();
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Coba lagi" }),
    );
    expect(
      await within(dialog).findByText("Dipakai 40 transaksi dan 1 tagihan."),
    ).toBeInTheDocument();
  });
});

it("drops a pending Urungkan of another delete", async () => {
  setup();
  await userEvent.click(
    screen.getByRole("button", { name: "Hapus transaksi" }),
  );
  expect(screen.getByRole("button", { name: "Urungkan" })).toBeInTheDocument();

  const dialog = await openDelete("Kopi & jajan");
  await userEvent.click(
    await within(dialog).findByRole("button", { name: "Hapus" }),
  );

  expect(await screen.findByText("Kategori dihapus")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Urungkan" })).toBeNull();
});

// With cacheComponents, Next hides a page it leaves (<Activity>) and keeps
// its state; a dialog left open must not be open again on coming back.
it("closes the dialog when Pengaturan is hidden and shown again", async () => {
  const page = (mode: "visible" | "hidden") => (
    <Activity mode={mode}>
      <CategorySettings />
    </Activity>
  );
  const { rerender } = renderWithProviders(page("visible"));
  await openDelete("Makan");

  rerender(page("hidden"));
  rerender(page("visible"));

  expect(openDialog()).toBeNull();
});
