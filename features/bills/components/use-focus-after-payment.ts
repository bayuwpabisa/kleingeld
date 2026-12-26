import { useEffect, useEffectEvent } from "react";

import type { BillStatus } from "@/schemas/bill";

import { useBillEditor } from "./bill-editor";

/**
 * After a payment, moves the focus to where its bill is now. The Bayar that
 * opened the dialog is gone once the bill moves to the month's payments, and
 * the focus would fall to the page. `bills` are the caller's useBills data;
 * `target` names the element's id in them (null: the bill is not shown any
 * more, e.g. deleted in another tab; the main content takes the focus).
 *
 * The render that marks the bill paid already shows the bills as loaded
 * after the payment: usePayBill waits for that load before the dialog hears
 * of it, and useQuery reads its latest result on every render (a failed load
 * leaves the bill unpaid, with its Bayar). The same render closes the dialog,
 * but the page behind a modal dialog is inert until the dialog's own effect
 * closes it, so the focus moves in the next frame.
 *
 * After the toast's Urungkan, the focus went back to where it was, often the
 * paid name, which leaves when the bill is unpaid again: the focus falls to
 * the page. Only then does it move, to `target` (its Bayar), else the main
 * content; if it is anywhere else (moved on meanwhile, or a place that stays,
 * like the dashboard card's heading), it stays. usePayBill names the bill
 * once the bills have loaded again, so this render shows them unpaid.
 */
export function useFocusAfterPayment(
  bills: readonly BillStatus[] | undefined,
  target: (billId: string, bills: readonly BillStatus[]) => string | null,
) {
  const { paid, paying, clearPaid, unpaid, clearUnpaid } = useBillEditor();

  function focusBill(billId: string) {
    const id = bills ? target(billId, bills) : null;
    const element = id ? document.getElementById(id) : null;
    (element ?? document.getElementById("konten"))?.focus();
  }

  const moveFocus = useEffectEvent((billId: string) => {
    focusBill(billId);
    clearPaid();
  });

  useEffect(() => {
    if (!paid || paying) return;
    const frame = requestAnimationFrame(() => moveFocus(paid));
    return () => cancelAnimationFrame(frame);
  }, [paid, paying]);

  const findFocusAgain = useEffectEvent((billId: string) => {
    const active = document.activeElement;
    if (active === null || active === document.body) focusBill(billId);
    clearUnpaid();
  });

  useEffect(() => {
    if (unpaid) findFocusAgain(unpaid);
  }, [unpaid]);
}
