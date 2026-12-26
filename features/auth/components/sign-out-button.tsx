"use client";

import { useQueryClient } from "@tanstack/react-query";
import { LoaderCircle, LogOut } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { authClient } from "@/lib/auth-client";
import { replacePage } from "@/lib/replace-page";
import { useResetOnHide } from "@/lib/use-reset-on-hide";

type SignOutButtonProps = {
  /** "nav" looks like a sidebar item; "button" is a full secondary button. */
  appearance?: "button" | "nav";
};

/**
 * "Keluar": ends the session and opens the landing page with a full page load.
 * Going there with the router would keep the app pages in the DOM, hidden,
 * with the user's name and email (preserving-ui-state.md, "State and
 * authentication").
 */
export function SignOutButton({ appearance = "button" }: SignOutButtonProps) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  // Busy lasts until the landing page. If the user stops that page load and
  // moves on, the app shell may be hidden and shown again.
  useResetOnHide(() => setBusy(false));

  async function signOut() {
    setBusy(true);
    // Without a connection the client throws; that is a failure like any other.
    const { error } = await authClient
      .signOut()
      .catch((error: unknown) => ({ error }));
    if (error) {
      setBusy(false);
      toast.show({ message: "Gagal keluar. Coba lagi." });
      return;
    }
    // This page still works until the landing page arrives. A request under way
    // or a toast's Urungkan would now get a 401, and its redirect to /login
    // (lib/query-client.ts) would win over the landing page.
    queryClient.clear();
    toast.dismiss();
    replacePage("/");
  }

  if (appearance === "nav") {
    return (
      <button
        type="button"
        onClick={signOut}
        disabled={busy}
        aria-busy={busy || undefined}
        className="flex h-10 items-center gap-3 rounded-lg px-3 text-sm text-fg-muted transition-colors hover:bg-surface-muted hover:text-fg disabled:cursor-not-allowed disabled:opacity-50"
      >
        {/* Busy = disabled + spinner (DESIGN.md › States), in the icon's place. */}
        {busy ? (
          <LoaderCircle
            aria-hidden
            className="size-5 shrink-0 animate-spin"
            strokeWidth={1.75}
          />
        ) : (
          <LogOut aria-hidden className="size-5 shrink-0" strokeWidth={1.75} />
        )}
        Keluar
      </button>
    );
  }

  return (
    <Button variant="secondary" busy={busy} onClick={signOut}>
      Keluar
    </Button>
  );
}
