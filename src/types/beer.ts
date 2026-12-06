export type PackagingType = 'Dåse' | 'Flaske' | 'Fad';

export interface TastingBreakdown {
  aroma: number;      // 1 - 5
  taste: number;      // 1 - 5
  appearance: number; // 1 - 5
  mouthfeel: number;  // 1 - 5
  aftertaste: number; // 1 - 5
}

export interface BeerEntry {
  id: string;
  name: string;
  brewery: string;
  style: string;
  abv: number | null;
  ibu: number | null;
  ebc: number;
  country: string;
  volumeMl: number | null;
  packaging: PackagingType;
  barcode: string;
  rating: number; // 0.5 - 5.0 in 0.25 steps
  breakdown: TastingBreakdown;
  flavorTags: string[];
  notes: string;
  tastedAt: string; // YYYY-MM-DD
  location: string;
  wouldBuyAgain: boolean;
  imageUrl?: string;
  createdAt: string;
  updatedAt: string;
}

export interface BeerLookupResult {
  found: boolean;
  source: 'openfoodfacts' | 'web_lookup' | 'enriched' | 'none';
  barcode?: string;
  name?: string;
  brewery?: string;
  style?: string;
  abv?: number | null;
  ibu?: number | null;
  ebc?: number | null;
  country?: string;
  volumeMl?: number | null;
  packaging?: PackagingType;
  description?: string;
  flavorTags?: string[];
  imageUrl?: string;
  sources?: Array<{ title: string; url: string }>;
  error?: string;
}

export type SortOption = 'newest' | 'highest' | 'abv_desc' | 'name_asc';
export type AppView = 'catalog' | 'insights' | 'breweries' | 'data';
