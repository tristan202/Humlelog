import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === 'production';

const ai = process.env.GEMINI_API_KEY
  ? new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    })
  : null;

export interface BeerLookupPayload {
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
  packaging?: 'Dåse' | 'Flaske' | 'Fad';
  description?: string;
  flavorTags?: string[];
  imageUrl?: string;
  sources?: Array<{ title: string; url: string }>;
}

const VALID_BARCODE_REGEX = /^[0-9]{8,14}$/;

function isSafeHttpsUrl(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function clampNumber(value: unknown, min: number, max: number): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return Math.min(max, Math.max(min, Number(value.toFixed(1))));
  }
  if (typeof value === 'string') {
    const normalized = value.replace(',', '.').replace(/[^0-9.]/g, '');
    const parsed = Number.parseFloat(normalized);
    if (Number.isFinite(parsed)) {
      return Math.min(max, Math.max(min, Number(parsed.toFixed(1))));
    }
  }
  return null;
}

function parseVolumeMl(quantity?: string): number | null {
  if (!quantity || typeof quantity !== 'string') return null;
  const cleaned = quantity.toLowerCase().replace(',', '.').trim();
  const mlMatch = cleaned.match(/(\d+(?:\.\d+)?)\s*ml/);
  if (mlMatch) return clampNumber(mlMatch[1], 100, 5000);
  const clMatch = cleaned.match(/(\d+(?:\.\d+)?)\s*cl/);
  if (clMatch) return clampNumber(Number.parseFloat(clMatch[1]) * 10, 100, 5000);
  const lMatch = cleaned.match(/(\d+(?:\.\d+)?)\s*l\b/);
  if (lMatch) return clampNumber(Number.parseFloat(lMatch[1]) * 1000, 100, 5000);
  return null;
}

const COUNTRY_DA_MAP: Record<string, string> = {
  denmark: 'Danmark',
  danmark: 'Danmark',
  belgium: 'Belgien',
  belgique: 'Belgien',
  belgië: 'Belgien',
  germany: 'Tyskland',
  deutschland: 'Tyskland',
  'united kingdom': 'Storbritannien',
  uk: 'Storbritannien',
  'united states': 'USA',
  ireland: 'Irland',
  norway: 'Norge',
  sweden: 'Sverige',
  netherlands: 'Holland',
  france: 'Frankrig',
  'czech republic': 'Tjekkiet',
  czechia: 'Tjekkiet',
  italy: 'Italien',
  spain: 'Spanien',
  poland: 'Polen',
  mexico: 'Mexico',
  japan: 'Japan',
};

function normalizeCountry(raw?: string): string | undefined {
  if (!raw || typeof raw !== 'string') return undefined;
  const cleaned = raw
    .split(',')[0]
    ?.replace(/^[a-z]{2}:/i, '')
    .trim();
  if (!cleaned) return undefined;
  return COUNTRY_DA_MAP[cleaned.toLowerCase()] || cleaned;
}

function normalizeStyle(raw?: string): string | undefined {
  if (!raw || typeof raw !== 'string') return undefined;
  const lower = raw.toLowerCase();
  if (lower.includes('neipa') || lower.includes('new england') || lower.includes('hazy ipa')) {
    return 'New England IPA';
  }
  if (lower.includes('double ipa') || lower.includes('dipa') || lower.includes('imperial ipa')) {
    return 'Double IPA';
  }
  if (lower.includes('ipa') || lower.includes('india pale ale')) return 'IPA';
  if (lower.includes('pale ale') || lower.includes('apa')) return 'Pale Ale';
  if (lower.includes('imperial stout')) return 'Imperial Stout';
  if (lower.includes('stout')) return 'Stout';
  if (lower.includes('porter')) return 'Porter';
  if (lower.includes('saison') || lower.includes('farmhouse')) return 'Saison';
  if (lower.includes('sour') || lower.includes('gose') || lower.includes('lambic') || lower.includes('berliner')) {
    return 'Sour / Wild Ale';
  }
  if (lower.includes('wheat') || lower.includes('witbier') || lower.includes('weizen') || lower.includes('hvede') || lower.includes('blanc')) {
    return 'Hvedeøl';
  }
  if (
    lower.includes('tripel') ||
    lower.includes('dubbel') ||
    lower.includes('quadrupel') ||
    lower.includes('belgian') ||
    lower.includes('speciaalbier') ||
    lower.includes('hoge gisting') ||
    lower.includes('duvel')
  ) {
    return 'Belgisk Ale';
  }
  if (lower.includes('bock') || lower.includes('doppelbock')) return 'Bock';
  if (lower.includes('amber') || lower.includes('red ale')) return 'Amber Ale';
  if (lower.includes('classic') || lower.includes('vienna') || lower.includes('wiener')) {
    return 'Classic / Vienna Lager';
  }
  if (lower.includes('pilsner') || lower.includes('pils')) return 'Pilsner';
  if (lower.includes('alkoholfri') || lower.includes('non-alcoholic') || lower.includes('alcohol-free')) {
    return 'Alkoholfri øl';
  }
  if (lower.includes('lager') || lower.includes('helles')) return 'Lager';
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed.slice(0, 48) : undefined;
}

function estimateEbcFromStyle(style?: string): number {
  if (!style) return 12;
  const lower = style.toLowerCase();
  if (lower.includes('stout') || lower.includes('porter')) return 65;
  if (lower.includes('bock') || lower.includes('brown')) return 34;
  if (lower.includes('amber') || lower.includes('classic') || lower.includes('vienna')) return 22;
  if (lower.includes('sour')) return 14;
  if (lower.includes('ipa') || lower.includes('pale ale') || lower.includes('saison')) return 13;
  if (lower.includes('belgisk')) return 10;
  if (lower.includes('pilsner') || lower.includes('lager') || lower.includes('hvede')) return 7;
  return 12;
}

async function fetchOpenFoodFacts(barcode: string): Promise<Partial<BeerLookupPayload> | null> {
  const url = `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(barcode)}.json?fields=product_name,product_name_da,product_name_en,brands,categories,categories_tags,nutriments,countries,countries_tags,quantity,packaging,image_front_url,image_url,generic_name`;
  try {
    const response = await fetch(url, {
      headers: {
        'User-Agent': 'Humlelog/1.0 (Craft Beer Tasting Journal)',
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(6500),
    });
    if (!response.ok) return null;
    const data = (await response.json()) as {
      status?: number;
      product?: Record<string, unknown>;
    };
    if (data.status !== 1 || !data.product) return null;

    const p = data.product;
    const name =
      (typeof p.product_name_da === 'string' && p.product_name_da.trim()) ||
      (typeof p.product_name === 'string' && p.product_name.trim()) ||
      (typeof p.product_name_en === 'string' && p.product_name_en.trim()) ||
      undefined;

    const rawBrands = typeof p.brands === 'string' ? p.brands : '';
    const brewery = rawBrands.split(',')[0]?.trim() || undefined;

    const nutriments = (p.nutriments as Record<string, unknown> | undefined) ?? {};
    const abv = clampNumber(nutriments.alcohol_value ?? nutriments.alcohol, 0, 25);

    const rawCategories = typeof p.categories === 'string' ? p.categories : '';
    const categoryTags = Array.isArray(p.categories_tags) ? p.categories_tags.join(' ') : '';
    const style = normalizeStyle(`${rawCategories} ${categoryTags} ${name ?? ''} ${brewery ?? ''}`);

    const rawCountries = typeof p.countries === 'string' ? p.countries : '';
    const country = normalizeCountry(rawCountries);

    const volumeMl = parseVolumeMl(typeof p.quantity === 'string' ? p.quantity : undefined);

    const rawPackaging = typeof p.packaging === 'string' ? p.packaging.toLowerCase() : '';
    let packaging: 'Dåse' | 'Flaske' | 'Fad' | undefined;
    if (rawPackaging.includes('can') || rawPackaging.includes('dåse') || rawPackaging.includes('alu')) {
      packaging = 'Dåse';
    } else if (rawPackaging.includes('bottle') || rawPackaging.includes('flaske') || rawPackaging.includes('glass')) {
      packaging = 'Flaske';
    }

    const imageCandidate = p.image_front_url ?? p.image_url;
    const imageUrl = isSafeHttpsUrl(imageCandidate) ? imageCandidate : undefined;

    if (!name && !brewery) return null;

    return {
      found: true,
      source: 'openfoodfacts',
      barcode,
      name,
      brewery,
      style,
      abv,
      ebc: estimateEbcFromStyle(style),
      country,
      volumeMl,
      packaging,
      imageUrl,
    };
  } catch {
    return null;
  }
}

function extractJsonObject(text: string): Record<string, unknown> | null {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : text.trim();
  const start = candidate.indexOf('{');
  const end = candidate.lastIndexOf('}');
  if (start === -1 || end === -1 || end <= start) return null;
  try {
    const parsed = JSON.parse(candidate.slice(start, end + 1));
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

async function lookupWithSearchGrounding(
  queryPrompt: string
): Promise<{ data: Partial<BeerLookupPayload> | null; sources: Array<{ title: string; url: string }> }> {
  if (!ai) return { data: null, sources: [] };
  try {
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: queryPrompt,
      config: {
        tools: [{ googleSearch: {} }],
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        systemInstruction:
          'Du er en præcis øl-databaseopslagstjeneste. Brug Google Søgning til at finde nøjagtige fakta om øllen (navn, bryggeri, øltype/stil, ABV, IBU, EBC-farve 2-80, oprindelsesland på dansk, standard volumen i ml, emballage, en kort objektiv beskrivelse på dansk på 1-2 sætninger, samt 3-5 korte danske smagsstikord). Returnér KUN ét gyldigt JSON-objekt med nøglerne: found (boolean), name, brewery, style, abv (number|null), ibu (number|null), ebc (number|null), country, volumeMl (number|null), packaging ("Dåse"|"Flaske"|"Fad"), description, flavorTags (string[]). Hvis du ikke kan identificere øllen pålideligt, returnér {"found": false}. Opfind ikke øl der ikke findes.',
      },
    });

    const rawText = response.text ?? '';
    const parsed = extractJsonObject(rawText);

    const groundingChunks =
      response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
    const sources: Array<{ title: string; url: string }> = [];
    for (const chunk of groundingChunks) {
      const uri = chunk?.web?.uri;
      const title = chunk?.web?.title;
      if (isSafeHttpsUrl(uri)) {
        sources.push({
          title: typeof title === 'string' && title.trim() ? title.trim().slice(0, 80) : new URL(uri).hostname,
          url: uri,
        });
      }
    }

    if (!parsed || parsed.found === false) {
      return { data: null, sources };
    }

    const name = typeof parsed.name === 'string' && parsed.name.trim() ? parsed.name.trim().slice(0, 100) : undefined;
    const brewery =
      typeof parsed.brewery === 'string' && parsed.brewery.trim() ? parsed.brewery.trim().slice(0, 80) : undefined;

    if (!name && !brewery) {
      return { data: null, sources };
    }

    const style = normalizeStyle(typeof parsed.style === 'string' ? parsed.style : undefined);
    const abv = clampNumber(parsed.abv, 0, 25);
    const ibu = clampNumber(parsed.ibu, 0, 120);
    const ebc = clampNumber(parsed.ebc, 2, 80) ?? estimateEbcFromStyle(style);
    const volumeMl = clampNumber(parsed.volumeMl, 100, 5000);
    const country =
      typeof parsed.country === 'string' && parsed.country.trim() ? parsed.country.trim().slice(0, 50) : undefined;
    const description =
      typeof parsed.description === 'string' && parsed.description.trim()
        ? parsed.description.trim().slice(0, 280)
        : undefined;
    const packaging =
      parsed.packaging === 'Dåse' || parsed.packaging === 'Flaske' || parsed.packaging === 'Fad'
        ? parsed.packaging
        : undefined;
    const flavorTags = Array.isArray(parsed.flavorTags)
      ? parsed.flavorTags
          .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
          .map((item) => item.trim().slice(0, 24))
          .slice(0, 6)
      : undefined;

    return {
      data: {
        found: true,
        source: 'web_lookup',
        name,
        brewery,
        style,
        abv,
        ibu,
        ebc,
        country,
        volumeMl,
        packaging,
        description,
        flavorTags,
      },
      sources: sources.slice(0, 3),
    };
  } catch (err) {
    console.error('Beer lookup enrichment error:', err instanceof Error ? err.message : 'Unknown error');
    return { data: null, sources: [] };
  }
}

async function createServer() {
  const app = express();
  app.use(express.json({ limit: '64kb' }));

  // Barcode lookup: Open Food Facts primary + web search enrichment for missing craft beer metadata
  app.get('/api/barcode/:code', async (req, res) => {
    const rawCode = String(req.params.code ?? '').trim();
    if (!VALID_BARCODE_REGEX.test(rawCode)) {
      res.status(400).json({
        found: false,
        source: 'none',
        error: 'Ugyldig stregkode. Indtast 8 til 14 cifre (EAN/UPC).',
      });
      return;
    }

    const offData = await fetchOpenFoodFacts(rawCode);

    const needsEnrichment =
      !offData ||
      !offData.style ||
      offData.ibu == null ||
      offData.abv == null ||
      !offData.brewery ||
      !offData.description;

    let enrichedData: Partial<BeerLookupPayload> | null = null;
    let sources: Array<{ title: string; url: string }> = [];

    if (needsEnrichment && ai) {
      const prompt = offData
        ? `Find fulde øldetaljer for denne øl med stregkode ${rawCode}, produktnavn "${offData.name ?? ''}" og bryggeri/brand "${offData.brewery ?? ''}". Udfyld især øltype/stil, ABV, IBU, EBC-farve, oprindelsesland på dansk, volumen i ml, kort smagsbeskrivelse på dansk og 3-5 danske smagsstikord.`
        : `Slå stregkoden (EAN/UPC) ${rawCode} op og identificer hvilken øl den tilhører. Returnér navn, bryggeri, øltype/stil, ABV, IBU, EBC-farve, oprindelsesland på dansk, volumen i ml, emballage, kort beskrivelse på dansk og 3-5 smagsstikord.`;
      const lookup = await lookupWithSearchGrounding(prompt);
      enrichedData = lookup.data;
      sources = lookup.sources;
    }

    if (!offData && !enrichedData) {
      res.json({
        found: false,
        source: 'none',
        barcode: rawCode,
      } satisfies BeerLookupPayload);
      return;
    }

    const merged: BeerLookupPayload = {
      found: true,
      source: offData && enrichedData ? 'enriched' : offData ? 'openfoodfacts' : 'web_lookup',
      barcode: rawCode,
      name: offData?.name || enrichedData?.name,
      brewery: offData?.brewery || enrichedData?.brewery,
      style: enrichedData?.style || offData?.style,
      abv: offData?.abv ?? enrichedData?.abv ?? null,
      ibu: enrichedData?.ibu ?? null,
      ebc: enrichedData?.ebc ?? offData?.ebc ?? estimateEbcFromStyle(enrichedData?.style || offData?.style),
      country: enrichedData?.country || offData?.country,
      volumeMl: offData?.volumeMl ?? enrichedData?.volumeMl ?? 330,
      packaging: offData?.packaging || enrichedData?.packaging || 'Dåse',
      description: enrichedData?.description,
      flavorTags: enrichedData?.flavorTags ?? [],
      imageUrl: offData?.imageUrl,
      sources,
    };

    res.json(merged);
  });

  // Name/brewery lookup for beers on tap or without scannable barcodes
  app.post('/api/beer-search', async (req, res) => {
    const query = typeof req.body?.query === 'string' ? req.body.query.trim() : '';
    if (query.length < 2 || query.length > 120) {
      res.status(400).json({
        found: false,
        source: 'none',
        error: 'Skriv mindst 2 tegn for at søge efter en øl.',
      });
      return;
    }

    if (ai) {
      const { data, sources } = await lookupWithSearchGrounding(
        `Find nøjagtige oplysninger om øllen "${query}". Returnér navn, bryggeri, øltype/stil, ABV, IBU, EBC-farve, oprindelsesland på dansk, standard volumen i ml, emballage, kort beskrivelse på dansk og 3-5 smagsstikord.`
      );
      if (data) {
        res.json({
          ...data,
          found: true,
          source: 'web_lookup',
          sources,
        } satisfies BeerLookupPayload);
        return;
      }
    }

    // Fallback to Open Food Facts v2 search
    try {
      const offSearchUrl = `https://world.openfoodfacts.org/api/v2/search?categories_tags_en=beers&brands_tags=${encodeURIComponent(query.toLowerCase())}&fields=code,product_name,product_name_da,brands,categories,categories_tags,nutriments,countries,quantity,packaging,image_front_url,image_url&page_size=5`;
      const response = await fetch(offSearchUrl, {
        headers: {
          'User-Agent': 'Humlelog/1.0 (Craft Beer Tasting Journal)',
          Accept: 'application/json',
        },
        signal: AbortSignal.timeout(6500),
      });
      if (response.ok) {
        const json = (await response.json()) as { products?: Array<Record<string, unknown>> };
        const hit = json.products?.find(
          (p) => typeof p.product_name === 'string' && p.product_name.trim().length > 0
        );
        if (hit) {
          const name =
            (typeof hit.product_name_da === 'string' && hit.product_name_da.trim()) ||
            (typeof hit.product_name === 'string' && hit.product_name.trim()) ||
            query;
          const brewery =
            (typeof hit.brands === 'string' && hit.brands.split(',')[0]?.trim()) || undefined;
          const nutriments = (hit.nutriments as Record<string, unknown> | undefined) ?? {};
          const abv = clampNumber(nutriments.alcohol_value ?? nutriments.alcohol, 0, 25);
          const rawCategories = typeof hit.categories === 'string' ? hit.categories : '';
          const categoryTags = Array.isArray(hit.categories_tags) ? hit.categories_tags.join(' ') : '';
          const style = normalizeStyle(`${rawCategories} ${categoryTags} ${name} ${brewery ?? ''}`);
          const country = normalizeCountry(typeof hit.countries === 'string' ? hit.countries : undefined);
          const volumeMl = parseVolumeMl(typeof hit.quantity === 'string' ? hit.quantity : undefined);
          const imageCandidate = hit.image_front_url ?? hit.image_url;
          const imageUrl = isSafeHttpsUrl(imageCandidate) ? imageCandidate : undefined;
          const barcode = typeof hit.code === 'string' && VALID_BARCODE_REGEX.test(hit.code) ? hit.code : undefined;

          res.json({
            found: true,
            source: 'openfoodfacts',
            barcode,
            name,
            brewery,
            style,
            abv,
            ebc: estimateEbcFromStyle(style),
            country,
            volumeMl: volumeMl ?? 330,
            packaging: 'Dåse',
            imageUrl,
            flavorTags: [],
            sources: [],
          } satisfies BeerLookupPayload);
          return;
        }
      }
    } catch {
      // Ignore fallback timeout and return not found below
    }

    res.json({ found: false, source: 'none' } satisfies BeerLookupPayload);
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Humlelog server running on http://0.0.0.0:${PORT}`);
  });
}

createServer();
