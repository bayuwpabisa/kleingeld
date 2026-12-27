import {
  dehydrate,
  HydrationBoundary,
  onlineManager,
  QueryClient,
} from "@tanstack/react-query";
import { act, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { axe } from "jest-axe";

import { ApiError, apiFetch } from "@/lib/api/client";
import type { CategoryDto } from "@/schemas/category";
import { renderWithProviders } from "@/test/render-with-providers";

import { categoryKeys } from "../api/keys";
import {
  CategorySettings,
  CategorySettingsSkeleton,
} from "./category-settings";

jest.mock("@/lib/api/client", () => ({
  ...jest.requireActual("@/lib/api/client"),
  apiFetch: jest.fn(),
}));

const fetchApi = jest.mocked(apiFetch);

function category(
  name: string,
  type: CategoryDto["type"],
  icon: string,
  isDefault = true,
): CategoryDto {
  return {
    id: `0b6e5f00-0000-4000-8000-${name.replace(/\W/g, "").padStart(12, "0").slice(-12)}`,
    name,
    type,
    icon,
    isDefault,
  };
}

// As GET /api/categories answers: expenses first, then by name.
const CATEGORIES = [
  category("Belanja", "expense", "shopping-bag"),
  category("Kopi & jajan", "expense", "coffee", false),
  category("Makan", "expense", "utensils"),
  category("Gaji", "income", "wallet"),
  category("Hadiah", "income", "gift", false),
];

function renderHydrated(rows: CategoryDto[]) {
  const server = new QueryClient();
  server.setQueryData(categoryKeys.all, rows);
  return renderWithProviders(
    <HydrationBoundary state={dehydrate(server)}>
      <CategorySettings />
    </HydrationBoundary>,
  );
}

const card = () => screen.getByRole("region", { name: "Kategori" });
const list = (name: string) => screen.getByRole("list", { name });
const rows = (name: string) =>
  within(list(name))
    .getAllByRole("listitem")
    .map((item) => item.textContent);

afterEach(() => {
  fetchApi.mockReset();
  act(() => onlineManager.setOnline(true));
});

describe("CategorySettings with the server's data", () => {
  it("lists the expense categories first, without asking the API", () => {
    renderHydrated(CATEGORIES);

    expect(
      within(card()).getByRole("radio", { name: "Pengeluaran" }),
    ).toBeChecked();
    expect(rows("Kategori pengeluaran")).toStrictEqual([
      "BelanjaBawaan",
      "Kopi & jajanBuatan sendiri",
      "MakanBawaan",
    ]);
    expect(fetchApi).not.toHaveBeenCalled();
  });

  it("draws each category's icon", () => {
    renderHydrated(CATEGORIES);
    const icons = list("Kategori pengeluaran").querySelectorAll<SVGElement>(
      "svg[data-icon]",
    );
    expect([...icons].map((svg) => svg.dataset.icon)).toStrictEqual([
      "shopping-bag",
      "coffee",
      "utensils",
    ]);
  });

  it("switches to the income categories", async () => {
    renderHydrated(CATEGORIES);

    await userEvent.click(screen.getByRole("radio", { name: "Pemasukan" }));

    expect(rows("Kategori pemasukan")).toStrictEqual([
      "GajiBawaan",
      "HadiahBuatan sendiri",
    ]);
    expect(
      screen.queryByRole("list", { name: "Kategori pengeluaran" }),
    ).not.toBeInTheDocument();
  });

  it("says so when there is no category of the open type", async () => {
    renderHydrated([]);

    expect(
      within(card()).getByText("Belum ada kategori pengeluaran."),
    ).toBeInTheDocument();
    expect(within(card()).queryByRole("list")).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("radio", { name: "Pemasukan" }));

    expect(
      within(card()).getByText("Belum ada kategori pemasukan."),
    ).toBeInTheDocument();
  });

  it("offers to add a category and to change or delete each one", () => {
    renderHydrated(CATEGORIES);
    expect(
      within(card())
        .getAllByRole("button")
        .map(
          (button) => button.getAttribute("aria-label") ?? button.textContent,
        ),
    ).toStrictEqual([
      "Tambah kategori",
      "Ubah kategori Belanja",
      "Hapus kategori Belanja",
      "Ubah kategori Kopi & jajan",
      "Hapus kategori Kopi & jajan",
      "Ubah kategori Makan",
      "Hapus kategori Makan",
    ]);
  });

  it("has no axe violations", async () => {
    const { container } = renderHydrated(CATEGORIES);
    expect(await axe(container)).toHaveNoViolations();
  });
});

describe("CategorySettings without the server's data", () => {
  it("shows the skeleton, then loads the categories from the API", async () => {
    fetchApi.mockResolvedValueOnce(CATEGORIES);
    renderWithProviders(<CategorySettings />);

    expect(list("Kategori pengeluaran")).toHaveAttribute("aria-busy", "true");

    expect(await screen.findByText("Kopi & jajan")).toBeInTheDocument();
    expect(list("Kategori pengeluaran")).toHaveAttribute("aria-busy", "false");
    expect(fetchApi).toHaveBeenCalledWith("/api/categories", {
      signal: expect.any(AbortSignal),
    });
  });

  it("offers to try again when loading fails", async () => {
    fetchApi.mockRejectedValueOnce(
      new ApiError({ status: 500, code: "unknown", message: "x" }),
    );
    renderWithProviders(<CategorySettings />);

    expect(
      await screen.findByText(
        "Kategori gagal dimuat. Periksa koneksi lalu coba lagi.",
      ),
    ).toBeInTheDocument();

    fetchApi.mockResolvedValueOnce(CATEGORIES);
    await userEvent.click(screen.getByRole("button", { name: "Coba lagi" }));

    expect(await screen.findByText("Kopi & jajan")).toBeInTheDocument();
  });

  it("says it waits for the connection while offline", async () => {
    act(() => onlineManager.setOnline(false));
    renderWithProviders(<CategorySettings />);

    expect(
      await screen.findByText(
        "Kamu sedang offline. Kategori dimuat otomatis saat koneksi kembali.",
      ),
    ).toBeInTheDocument();
    expect(fetchApi).not.toHaveBeenCalled();
  });

  it("has the same card in the page's Suspense fallback", async () => {
    const { container } = renderWithProviders(<CategorySettingsSkeleton />);

    expect(card()).toBeInTheDocument();
    expect(list("Kategori pengeluaran")).toHaveAttribute("aria-busy", "true");
    expect(await axe(container)).toHaveNoViolations();
  });
});
