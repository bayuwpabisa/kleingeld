"use client";

import type { RefObject } from "react";

import { useAppDispatch, useAppSelector } from "@/lib/store/hooks";
import { deletedHandled } from "@/lib/store/transaction-editor-slice";
import { useFocusAfterDelete } from "@/lib/use-focus-after-delete";

import { useFocusAfterTransactionRestore } from "./use-focus-after-transaction-restore";

/**
 * A transactions list's part of moving the focus after a delete: the id
 * comes from the editor slice (set when Hapus is confirmed, on desktop or on
 * the phone's edit page), and the list's rows mark their main control with
 * `data-focus-id`. See lib/use-focus-after-delete.ts. Its Urungkan too: every
 * list that moves the focus after a delete deals with the undo as well
 * (use-focus-after-transaction-restore.ts).
 */
export function useFocusAfterTransactionDelete(
  ids: readonly string[],
  container: RefObject<HTMLElement | null>,
) {
  const dispatch = useAppDispatch();
  const deletedId = useAppSelector(
    (state) => state.transactionEditor.deletedId,
  );
  // Set by useDeleteTransaction when the server fails the delete.
  const failed = useAppSelector((state) => state.transactionEditor.failed);
  useFocusAfterDelete({
    ids,
    deletedId,
    onHandled: (id) => dispatch(deletedHandled(id)),
    container,
    failed,
  });
  useFocusAfterTransactionRestore(container);
}
