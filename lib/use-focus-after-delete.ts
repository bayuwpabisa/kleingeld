import { useEffect, useEffectEvent, useRef, type RefObject } from "react";

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

type Options = {
  /** The ids the list shows, in their order on screen. */
  ids: readonly string[];
  /** The item just deleted, until the focus has moved (null: none). */
  deletedId: string | null;
  /** Called once per deleted id, to forget it (it was handled or not ours). */
  onHandled: (id: string) => void;
  /** The list's element: its rows mark their main control `data-focus-id`. */
  container: RefObject<HTMLElement | null>;
  /**
   * True while a modal dialog still covers the list (a delete that waits for
   * the server): the item may already be gone, but the page behind the
   * dialog cannot take the focus, so the move waits until this is false.
   */
  paused?: boolean;
};

/**
 * After a delete, moves the focus to the item that now takes the deleted
 * one's place (the next one still shown, else the one before), or to the
 * list's first control when nothing is left (an empty state's action), or to
 * the page's main content. Without it the focus falls to the page when the
 * row that held it disappears, and Tab starts over from the top (audit F4).
 *
 * The place comes from the order the list last showed while the item was
 * still there, so it does not matter whether the dialog closes before or
 * after the row goes, or whether a refetch drops more rows meanwhile. A list
 * hidden by <Activity> (phones delete on the edit page) runs no effects, so it
 * moves the focus when it shows again. The page behind a modal dialog stays
 * inert until the dialog's own effect closes it, so the focus moves in the
 * next frame. Rows are found by `data-focus-id` inside `container`, not by
 * element id: a hidden page keeps its DOM, ids included.
 */
export function useFocusAfterDelete({
  ids,
  deletedId,
  onHandled,
  container,
  paused = false,
}: Options) {
  // The order last seen while the deleted item, if any, was still shown.
  const shown = useRef<readonly string[]>([]);
  const order = ids.join("\n");

  // The move to make once the item is gone, or null for nothing (yet).
  const plan = useEffectEvent((): (() => void) | null => {
    if (deletedId === null || ids.includes(deletedId)) {
      shown.current = ids;
      return null;
    }
    // Gone, but `shown` keeps the order from before, for when it resumes.
    if (paused) return null;
    const deleted = deletedId;
    const before = shown.current;
    const index = before.indexOf(deleted);
    if (index === -1) {
      // Not this list's item: forget it, so it cannot move the focus later.
      onHandled(deleted);
      return null;
    }
    const next =
      before.slice(index + 1).find((id) => ids.includes(id)) ??
      before
        .slice(0, index)
        .reverse()
        .find((id) => ids.includes(id));

    return () => {
      const root = container.current;
      const row =
        next === undefined || root === null
          ? undefined
          : Array.from(
              root.querySelectorAll<HTMLElement>("[data-focus-id]"),
            ).find((element) => element.dataset.focusId === next);
      row?.focus();
      if (row === undefined || document.activeElement !== row) {
        const fallback =
          root?.querySelector<HTMLElement>(FOCUSABLE) ??
          document.getElementById("konten");
        fallback?.focus();
      }
      onHandled(deleted);
    };
  });

  useEffect(() => {
    const move = plan();
    if (move === null) return;
    const frame = requestAnimationFrame(move);
    return () => cancelAnimationFrame(frame);
  }, [order, deletedId, paused]);
}
