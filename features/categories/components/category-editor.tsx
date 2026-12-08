"use client";

import { Plus } from "lucide-react";
import { createContext, use, useState, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { useResetOnHide } from "@/lib/use-reset-on-hide";
import type { CategoryDto } from "@/schemas/category";
import type { TransactionType } from "@/schemas/transaction";

/** Which category form is open: none, a new category, or one to change. */
export type CategoryEditorState =
  | { mode: "closed" }
  | { mode: "create"; type: TransactionType }
  | { mode: "edit"; category: CategoryDto };

type CategoryEditor = {
  editor: CategoryEditorState;
  /** A new category, of the type of the open tab. */
  openCreate: (type: TransactionType) => void;
  openEdit: (category: CategoryDto) => void;
  close: () => void;
  /** The category whose "Hapus kategori ini?" is open, if any. */
  deleting: CategoryDto | null;
  openDelete: (category: CategoryDto) => void;
  closeDelete: () => void;
  /**
   * The id of the category being deleted, from the confirmation until the
   * focus has moved to the row in its place (useFocusAfterDelete), if any.
   */
  deleted: string | null;
  markDeleted: (categoryId: string) => void;
  /** Forgets it: handled, or the delete failed. */
  clearDeleted: () => void;
};

const CategoryEditorContext = createContext<CategoryEditor | null>(null);

const CLOSED: CategoryEditorState = { mode: "closed" };

/**
 * The state of the Kategori card's dialogs. Plain React state: nothing else
 * in the app opens them. A hidden page keeps its state (cacheComponents), so
 * the dialogs close when the page is left and do not open again on coming
 * back.
 */
export function CategoryEditorProvider({ children }: { children: ReactNode }) {
  const [editor, setEditor] = useState<CategoryEditorState>(CLOSED);
  const [deleting, setDeleting] = useState<CategoryDto | null>(null);
  const [deleted, setDeleted] = useState<string | null>(null);
  useResetOnHide(() => {
    setEditor(CLOSED);
    setDeleting(null);
    setDeleted(null);
  });

  const value: CategoryEditor = {
    editor,
    openCreate: (type) => setEditor({ mode: "create", type }),
    openEdit: (category) => setEditor({ mode: "edit", category }),
    close: () => setEditor(CLOSED),
    deleting,
    openDelete: setDeleting,
    closeDelete: () => setDeleting(null),
    deleted,
    markDeleted: setDeleted,
    clearDeleted: () => setDeleted(null),
  };
  return (
    <CategoryEditorContext value={value}>{children}</CategoryEditorContext>
  );
}

export function useCategoryEditor() {
  const editor = use(CategoryEditorContext);
  if (!editor) {
    throw new Error(
      "useCategoryEditor needs a CategoryEditorProvider above it",
    );
  }
  return editor;
}

/**
 * "Tambah kategori" in the card's header; a new one gets the tab's type.
 * Below 360px the whole label does not fit beside the heading (measured at
 * 320px: 184px for 246px), so it reads "Tambah" there (wireframe mobile 09);
 * its name stays "Tambah kategori". The name is given outright: Chrome
 * dropped the space before the hidden word in the computed name
 * ("Tambahkategori", measured at 390px).
 */
export function AddCategoryButton({ type }: { type: TransactionType }) {
  const { openCreate } = useCategoryEditor();
  return (
    <Button aria-label="Tambah kategori" onClick={() => openCreate(type)}>
      <Plus aria-hidden className="size-5" strokeWidth={1.75} />
      <span>
        Tambah <span className="hidden min-[360px]:inline">kategori</span>
      </span>
    </Button>
  );
}
