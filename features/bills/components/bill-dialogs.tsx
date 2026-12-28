"use client";

import { Button } from "@/components/ui/button";
import { CategoryIcon } from "@/components/ui/category-icon";
import { Dialog, DialogActions } from "@/components/ui/dialog";
import { ErrorState } from "@/components/ui/error-state";
import { Money } from "@/components/ui/money";
import { Skeleton } from "@/components/ui/skeleton";
import { useCategories } from "@/features/categories/api/use-categories";
import type { BillStatus } from "@/schemas/bill";

import { useDeleteBill } from "../api/use-delete-bill";
import { installmentProgress } from "../bill-schedule";
import { useBillEditor, type BillDelete } from "./bill-editor";
import { BillForm, KIND_LABELS } from "./bill-form";
import { PayBillDialog } from "./pay-bill-dialog";

/**
 * The Bills page's dialogs, opened through BillEditorProvider: "Tambah
 * tagihan" / "Ubah tagihan" (a bottom sheet on phones), "Hapus tagihan ini?"
 * and "Tandai sudah dibayar?". Rendered by Bills, which knows `today`.
 */
export function BillDialogs({ today }: { today: string }) {
  const {
    editor,
    deleting,
    paying,
    close,
    closeDelete,
    closePay,
    markPaid,
    markUnpaid,
    requestDelete,
    markDeleted,
    clearDeleted,
  } = useBillEditor();
  const remove = useDeleteBill();

  return (
    <>
      <Dialog
        open={editor.mode !== "closed"}
        onOpenChange={(open) => {
          if (!open) close();
        }}
        title={editor.mode === "edit" ? "Ubah tagihan" : "Tambah tagihan"}
      >
        {/* Mounted only while open, so every opening starts a fresh form. */}
        {editor.mode === "create" && (
          <BillFormLoader onSaved={close} onCancel={close} />
        )}
        {editor.mode === "edit" && (
          <BillFormLoader
            key={editor.bill.id}
            bill={editor.bill}
            onSaved={close}
            onCancel={close}
            onDelete={() =>
              requestDelete({ bill: editor.bill, from: editor.from })
            }
          />
        )}
      </Dialog>

      <DeleteBillDialog
        target={deleting}
        busy={remove.isPending}
        onClose={closeDelete}
        onConfirm={({ bill, from }) => {
          // Once its names are gone, the name after the one that opened the
          // form gets the focus.
          markDeleted(from);
          // The toast (with Urungkan, or why it failed) comes from the hook.
          remove.mutate(bill.id, {
            onError: clearDeleted,
            onSettled: closeDelete,
          });
        }}
      />

      <PayBillDialog
        bill={paying}
        today={today}
        onClose={closePay}
        onPaid={markPaid}
        onUndone={markUnpaid}
      />
    </>
  );
}

/** The form once the user's expense categories are loaded. */
function BillFormLoader(
  props: Omit<Parameters<typeof BillForm>[0], "categories">,
) {
  const categories = useCategories();

  if (categories.data) {
    return (
      <BillForm
        {...props}
        categories={categories.data.filter((c) => c.type === "expense")}
      />
    );
  }
  if (categories.isError) {
    return (
      <ErrorState
        message="Formulir tagihan gagal dimuat. Periksa koneksi lalu coba lagi."
        onRetry={() => categories.refetch()}
        retrying={categories.isFetching}
      />
    );
  }
  return (
    <div className="flex flex-col gap-5" aria-busy="true">
      <p role="status" className="sr-only">
        Memuat formulir…
      </p>
      <Skeleton className="h-16" />
      <Skeleton className="h-16" />
      <Skeleton className="h-20" />
      <Skeleton className="h-16" />
      <Skeleton className="h-12" />
    </div>
  );
}

/** "Tagihan bulanan · setiap tanggal 5" or "Cicilan · 7 dari 12 dibayar". */
function billSummary(bill: BillStatus): string {
  const progress = installmentProgress(bill);
  return progress
    ? `${KIND_LABELS.installment} · ${progress.paid} dari ${progress.total} dibayar`
    : `${KIND_LABELS.monthly} · setiap tanggal ${bill.dueDay}`;
}

/**
 * "Hapus tagihan ini?" (DESIGN.md › States): the bill, what changes, then
 * Batal and Hapus. Hapus stays busy until the server answers; the toast that
 * follows offers Urungkan, which brings the same bill back.
 */
function DeleteBillDialog({
  target,
  busy,
  onClose,
  onConfirm,
}: {
  target: BillDelete | null;
  busy: boolean;
  onClose: () => void;
  onConfirm: (target: BillDelete) => void;
}) {
  const bill = target?.bill ?? null;
  return (
    <Dialog
      open={bill !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title="Hapus tagihan ini?"
    >
      {bill && (
        <>
          <div className="flex items-center gap-3 border-b border-border pb-4">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-surface-muted text-fg-muted">
              <CategoryIcon name={bill.category.icon} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate" title={bill.name}>
                {bill.name}
              </p>
              <p className="truncate text-sm text-fg-muted">
                {billSummary(bill)}
              </p>
            </div>
            <Money amount={bill.amount} className="shrink-0" />
          </div>
          <p className="text-fg-muted">
            Pembayaran yang sudah tercatat tetap ada di Transaksi.
          </p>
        </>
      )}
      <DialogActions>
        <Button variant="secondary" onClick={onClose}>
          Batal
        </Button>
        <Button
          variant="danger"
          busy={busy}
          disabled={target === null}
          onClick={() => {
            if (target) onConfirm(target);
          }}
        >
          Hapus
        </Button>
      </DialogActions>
    </Dialog>
  );
}
