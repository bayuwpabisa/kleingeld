"use client";

import { CircleAlert } from "lucide-react";
import { useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { CategoryIcon } from "@/components/ui/category-icon";
import { Dialog, DialogActions } from "@/components/ui/dialog";
import { ErrorState } from "@/components/ui/error-state";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { ApiError } from "@/lib/api/client";
import { formatRupiah } from "@/lib/money";
import type { CategoryDto, CategoryUsage } from "@/schemas/category";

import { useCategories } from "../api/use-categories";
import { useCategoryUsage } from "../api/use-category-usage";
import { useDeleteCategory } from "../api/use-delete-category";
import { usageCount } from "../category-usage-text";
import { useCategoryEditor } from "./category-editor";
import { categoryTypeLabel } from "./category-types";

/**
 * "Hapus kategori ini?", opened through CategoryEditorProvider. It loads
 * what the category is used for, then shows one of four cases: unused
 * (Hapus), used (pick a replacement of the same type, then "Pindahkan dan
 * hapus"), with a budget (which goes too), or the last of its type (it
 * stays). Not optimistic: the confirm button stays busy until the server
 * answers; a refusal shows here and the usage loads again.
 */
export function DeleteCategoryDialog() {
  const { deleting, closeDelete } = useCategoryEditor();
  return (
    <Dialog
      open={deleting !== null}
      onOpenChange={(open) => {
        if (!open) closeDelete();
      }}
      title="Hapus kategori ini?"
    >
      {/* Mounted only while open, so every opening starts afresh. */}
      {deleting && <DeleteCategory key={deleting.id} category={deleting} />}
    </Dialog>
  );
}

function DeleteCategory({ category }: { category: CategoryDto }) {
  const { closeDelete, markDeleted, clearDeleted } = useCategoryEditor();
  const usage = useCategoryUsage(category.id);
  const categories = useCategories();
  const remove = useDeleteCategory();
  const [moveTo, setMoveTo] = useState("");
  const [moveToError, setMoveToError] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const replacement = useRef<HTMLSelectElement>(null);
  const type = categoryTypeLabel[category.type].toLowerCase();

  function showFailure(error: unknown) {
    clearDeleted();
    if (error instanceof ApiError && error.status < 500) {
      // 409: the category changed since the dialog opened (a new use, or
      // the others of its type are gone); show what holds now.
      if (error.status === 409) void usage.refetch();
      const onReplacement = error.fieldErrors.moveTo?.[0];
      if (onReplacement) setMoveToError(onReplacement);
      else setFailure(error.formErrors[0] ?? error.message);
      return;
    }
    setFailure("Kategori gagal dihapus. Periksa koneksi lalu coba lagi.");
  }

  function confirm(used: boolean) {
    if (used && moveTo === "") {
      setMoveToError("Pilih kategori pengganti");
      replacement.current?.focus();
      return;
    }
    setFailure(null);
    setMoveToError(null);
    // Once its row is gone, the row in its place gets the focus.
    markDeleted(category.id);
    remove.mutate(
      { category, moveTo: used ? moveTo : undefined },
      { onSuccess: closeDelete, onError: showFailure },
    );
  }

  let content;
  let actions;
  const cancel = (
    <Button variant="secondary" onClick={closeDelete}>
      Batal
    </Button>
  );

  if (usage.data?.lastOfType) {
    content = (
      <p>
        Ini satu-satunya kategori {type}. Tambah kategori {type} lain dulu
        sebelum menghapusnya.
      </p>
    );
    actions = (
      <Button variant="secondary" onClick={closeDelete}>
        Oke
      </Button>
    );
  } else if (usage.data) {
    const count = usageCount(usage.data);
    const choices = (categories.data ?? []).filter(
      (other) => other.type === category.type && other.id !== category.id,
    );
    content = (
      <>
        {count ? (
          <>
            <p>Dipakai {count}.</p>
            <Select
              ref={replacement}
              label="Pindahkan ke"
              placeholder="Pilih kategori"
              required
              value={moveTo}
              onChange={(event) => {
                setMoveTo(event.target.value);
                setMoveToError(null);
              }}
              error={moveToError ?? undefined}
            >
              {choices.map((choice) => (
                <option key={choice.id} value={choice.id}>
                  {choice.name}
                </option>
              ))}
            </Select>
            <p className="text-fg-muted">
              Transaksi dan tagihannya dipindah ke kategori itu. Tindakan ini
              tidak bisa diurungkan.
            </p>
          </>
        ) : (
          <p>Kategori ini belum dipakai transaksi atau tagihan.</p>
        )}
        <BudgetNote usage={usage.data} />
        <Failure message={count ? null : moveToError} />
        <Failure message={failure} />
      </>
    );
    actions = (
      <>
        {cancel}
        <Button
          variant="danger"
          busy={remove.isPending}
          onClick={() => confirm(count !== null)}
        >
          {count ? "Pindahkan dan hapus" : "Hapus"}
        </Button>
      </>
    );
  } else if (usage.isError) {
    content = (
      <ErrorState
        bare
        message="Pemakaian kategori gagal dimuat. Periksa koneksi lalu coba lagi."
        onRetry={() => usage.refetch()}
        retrying={usage.isFetching}
      />
    );
    actions = cancel;
  } else {
    content = (
      <div aria-busy="true" className="flex flex-col gap-2">
        <p role="status" className="sr-only">
          Memuat pemakaian kategori…
        </p>
        <Skeleton className="h-6 w-3/4" />
        <Skeleton className="h-6 w-1/2" />
      </div>
    );
    actions = (
      <>
        {cancel}
        <Button variant="danger" disabled>
          Hapus
        </Button>
      </>
    );
  }

  return (
    <>
      <div className="flex items-center gap-3 border-b border-border pb-4">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-surface-muted text-fg-muted">
          <CategoryIcon name={category.icon} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate" title={category.name}>
            {category.name}
          </p>
          <p className="text-sm text-fg-muted">
            {categoryTypeLabel[category.type]} ·{" "}
            {category.isDefault ? "Bawaan" : "Buatan sendiri"}
          </p>
        </div>
      </div>
      <div className="flex flex-col gap-4">{content}</div>
      <DialogActions>{actions}</DialogActions>
    </>
  );
}

function BudgetNote({ usage }: { usage: CategoryUsage }) {
  if (usage.budget === null) return null;
  return (
    <p className="text-fg-muted">
      Budget Rp{formatRupiah(usage.budget)} untuk kategori ini ikut dihapus.
    </p>
  );
}

function Failure({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p role="alert" className="flex items-start gap-1.5 text-sm text-danger">
      <CircleAlert
        aria-hidden
        className="mt-0.5 size-4 shrink-0"
        strokeWidth={1.75}
      />
      {message}
    </p>
  );
}
