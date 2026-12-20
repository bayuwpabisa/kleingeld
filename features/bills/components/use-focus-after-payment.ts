import { useEffect, useEffectEvent } from "react";

import type { BillStatus } from "@/schemas/bill";

import { useBillEditor } from "./bill-editor";

/**
 * After a payment, moves the focus to where its bill is now. The Bayar that
 * opened the dialog is gone once the bill moves to the month's payments, and
 * the focus would fall to the page. `bills` are the caller's useBills data;
 * `target` names the element's id in them (null: leave the focus).
 *
 * The render that marks the bill paid already shows the bills as loaded
 * after the payment: usePayBill waits for that load before the dialog hears
 * of it, and useQuery reads its latest result on every render (a failed load
 * leaves the bill unpaid, with its Bayar). The same render closes the dialog,
 * but the page behind a modal dialog is inert until the dialog's own effect
 * closes it, so the focus moves in the next frame.
 */
export function useFocusAfterPayment(
  bills: readonly BillStatus[] | undefined,
  target: (billId: string, bills: readonly BillStatus[]) => string | null,
) {
  const { paid, paying, clearPaid } = useBillEditor();

  const moveFocus = useEffectEvent((billId: string) => {
    const id = bills ? target(billId, bills) : null;
    if (id) document.getElementById(id)?.focus();
    clearPaid();
  });

  useEffect(() => {
    if (!paid || paying) return;
    const frame = requestAnimationFrame(() => moveFocus(paid));
    return () => cancelAnimationFrame(frame);
  }, [paid, paying]);
}
