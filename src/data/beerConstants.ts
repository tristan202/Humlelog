export const HERO_IMAGE_PATH = '/src/assets/images/hero_tasting_flight_1796563727326.jpg';

export const BEER_IMAGES = {
  neipa: '/src/assets/images/beer_neipa_hazy_1796563729348.jpg',
  stout: '/src/assets/images/beer_imperial_stout_1796563728123.jpg',
  pilsner: '/src/assets/images/beer_nordic_pilsner_1796563730207.jpg',
  saison: '/src/assets/images/beer_belgian_saison_1796563730990.jpg',
  sour: '/src/assets/images/beer_berry_sour_1796563731303.jpg',
} as const;

export const BEER_STYLES = [
  'New England IPA',
  'IPA',
  'Double IPA',
  'Pale Ale',
  'Pilsner',
  'Classic / Vienna Lager',
  'Lager',
  'Stout',
  'Imperial Stout',
  'Porter',
  'Saison',
  'Sour / Wild Ale',
  'Hvedeøl',
  'Belgisk Ale',
  'Amber Ale',
  'Bock',
  'Alkoholfri øl',
  'Andet',
] as const;

export const FLAVOR_DESCRIPTORS = [
  'Citrus',
  'Tropisk frugt',
  'Fyrrenål',
  'Humlebitter',
  'Karamel',
  'Ristet malt',
  'Chokolade',
  'Kaffe',
  'Vanilje',
  'Syrlig',
  'Bær',
  'Krydret',
  'Blomster',
  'Brød & korn',
  'Tør',
  'Cremet',
] as const;

export const EBC_SWATCHES = [
  { ebc: 4, label: 'Strågul', hex: '#F3E59A' },
  { ebc: 8, label: 'Gylden', hex: '#E6B84C' },
  { ebc: 14, label: 'Ravgylden', hex: '#D4872A' },
  { ebc: 22, label: 'Kobber', hex: '#B45309' },
  { ebc: 35, label: 'Kastanje', hex: '#7C3216' },
  { ebc: 50, label: 'Mørkebrun', hex: '#461C0E' },
  { ebc: 75, label: 'Kulsort', hex: '#1C1412' },
] as const;

export function ebcToHex(ebc: number): string {
  if (ebc <= 6) return '#F3E59A';
  if (ebc <= 11) return '#E6B84C';
  if (ebc <= 18) return '#D4872A';
  if (ebc <= 28) return '#B45309';
  if (ebc <= 42) return '#7C3216';
  if (ebc <= 60) return '#461C0E';
  return '#1C1412';
}

export function ebcToLabel(ebc: number): string {
  if (ebc <= 6) return 'Strågul';
  if (ebc <= 11) return 'Gylden';
  if (ebc <= 18) return 'Ravgylden';
  if (ebc <= 28) return 'Kobber';
  if (ebc <= 42) return 'Kastanje';
  if (ebc <= 60) return 'Mørkebrun';
  return 'Kulsort';
}

export function getStyleDefaultImage(style?: string): string {
  if (!style) return BEER_IMAGES.pilsner;
  const lower = style.toLowerCase();
  if (lower.includes('stout') || lower.includes('porter') || lower.includes('bock')) {
    return BEER_IMAGES.stout;
  }
  if (lower.includes('sour') || lower.includes('wild') || lower.includes('gose') || lower.includes('lambic')) {
    return BEER_IMAGES.sour;
  }
  if (lower.includes('saison') || lower.includes('belgisk') || lower.includes('amber') || lower.includes('classic')) {
    return BEER_IMAGES.saison;
  }
  if (lower.includes('ipa') || lower.includes('pale ale')) {
    return BEER_IMAGES.neipa;
  }
  return BEER_IMAGES.pilsner;
}

export const QUICK_TEST_BARCODES = [
  { code: '5740700030581', label: 'Tuborg Classic' },
  { code: '57007007', label: 'Carlsberg Pilsner' },
  { code: '5740700980176', label: '1664 Blanc' },
  { code: '5411681014005', label: 'Duvel' },
] as const;

export function formatDanishNumber(value: number, decimals = 1): string {
  return value.toFixed(decimals).replace('.', ',');
}

export function formatDanishDate(isoDate: string): string {
  if (!isoDate) return '';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  const [year, month, day] = parts;
  const months = [
    'jan.', 'feb.', 'mar.', 'apr.', 'maj', 'jun.',
    'jul.', 'aug.', 'sep.', 'okt.', 'nov.', 'dec.',
  ];
  const mIdx = Number.parseInt(month, 10) - 1;
  const dNum = Number.parseInt(day, 10);
  if (Number.isNaN(mIdx) || Number.isNaN(dNum) || mIdx < 0 || mIdx > 11) return isoDate;
  return `${dNum}. ${months[mIdx]} ${year}`;
}
