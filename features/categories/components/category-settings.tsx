"use client";

import { Pencil, Tags, Trash2, WifiOff } from "lucide-react";
import { useRef, useState, type ReactNode } from "react";

import { Card } from "@/components/ui/card";
import { CategoryIcon } from "@/components/ui/category-icon";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Skeleton } from "@/components/ui/skeleton";
import { useFocusAfterDelete } from "@/lib/use-focus-after-delete";
import type { CategoryDto } from "@/schemas/category";
import type { TransactionType } from "@/schemas/transaction";

import { useCategories } from "../api/use-categories";
import {
  AddCategoryButton,
  CategoryEditorProvider,
  useCategoryEditor,
} from "./category-editor";
import { CategoryFormDialog } from "./category-form";
import { CATEGORY_TYPE_OPTIONS } from "./category-types";
import { DeleteCategoryDialog } from "./delete-category-dialog";

const listName: Record<TransactionType, string> = {
  expense: "Kategori pengeluaran",
  income: "Kategori pemasukan",
};

/** As many rows as a new user's expense categories, so the height matches. */
const SKELETON_ROWS = 6;

/** A row's icon buttons: 44px on phones, 40px from lg (DESIGN.md). */
const rowActionClasses =
  "inline-flex size-11 shrink-0 items-center justify-center rounded-lg text-fg-muted hover:bg-surface-muted hover:text-fg lg:size-10";

/**
 * Pengaturan's Kategori card (wireframe 09): a tab per type and the user's
 * categories of that type, each with its icon and whether it came with the
 * account. "Tambah kategori" and each row's Ubah open the category form;
 * Hapus opens "Hapus kategori ini?".
 * The page hands the server's categories to the query cache, so they show
 * at once. The tab is local state: like a filter, it may stay while the page
 * is hidden; it moves to the type of a category just added.
 */
export function CategorySettings() {
  const [type, setType] = useState<TransactionType>("expense");
  const categories = useCategories();

  return (
    <CategoryEditorProvider>
      <CategoryCard
        type={type}
        onTypeChange={setType}
        action={<AddCategoryButton type={type} />}
      >
        <CategoryContent categories={categories} type={type} />
      </CategoryCard>
      <CategoryFormDialog onSaved={(category) => setType(category.type)} />
      <DeleteCategoryDialog />
    </CategoryEditorProvider>
  );
}

/** The same card with skeleton rows, for the page's Suspense fallback. */
export function CategorySettingsSkeleton() {
  return (
    <CategoryCard type="expense">
      <CategoryRowsSkeleton type="expense" />
    </CategoryCard>
  );
}

function CategoryCard({
  type,
  onTypeChange,
  action,
  children,
}: {
  type: TransactionType;
  /** Without it (the skeleton), the tab shows but does nothing yet. */
  onTypeChange?: (type: TransactionType) => void;
  /** "Tambah kategori"; the header keeps its height without it. */
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Card
      as="section"
      aria-labelledby="kategori"
      className="flex flex-col gap-4"
    >
      <div className="flex min-h-11 flex-wrap items-center justify-between gap-3 lg:min-h-10">
        <h2 id="kategori" className="text-lg font-semibold">
          Kategori
        </h2>
        {action}
      </div>
      <SegmentedControl
        legend="Tipe kategori"
        hideLegend
        name="category-type"
        options={CATEGORY_TYPE_OPTIONS}
        value={type}
        onChange={(next) => onTypeChange?.(next)}
      />
      {children}
    </Card>
  );
}

const NO_IDS: readonly string[] = [];

/** The tab's list, and where the focus goes after a row is deleted. */
function CategoryContent({
  categories,
  type,
}: {
  categories: ReturnType<typeof useCategories>;
  type: TransactionType;
}) {
  const content = useRef<HTMLDivElement>(null);
  const { deleting, deleted, clearDeleted } = useCategoryEditor();
  useFocusAfterDelete({
    ids:
      categories.data
        ?.filter((category) => category.type === type)
        .map((category) => category.id) ?? NO_IDS,
    deletedId: deleted,
    onHandled: clearDeleted,
    container: content,
    // The dialog stays open until the categories have loaded again.
    paused: deleting !== null,
  });

  // `contents`: a box to search for the next row that adds nothing to the
  // layout.
  return (
    <div ref={content} className="contents">
      <CategoryState categories={categories} type={type} />
    </div>
  );
}

function CategoryState({
  categories: { data, isError, isFetching, fetchStatus, refetch },
  type,
}: {
  categories: ReturnType<typeof useCategories>;
  type: TransactionType;
}) {
  if (data) {
    const ofType = data.filter((category) => category.type === type);
    if (ofType.length === 0) {
      // The last category of a type cannot be deleted; only an account
      // without any categories gets here.
      return (
        <EmptyState
          bare
          icon={Tags}
          message={`Belum ada ${listName[type].toLowerCase()}.`}
        />
      );
    }
    return (
      <CategoryList type={type} busy={isFetching}>
        {ofType.map((category) => (
          <CategoryRow key={category.id} category={category} />
        ))}
      </CategoryList>
    );
  }
  if (isError) {
    return (
      <ErrorState
        bare
        message="Kategori gagal dimuat. Periksa koneksi lalu coba lagi."
        onRetry={() => refetch()}
        retrying={isFetching}
      />
    );
  }
  if (fetchStatus === "paused") {
    // TanStack Query waits for the connection instead of failing.
    return (
      <EmptyState
        bare
        icon={WifiOff}
        message="Kamu sedang offline. Kategori dimuat otomatis saat koneksi kembali."
      />
    );
  }
  return <CategoryRowsSkeleton type={type} />;
}

function CategoryList({
  type,
  busy,
  children,
}: {
  type: TransactionType;
  busy: boolean;
  children: ReactNode;
}) {
  return (
    <ul
      aria-label={listName[type]}
      aria-busy={busy}
      className="-my-3 divide-y divide-border"
    >
      {children}
    </ul>
  );
}

function CategoryRow({ category }: { category: CategoryDto }) {
  const { openEdit, openDelete } = useCategoryEditor();
  return (
    <li className="flex items-center gap-3 py-3">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-surface-muted text-fg-muted">
        <CategoryIcon name={category.icon} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium" title={category.name}>
          {category.name}
        </p>
        <p className="text-sm text-fg-muted">
          {category.isDefault ? "Bawaan" : "Buatan sendiri"}
        </p>
      </div>
      <button
        type="button"
        // Takes the focus when a row next to it is deleted.
        data-focus-id={category.id}
        aria-label={`Ubah kategori ${category.name}`}
        title={`Ubah kategori ${category.name}`}
        onClick={() => openEdit(category)}
        className={rowActionClasses}
      >
        <Pencil aria-hidden className="size-5" strokeWidth={1.75} />
      </button>
      {/* Also on the last category of a type: the dialog says why it
          stays, which a disabled button could not. */}
      <button
        type="button"
        aria-label={`Hapus kategori ${category.name}`}
        title={`Hapus kategori ${category.name}`}
        onClick={() => openDelete(category)}
        className={rowActionClasses}
      >
        <Trash2 aria-hidden className="size-5" strokeWidth={1.75} />
      </button>
    </li>
  );
}

/** Rows the height of a category row: 40px icon, a name and a label line. */
function CategoryRowsSkeleton({ type }: { type: TransactionType }) {
  return (
    <CategoryList type={type} busy>
      {Array.from({ length: SKELETON_ROWS }, (_, index) => (
        <li key={index} className="flex items-center gap-3 py-3">
          <Skeleton className="size-10 shrink-0 rounded-full" />
          <div className="min-w-0 flex-1">
            {/* Bars inside the 24px name line and the 20px label line. */}
            <Skeleton className="my-1 h-4 w-32" />
            <Skeleton className="my-0.75 h-3.5 w-20" />
          </div>
        </li>
      ))}
    </CategoryList>
  );
}
