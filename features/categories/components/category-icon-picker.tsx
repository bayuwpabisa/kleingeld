"use client";

import { CircleAlert } from "lucide-react";
import { useId } from "react";

import { CategoryIcon } from "@/components/ui/category-icon";
import { cn } from "@/lib/cn";
import {
  CATEGORY_ICONS,
  type CategoryIconName,
} from "@/schemas/category-icons";

type CategoryIconPickerProps = {
  /** Radio `name`, unique on the page. */
  name: string;
  /** null: the category keeps an icon from before the curated list. */
  value: CategoryIconName | null;
  onChange: (icon: CategoryIconName) => void;
  error?: string;
};

/**
 * "Ikon": the curated icons as a grid of native radio buttons, so Tab enters
 * the group and the arrow keys move between icons. Each radio is named by
 * the icon's label, and the line under the grid says which one is picked.
 */
export function CategoryIconPicker({
  name,
  value,
  onChange,
  error,
}: CategoryIconPickerProps) {
  const legendId = useId();
  const pickedId = useId();
  const errorId = useId();
  const picked = CATEGORY_ICONS.find((icon) => icon.name === value);

  return (
    <fieldset
      aria-labelledby={legendId}
      aria-describedby={cn(pickedId, error && errorId)}
      className="flex min-w-0 flex-col gap-1.5"
    >
      <legend id={legendId} className="mb-1.5 text-sm font-medium text-fg">
        Ikon
      </legend>
      {/* Five a row on phones, all in two rows from 640px. */}
      <div className="grid grid-cols-5 gap-2 sm:grid-cols-10">
        {CATEGORY_ICONS.map((icon) => (
          <label
            key={icon.name}
            title={icon.label}
            className="flex cursor-pointer justify-center"
          >
            <input
              type="radio"
              name={name}
              value={icon.name}
              checked={icon.name === value}
              onChange={() => onChange(icon.name)}
              aria-label={icon.label}
              className="peer sr-only"
            />
            <span
              className={cn(
                "flex size-11 items-center justify-center rounded-lg border border-border text-fg-muted transition-colors hover:bg-surface-muted hover:text-fg lg:size-10",
                "peer-checked:border-primary peer-checked:bg-primary-soft peer-checked:text-primary",
                // As in ChipRadioGroup: high contrast gets `Highlight`.
                "forced-colors:peer-checked:border-[Highlight] forced-colors:peer-checked:bg-[Highlight] forced-colors:peer-checked:text-[HighlightText] forced-colors:peer-checked:forced-color-adjust-none forced-colors:peer-focus-visible:outline-[Highlight]",
                "peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-primary",
              )}
            >
              <CategoryIcon name={icon.name} />
            </span>
          </label>
        ))}
      </div>
      <p id={pickedId} className="text-sm text-fg-muted">
        {picked
          ? `Dipilih: ${picked.label}`
          : "Ikon lama tetap dipakai sampai kamu memilih yang lain."}
      </p>
      {error && (
        <p
          id={errorId}
          className="flex items-start gap-1.5 text-sm text-danger"
        >
          <CircleAlert
            aria-hidden
            className="mt-0.5 size-4 shrink-0"
            strokeWidth={1.75}
          />
          {error}
        </p>
      )}
    </fieldset>
  );
}
