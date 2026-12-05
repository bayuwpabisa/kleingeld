import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { buttonClasses } from "@/components/ui/button";

export const metadata: Metadata = { title: "Halaman tidak ditemukan" };

/**
 * Every URL the app does not have. A Server Component with links only: Next
 * sends the root not-found with every page, so it must stay small. The main
 * keeps the skip links' target id, like the other pages.
 */
export default function NotFound() {
  return (
    <main
      id="konten"
      tabIndex={-1}
      className="flex flex-1 flex-col justify-center px-5 py-12 outline-none"
    >
      <div className="mx-auto flex w-full max-w-sm flex-col items-center gap-8 text-center">
        <Link href="/" className="rounded-lg">
          <Logo />
        </Link>
        <div className="flex flex-col gap-2">
          <p className="text-sm font-medium text-fg-muted">404</p>
          <h1 className="text-3xl font-semibold tracking-[-0.02em] text-balance">
            Halaman tidak ditemukan
          </h1>
          <p className="text-fg-muted">
            Alamat ini tidak ada atau sudah dipindahkan. Cek lagi alamatnya,
            atau lanjutkan dari salah satu halaman berikut.
          </p>
        </div>
        <div className="flex flex-col items-center gap-4">
          <Link href="/dashboard" className={buttonClasses()}>
            Buka Dashboard
          </Link>
          <Link
            href="/"
            className="inline-flex items-center gap-2 rounded text-sm text-fg-muted hover:text-fg"
          >
            <ArrowLeft aria-hidden className="size-4" />
            Kembali ke beranda
          </Link>
        </div>
      </div>
    </main>
  );
}
