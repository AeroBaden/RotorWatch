import type { CategoryFilter, HeliCategory } from '../types';

export interface CategoryMeta {
  id: HeliCategory;
  label: string;
  shortLabel: string;
  description: string;
  color: string;
  glow: string;
}

export const CATEGORY_META: Record<HeliCategory, CategoryMeta> = {
  rescue: {
    id: 'rescue',
    label: 'Rescue / HEMS',
    shortLabel: 'Rescue',
    description: 'Air rescue and emergency medical service',
    color: '#ff3b30',
    glow: 'rgba(255, 59, 48, 0.55)',
  },
  police: {
    id: 'police',
    label: 'Police / Federal',
    shortLabel: 'Police',
    description: 'State police and federal aviation units',
    color: '#2f8cff',
    glow: 'rgba(47, 140, 255, 0.55)',
  },
  military: {
    id: 'military',
    label: 'Military / SAR',
    shortLabel: 'Military',
    description: 'Military, search and rescue aircraft',
    color: '#d6a62b',
    glow: 'rgba(214, 166, 43, 0.55)',
  },
  civil: {
    id: 'civil',
    label: 'Civil / Private',
    shortLabel: 'Civil',
    description: 'Private, charter and utility helicopters',
    color: '#5fe7ff',
    glow: 'rgba(95, 231, 255, 0.55)',
  },
};

export const CATEGORY_ORDER: HeliCategory[] = ['rescue', 'police', 'military', 'civil'];

export const CATEGORY_FILTERS: { id: CategoryFilter; label: string; hint: string }[] = [
  { id: 'all', label: 'All Helicopters', hint: 'Every rotorcraft in range' },
  { id: 'rescue', label: 'Rescue / HEMS', hint: 'CHX, DRF, ADAC, CHR' },
  { id: 'police', label: 'Police / Federal', hint: 'PBW, POL, BPO' },
  { id: 'military', label: 'Military / SAR', hint: 'SAR, GAM, NH90, CH53' },
  { id: 'civil', label: 'Civil / Private', hint: 'All other helicopters' },
];

export function categoryLabel(category: HeliCategory): string {
  return CATEGORY_META[category].label;
}
