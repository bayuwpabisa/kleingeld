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
  /**
   * True when the delete of `deletedId` failed before the focus moved (an
   * optimistic delete the server refused): the item comes back and gets the
   * focus itself, since the control that held it went with it.
   */
  failed?: boolean;
};

/** The control a row marks with `data-focus-id`, inside the list. */
export function rowControl(root: HTMLElement | null, id: string | undefined) {
  if (root === null || id === undefined) return undefined;
  return Array.from(root.querySelectorAll<HTMLElement>("[data-focus-id]")).find(
    (element) => element.dataset.focusId === id,
  );
}

/**
 * Focuses `row`; without it (or when it cannot take the focus), the list's
 * first control (an empty state's action), else the page's main content.
 */
export function focusRowOrList(
  root: HTMLElement | null,
  row: HTMLElement | undefined,
) {
  row?.focus();
  if (row !== undefined && document.activeElement === row) return;
  const fallback =
    root?.querySelector<HTMLElement>(FOCUSABLE) ??
    document.getElementById("konten");
  fallback?.focus();
}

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
 *
 * A delete that fails before the focus moved (`failed`) brings the item
 * back; the focus then goes to the item itself. One that fails later leaves
 * the focus where it moved to.
 */
export function useFocusAfterDelete({
  ids,
  deletedId,
  onHandled,
  container,
  paused = false,
  failed = false,
}: Options) {
  // The order last seen while the deleted item, if any, was still shown.
  const shown = useRef<readonly string[]>([]);
  const order = ids.join("\n");

  // The move to make once the item is gone, or null for nothing (yet).
  const plan = useEffectEvent((): (() => void) | null => {
    if (deletedId === null || ids.includes(deletedId)) {
      shown.current = ids;
      if (deletedId === null || !failed || paused) return null;
      // Failed, and shown again.
      const back = deletedId;
      return () => {
        rowControl(container.current, back)?.focus();
        onHandled(back);
      };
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
    // Failed: the item comes back with the cache's rollback, which may show
    // after the failure; wait for it.
    if (failed) return null;
    const next =
      before.slice(index + 1).find((id) => ids.includes(id)) ??
      before
        .slice(0, index)
        .reverse()
        .find((id) => ids.includes(id));

    return () => {
      const root = container.current;
      focusRowOrList(root, rowControl(root, next));
      onHandled(deleted);
    };
  });

  useEffect(() => {
    const move = plan();
    if (move === null) return;
    const frame = requestAnimationFrame(move);
    return () => cancelAnimationFrame(frame);
  }, [order, deletedId, paused, failed]);
}
