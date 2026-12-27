import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { axe } from "jest-axe";
import { Activity } from "react";

import { ApiError, apiFetch } from "@/lib/api/client";
import {
  categoryInputSchema,
  categoryUpdateSchema,
  type CategoryDto,
} from "@/schemas/category";
import { renderWithProviders } from "@/test/render-with-providers";

import { CategorySettings } from "./category-settings";

jest.mock("@/lib/api/client", () => ({
  ...jest.requireActual("@/lib/api/client"),
  apiFetch: jest.fn(),
}));

const fetchApi = jest.mocked(apiFetch);

const MAKAN = "3f1c2b4e-8a7d-4c5e-9f60-1a2b3c4d5e6f";
const FILM = "5b3e4d60-ac9f-4e70-b182-3c4d5e6f7081";
const GAJI = "9f7b8ca2-e03d-4cb4-85c6-708192a3b4c5";

let rows: CategoryDto[];
let nextId: number;

const byTypeThenName = (a: CategoryDto, b: CategoryDto) =>
  a.type.localeCompare(b.type) * -1 || a.name.localeCompare(b.name);

const duplicate = (type: "pengeluaran" | "pemasukan") => {
  const message = `Nama ini sudah dipakai kategori ${type} lain`;
  return new ApiError({
    status: 409,
    code: "conflict",
    message,
    fieldErrors: { name: [message] },
  });
};

// A tiny in-memory API, so the refetch after a save returns the new truth.
beforeEach(() => {
  nextId = 10;
  rows = [
    {
      id: MAKAN,
      name: "Makan",
      type: "expense",
      icon: "utensils",
      isDefault: true,
    },
    // Saved before the curated list: its icon is not offered any more.
    { id: FILM, name: "Film", type: "expense", icon: "film", isDefault: false },
    { id: GAJI, name: "Gaji", type: "income", icon: "wallet", isDefault: true },
  ];
  fetchApi.mockImplementation(async (path, init) => {
    const method = init?.method ?? "GET";
    const body: unknown = init?.body
      ? JSON.parse(String(init.body))
      : undefined;
    if (method === "GET" && path === "/api/categories") {
      return [...rows].sort(byTypeThenName);
    }
    if (method === "POST" && path === "/api/categories") {
      const input = categoryInputSchema.parse(body);
      const taken = rows.some(
        (r) =>
          r.type === input.type &&
          r.name.toLowerCase() === input.name.toLowerCase(),
      );
      if (taken) {
        throw duplicate(input.type === "expense" ? "pengeluaran" : "pemasukan");
      }
      nextId += 1;
      const row: CategoryDto = {
        id: `00000000-0000-4000-8000-${String(nextId).padStart(12, "0")}`,
        ...input,
        isDefault: false,
      };
      rows = [...rows, row];
      return row;
    }
    const id = path.split("/")[3];
    const row = rows.find((r) => r.id === id);
    if (method === "PATCH" && row) {
      const patch = categoryUpdateSchema.parse(body);
      const updated = { ...row, ...patch };
      rows = rows.map((r) => (r.id === id ? updated : r));
      return updated;
    }
    throw new Error(`Unexpected ${method} ${path}`);
  });
});

afterEach(() => fetchApi.mockReset());

function setup() {
  return renderWithProviders(<CategorySettings />);
}

/** A request the test answers later, to see the busy state in between. */
function holdNext(method: "POST" | "PATCH") {
  const answer = fetchApi.getMockImplementation();
  if (!answer) throw new Error("No API mock");
  let release: (() => void) | null = null;
  fetchApi.mockImplementation((path, init) => {
    if ((init?.method ?? "GET") !== method) return answer(path, init);
    return new Promise((resolve, reject) => {
      release = () => answer(path, init).then(resolve, reject);
    });
  });
  return () => {
    if (!release) throw new Error(`No ${method} was sent`);
    release();
  };
}

const writes = (method: string) =>
  fetchApi.mock.calls.filter(([, init]) => init?.method === method);

const addButton = () => screen.getByRole("button", { name: "Tambah kategori" });
const nameField = (dialog: HTMLElement) =>
  within(dialog).getByRole("textbox", { name: "Nama" });
const saveButton = (dialog: HTMLElement) =>
  within(dialog).getByRole("button", { name: "Simpan kategori" });
const list = (name: string) => screen.getByRole("list", { name });

async function openCreate() {
  await screen.findByRole("button", { name: "Tambah kategori" });
  await userEvent.click(addButton());
  return screen.findByRole("dialog", { name: "Tambah kategori" });
}

async function openEdit(name: string) {
  await userEvent.click(
    await screen.findByRole("button", { name: `Ubah kategori ${name}` }),
  );
  return screen.findByRole("dialog", { name: "Ubah kategori" });
}

describe("Tambah kategori", () => {
  it("starts with the open tab's type and the first icon", async () => {
    setup();
    await screen.findByText("Makan");
    await userEvent.click(screen.getByRole("radio", { name: "Pemasukan" }));

    const dialog = await openCreate();

    expect(nameField(dialog)).toHaveValue("");
    expect(
      within(dialog).getByRole("radio", { name: "Pemasukan" }),
    ).toBeChecked();
    expect(within(dialog).getByRole("radio", { name: "Makan" })).toBeChecked();
    expect(within(dialog).getByText("Dipilih: Makan")).toBeInTheDocument();
  });

  it("saves, closes, lists the new category and returns focus to the button", async () => {
    setup();
    const dialog = await openCreate();

    await userEvent.type(nameField(dialog), "  Rumah  ");
    await userEvent.click(within(dialog).getByRole("radio", { name: "Rumah" }));
    await userEvent.click(saveButton(dialog));

    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "Tambah kategori" }),
      ).not.toBeInTheDocument(),
    );
    expect(writes("POST")[0]?.[1]?.body).toBe(
      JSON.stringify({ name: "Rumah", type: "expense", icon: "house" }),
    );
    expect(
      await within(list("Kategori pengeluaran")).findByText("Rumah"),
    ).toBeInTheDocument();
    expect(screen.getByText("Kategori ditambahkan")).toBeInTheDocument();
    expect(addButton()).toHaveFocus();
  });

  it("switches to the tab of a category of the other type", async () => {
    setup();
    const dialog = await openCreate();

    await userEvent.type(nameField(dialog), "Bonus");
    await userEvent.click(
      within(dialog).getByRole("radio", { name: "Pemasukan" }),
    );
    await userEvent.click(saveButton(dialog));

    expect(
      await within(list("Kategori pemasukan")).findByText("Bonus"),
    ).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Pemasukan" })).toBeChecked();
  });

  it("checks the name before sending anything", async () => {
    setup();
    const dialog = await openCreate();

    await userEvent.type(nameField(dialog), "   ");
    await userEvent.click(saveButton(dialog));

    expect(
      await within(dialog).findByText("Isi nama kategori"),
    ).toBeInTheDocument();
    expect(nameField(dialog)).toHaveFocus();
    expect(nameField(dialog)).toHaveAttribute("aria-invalid", "true");
    expect(writes("POST")).toHaveLength(0);
  });

  it("is busy until the server answers", async () => {
    setup();
    const dialog = await openCreate();
    const release = holdNext("POST");

    await userEvent.type(nameField(dialog), "Rumah");
    await userEvent.click(saveButton(dialog));

    expect(saveButton(dialog)).toBeDisabled();
    act(() => release());
    await waitFor(() => expect(dialog).not.toHaveAttribute("open"));
  });

  it("shows a taken name under Nama and stays open", async () => {
    setup();
    const dialog = await openCreate();

    await userEvent.type(nameField(dialog), "MAKAN");
    await userEvent.click(saveButton(dialog));

    expect(
      await within(dialog).findByText(
        "Nama ini sudah dipakai kategori pengeluaran lain",
      ),
    ).toBeInTheDocument();
    expect(nameField(dialog)).toHaveFocus();
    expect(screen.getByRole("dialog", { name: "Tambah kategori" })).toBe(
      dialog,
    );
  });

  it("says why when saving fails for another reason", async () => {
    setup();
    const dialog = await openCreate();
    fetchApi.mockRejectedValueOnce(
      new ApiError({ status: 500, code: "unknown", message: "x" }),
    );

    await userEvent.type(nameField(dialog), "Rumah");
    await userEvent.click(saveButton(dialog));

    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "Kategori gagal disimpan. Periksa koneksi lalu coba lagi.",
    );
  });

  it("closes with Batal without saving", async () => {
    setup();
    const dialog = await openCreate();

    await userEvent.type(nameField(dialog), "Rumah");
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Batal" }),
    );

    expect(dialog).not.toHaveAttribute("open");
    expect(writes("POST")).toHaveLength(0);
    expect(addButton()).toHaveFocus();
  });

  it("closes with Tutup without saving", async () => {
    setup();
    const dialog = await openCreate();

    await userEvent.type(nameField(dialog), "Rumah");
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Tutup" }),
    );

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(writes("POST")).toHaveLength(0);
    expect(addButton()).toHaveFocus();
  });

  it("has no axe violations", async () => {
    const { baseElement } = setup();
    await openCreate();
    expect(await axe(baseElement)).toHaveNoViolations();
  });
});

describe("Ubah kategori", () => {
  it("shows the category with its type fixed", async () => {
    setup();
    const dialog = await openEdit("Makan");

    expect(nameField(dialog)).toHaveValue("Makan");
    expect(
      within(dialog).queryByRole("radio", { name: "Pemasukan" }),
    ).not.toBeInTheDocument();
    expect(within(dialog).getByText("Pengeluaran")).toBeInTheDocument();
    expect(
      within(dialog).getByText("Tipe tidak bisa diubah."),
    ).toBeInTheDocument();
    expect(within(dialog).getByRole("radio", { name: "Makan" })).toBeChecked();
  });

  it("sends only what changed and shows the new name", async () => {
    setup();
    const dialog = await openEdit("Makan");

    await userEvent.clear(nameField(dialog));
    await userEvent.type(nameField(dialog), "Makan di luar");
    await userEvent.click(saveButton(dialog));

    await waitFor(() => expect(dialog).not.toHaveAttribute("open"));
    expect(writes("PATCH")).toStrictEqual([
      [
        `/api/categories/${MAKAN}`,
        { method: "PATCH", body: JSON.stringify({ name: "Makan di luar" }) },
      ],
    ]);
    expect(await screen.findByText("Makan di luar")).toBeInTheDocument();
    expect(screen.getByText("Kategori disimpan")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Ubah kategori Makan di luar" }),
    ).toHaveFocus();
  });

  it("changes only the icon", async () => {
    setup();
    const dialog = await openEdit("Makan");

    await userEvent.click(within(dialog).getByRole("radio", { name: "Kopi" }));
    await userEvent.click(saveButton(dialog));

    await waitFor(() => expect(dialog).not.toHaveAttribute("open"));
    expect(writes("PATCH")[0]?.[1]?.body).toBe(
      JSON.stringify({ icon: "coffee" }),
    );
  });

  it("closes without a request when nothing changed", async () => {
    setup();
    const dialog = await openEdit("Makan");

    await userEvent.click(saveButton(dialog));

    await waitFor(() => expect(dialog).not.toHaveAttribute("open"));
    expect(writes("PATCH")).toHaveLength(0);
  });

  it("keeps an old icon while only the name changes", async () => {
    setup();
    const dialog = await openEdit("Film");

    expect(
      within(dialog)
        .getAllByRole("radio")
        .filter((radio) => radio.matches(":checked")),
    ).toStrictEqual([]);

    await userEvent.clear(nameField(dialog));
    await userEvent.type(nameField(dialog), "Bioskop");
    await userEvent.click(saveButton(dialog));

    await waitFor(() => expect(dialog).not.toHaveAttribute("open"));
    expect(writes("PATCH")[0]?.[1]?.body).toBe(
      JSON.stringify({ name: "Bioskop" }),
    );
  });

  it("shows a taken name under Nama", async () => {
    setup();
    const dialog = await openEdit("Makan");
    fetchApi.mockRejectedValueOnce(duplicate("pengeluaran"));

    await userEvent.clear(nameField(dialog));
    await userEvent.type(nameField(dialog), "Film");
    await userEvent.click(saveButton(dialog));

    expect(
      await within(dialog).findByText(
        "Nama ini sudah dipakai kategori pengeluaran lain",
      ),
    ).toBeInTheDocument();
  });

  it("says why when the category is gone, deleted in another tab", async () => {
    setup();
    const dialog = await openEdit("Makan");
    fetchApi.mockRejectedValueOnce(
      new ApiError({
        status: 404,
        code: "not_found",
        message: "Data tidak ditemukan",
      }),
    );

    await userEvent.type(nameField(dialog), " siang");
    await userEvent.click(saveButton(dialog));

    expect(
      await within(dialog).findByRole("alert", undefined, { timeout: 1000 }),
    ).toHaveTextContent("Data tidak ditemukan");
    expect(writes("PATCH")).toHaveLength(1);
    expect(screen.getByRole("dialog", { name: "Ubah kategori" })).toBe(dialog);
  });

  it("has no axe violations", async () => {
    const { baseElement } = setup();
    await openEdit("Makan");
    expect(await axe(baseElement)).toHaveNoViolations();
  });
});

// With cacheComponents, Next hides a page it leaves (<Activity>) and keeps
// its state; a dialog left open must not be open again on coming back.
describe("Pengaturan hidden and shown again", () => {
  function hiddenPage(mode: "visible" | "hidden") {
    return (
      <Activity mode={mode}>
        <CategorySettings />
      </Activity>
    );
  }

  it("closes the form", async () => {
    const { rerender } = renderWithProviders(hiddenPage("visible"));
    await openEdit("Makan");

    rerender(hiddenPage("hidden"));
    rerender(hiddenPage("visible"));

    expect(
      screen.queryByRole("dialog", { name: "Ubah kategori" }),
    ).not.toBeInTheDocument();
  });
});
