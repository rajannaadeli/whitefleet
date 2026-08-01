import { Truck, Wrench, Smartphone, HardHat, KeyRound, Package } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

/**
 * Asset taxonomy — the categories an `inventory_templates` row (asset type) can have.
 * Keep `id` values in sync with the server's `normalizeAssetCategory` list.
 *
 * `locatable` marks the categories where the "asset is wherever its assigned worker
 * is" approximation makes sense (Chunk 3 map logic). Only vehicles move with a worker
 * for a whole shift; everything else resolves to its roster site instead.
 */
export interface AssetCategoryMeta {
  id: 'vehicle' | 'tool' | 'device' | 'ppe' | 'access' | 'other';
  label: string;
  description: string;
  icon: LucideIcon;
  /** Tailwind classes for the category chip / icon tile. */
  tone: string;
  /** Whether asset location can be derived from the assigned worker's location. */
  locatable: boolean;
}

export const ASSET_CATEGORIES: AssetCategoryMeta[] = [
  { id: 'vehicle', label: 'Vehicle', description: 'Vans, utes, trucks — moves with the worker for the shift.', icon: Truck, tone: 'text-blue-600 bg-blue-50 border-blue-200', locatable: true },
  { id: 'tool', label: 'Tool / Equipment', description: 'Drills, generators, ladders — used on site.', icon: Wrench, tone: 'text-amber-600 bg-amber-50 border-amber-200', locatable: false },
  { id: 'device', label: 'Device', description: 'Phones, tablets, two-way radios, scanners.', icon: Smartphone, tone: 'text-violet-600 bg-violet-50 border-violet-200', locatable: false },
  { id: 'ppe', label: 'PPE / Uniform', description: 'Hi-vis, boots, helmets — issued to the worker.', icon: HardHat, tone: 'text-emerald-600 bg-emerald-50 border-emerald-200', locatable: false },
  { id: 'access', label: 'Access / Key', description: 'Swipe cards, keys, fobs.', icon: KeyRound, tone: 'text-rose-600 bg-rose-50 border-rose-200', locatable: false },
  { id: 'other', label: 'Other', description: 'Anything that doesn\'t fit the categories above.', icon: Package, tone: 'text-slate-600 bg-slate-50 border-slate-200', locatable: false },
];

const CATEGORY_MAP = new Map(ASSET_CATEGORIES.map((c) => [c.id, c]));

export function getAssetCategory(id: string | null | undefined): AssetCategoryMeta {
  return CATEGORY_MAP.get((id ?? 'other') as AssetCategoryMeta['id']) ?? CATEGORY_MAP.get('other')!;
}
