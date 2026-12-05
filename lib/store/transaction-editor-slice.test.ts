import { makeStore } from "./store";
import {
  deleteClosed,
  deleteConfirmed,
  deletedHandled,
  deleteRequested,
  editorClosed,
  editorOpened,
} from "./transaction-editor-slice";

const state = (store: ReturnType<typeof makeStore>) =>
  store.getState().transactionEditor;

describe("transaction editor slice", () => {
  it("starts with everything closed", () => {
    expect(state(makeStore())).toEqual({
      editor: { mode: "closed" },
      deleteId: null,
      deletedId: null,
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
    });

    store.dispatch(deletedHandled("t1"));
    expect(state(store).deletedId).toBeNull();
  });

  it("keeps a newer delete when an older one is handled", () => {
    const store = makeStore();
    store.dispatch(deleteConfirmed("t1"));
    store.dispatch(deleteConfirmed("t2"));

    store.dispatch(deletedHandled("t1"));

    expect(state(store).deletedId).toBe("t2");
  });
});
