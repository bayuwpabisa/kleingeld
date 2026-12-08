// The curated icons a category can have, in the order the icon picker shows
// them. Names are lucide-react icon names (components/ui/category-icon.tsx
// maps each to its component). No Lucide import here, so the schemas and the
// server can use the list without bundling the icons.

export const CATEGORY_ICON_NAMES = [
  "utensils",
  "bus",
  "receipt",
  "clapperboard",
  "shopping-bag",
  "heart-pulse",
  "wallet",
  "laptop",
  "coins",
  "coffee",
  "house",
  "car",
  "fuel",
  "gift",
  "graduation-cap",
  "plane",
  "paw-print",
  "dumbbell",
  "smartphone",
  "piggy-bank",
] as const;

export type CategoryIconName = (typeof CATEGORY_ICON_NAMES)[number];

/** What the picker reads out for each icon. */
const labels: Record<CategoryIconName, string> = {
  utensils: "Makan",
  bus: "Transport",
  receipt: "Tagihan",
  clapperboard: "Hiburan",
  "shopping-bag": "Belanja",
  "heart-pulse": "Kesehatan",
  wallet: "Dompet",
  laptop: "Laptop",
  coins: "Koin",
  coffee: "Kopi",
  house: "Rumah",
  car: "Mobil",
  fuel: "Bensin",
  gift: "Hadiah",
  "graduation-cap": "Pendidikan",
  plane: "Liburan",
  "paw-print": "Hewan peliharaan",
  dumbbell: "Olahraga",
  smartphone: "Ponsel",
  "piggy-bank": "Tabungan",
};

export const CATEGORY_ICONS: readonly {
  name: CategoryIconName;
  label: string;
}[] = CATEGORY_ICON_NAMES.map((name) => ({ name, label: labels[name] }));
