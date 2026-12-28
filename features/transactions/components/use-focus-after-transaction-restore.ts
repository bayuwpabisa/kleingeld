"use client";

import { useEffect, type RefObject } from "react";

import { useAppDispatch, useAppSelector } from "@/lib/store/hooks";
import { restoredHandled } from "@/lib/store/transaction-editor-slice";
import { focusRowOrList, rowControl } from "@/lib/use-focus-after-delete";

/**
 * A transactions list's part of Urungkan after a delete. The focus goes back
 * to where it was before the toast took it, and that control may go when the
 * row comes back: the empty list's action ("Tambah transaksi", "Hapus
 * filter"), so the focus falls to the page. Once the undo has settled and the
 * lists have loaded again (`restored` in the editor slice, set by
 * useDeleteTransaction), a lost focus goes to the row that came back, else
 * to the list's first control or the main content. A focus that was not lost
 * (on the row next to the deleted one, or moved on meanwhile) stays.
 *
 * The rows carry the server's id by then, so there is no temporary row to
 * focus. `restored` is set as soon as the lists are back, before TanStack
 * Query tells the list itself (it does so a task later). The row is in the
 * DOM all the same, because this hook sits in the component that reads the
 * list's query: the render this state starts reads the new rows, and the
 * effect runs after that render. So keep it there, not in a child.
 *
 * A list hidden by <Activity> runs no effects; it deals with the undo when
 * it shows again, by the same rule.
 */
export function useFocusAfterTransactionRestore(
  container: RefObject<HTMLElement | null>,
) {
  const dispatch = useAppDispatch();
  const restored = useAppSelector((state) => state.transactionEditor.restored);

  useEffect(() => {
    if (restored === null) return;
    const active = document.activeElement;
    if (active === null || active === document.body) {
      const root = container.current;
      focusRowOrList(root, rowControl(root, restored.id ?? undefined));
    }
    dispatch(restoredHandled());
  }, [restored, container, dispatch]);
}
