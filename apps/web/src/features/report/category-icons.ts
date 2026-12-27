import type { Category } from '@complaints/shared';
import { Armchair, ArrowUpDown, BrickWall, Bug, CircleEllipsis, Droplets, Plug, ShowerHead, Trash2, TriangleAlert, Utensils, Wifi, type LucideIcon } from 'lucide-react';

/** Help the eye find a row; the label beside it carries the meaning. */
export const CATEGORY_ICONS: Record<Category, LucideIcon> = {
  WASHROOM: ShowerHead, WATER_SUPPLY: Droplets, ELECTRICAL: Plug, WIFI_NETWORK: Wifi, FURNITURE: Armchair, CIVIL: BrickWall,
  LIFT: ArrowUpDown, MESS_HYGIENE: Utensils, CLEANING: Trash2, PEST: Bug, SAFETY_HAZARD: TriangleAlert, OTHER: CircleEllipsis,
};
