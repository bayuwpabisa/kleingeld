import { createSlice, type PayloadAction } from "@reduxjs/toolkit";

// Which transaction dialog is open on desktop (the form, or the delete
// confirmation), so any page or button can open it. Only ids and modes live
// here; the transactions themselves stay in TanStack Query.

export type EditorTarget = { mode: "create" } | { mode: "edit"; id: string };

type TransactionEditorState = {
  editor: { mode: "closed" } | EditorTarget;
  /** The transaction waiting for "Hapus transaksi ini?", if any. */
  deleteId: string | null;
  /**
   * The transaction just deleted, until the list that showed it has moved
   * the focus to the row in its place (lib/use-focus-after-delete.ts).
   */
  deletedId: string | null;
  /**
   * The delete of `deletedId` failed before the focus moved: the row comes
   * back, and the list gives the focus to that row itself.
   */
  failed: boolean;
  /**
   * A delete's Urungkan has settled and the lists have loaded again, with
   * the id of the row that came back (null: the undo failed), until a list
   * shown has dealt with the focus (use-focus-after-transaction-restore.ts).
   */
  restored: { id: string | null } | null;
};

const initialState: TransactionEditorState = {
  editor: { mode: "closed" },
  deleteId: null,
  deletedId: null,
  failed: false,
  restored: null,
};

const transactionEditorSlice = createSlice({
  name: "transactionEditor",
  initialState,
  reducers: {
    editorOpened(state, action: PayloadAction<EditorTarget>) {
      state.editor = action.payload;
    },
    editorClosed(state) {
      state.editor = { mode: "closed" };
    },
    /** From a row or from the form: the form closes, the confirmation opens. */
    deleteRequested(state, action: PayloadAction<string>) {
      state.editor = { mode: "closed" };
      state.deleteId = action.payload;
    },
    deleteClosed(state) {
      state.deleteId = null;
    },
    /**
     * Hapus pressed (dialog or phone sheet), or "Coba lagi" after a failed
     * delete: the confirmation closes.
     */
    deleteConfirmed(state, action: PayloadAction<string>) {
      state.deleteId = null;
      state.deletedId = action.payload;
      state.failed = false;
    },
    /**
     * The server failed the delete. Once the focus has moved (the id is
     * forgotten), it stays on the row in the deleted one's place.
     */
    deleteFailed(state, action: PayloadAction<string>) {
      if (state.deletedId === action.payload) state.failed = true;
    },
    /** The focus has moved, or no list shown had the row. */
    deletedHandled(state, action: PayloadAction<string>) {
      if (state.deletedId === action.payload) {
        state.deletedId = null;
        state.failed = false;
      }
    },
    /** From useDeleteTransaction, after the undo's refetch. */
    restoreSettled(state, action: PayloadAction<string | null>) {
      state.restored = { id: action.payload };
    },
    restoredHandled(state) {
      state.restored = null;
    },
  },
});

export const transactionEditorReducer = transactionEditorSlice.reducer;
export const {
  editorOpened,
  editorClosed,
  deleteRequested,
  deleteClosed,
  deleteConfirmed,
  deleteFailed,
  deletedHandled,
  restoreSettled,
  restoredHandled,
} = transactionEditorSlice.actions;
