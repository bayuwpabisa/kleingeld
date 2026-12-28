import { act, screen } from "@testing-library/react";
import { Activity, useRef } from "react";

import type { AppStore } from "@/lib/store/store";
import { restoreSettled } from "@/lib/store/transaction-editor-slice";
import { renderWithProviders } from "@/test/render-with-providers";

import { useFocusAfterTransactionRestore } from "./use-focus-after-transaction-restore";

type ListProps = {
  ids: string[];
  /** What the empty list offers instead of rows (e.g. "Tambah"). */
  emptyAction?: boolean;
};

/** A list whose rows are "Ubah <id>" buttons, inside the page's main. */
function List({ ids, emptyAction = true }: ListProps) {
  const container = useRef<HTMLDivElement>(null);
  useFocusAfterTransactionRestore(container);
  return (
    <div ref={container}>
      {ids.length === 0 && emptyAction && <button type="button">Tambah</button>}
      {ids.map((id) => (
        <button key={id} type="button" data-focus-id={id}>
          Ubah {id}
        </button>
      ))}
    </div>
  );
}

function page(props: ListProps, mode: "visible" | "hidden" = "visible") {
  return (
    <>
      <button type="button">Di tempat lain</button>
      <main id="konten" tabIndex={-1}>
        <Activity mode={mode}>
          <List {...props} />
        </Activity>
      </main>
    </>
  );
}

const ubah = (id: string) => screen.getByRole("button", { name: `Ubah ${id}` });
const elsewhere = () => screen.getByRole("button", { name: "Di tempat lain" });
const restored = (store: AppStore) =>
  store.getState().transactionEditor.restored;

/** Urungkan went through (or failed: null) and the lists have loaded again. */
function settle(store: AppStore, id: string | null) {
  act(() => {
    store.dispatch(restoreSettled(id));
  });
}

// The focus was on a control that went when the row came back (the empty
// list's action, or the toast's own button); it lies on the page now.
describe("useFocusAfterTransactionRestore", () => {
  it("gives the lost focus to the row that came back", () => {
    const { store } = renderWithProviders(page({ ids: ["a", "b", "c"] }));
    expect(document.body).toHaveFocus();

    settle(store, "b");

    expect(ubah("b")).toHaveFocus();
    expect(restored(store)).toBeNull();
  });

  // The person moved on while waiting for the server, or the focus sits on
  // something that stayed (the row next to the deleted one).
  it("leaves a focus that was not lost where it is", () => {
    const { store } = renderWithProviders(page({ ids: ["a", "b"] }));
    elsewhere().focus();

    settle(store, "b");

    expect(elsewhere()).toHaveFocus();
    expect(restored(store)).toBeNull();
  });

  // Another page, sort or filter than the list shown.
  it("goes to the list's first control when the row is not shown", () => {
    const { store } = renderWithProviders(page({ ids: ["a", "c"] }));

    settle(store, "b");

    expect(ubah("a")).toHaveFocus();
    expect(restored(store)).toBeNull();
  });

  it("goes to the page's main content when the list has no control", () => {
    const { store } = renderWithProviders(
      page({ ids: [], emptyAction: false }),
    );

    settle(store, "b");

    expect(screen.getByRole("main")).toHaveFocus();
    expect(restored(store)).toBeNull();
  });

  // The optimistic row went again, and the empty list's action is back.
  it("goes to the list's first control when the undo failed", () => {
    const { store } = renderWithProviders(page({ ids: [] }));

    settle(store, null);

    expect(screen.getByRole("button", { name: "Tambah" })).toHaveFocus();
    expect(restored(store)).toBeNull();
  });

  it("leaves the focus alone when the undo failed and it was not lost", () => {
    const { store } = renderWithProviders(page({ ids: [] }));
    elsewhere().focus();

    settle(store, null);

    expect(elsewhere()).toHaveFocus();
    expect(restored(store)).toBeNull();
  });

  // A list hidden by <Activity> runs no effects; it deals with the undo when
  // it shows again, by the same rule.
  describe("on a hidden list", () => {
    it("waits until the list shows, then gives it the lost focus", () => {
      const { store, rerender } = renderWithProviders(
        page({ ids: ["a", "b"] }, "hidden"),
      );

      settle(store, "b");
      expect(document.body).toHaveFocus();
      expect(restored(store)).toStrictEqual({ id: "b" });

      rerender(page({ ids: ["a", "b"] }, "visible"));

      expect(ubah("b")).toHaveFocus();
      expect(restored(store)).toBeNull();
    });

    it("leaves a focus that was not lost when the list shows", () => {
      const { store, rerender } = renderWithProviders(
        page({ ids: ["a", "b"] }, "hidden"),
      );
      settle(store, "b");
      elsewhere().focus();

      rerender(page({ ids: ["a", "b"] }, "visible"));

      expect(elsewhere()).toHaveFocus();
      expect(restored(store)).toBeNull();
    });
  });
});
