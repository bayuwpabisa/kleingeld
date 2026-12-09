import {
  Bus,
  Car,
  Clapperboard,
  Coffee,
  Coins,
  Dumbbell,
  Fuel,
  Gift,
  GraduationCap,
  HeartPulse,
  House,
  Laptop,
  PawPrint,
  PiggyBank,
  Plane,
  Receipt,
  ShoppingBag,
  Smartphone,
  Tag,
  Utensils,
  Wallet,
  type LucideIcon,
} from "lucide-react";

import { cn } from "@/lib/cn";
import type { CategoryIconName } from "@/schemas/category-icons";

// Categories store a Lucide icon name (db/schema.ts, `icon`), picked from
// the curated list in schemas/category-icons.ts. Only those icons are
// bundled, not all of Lucide; any other name shows a tag.
const icons: Record<CategoryIconName, LucideIcon> = {
  utensils: Utensils,
  bus: Bus,
  receipt: Receipt,
  clapperboard: Clapperboard,
  "shopping-bag": ShoppingBag,
  "heart-pulse": HeartPulse,
  wallet: Wallet,
  laptop: Laptop,
  coins: Coins,
  coffee: Coffee,
  house: House,
  car: Car,
  fuel: Fuel,
  gift: Gift,
  "graduation-cap": GraduationCap,
  plane: Plane,
  "paw-print": PawPrint,
  dumbbell: Dumbbell,
  smartphone: Smartphone,
  "piggy-bank": PiggyBank,
};

function isCuratedIcon(name: string): name is CategoryIconName {
  return Object.hasOwn(icons, name);
}

/** A category's icon; decorative, because the category name is always shown. */
export function CategoryIcon({
  name,
  className,
}: {
  name: string;
  className?: string;
}) {
  const curated = isCuratedIcon(name);
  const Icon = curated ? icons[name] : Tag;
  return (
    <Icon
      aria-hidden
      data-icon={curated ? name : "tag"}
      className={cn("size-5", className)}
      strokeWidth={1.75}
    />
  );
}
