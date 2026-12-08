"use client";

import { Tags, WifiOff } from "lucide-react";
import { useState, type ReactNode } from "react";

import { Card } from "@/components/ui/card";
import { CategoryIcon } from "@/components/ui/category-icon";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import {
  SegmentedControl,
  type SegmentedOption,
} from "@/components/ui/segmented-control";
import { Skeleton } from "@/components/ui/skeleton";
import type { CategoryDto } from "@/schemas/category";
import type { TransactionType } from "@/schemas/transaction";

import { useCategories } from "../api/use-categories";

const TYPE_OPTIONS: readonly SegmentedOption<TransactionType>[] = [
  { value: "expense", label: "Pengeluaran" },
  { value: "income", label: "Pemasukan" },
];

const listName: Record<TransactionType, string> = {
  expense: "Kategori pengeluaran",
  income: "Kategori pemasukan",
};

/** As many rows as a new user's expense categories, so the height matches. */
const SKELETON_ROWS = 6;

/**
 * Pengaturan's Kategori card (wireframe 09): a tab per type and the user's
 * categories of that type, each with its icon and whether it came with the
 * account. The page hands the server's categories to the query cache, so
 * they show at once. The tab is local state: like a filter, it may stay
 * while the page is hidden.
 */
export function CategorySettings() {
  const [type, setType] = useState<TransactionType>("expense");
  const categories = useCategories();

  return (
    <CategoryCard type={type} onTypeChange={setType}>
      <CategoryState categories={categories} type={type} />
    </CategoryCard>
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
  children,
}: {
  type: TransactionType;
  /** Without it (the skeleton), the tab shows but does nothing yet. */
  onTypeChange?: (type: TransactionType) => void;
  children: ReactNode;
}) {
  return (
    <Card
      as="section"
      aria-labelledby="kategori"
      className="flex flex-col gap-4"
    >
      <h2 id="kategori" className="text-lg font-semibold">
        Kategori
      </h2>
      <SegmentedControl
        legend="Tipe kategori"
        hideLegend
        name="category-type"
        options={TYPE_OPTIONS}
        value={type}
        onChange={(next) => onTypeChange?.(next)}
      />
      {children}
    </Card>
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
