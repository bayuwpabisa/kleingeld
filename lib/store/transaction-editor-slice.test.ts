import { makeStore } from "./store";
import {
  deleteClosed,
  deleteConfirmed,
  deletedHandled,
  deleteFailed,
  deleteRequested,
  editorClosed,
  editorOpened,
  restoredHandled,
  restoreSettled,
} from "./transaction-editor-slice";

const state = (store: ReturnType<typeof makeStore>) =>
  store.getState().transactionEditor;

describe("transaction editor slice", () => {
  it("starts with everything closed", () => {
    expect(state(makeStore())).toEqual({
      editor: { mode: "closed" },
      deleteId: null,
      deletedId: null,
      failed: false,
      restored: null,
    });
  });

  it("opens the form to add or to edit one transaction", () => {
    const store = makeStore();
    store.dispatch(editorOpened({ mode: "create" }));
    expect(state(store).editor).toEqual({ mode: "create" });

    store.dispatch(editorOpened({ mode: "edit", id: "t1" }));
    expect(state(store).editor).toEqual({ mode: "edit", id: "t1" });

    store.dispatch(editorClosed());
    expect(state(store).editor).toEqual({ mode: "closed" });
  });

  it("asks to confirm a delete, and moving there closes the form", () => {
    const store = makeStore();
    store.dispatch(editorOpened({ mode: "edit", id: "t1" }));

    store.dispatch(deleteRequested("t1"));
    expect(state(store)).toEqual({
      editor: { mode: "closed" },
      deleteId: "t1",
      deletedId: null,
      failed: false,
      restored: null,
    });

    store.dispatch(deleteClosed());
    expect(state(store).deleteId).toBeNull();
  });

  // The list moves the focus to the row in the deleted one's place
  // (lib/use-focus-after-delete.ts), then forgets the id.
  it("remembers a confirmed delete until the list has moved the focus", () => {
    const store = makeStore();
    store.dispatch(deleteRequested("t1"));

    store.dispatch(deleteConfirmed("t1"));
    expect(state(store)).toEqual({
      editor: { mode: "closed" },
      deleteId: null,
      deletedId: "t1",
      failed: false,
      restored: null,
    });

    store.dispatch(deletedHandled("t1"));
    expect(state(store).deletedId).toBeNull();
  });

  // Failed before the focus moved: the row comes back, and the list gives
  // the focus to that row itself.
  it("remembers that a delete failed until the list has moved the focus", () => {
    const store = makeStore();
    store.dispatch(deleteConfirmed("t1"));

    store.dispatch(deleteFailed("t1"));
    expect(state(store)).toMatchObject({ deletedId: "t1", failed: true });

    store.dispatch(deletedHandled("t1"));
    expect(state(store)).toMatchObject({ deletedId: null, failed: false });
  });

  // The focus already went to the row in its place; it stays there.
  it("ignores a failure that comes after the focus has moved", () => {
    const store = makeStore();
    store.dispatch(deleteConfirmed("t1"));
    store.dispatch(deletedHandled("t1"));

    store.dispatch(deleteFailed("t1"));

    expect(state(store)).toMatchObject({ deletedId: null, failed: false });
  });

  it("ignores the failure of another delete than the one remembered", () => {
    const store = makeStore();
    store.dispatch(deleteConfirmed("t2"));

    store.dispatch(deleteFailed("t1"));

    expect(state(store)).toMatchObject({ deletedId: "t2", failed: false });
  });

  // "Coba lagi" confirms the same delete again.
  it("starts a new delete without the last one's failure", () => {
    const store = makeStore();
    store.dispatch(deleteConfirmed("t1"));
    store.dispatch(deleteFailed("t1"));

    store.dispatch(deleteConfirmed("t1"));

    expect(state(store)).toMatchObject({ deletedId: "t1", failed: false });
  });

  it("keeps a newer delete when an older one is handled", () => {
    const store = makeStore();
    store.dispatch(deleteConfirmed("t1"));
    store.dispatch(deleteConfirmed("t2"));

    store.dispatch(deletedHandled("t1"));

    expect(state(store).deletedId).toBe("t2");
  });

  // Urungkan after a delete: once the lists have loaded again, the list shown
  // gives the focus to the row that came back, if the focus was lost
  // (features/transactions/components/use-focus-after-transaction-restore.ts).
  it("remembers a settled undo until a list has dealt with the focus", () => {
    const store = makeStore();

    store.dispatch(restoreSettled("t9"));
    expect(state(store).restored).toStrictEqual({ id: "t9" });

    store.dispatch(restoredHandled());
    expect(state(store).restored).toBeNull();
  });

  it("remembers a failed undo without an id", () => {
    const store = makeStore();

    store.dispatch(restoreSettled(null));

    expect(state(store).restored).toStrictEqual({ id: null });
  });
});
