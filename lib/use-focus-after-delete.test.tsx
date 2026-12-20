import { render, screen, waitFor } from "@testing-library/react";
import { Activity, useRef } from "react";

import { nextFrame } from "@/test/next-frame";

import { useFocusAfterDelete } from "./use-focus-after-delete";

type ListProps = {
  ids: string[];
  deletedId: string | null;
  onHandled: (id: string) => void;
  /** What the empty list offers instead of rows (e.g. "Tambah"). */
  emptyAction?: boolean;
  paused?: boolean;
  failed?: boolean;
};

/** A list whose rows are "Ubah <id>" buttons, inside the page's main. */
function List({
  ids,
  deletedId,
  onHandled,
  emptyAction = true,
  paused,
  failed,
}: ListProps) {
  const container = useRef<HTMLDivElement>(null);
  useFocusAfterDelete({
    ids,
    deletedId,
    onHandled,
    container,
    paused,
    failed,
  });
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
    <main id="konten" tabIndex={-1}>
      <Activity mode={mode}>
        <List {...props} />
      </Activity>
    </main>
  );
}

const ubah = (id: string) => screen.getByRole("button", { name: `Ubah ${id}` });

describe("useFocusAfterDelete", () => {
  it("waits while the deleted item is still shown, then focuses the one in its place", async () => {
    const onHandled = jest.fn();
    const { rerender } = render(
      page({ ids: ["a", "b", "c"], deletedId: null, onHandled }),
    );
    rerender(page({ ids: ["a", "b", "c"], deletedId: "b", onHandled }));
    await nextFrame();
    expect(document.body).toHaveFocus();
    expect(onHandled).not.toHaveBeenCalled();

    rerender(page({ ids: ["a", "c"], deletedId: "b", onHandled }));

    await waitFor(() => expect(ubah("c")).toHaveFocus());
    expect(onHandled).toHaveBeenCalledTimes(1);
    expect(onHandled).toHaveBeenCalledWith("b");
  });

  it("focuses the one before when the last item went", async () => {
    const onHandled = jest.fn();
    const { rerender } = render(
      page({ ids: ["a", "b", "c"], deletedId: "c", onHandled }),
    );

    rerender(page({ ids: ["a", "b"], deletedId: "c", onHandled }));

    await waitFor(() => expect(ubah("b")).toHaveFocus());
  });

  // A refetch may drop more than the deleted row (another page's change).
  it("skips the items after it that are gone too", async () => {
    const onHandled = jest.fn();
    const { rerender } = render(
      page({ ids: ["a", "b", "c", "d"], deletedId: "b", onHandled }),
    );

    rerender(page({ ids: ["a", "d"], deletedId: "b", onHandled }));

    await waitFor(() => expect(ubah("d")).toHaveFocus());
  });

  it("focuses the list's first control once it is empty", async () => {
    const onHandled = jest.fn();
    const { rerender } = render(
      page({ ids: ["a"], deletedId: "a", onHandled }),
    );

    rerender(page({ ids: [], deletedId: "a", onHandled }));

    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Tambah" })).toHaveFocus(),
    );
    expect(onHandled).toHaveBeenCalledWith("a");
  });

  it("focuses the page's main content when the list has no control left", async () => {
    const onHandled = jest.fn();
    const { rerender } = render(
      page({ ids: ["a"], deletedId: "a", onHandled, emptyAction: false }),
    );

    rerender(page({ ids: [], deletedId: "a", onHandled, emptyAction: false }));

    await waitFor(() => expect(screen.getByRole("main")).toHaveFocus());
  });

  // Another list (e.g. a hidden page's) may have shown it; this one only
  // forgets it, so it cannot move the focus later.
  it("leaves the focus alone when the item was never in this list", () => {
    const onHandled = jest.fn();
    const { rerender } = render(
      page({ ids: ["a", "b"], deletedId: null, onHandled }),
    );

    rerender(page({ ids: ["a", "b"], deletedId: "x", onHandled }));

    expect(onHandled).toHaveBeenCalledWith("x");
    expect(document.body).toHaveFocus();
  });

  // Phones delete on the edit page; the list is hidden meanwhile and moves
  // the focus when it shows again.
  it("waits until a hidden list shows again", async () => {
    const onHandled = jest.fn();
    const { rerender } = render(
      page({ ids: ["a", "b", "c"], deletedId: null, onHandled }),
    );
    rerender(
      page({ ids: ["a", "b", "c"], deletedId: null, onHandled }, "hidden"),
    );
    rerender(page({ ids: ["a", "c"], deletedId: "b", onHandled }, "hidden"));
    await nextFrame();
    expect(onHandled).not.toHaveBeenCalled();

    rerender(page({ ids: ["a", "c"], deletedId: "b", onHandled }));

    await waitFor(() => expect(ubah("c")).toHaveFocus());
  });

  // Budgets and bills delete behind a modal confirmation, which may still be
  // open when the item goes; the page behind it cannot take the focus.
  it("waits while paused, then focuses the one in its place", async () => {
    const onHandled = jest.fn();
    const { rerender } = render(
      page({ ids: ["a", "b", "c"], deletedId: "b", onHandled, paused: true }),
    );
    rerender(
      page({ ids: ["a", "c"], deletedId: "b", onHandled, paused: true }),
    );
    await nextFrame();
    expect(document.body).toHaveFocus();
    expect(onHandled).not.toHaveBeenCalled();

    rerender(page({ ids: ["a", "c"], deletedId: "b", onHandled }));

    await waitFor(() => expect(ubah("c")).toHaveFocus());
    expect(onHandled).toHaveBeenCalledWith("b");
  });

  // An optimistic delete that the server refused before the focus moved:
  // the item comes back, and its own control gets the focus (the one that
  // held it went with the row).
  describe("when the delete failed", () => {
    /** A miss fails fast, as an assertion (waitFor's 5 s is the test's own). */
    const expectFocusOn = (element: () => HTMLElement) =>
      waitFor(() => expect(element()).toHaveFocus(), { timeout: 1000 });

    it("waits for the item to come back, then focuses it", async () => {
      const onHandled = jest.fn();
      const { rerender } = render(
        page({ ids: ["a", "b", "c"], deletedId: "b", onHandled }),
      );
      rerender(page({ ids: ["a", "c"], deletedId: "b", onHandled }));
      rerender(
        page({ ids: ["a", "c"], deletedId: "b", onHandled, failed: true }),
      );
      await nextFrame();
      expect(document.body).toHaveFocus();
      expect(onHandled).not.toHaveBeenCalled();

      rerender(
        page({ ids: ["a", "b", "c"], deletedId: "b", onHandled, failed: true }),
      );

      await expectFocusOn(() => ubah("b"));
      expect(onHandled).toHaveBeenCalledTimes(1);
      expect(onHandled).toHaveBeenCalledWith("b");
    });

    it("focuses the item when it was back before the failure was known", async () => {
      const onHandled = jest.fn();
      const { rerender } = render(
        page({ ids: ["a", "b", "c"], deletedId: "b", onHandled }),
      );
      rerender(page({ ids: ["a", "c"], deletedId: "b", onHandled }));
      rerender(page({ ids: ["a", "b", "c"], deletedId: "b", onHandled }));

      rerender(
        page({ ids: ["a", "b", "c"], deletedId: "b", onHandled, failed: true }),
      );

      await expectFocusOn(() => ubah("b"));
      expect(onHandled).toHaveBeenCalledWith("b");
    });

    it("leaves the focus alone when the item was never in this list", async () => {
      const onHandled = jest.fn();
      const { rerender } = render(
        page({ ids: ["a", "b"], deletedId: null, onHandled }),
      );

      rerender(
        page({ ids: ["a", "b"], deletedId: "x", onHandled, failed: true }),
      );
      await nextFrame();

      expect(onHandled).toHaveBeenCalledWith("x");
      expect(document.body).toHaveFocus();
    });
  });

  it("moves the focus once", async () => {
    const onHandled = jest.fn();
    const { rerender } = render(
      page({ ids: ["a", "b", "c"], deletedId: "b", onHandled }),
    );
    rerender(page({ ids: ["a", "c"], deletedId: "b", onHandled }));
    await waitFor(() => expect(ubah("c")).toHaveFocus());

    // The store forgets the id, then the list changes again.
    rerender(page({ ids: ["a", "c"], deletedId: null, onHandled }));
    ubah("a").focus();
    rerender(page({ ids: ["a"], deletedId: null, onHandled }));
    await nextFrame();

    expect(ubah("a")).toHaveFocus();
    expect(onHandled).toHaveBeenCalledTimes(1);
  });
});
