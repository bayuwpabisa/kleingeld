"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { CircleAlert } from "lucide-react";
import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import type { z } from "zod";

import { Button } from "@/components/ui/button";
import { Dialog, DialogActions } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { ApiError } from "@/lib/api/client";
import {
  categoryInputSchema,
  type CategoryDto,
  type CategoryUpdate,
} from "@/schemas/category";
import {
  CATEGORY_ICON_NAMES,
  type CategoryIconName,
} from "@/schemas/category-icons";
import type { TransactionType } from "@/schemas/transaction";

import { useCreateCategory } from "../api/use-create-category";
import { useUpdateCategory } from "../api/use-update-category";
import { CATEGORY_TYPE_OPTIONS, categoryTypeLabel } from "./category-types";
import { useCategoryEditor } from "./category-editor";
import { CategoryIconPicker } from "./category-icon-picker";

/** null: an icon from before the curated list, kept until another is picked. */
type FormValues = {
  name: string;
  type: TransactionType;
  icon: CategoryIconName | null;
};

/**
 * A new category needs a curated icon. A changed one may keep an old icon
 * that is not offered any more (null), as long as only its name changes.
 */
const editSchema = categoryInputSchema.extend({
  icon: categoryInputSchema.shape.icon.nullable(),
});

const isCuratedIcon = (icon: string): icon is CategoryIconName =>
  CATEGORY_ICON_NAMES.some((name) => name === icon);

// The fields that can be wrong, top to bottom as they appear.
const FIELD_ORDER = ["name", "icon"] as const;

/**
 * "Tambah kategori" / "Ubah kategori", opened through CategoryEditorProvider
 * (a bottom sheet on phones). `onSaved` gets the saved category, so the
 * card can show its tab.
 */
export function CategoryFormDialog({
  onSaved,
}: {
  onSaved: (category: CategoryDto) => void;
}) {
  const { editor, close } = useCategoryEditor();

  return (
    <Dialog
      open={editor.mode !== "closed"}
      onOpenChange={(open) => {
        if (!open) close();
      }}
      title={editor.mode === "edit" ? "Ubah kategori" : "Tambah kategori"}
    >
      {/* Mounted only while open, so every opening starts a fresh form. */}
      {editor.mode === "create" && (
        <CategoryForm
          type={editor.type}
          onSaved={(category) => {
            close();
            onSaved(category);
          }}
          onCancel={close}
        />
      )}
      {editor.mode === "edit" && (
        <CategoryForm
          key={editor.category.id}
          category={editor.category}
          type={editor.category.type}
          onSaved={(category) => {
            close();
            onSaved(category);
          }}
          onCancel={close}
        />
      )}
    </Dialog>
  );
}

type CategoryFormProps = {
  /** The category to change; without it the form adds a new one. */
  category?: CategoryDto;
  /** The new category's type to start with, or the changed one's. */
  type: TransactionType;
  /** The server accepted it; the toast is shown by the mutation. */
  onSaved: (category: CategoryDto) => void;
  onCancel: () => void;
};

/**
 * Name, type (fixed once the category exists) and icon, validated with the
 * API's Zod schema. Not optimistic: Simpan stays busy until the server
 * answers; then the dialog closes, or the form says what went wrong. A
 * change sends only the fields that differ, and nothing when none does.
 */
function CategoryForm({
  category,
  type,
  onSaved,
  onCancel,
}: CategoryFormProps) {
  const create = useCreateCategory();
  const update = useUpdateCategory();
  const [failure, setFailure] = useState<string | null>(null);
  const schema: z.ZodType<FormValues, FormValues> = category
    ? editSchema
    : categoryInputSchema;
  const {
    control,
    register,
    handleSubmit,
    setError,
    setFocus,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: category
      ? {
          name: category.name,
          type: category.type,
          icon: isCuratedIcon(category.icon) ? category.icon : null,
        }
      : { name: "", type, icon: CATEGORY_ICON_NAMES[0] },
    mode: "onSubmit",
    reValidateMode: "onChange",
  });
  const saving = create.isPending || update.isPending;

  function showFailure(error: unknown) {
    if (error instanceof ApiError && error.status < 500) {
      // A refusal on a field (409 "Nama ini sudah dipakai …") goes under
      // that field; anything else above the buttons.
      const wrong = FIELD_ORDER.flatMap((name) => {
        const message = error.fieldErrors[name]?.[0];
        return message ? [{ name, message }] : [];
      });
      for (const { name, message } of wrong) setError(name, { message });
      const first = wrong[0];
      if (first) setFocus(first.name);
      else setFailure(error.formErrors[0] ?? error.message);
      return;
    }
    setFailure("Kategori gagal disimpan. Periksa koneksi lalu coba lagi.");
  }

  function save(values: FormValues) {
    setFailure(null);
    // On the call, not the hook: they only matter while the form is shown.
    const callbacks = { onSuccess: onSaved, onError: showFailure };
    if (category) {
      const patch: CategoryUpdate = {
        ...(values.name !== category.name ? { name: values.name } : {}),
        ...(values.icon !== null && values.icon !== category.icon
          ? { icon: values.icon }
          : {}),
      };
      if (Object.keys(patch).length === 0) {
        onCancel();
        return;
      }
      update.mutate({ id: category.id, patch }, callbacks);
    } else if (values.icon !== null) {
      create.mutate(
        { name: values.name, type: values.type, icon: values.icon },
        callbacks,
      );
    }
  }

  return (
    <form
      noValidate
      onSubmit={handleSubmit(save)}
      className="flex flex-col gap-5"
    >
      <Input
        label="Nama"
        autoComplete="off"
        error={errors.name?.message}
        {...register("name")}
      />

      {category ? (
        <div className="flex flex-col gap-1.5">
          <p className="text-sm font-medium text-fg">Tipe</p>
          <p>{categoryTypeLabel[category.type]}</p>
          <p className="text-sm text-fg-muted">Tipe tidak bisa diubah.</p>
        </div>
      ) : (
        <Controller
          control={control}
          name="type"
          render={({ field }) => (
            <SegmentedControl
              legend="Tipe"
              name="category-form-type"
              options={CATEGORY_TYPE_OPTIONS}
              value={field.value}
              onChange={field.onChange}
            />
          )}
        />
      )}

      <Controller
        control={control}
        name="icon"
        render={({ field }) => (
          <CategoryIconPicker
            name="category-form-icon"
            value={field.value}
            onChange={field.onChange}
            error={errors.icon?.message}
          />
        )}
      />

      {failure && (
        <p
          role="alert"
          className="flex items-start gap-1.5 text-sm text-danger"
        >
          <CircleAlert
            aria-hidden
            className="mt-0.5 size-4 shrink-0"
            strokeWidth={1.75}
          />
          {failure}
        </p>
      )}

      <DialogActions>
        <Button type="button" variant="secondary" onClick={onCancel}>
          Batal
        </Button>
        <Button type="submit" busy={saving}>
          Simpan kategori
        </Button>
      </DialogActions>
    </form>
  );
}
