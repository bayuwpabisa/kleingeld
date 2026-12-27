import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { axe } from "jest-axe";

import { apiFetch } from "@/lib/api/client";
import type { TransactionDto } from "@/schemas/transaction";
import { renderWithProviders } from "@/test/render-with-providers";

import { DeleteTransactionDialog } from "./delete-transaction-dialog";

jest.mock("@/lib/api/client", () => ({
  ...jest.requireActual("@/lib/api/client"),
  apiFetch: jest.fn(),
}));

const fetchApi = jest.mocked(apiFetch);

const plain: TransactionDto = {
  id: "0b6e5f00-0000-4000-8000-000000000001",
  type: "expense",
  amount: 35_000,
  date: "2026-11-01",
  note: "Makan siang",
  category: {
    id: "3f1c2b4e-8a7d-4c5e-9f60-1a2b3c4d5e6f",
    name: "Makan",
    icon: "utensils",
  },
  bill: null,
  createdAt: "2026-11-01T05:00:00.000Z",
  updatedAt: "2026-11-01T05:00:00.000Z",
};

const linked: TransactionDto = {
  ...plain,
  id: "0b6e5f00-0000-4000-8000-000000000002",
  amount: 330_000,
  date: "2026-11-05",
  note: "Internet rumah",
  category: { ...plain.category, name: "Tagihan", icon: "receipt" },
  bill: {
    id: "0b6e5f00-0000-4000-8000-0000000000b1",
    period: "2026-11",
    name: "Internet rumah",
  },
};

afterEach(() => fetchApi.mockReset());

async function open(transaction: TransactionDto) {
  fetchApi.mockResolvedValue(transaction);
  const utils = renderWithProviders(
    <DeleteTransactionDialog
      id={transaction.id}
      onClose={() => {}}
      onConfirm={() => {}}
    />,
  );
  const dialog = await screen.findByRole("dialog", {
    name: "Hapus transaksi ini?",
  });
  await screen.findByText(transaction.note ?? "");
  return { ...utils, dialog };
}

describe("DeleteTransactionDialog", () => {
  // Whether it stays open is the caller's choice (`id`): it only says so.
  it("asks to close with Tutup, without deleting", async () => {
    fetchApi.mockResolvedValue(plain);
    const onClose = jest.fn();
    const onConfirm = jest.fn();
    renderWithProviders(
      <DeleteTransactionDialog
        id={plain.id}
        onClose={onClose}
        onConfirm={onConfirm}
      />,
    );
    const dialog = await screen.findByRole("dialog", {
      name: "Hapus transaksi ini?",
    });

    await userEvent.click(
      within(dialog).getByRole("button", { name: "Tutup" }),
    );

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it("says that the bill's month will be unpaid again", async () => {
    const { dialog } = await open(linked);

    expect(dialog).toHaveTextContent(
      "Saldo dan budget Tagihan bulan ini akan dihitung ulang. Tagihan Internet rumah November 2026 akan kembali belum dibayar.",
    );
  });

  it("mentions no bill for a transaction that pays none", async () => {
    const { dialog } = await open(plain);

    expect(dialog).toHaveTextContent(
      "Saldo dan budget Makan bulan ini akan dihitung ulang.",
    );
    expect(dialog).not.toHaveTextContent("belum dibayar");
  });

  it("has no axe violations for a bill's payment", async () => {
    const { container } = await open(linked);

    expect(await axe(container)).toHaveNoViolations();
  });
});
