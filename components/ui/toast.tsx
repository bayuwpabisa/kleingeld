"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FocusEvent,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import { X } from "lucide-react";

import { useAppDispatch, useAppSelector } from "@/lib/store/hooks";
import {
  dismissToast,
  runToastAction,
  showToast,
  type CurrentToast,
  type ToastOptions,
} from "@/lib/store/toast-slice";

export type { ToastOptions };

const DURATION_MS = 4000;

/** Moves focus into the toast from anywhere (Radix's key). */
const SHORTCUT = "F8";

type ToastApi = {
  /** Shows a toast, replacing the one on screen. */
  show: (options: ToastOptions) => void;
  dismiss: () => void;
};

/**
 * `show` and `dismiss` for the toast. The toast lives in the Redux store
 * (lib/store/toast-slice.ts), so use this inside the app providers.
 */
export function useToast(): ToastApi {
  const dispatch = useAppDispatch();
  return useMemo(
    () => ({
      show: (options) => dispatch(showToast(options)),
      dismiss: () => dispatch(dismissToast()),
    }),
    [dispatch],
  );
}

/**
 * The toast area: a `role="status"` live region that is always in the page,
 * so screen readers announce each new message. Rendered once, by
 * app/providers.tsx.
 */
export function Toaster() {
  const toast = useAppSelector((state) => state.toast.current);

  return (
    // Bottom left on desktop, right of the sidebar when the page has one
    // (--sidebar-space). On phones 16px above the bottom nav when the page
    // has one (--bottom-nav-space), else the edge. Both: app/globals.css.
    <div
      role="status"
      aria-live="polite"
      aria-atomic="true"
      aria-label={`Notifikasi (${SHORTCUT})`}
      className="pointer-events-none fixed inset-x-5 bottom-[calc(var(--bottom-nav-space,0px)+1rem)] z-50 flex justify-center lg:inset-x-auto lg:bottom-6 lg:left-[calc(var(--sidebar-space,0px)+1.5rem)]"
    >
      {/* A new key per toast starts its timer and pause state fresh. */}
      {toast && <ToastItem key={toast.id} toast={toast} />}
    </div>
  );
}

/**
 * A toast without an action hides after 4 seconds; hovering it or moving
 * focus into it pauses the timer, and the full 4 seconds start again after.
 * A toast with an action ("Urungkan", "Coba lagi") stays until it is closed,
 * its action is used or another toast replaces it: from the keyboard or a
 * screen reader the action can take longer than 4 seconds to reach (WCAG
 * 2.2.1). Closing it while focus is inside sends focus back to where it was.
 *
 * The toast is the page's last element: F8 moves focus to its action (or to
 * Tutup without one) and Escape inside it closes it, so the focus can stay
 * where the user works, e.g. on the next row after a delete. Behind a modal
 * dialog the page is inert and F8 does nothing.
 */
function ToastItem({ toast }: { toast: CurrentToast }) {
  const dispatch = useAppDispatch();
  const [paused, setPaused] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  // Where focus was before it moved into the toast, to go back on close.
  const returnFocusTo = useRef<HTMLElement | null>(null);

  const restoreFocus = useCallback(() => {
    if (ref.current?.contains(document.activeElement)) {
      returnFocusTo.current?.focus();
    }
  }, []);

  const close = useCallback(() => {
    restoreFocus();
    dispatch(dismissToast(toast.id));
  }, [dispatch, restoreFocus, toast.id]);

  const hasAction = toast.actionLabel !== undefined;
  useEffect(() => {
    if (paused || hasAction) return;
    const timer = setTimeout(close, DURATION_MS);
    return () => clearTimeout(timer);
  }, [paused, hasAction, close]);

  useEffect(() => {
    function handleShortcut(event: KeyboardEvent) {
      if (
        event.key !== SHORTCUT ||
        event.ctrlKey ||
        event.altKey ||
        event.shiftKey ||
        event.metaKey
      ) {
        return;
      }
      // The button that names the key is the one it goes to.
      const target = ref.current?.querySelector<HTMLElement>(
        "[aria-keyshortcuts]",
      );
      if (!target) return;
      event.preventDefault();
      target.focus();
    }
    document.addEventListener("keydown", handleShortcut);
    return () => document.removeEventListener("keydown", handleShortcut);
  }, []);

  function handleKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape") close();
  }

  function handleFocus(event: FocusEvent<HTMLDivElement>) {
    setPaused(true);
    const from = event.relatedTarget;
    if (from instanceof HTMLElement && !event.currentTarget.contains(from)) {
      returnFocusTo.current = from;
    }
  }

  function handleBlur(event: FocusEvent<HTMLDivElement>) {
    if (!event.currentTarget.contains(event.relatedTarget)) setPaused(false);
  }

  return (
    // data-toast: while shown, the page keeps room for it (app/globals.css).
    // High contrast repaints its fill as the page's: a border frames it.
    <div
      ref={ref}
      data-toast
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={handleFocus}
      onBlur={handleBlur}
      onKeyDown={handleKeyDown}
      className="pointer-events-auto flex w-full max-w-md items-center gap-2 rounded-xl bg-fg py-2 pr-2 pl-4 text-sm text-canvas shadow-overlay lg:w-auto forced-colors:border"
    >
      <p className="min-w-0 flex-1 py-1">{toast.message}</p>
      {toast.actionLabel && (
        <>
          <button
            type="button"
            aria-keyshortcuts={SHORTCUT}
            onClick={() => {
              restoreFocus();
              dispatch(runToastAction(toast.id));
            }}
            className="inline-flex min-h-8 min-w-8 items-center justify-center rounded-lg px-2 font-medium text-canvas underline underline-offset-2"
          >
            {toast.actionLabel}
          </button>
          {/* Only where a keyboard is likely; the button says it to screen
              readers (aria-keyshortcuts). */}
          <kbd
            aria-hidden
            className="hidden rounded border px-1 font-sans text-xs lg:inline-block"
          >
            {SHORTCUT}
          </kbd>
        </>
      )}
      <button
        type="button"
        aria-label="Tutup"
        aria-keyshortcuts={hasAction ? undefined : SHORTCUT}
        onClick={close}
        className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg text-canvas opacity-80 hover:opacity-100"
      >
        <X aria-hidden className="size-4" strokeWidth={1.75} />
      </button>
    </div>
  );
}
