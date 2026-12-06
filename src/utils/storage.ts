import { BeerEntry } from '../types/beer';
import { INITIAL_BEERS } from '../data/initialBeers';

const STORAGE_KEY = 'humlelog_catalog_v1';

function isValidBeerEntry(item: unknown): item is BeerEntry {
  if (!item || typeof item !== 'object') return false;
  const obj = item as Record<string, unknown>;
  return (
    typeof obj.id === 'string' &&
    typeof obj.name === 'string' &&
    typeof obj.brewery === 'string' &&
    typeof obj.rating === 'number'
  );
}

export function loadBeers(): BeerEntry[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(INITIAL_BEERS));
      return INITIAL_BEERS;
    }
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.filter(isValidBeerEntry);
    }
    return INITIAL_BEERS;
  } catch {
    return INITIAL_BEERS;
  }
}

export function saveBeers(beers: BeerEntry[]): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(beers));
  } catch (err) {
    console.error('Kunne ikke gemme ølkatalog i localStorage:', err);
  }
}

export function resetToSampleBeers(): BeerEntry[] {
  saveBeers(INITIAL_BEERS);
  return INITIAL_BEERS;
}

export function exportBeersAsJson(beers: BeerEntry[]): void {
  const blob = new Blob([JSON.stringify(beers, null, 2)], {
    type: 'application/json;charset=utf-8',
  });
  triggerDownload(blob, `humlelog-katalog-${new Date().toISOString().slice(0, 10)}.json`);
}

function escapeCsvCell(value: string | number | boolean | null | undefined): string {
  if (value == null) return '';
  const str = String(value);
  if (str.includes('"') || str.includes(';') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportBeersAsCsv(beers: BeerEntry[]): void {
  const headers = [
    'Navn',
    'Bryggeri',
    'Øltype',
    'Score (0-5)',
    'ABV (%)',
    'IBU',
    'EBC',
    'Land',
    'Volumen (ml)',
    'Emballage',
    'Stregkode',
    'Smagt dato',
    'Sted',
    'Vil købe igen',
    'Smagsstikord',
    'Noter',
  ];

  const rows = beers.map((b) =>
    [
      b.name,
      b.brewery,
      b.style,
      b.rating.toFixed(2).replace('.', ','),
      b.abv != null ? String(b.abv).replace('.', ',') : '',
      b.ibu ?? '',
      b.ebc,
      b.country,
      b.volumeMl ?? '',
      b.packaging,
      b.barcode,
      b.tastedAt,
      b.location,
      b.wouldBuyAgain ? 'Ja' : 'Nej',
      b.flavorTags.join(', '),
      b.notes,
    ]
      .map(escapeCsvCell)
      .join(';')
  );

  const csvContent = '\uFEFF' + [headers.join(';'), ...rows].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8' });
  triggerDownload(blob, `humlelog-katalog-${new Date().toISOString().slice(0, 10)}.csv`);
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function parseImportedBeersJson(rawText: string): BeerEntry[] {
  const parsed = JSON.parse(rawText);
  if (!Array.isArray(parsed)) {
    throw new Error('Filen indeholder ikke en gyldig øl-liste.');
  }
  const valid = parsed.filter(isValidBeerEntry);
  if (valid.length === 0) {
    throw new Error('Ingen gyldige ølposter fundet i filen.');
  }
  return valid.map((item) => ({
    ...item,
    imageUrl:
      typeof item.imageUrl === 'string' &&
      (item.imageUrl.startsWith('https://') ||
        item.imageUrl.startsWith('/src/assets/images/') ||
        item.imageUrl.startsWith('data:image/'))
        ? item.imageUrl
        : undefined,
  }));
}
