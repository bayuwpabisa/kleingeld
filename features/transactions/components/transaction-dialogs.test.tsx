import type { QueryClient } from "@tanstack/react-query";
import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { axe } from "jest-axe";

import { AddTransactionButton } from "@/components/app-shell/add-transaction-button";
import { ApiError, apiFetch } from "@/lib/api/client";
import {
  editorOpened,
  type EditorTarget,
} from "@/lib/store/transaction-editor-slice";
import type { CategoryDto } from "@/schemas/category";
import type { TransactionDto, TransactionInput } from "@/schemas/transaction";
import { nextFrame } from "@/test/next-frame";
import { renderWithProviders } from "@/test/render-with-providers";
import { setUrl } from "@/test/url-navigation";

import { TransactionDialogs } from "./transaction-dialogs";
import { TransactionList } from "./transaction-list";

jest.mock("@/lib/api/client", () => ({
  ...jest.requireActual("@/lib/api/client"),
  apiFetch: jest.fn(),
}));
jest.mock("next/navigation", () => jest.requireActual("@/test/url-navigation"));

const fetchApi = jest.mocked(apiFetch);

const MAKAN = "3f1c2b4e-8a7d-4c5e-9f60-1a2b3c4d5e6f";
const categories: CategoryDto[] = [
  {
    id: MAKAN,
    name: "Makan",
    type: "expense",
    icon: "utensils",
    isDefault: true,
  },
  {
    id: "5b3e4d60-ac9f-4e70-b182-3c4d5e6f7081",
    name: "Gaji",
    type: "income",
    icon: "wallet",
    isDefault: true,
  },
];

let server: TransactionDto[];
let nextId: number;
/** While set, every summary request waits for it (holdSummary). */
let summaryHeld: Promise<void> | null;

function toDto(id: string, input: TransactionInput): TransactionDto {
  const category = categories.find((c) => c.id === input.categoryId);
  return {
    id,
    type: input.type,
    amount: input.amount,
    date: input.date,
    note: input.note ?? null,
    category: {
      id: input.categoryId,
      name: category?.name ?? "",
      icon: category?.icon ?? "tag",
    },
    bill: null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}

// A tiny in-memory API, so refetches after a mutation return the new truth.
beforeEach(() => {
  setUrl("/transactions");
  nextId = 1;
  summaryHeld = null;
  server = [
    toDto("00000000-0000-4000-8000-000000000001", {
      type: "expense",
      categoryId: MAKAN,
      amount: 35_000,
      date: "2026-11-01",
      note: "Makan siang",
    }),
  ];
  fetchApi.mockImplementation(async (path, init) => {
    const method = init?.method ?? "GET";
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    const id = path.split("/")[3]?.split("?")[0];
    if (path === "/api/categories") return categories;
    if (path.startsWith("/api/transactions/summary")) {
      await summaryHeld;
      const sum = (type: string) => {
        const rows = server.filter((t) => t.type === type);
        return {
          total: rows.reduce((total, t) => total + t.amount, 0),
          count: rows.length,
        };
      };
      const income = sum("income");
      const expense = sum("expense");
      return { income, expense, balance: income.total - expense.total };
    }
    // The list: "/api/transactions", with or without a query string.
    if (method === "GET" && /^\/api\/transactions(\?|$)/.test(path)) {
      return { data: server, page: 1, pageSize: 20, total: server.length };
    }
    // Paying a month of the bill again (Urungkan after deleting a payment).
    if (method === "POST" && path === `/api/bills/${INTERNET_BILL}/payments`) {
      nextId += 1;
      const created: TransactionDto = {
        ...billPayment(),
        id: `00000000-0000-4000-8000-00000000000${nextId}`,
        date: body.date,
        amount: body.amount,
      };
      server = [created, ...server];
      return created;
    }
    if (method === "POST") {
      nextId += 1;
      const created = toDto(
        `00000000-0000-4000-8000-00000000000${nextId}`,
        body,
      );
      server = [created, ...server];
      return created;
    }
    if (method === "PATCH" && id) {
      const updated = toDto(id, body);
      server = server.map((t) => (t.id === id ? updated : t));
      return updated;
    }
    if (method === "DELETE" && id) {
      server = server.filter((t) => t.id !== id);
      return undefined;
    }
    return server.find((t) => t.id === id);
  });
});

afterEach(() => fetchApi.mockReset());

function setup() {
  return renderWithProviders(
    <>
      <AddTransactionButton />
      <TransactionList />
      <TransactionDialogs />
    </>,
  );
}

const table = () => screen.getByRole("table", { name: "Daftar transaksi" });

/** The API calls that would change something on the server. */
const writes = () =>
  fetchApi.mock.calls.filter(([, init]) => (init?.method ?? "GET") !== "GET");

/** Three rows, newest first: Pertama, Kedua, Ketiga. */
function threeRows() {
  server = ["Pertama", "Kedua", "Ketiga"].map((note, index) =>
    toDto(`00000000-0000-4000-8000-00000000010${index}`, {
      type: "expense",
      categoryId: MAKAN,
      amount: 10_000 * (index + 1),
      date: `2026-11-0${3 - index}`,
      note,
    }),
  );
}

const INTERNET_BILL = "0b6e5f00-0000-4000-8000-0000000000b1";

/** The transaction that paid November of the bill "Internet rumah". */
function billPayment(): TransactionDto {
  return {
    ...toDto("00000000-0000-4000-8000-000000000201", {
      type: "expense",
      categoryId: MAKAN,
      amount: 330_000,
      date: "2026-11-05",
      note: "Internet rumah",
    }),
    bill: { id: INTERNET_BILL, period: "2026-11", name: "Internet rumah" },
  };
}

/**
 * The focus moves a frame after the row goes. 1 s is plenty, and a failure
 * then reads as one (waitFor's 5 s equals the test's own limit).
 */
const expectFocusOn = (element: () => HTMLElement) =>
  waitFor(() => expect(element()).toHaveFocus(), { timeout: 1000 });

/**
 * Once nothing loads or saves any more, holds every summary request from
 * then on, so the list comes back first; the result lets them through and
 * waits until everything has settled again.
 */
async function holdSummary(queryClient: QueryClient) {
  const settled = () =>
    waitFor(() => {
      expect(queryClient.isFetching()).toBe(0);
      expect(queryClient.isMutating()).toBe(0);
    });
  await settled();
  let release = () => {};
  summaryHeld = new Promise((resolve) => {
    release = resolve;
  });
  return async () => {
    release();
    await settled();
  };
}

async function confirmDelete() {
  const dialog = await screen.findByRole("dialog", {
    name: "Hapus transaksi ini?",
  });
  await userEvent.click(within(dialog).getByRole("button", { name: "Hapus" }));
}

describe("transaction dialogs (desktop)", () => {
  it("adds a transaction from the header button", async () => {
    setup();
    await screen.findByRole("table", { name: "Daftar transaksi" });

    await userEvent.click(
      screen.getByRole("button", { name: "Tambah transaksi" }),
    );
    const dialog = await screen.findByRole("dialog", {
      name: "Tambah transaksi",
    });
    await userEvent.type(
      within(dialog).getByRole("textbox", { name: "Nominal" }),
      "12000",
    );
    await userEvent.selectOptions(
      await within(dialog).findByRole("combobox", { name: "Kategori" }),
      "Makan",
    );
    await userEvent.type(
      within(dialog).getByRole("textbox", { name: "Catatan (opsional)" }),
      "Kopi",
    );
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Simpan" }),
    );

    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
    expect(within(table()).getByText("Kopi")).toBeInTheDocument();
    expect(await screen.findByText("Transaksi disimpan")).toBeInTheDocument();
  });

  // Checked right after the click, not with waitFor: closing is immediate,
  // and a dialog that stays then fails as itself, not as a timeout.
  it("closes the add dialog with Tutup, saving nothing", async () => {
    const { store } = setup();
    await userEvent.click(
      await screen.findByRole("button", { name: "Tambah transaksi" }),
    );
    const dialog = await screen.findByRole("dialog", {
      name: "Tambah transaksi",
    });

    await userEvent.click(
      within(dialog).getByRole("button", { name: "Tutup" }),
    );

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(store.getState().transactionEditor.editor.mode).toBe("closed");
    expect(writes()).toStrictEqual([]);
  });

  it("closes the delete question with Batal, deleting nothing", async () => {
    const { store } = setup();
    await userEvent.click(
      await screen.findByRole("button", { name: "Hapus Makan siang" }),
    );
    const dialog = await screen.findByRole("dialog", {
      name: "Hapus transaksi ini?",
    });

    await userEvent.click(
      within(dialog).getByRole("button", { name: "Batal" }),
    );

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(store.getState().transactionEditor.deleteId).toBeNull();
    expect(writes()).toStrictEqual([]);
    expect(within(table()).getByText("Makan siang")).toBeInTheDocument();
  });

  it("edits a row from its Ubah button", async () => {
    setup();
    await userEvent.click(
      await screen.findByRole("button", { name: "Ubah Makan siang" }),
    );
    const dialog = await screen.findByRole("dialog", {
      name: "Ubah transaksi",
    });
    const amount = await within(dialog).findByRole("textbox", {
      name: "Nominal",
    });
    expect(amount).toHaveValue("35.000");

    await userEvent.clear(amount);
    await userEvent.type(amount, "40000");
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Simpan perubahan" }),
    );

    await waitFor(() =>
      expect(within(table()).getByText("40.000")).toBeInTheDocument(),
    );
  });

  it("deletes a row after confirming, and can undo it", async () => {
    setup();
    await userEvent.click(
      await screen.findByRole("button", { name: "Hapus Makan siang" }),
    );
    const dialog = await screen.findByRole("dialog", {
      name: "Hapus transaksi ini?",
    });
    expect(dialog).toHaveTextContent("Makan · 1 Nov 2026");
    expect(dialog).toHaveTextContent(
      "Saldo dan budget Makan bulan ini akan dihitung ulang.",
    );

    await userEvent.click(
      within(dialog).getByRole("button", { name: "Hapus" }),
    );

    await waitFor(() =>
      expect(screen.queryByRole("table")).not.toBeInTheDocument(),
    );
    await userEvent.click(
      await screen.findByRole("button", { name: "Urungkan" }),
    );

    expect(
      await screen.findByText("Transaksi dikembalikan"),
    ).toBeInTheDocument();
    expect(
      await within(
        await screen.findByRole("table", { name: "Daftar transaksi" }),
      ).findByText("Makan siang"),
    ).toBeInTheDocument();
  });

  it("goes from the edit form to the delete confirmation", async () => {
    setup();
    await userEvent.click(
      await screen.findByRole("button", { name: "Ubah Makan siang" }),
    );
    const form = await screen.findByRole("dialog", { name: "Ubah transaksi" });
    await userEvent.click(
      await within(form).findByRole("button", { name: "Hapus transaksi" }),
    );

    expect(
      await screen.findByRole("dialog", { name: "Hapus transaksi ini?" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("dialog", { name: "Ubah transaksi" }),
    ).not.toBeInTheDocument();
  });

  // Opened without the list around it, so nothing is in the cache yet.
  describe("while the form's data loads", () => {
    const ROW = "00000000-0000-4000-8000-000000000001";

    function openEditor(target: EditorTarget) {
      const { store } = renderWithProviders(<TransactionDialogs />);
      act(() => {
        store.dispatch(editorOpened(target));
      });
      return screen.getByRole("dialog");
    }

    /** The first request for this path fails; later ones get answers. */
    function failOnce(failing: string) {
      const answer = fetchApi.getMockImplementation();
      if (!answer) throw new Error("No API mock");
      let failed = false;
      fetchApi.mockImplementation(async (path, init) => {
        if (path === failing && !failed) {
          failed = true;
          throw new ApiError({ status: 500, code: "unknown", message: "x" });
        }
        return answer(path, init);
      });
    }

    // 1 s, so a retry that does nothing fails as itself (see expectFocusOn).
    const findAmount = (dialog: HTMLElement) =>
      within(dialog).findByRole(
        "textbox",
        { name: "Nominal" },
        { timeout: 1000 },
      );

    it("shows the form's skeleton until the transaction is there", async () => {
      const answer = fetchApi.getMockImplementation();
      if (!answer) throw new Error("No API mock");
      let release = () => {};
      const held = new Promise<void>((resolve) => {
        release = resolve;
      });
      fetchApi.mockImplementation(async (path, init) => {
        if (path === `/api/transactions/${ROW}`) await held;
        return answer(path, init);
      });
      const dialog = openEditor({ mode: "edit", id: ROW });

      const status = within(dialog).getByRole("status");
      expect(status).toHaveTextContent("Memuat formulir…");
      expect(status.parentElement).toHaveAttribute("aria-busy", "true");
      expect(within(dialog).queryByRole("textbox")).not.toBeInTheDocument();

      release();
      expect(await findAmount(dialog)).toHaveValue("35.000");
    });

    it("says when the transaction fails to load, and loads it on Coba lagi", async () => {
      failOnce(`/api/transactions/${ROW}`);
      const dialog = openEditor({ mode: "edit", id: ROW });

      expect(await within(dialog).findByRole("alert")).toHaveTextContent(
        "Transaksi gagal dimuat. Periksa koneksi lalu coba lagi.",
      );
      await userEvent.click(
        within(dialog).getByRole("button", { name: "Coba lagi" }),
      );

      expect(await findAmount(dialog)).toHaveValue("35.000");
      expect(within(dialog).queryByRole("alert")).not.toBeInTheDocument();
    });

    it("says when the categories fail to load, and loads them on Coba lagi", async () => {
      failOnce("/api/categories");
      const dialog = openEditor({ mode: "create" });

      expect(await within(dialog).findByRole("alert")).toHaveTextContent(
        "Kategori gagal dimuat. Periksa koneksi lalu coba lagi.",
      );
      await userEvent.click(
        within(dialog).getByRole("button", { name: "Coba lagi" }),
      );

      expect(await findAmount(dialog)).toHaveValue("");
      expect(
        within(dialog).getByRole("option", { name: "Makan" }),
      ).toBeInTheDocument();
    });
  });

  // The row that held the focus is gone after a delete; without a new place
  // the focus fell to the page and Tab started over (audit F4).
  describe("focus after a delete", () => {
    it("goes to Ubah of the row now in the deleted one's place", async () => {
      threeRows();
      setup();
      await userEvent.click(
        await screen.findByRole("button", { name: "Hapus Kedua" }),
      );
      await confirmDelete();

      await expectFocusOn(() =>
        screen.getByRole("button", { name: "Ubah Ketiga" }),
      );
    });

    it("goes to the row before when the last row went", async () => {
      threeRows();
      setup();
      await userEvent.click(
        await screen.findByRole("button", { name: "Hapus Ketiga" }),
      );
      await confirmDelete();

      await expectFocusOn(() =>
        screen.getByRole("button", { name: "Ubah Kedua" }),
      );
    });

    it("goes to the empty list's Tambah transaksi when no row is left", async () => {
      setup();
      await userEvent.click(
        await screen.findByRole("button", { name: "Hapus Makan siang" }),
      );
      await confirmDelete();

      await expectFocusOn(() =>
        screen.getByRole("link", { name: "Tambah transaksi" }),
      );
    });

    it("works the same after deleting from the edit form", async () => {
      threeRows();
      setup();
      await userEvent.click(
        await screen.findByRole("button", { name: "Ubah Kedua" }),
      );
      const form = await screen.findByRole("dialog", {
        name: "Ubah transaksi",
      });
      await userEvent.click(
        await within(form).findByRole("button", { name: "Hapus transaksi" }),
      );
      await confirmDelete();

      await expectFocusOn(() =>
        screen.getByRole("button", { name: "Ubah Ketiga" }),
      );
    });

    // The focus stays in the list (above); Urungkan is one F8 away instead
    // of a Tab through every row (audit 21 Nov).
    it("reaches Urungkan with F8 and comes back to the list after it", async () => {
      threeRows();
      setup();
      await userEvent.click(
        await screen.findByRole("button", { name: "Hapus Kedua" }),
      );
      await confirmDelete();
      await expectFocusOn(() =>
        screen.getByRole("button", { name: "Ubah Ketiga" }),
      );

      await userEvent.keyboard("{F8}");
      expect(screen.getByRole("button", { name: "Urungkan" })).toHaveFocus();
      await userEvent.keyboard("{Enter}");

      expect(
        await screen.findByText("Transaksi dikembalikan"),
      ).toBeInTheDocument();
      // The row is back for good (the server's id, not the temporary one)
      // and the list has dealt with the undo: the focus, on the row next to
      // it, was never lost, so it stays.
      await waitFor(() =>
        expect(
          within(table()).getByRole("button", { name: "Ubah Kedua" }),
        ).not.toHaveAttribute(
          "data-focus-id",
          expect.stringMatching(/^optimistic-/),
        ),
      );
      await nextFrame();
      expect(screen.getByRole("button", { name: "Ubah Ketiga" })).toHaveFocus();
    });

    // The empty list's Tambah transaksi held the focus, and goes when the row
    // comes back; without a new place the focus fell to the page (U1, flow b).
    it("goes to the row that came back when the list had become empty", async () => {
      setup();
      await userEvent.click(
        await screen.findByRole("button", { name: "Hapus Makan siang" }),
      );
      await confirmDelete();
      await expectFocusOn(() =>
        screen.getByRole("link", { name: "Tambah transaksi" }),
      );

      await userEvent.keyboard("{F8}");
      await userEvent.keyboard("{Enter}");

      await expectFocusOn(() =>
        within(table()).getByRole("button", { name: "Ubah Makan siang" }),
      );
    });

    // A bill's payment comes back by paying the month again, not at once
    // like other rows; the empty list's action goes all the same (flow c).
    it("goes to a bill's payment that came back the same way", async () => {
      server = [billPayment()];
      setup();
      await userEvent.click(
        await screen.findByRole("button", { name: "Hapus Internet rumah" }),
      );
      await confirmDelete();
      await expectFocusOn(() =>
        screen.getByRole("link", { name: "Tambah transaksi" }),
      );

      await userEvent.keyboard("{F8}");
      await userEvent.keyboard("{Enter}");

      await expectFocusOn(() =>
        within(table()).getByRole("button", { name: "Ubah Internet rumah" }),
      );
      expect(fetchApi).toHaveBeenCalledWith(
        `/api/bills/${INTERNET_BILL}/payments`,
        expect.objectContaining({ method: "POST" }),
      );
    });

    // The summary loads again too, and may come back after the list. The
    // row gets the focus as soon as the list shows it, not once the summary
    // is back too: until then the focus was on the page (U2c).
    it("goes to the row that came back before a slow summary has loaded", async () => {
      const { queryClient } = setup();
      await userEvent.click(
        await screen.findByRole("button", { name: "Hapus Makan siang" }),
      );
      await confirmDelete();
      await expectFocusOn(() =>
        screen.getByRole("link", { name: "Tambah transaksi" }),
      );
      const release = await holdSummary(queryClient);

      await userEvent.keyboard("{F8}");
      await userEvent.keyboard("{Enter}");

      await expectFocusOn(() =>
        within(table()).getByRole("button", { name: "Ubah Makan siang" }),
      );
      await release();
    });

    it("goes to a bill's payment that came back before a slow summary has loaded", async () => {
      server = [billPayment()];
      const { queryClient } = setup();
      await userEvent.click(
        await screen.findByRole("button", { name: "Hapus Internet rumah" }),
      );
      await confirmDelete();
      await expectFocusOn(() =>
        screen.getByRole("link", { name: "Tambah transaksi" }),
      );
      const release = await holdSummary(queryClient);

      await userEvent.keyboard("{F8}");
      await userEvent.keyboard("{Enter}");

      await expectFocusOn(() =>
        within(table()).getByRole("button", { name: "Ubah Internet rumah" }),
      );
      await release();
    });
  });

  // The row goes at once and comes back when the server fails. If that
  // happens before the focus moved, the focus was on the page (the row that
  // held it was gone) and goes to the row itself; once it has moved, it stays
  // on the row in the deleted one's place (audit 22 Nov, A4).
  describe("focus after a failed delete", () => {
    let releaseFrames: (() => void) | null = null;

    afterEach(() => releaseFrames?.());

    /**
     * Keeps animation frames from running until the returned release, so the
     * server can fail before the frame that moves the focus, as in a browser
     * where the failure comes in a few milliseconds.
     */
    function holdFrames() {
      const queued = new Map<number, FrameRequestCallback>();
      // Far from jsdom's own handles, so a late cancel cannot hit a real one.
      let handle = 1_000_000;
      const cancelReal = window.cancelAnimationFrame.bind(window);
      const request = jest
        .spyOn(window, "requestAnimationFrame")
        .mockImplementation((callback) => {
          handle += 1;
          queued.set(handle, callback);
          return handle;
        });
      const cancel = jest
        .spyOn(window, "cancelAnimationFrame")
        .mockImplementation((id) => {
          if (!queued.delete(id)) cancelReal(id);
        });
      const release = () => {
        releaseFrames = null;
        request.mockRestore();
        cancel.mockRestore();
        act(() => {
          for (const callback of queued.values()) callback(performance.now());
        });
        queued.clear();
      };
      releaseFrames = release;
      return release;
    }

    /**
     * The next DELETE waits; the returned function fails it, and from then on
     * requests get answers again (the connection is back).
     */
    function holdDelete() {
      const answer = fetchApi.getMockImplementation();
      if (!answer) throw new Error("No API mock");
      let reject: ((error: unknown) => void) | null = null;
      fetchApi.mockImplementation((path, init) => {
        if (init?.method !== "DELETE") return answer(path, init);
        return new Promise((_, fail) => {
          reject = fail;
        });
      });
      return () => {
        if (!reject) throw new Error("No DELETE was sent");
        fetchApi.mockImplementation(answer);
        const fail = reject;
        return act(async () => fail(new TypeError("Failed to fetch")));
      };
    }

    const ubah = (note: string) =>
      screen.getByRole("button", { name: `Ubah ${note}` });

    async function expectFailureShown() {
      expect(
        await screen.findByText(
          "Transaksi gagal dihapus. Periksa koneksi lalu coba lagi.",
        ),
      ).toBeInTheDocument();
      // Back in the list.
      await within(table()).findByRole("button", { name: "Ubah Kedua" });
    }

    /** Deletes Kedua; the server fails while the frame is still held. */
    async function failBeforeTheFocusMoves() {
      threeRows();
      setup();
      await userEvent.click(
        await screen.findByRole("button", { name: "Hapus Kedua" }),
      );
      const failDelete = holdDelete();
      const release = holdFrames();
      await confirmDelete();
      await waitFor(() =>
        expect(
          screen.queryByRole("button", { name: "Ubah Kedua" }),
        ).not.toBeInTheDocument(),
      );
      // The row that held the focus is gone.
      expect(document.body).toHaveFocus();

      await failDelete();
      await expectFailureShown();
      release();
    }

    it("goes to the row itself when it fails before the focus moved", async () => {
      await failBeforeTheFocusMoves();

      await expectFocusOn(() => ubah("Kedua"));
    });

    it("stays on the row in its place when it fails after the focus moved", async () => {
      threeRows();
      setup();
      await userEvent.click(
        await screen.findByRole("button", { name: "Hapus Kedua" }),
      );
      const failDelete = holdDelete();
      await confirmDelete();
      await expectFocusOn(() => ubah("Ketiga"));

      await failDelete();
      await expectFailureShown();
      await nextFrame();

      expect(ubah("Ketiga")).toHaveFocus();
    });

    it("moves on to the row in its place after Coba lagi deletes it", async () => {
      await failBeforeTheFocusMoves();
      await expectFocusOn(() => ubah("Kedua"));

      await userEvent.keyboard("{F8}");
      expect(screen.getByRole("button", { name: "Coba lagi" })).toHaveFocus();
      await userEvent.keyboard("{Enter}");

      expect(await screen.findByText("Transaksi dihapus")).toBeInTheDocument();
      await expectFocusOn(() => ubah("Ketiga"));
    });
  });

  it("has no axe violations in the open form", async () => {
    const { container } = setup();
    await screen.findByRole("table", { name: "Daftar transaksi" });
    await userEvent.click(
      screen.getByRole("button", { name: "Tambah transaksi" }),
    );
    const dialog = await screen.findByRole("dialog", {
      name: "Tambah transaksi",
    });
    await within(dialog).findByRole("combobox", { name: "Kategori" });

    expect(await axe(container)).toHaveNoViolations();
  });
});
