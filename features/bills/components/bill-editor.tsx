"use client";

import { Plus } from "lucide-react";
import { createContext, use, useState, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { useResetOnHide } from "@/lib/use-reset-on-hide";
import type { BillStatus } from "@/schemas/bill";

/**
 * Which bill form is open: none, a new bill, or one to change. `from` is the
 * `data-focus-id` of the name that opened it: an installment shows twice, and
 * after a delete the focus goes on from that place.
 */
export type BillEditorState =
  | { mode: "closed" }
  | { mode: "create" }
  | { mode: "edit"; bill: BillStatus; from: string };

/** A bill whose "Hapus tagihan ini?" is open, and where its form came from. */
export type BillDelete = { bill: BillStatus; from: string };

type BillEditor = {
  editor: BillEditorState;
  deleting: BillDelete | null;
  openCreate: () => void;
  openEdit: (bill: BillStatus, from: string) => void;
  close: () => void;
  /** From the form: the form closes and the confirmation opens. */
  requestDelete: (target: BillDelete) => void;
  closeDelete: () => void;
  /**
   * The `from` of the bill being deleted, from the confirmation until the
   * focus has moved to the name after it (useFocusAfterDelete), if any.
   */
  deleted: string | null;
  markDeleted: (from: string) => void;
  /** Forgets it: handled, or the delete failed. */
  clearDeleted: () => void;
  /** The bill whose "Tandai sudah dibayar?" is open, if any. */
  paying: BillStatus | null;
  openPay: (bill: BillStatus) => void;
  closePay: () => void;
  /**
   * The id of the bill just paid, which gets the focus once the dialog has
   * closed and the page shows the payment (useFocusAfterPayment), if any.
   */
  paid: string | null;
  markPaid: (billId: string) => void;
  clearPaid: () => void;
  /**
   * The id of the bill whose payment Urungkan just took back, once the
   * bills show it unpaid again: its Bayar gets the focus if the focus was
   * lost with the paid name (useFocusAfterPayment), if any.
   */
  unpaid: string | null;
  markUnpaid: (billId: string) => void;
  clearUnpaid: () => void;
};

const BillEditorContext = createContext<BillEditor | null>(null);

const CLOSED: BillEditorState = { mode: "closed" };

/**
 * The state of the bill dialogs (add, change, delete, pay), shared by the
 * Bills page's header "Tambah tagihan" (prerendered) and the bills streamed
 * in below it, which render the dialogs (BillDialogs). Plain React state, like the Budget page. A
 * hidden page keeps its state (cacheComponents), so the dialogs close when
 * the page is left and do not open again on coming back.
 */
export function BillEditorProvider({ children }: { children: ReactNode }) {
  const [editor, setEditor] = useState<BillEditorState>(CLOSED);
  const [deleting, setDeleting] = useState<BillDelete | null>(null);
  const [deleted, setDeleted] = useState<string | null>(null);
  const [paying, setPaying] = useState<BillStatus | null>(null);
  const [paid, setPaid] = useState<string | null>(null);
  const [unpaid, setUnpaid] = useState<string | null>(null);
  useResetOnHide(() => {
    setEditor(CLOSED);
    setDeleting(null);
    setDeleted(null);
    setPaying(null);
    setPaid(null);
    setUnpaid(null);
  });

  const value: BillEditor = {
    editor,
    deleting,
    openCreate: () => setEditor({ mode: "create" }),
    openEdit: (bill, from) => setEditor({ mode: "edit", bill, from }),
    close: () => setEditor(CLOSED),
    requestDelete: (target) => {
      setEditor(CLOSED);
      setDeleting(target);
    },
    closeDelete: () => setDeleting(null),
    deleted,
    markDeleted: setDeleted,
    clearDeleted: () => setDeleted(null),
    paying,
    openPay: setPaying,
    closePay: () => setPaying(null),
    paid,
    markPaid: setPaid,
    clearPaid: () => setPaid(null),
    unpaid,
    markUnpaid: setUnpaid,
    clearUnpaid: () => setUnpaid(null),
  };
  return <BillEditorContext value={value}>{children}</BillEditorContext>;
}

export function useBillEditor() {
  const editor = use(BillEditorContext);
  if (!editor) {
    throw new Error("useBillEditor needs a BillEditorProvider above it");
  }
  return editor;
}

/** "Tambah tagihan": in the page header at every width, and in the empty page. */
export function CreateBillButton() {
  const { openCreate } = useBillEditor();
  return (
    <Button onClick={openCreate}>
      <Plus aria-hidden className="size-5" strokeWidth={1.75} />
      Tambah tagihan
    </Button>
  );
}
