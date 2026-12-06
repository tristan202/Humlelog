import { useEffect, useState } from 'react';
import { Camera, ExternalLink, Loader2, ScanBarcode, Trash2, Upload, X } from 'lucide-react';
import {
  BEER_STYLES,
  EBC_SWATCHES,
  FLAVOR_DESCRIPTORS,
  formatDanishNumber,
} from '../data/beerConstants';
import { uploadBeerPhoto } from '../services/beerFirestore';
import { BeerEntry, BeerLookupResult, PackagingType, TastingBreakdown } from '../types/beer';
import { BeerImage } from './BeerImage';
import { StarRatingInput } from './StarRating';

interface BeerFormModalProps {
  isOpen: boolean;
  editingBeer: BeerEntry | null;
  prefillLookup: BeerLookupResult | null;
  prefillBarcode?: string;
  userId: string | null;
  onClose: () => void;
  onSave: (beer: BeerEntry, isEdit: boolean) => Promise<void> | void;
  onOpenScanner: () => void;
}

const DEFAULT_BREAKDOWN: TastingBreakdown = {
  aroma: 4,
  taste: 4,
  appearance: 4,
  mouthfeel: 4,
  aftertaste: 4,
};

const BREAKDOWN_LABELS: Array<{ key: keyof TastingBreakdown; label: string }> = [
  { key: 'aroma', label: 'Duft / Aroma' },
  { key: 'taste', label: 'Smag' },
  { key: 'appearance', label: 'Udseende & skum' },
  { key: 'mouthfeel', label: 'Mundfylde' },
  { key: 'aftertaste', label: 'Eftersmag' },
];

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function generateDraftBeerId(): string {
  return `beer-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export function BeerFormModal({
  isOpen,
  editingBeer,
  prefillLookup,
  prefillBarcode,
  userId,
  onClose,
  onSave,
  onOpenScanner,
}: BeerFormModalProps) {
  const [draftId, setDraftId] = useState(generateDraftBeerId);
  const [name, setName] = useState('');
  const [brewery, setBrewery] = useState('');
  const [style, setStyle] = useState<string>('IPA');
  const [abv, setAbv] = useState('');
  const [ibu, setIbu] = useState('');
  const [ebc, setEbc] = useState(14);
  const [country, setCountry] = useState('Danmark');
  const [volumeMl, setVolumeMl] = useState('440');
  const [packaging, setPackaging] = useState<PackagingType>('Dåse');
  const [barcode, setBarcode] = useState('');
  const [rating, setRating] = useState(4.0);
  const [breakdown, setBreakdown] = useState<TastingBreakdown>(DEFAULT_BREAKDOWN);
  const [flavorTags, setFlavorTags] = useState<string[]>([]);
  const [notes, setNotes] = useState('');
  const [tastedAt, setTastedAt] = useState(todayIso());
  const [location, setLocation] = useState('');
  const [wouldBuyAgain, setWouldBuyAgain] = useState(true);
  const [imageUrl, setImageUrl] = useState<string | undefined>(undefined);

  const [photoUploading, setPhotoUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [inlineLookupBusy, setInlineLookupBusy] = useState(false);
  const [inlineNotice, setInlineNotice] = useState<string | null>(null);
  const [lookupSources, setLookupSources] = useState<Array<{ title: string; url: string }>>([]);
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setValidationError(null);
    setInlineNotice(null);

    if (editingBeer) {
      setDraftId(editingBeer.id);
      setName(editingBeer.name);
      setBrewery(editingBeer.brewery);
      setStyle(editingBeer.style);
      setAbv(editingBeer.abv != null ? String(editingBeer.abv).replace('.', ',') : '');
      setIbu(editingBeer.ibu != null ? String(editingBeer.ibu) : '');
      setEbc(editingBeer.ebc);
      setCountry(editingBeer.country);
      setVolumeMl(editingBeer.volumeMl != null ? String(editingBeer.volumeMl) : '');
      setPackaging(editingBeer.packaging);
      setBarcode(editingBeer.barcode);
      setRating(Math.max(1, editingBeer.rating));
      setBreakdown(editingBeer.breakdown);
      setFlavorTags(editingBeer.flavorTags);
      setNotes(editingBeer.notes);
      setTastedAt(editingBeer.tastedAt);
      setLocation(editingBeer.location);
      setWouldBuyAgain(editingBeer.wouldBuyAgain);
      setImageUrl(editingBeer.imageUrl);
      setLookupSources([]);
      return;
    }

    setDraftId(generateDraftBeerId());

    if (prefillLookup && prefillLookup.found) {
      setName(prefillLookup.name || '');
      setBrewery(prefillLookup.brewery || '');
      setStyle(prefillLookup.style || 'IPA');
      setAbv(prefillLookup.abv != null ? String(prefillLookup.abv).replace('.', ',') : '');
      setIbu(prefillLookup.ibu != null ? String(prefillLookup.ibu) : '');
      setEbc(prefillLookup.ebc ?? 14);
      setCountry(prefillLookup.country || 'Danmark');
      setVolumeMl(prefillLookup.volumeMl != null ? String(prefillLookup.volumeMl) : '330');
      setPackaging(prefillLookup.packaging || 'Dåse');
      setBarcode(prefillLookup.barcode || '');
      setRating(4.0);
      setBreakdown(DEFAULT_BREAKDOWN);
      setFlavorTags(prefillLookup.flavorTags || []);
      setNotes(prefillLookup.description || '');
      setTastedAt(todayIso());
      setLocation('');
      setWouldBuyAgain(true);
      setImageUrl(prefillLookup.imageUrl);
      setLookupSources(prefillLookup.sources || []);
      setInlineNotice(
        prefillLookup.source === 'enriched'
          ? 'Udfyldt automatisk fra stregkodedatabase og ølopslag. Tilpas og giv din bedømmelse.'
          : prefillLookup.source === 'openfoodfacts'
            ? 'Udfyldt automatisk fra Open Food Facts. Tilpas detaljerne og giv din bedømmelse.'
            : 'Udfyldt automatisk fra ølopslag. Gennemgå felterne og giv din egen score.'
      );
      return;
    }

    // Fresh manual form
    setName('');
    setBrewery('');
    setStyle('IPA');
    setAbv('');
    setIbu('');
    setEbc(14);
    setCountry('Danmark');
    setVolumeMl('440');
    setPackaging('Dåse');
    setBarcode(prefillBarcode || '');
    setRating(4.0);
    setBreakdown(DEFAULT_BREAKDOWN);
    setFlavorTags([]);
    setNotes('');
    setTastedAt(todayIso());
    setLocation('');
    setWouldBuyAgain(true);
    setImageUrl(undefined);
    setLookupSources([]);
  }, [isOpen, editingBeer, prefillLookup, prefillBarcode]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const handleInlineBarcodeLookup = async () => {
    const cleaned = barcode.replace(/\D/g, '');
    if (cleaned.length < 8 || cleaned.length > 14) {
      setValidationError('Indtast en gyldig stregkode på 8–14 cifre for automatisk opslag.');
      return;
    }
    setInlineLookupBusy(true);
    setValidationError(null);
    setInlineNotice(null);
    try {
      const res = await fetch(`/api/barcode/${encodeURIComponent(cleaned)}`);
      const data = (await res.json()) as BeerLookupResult;
      if (res.ok && data.found) {
        if (data.name) setName(data.name);
        if (data.brewery) setBrewery(data.brewery);
        if (data.style) setStyle(data.style);
        if (data.abv != null) setAbv(String(data.abv).replace('.', ','));
        if (data.ibu != null) setIbu(String(data.ibu));
        if (data.ebc != null) setEbc(data.ebc);
        if (data.country) setCountry(data.country);
        if (data.volumeMl != null) setVolumeMl(String(data.volumeMl));
        if (data.packaging) setPackaging(data.packaging);
        if (data.flavorTags && data.flavorTags.length > 0) setFlavorTags(data.flavorTags);
        if (data.description && !notes.trim()) setNotes(data.description);
        if (data.imageUrl) setImageUrl(data.imageUrl);
        setLookupSources(data.sources || []);
        setInlineNotice('Øloplysninger hentet automatisk fra stregkoden.');
      } else {
        setValidationError('Stregkoden blev ikke fundet. Du kan fortsætte med at udfylde manuelt.');
      }
    } catch {
      setValidationError('Kunne ikke kontakte stregkodeopslaget.');
    } finally {
      setInlineLookupBusy(false);
    }
  };

  const handlePhotoUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setPhotoUploading(true);
    setValidationError(null);
    try {
      const targetId = editingBeer?.id || draftId;
      const uploaded = await uploadBeerPhoto(file, userId, targetId);
      setImageUrl(uploaded.url);
    } catch {
      setValidationError('Kunne ikke indlæse det valgte billede.');
    } finally {
      setPhotoUploading(false);
    }
  };

  const toggleFlavorTag = (tag: string) => {
    setFlavorTags((prev) =>
      prev.includes(tag) ? prev.filter((item) => item !== tag) : [...prev, tag]
    );
  };

  const applyAverageRatingFromBreakdown = () => {
    const vals = Object.values(breakdown);
    const avg = vals.reduce((acc, v) => acc + v, 0) / vals.length;
    const roundedQuarter = Math.round(avg * 4) / 4;
    setRating(Math.min(5, Math.max(1, roundedQuarter)));
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const trimmedName = name.trim();
    const trimmedBrewery = brewery.trim();

    if (!trimmedName) {
      setValidationError('Indtast venligst navnet på øllen.');
      return;
    }

    const parsedAbv = abv.trim()
      ? Number.parseFloat(abv.trim().replace(',', '.'))
      : null;
    const parsedIbu = ibu.trim() ? Number.parseInt(ibu.trim(), 10) : null;
    const parsedVol = volumeMl.trim() ? Number.parseInt(volumeMl.trim(), 10) : null;

    const now = new Date().toISOString();
    const entry: BeerEntry = {
      id: editingBeer?.id || draftId,
      name: trimmedName.slice(0, 120),
      brewery: (trimmedBrewery || 'Ukendt bryggeri').slice(0, 100),
      style: (style.trim() || 'Andet').slice(0, 60),
      abv: parsedAbv != null && Number.isFinite(parsedAbv) ? Math.min(25, Math.max(0, parsedAbv)) : null,
      ibu: parsedIbu != null && Number.isFinite(parsedIbu) ? Math.min(120, Math.max(0, parsedIbu)) : null,
      ebc,
      country: (country.trim() || 'Danmark').slice(0, 60),
      volumeMl:
        parsedVol != null && Number.isFinite(parsedVol) ? Math.min(5000, Math.max(50, parsedVol)) : null,
      packaging,
      barcode: barcode.replace(/\D/g, '').slice(0, 16),
      rating: Math.min(5, Math.max(1, rating)),
      breakdown,
      flavorTags: flavorTags.slice(0, 12),
      notes: notes.trim().slice(0, 2000),
      tastedAt: tastedAt || todayIso(),
      location: location.trim().slice(0, 120),
      wouldBuyAgain,
      imageUrl,
      createdAt: editingBeer?.createdAt || now,
      updatedAt: now,
    };

    setSaving(true);
    setValidationError(null);
    try {
      await onSave(entry, Boolean(editingBeer));
    } catch {
      setValidationError('Kunne ikke gemme øllen lige nu. Prøv igen.');
    } finally {
      setSaving(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-[#181715]/60 backdrop-blur-xs p-0 md:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="beer-form-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-3xl bg-[#FAF9F6] rounded-t-3xl md:rounded-2xl border border-[#E4E0D8] shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
        {/* Top bar */}
        <div className="flex items-center justify-between gap-4 px-6 py-5 border-b border-[#E4E0D8]">
          <div>
            <h2 id="beer-form-title" className="text-xl font-semibold text-[#181715]">
              {editingBeer ? 'Rediger øl' : 'Log ny øl'}
            </h2>
            <p className="text-xs text-[#6A655D] mt-0.5">
              Registrer smagsnoter, delscores og specifikationer i dit katalog
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {!editingBeer && (
              <button
                type="button"
                onClick={onOpenScanner}
                className="min-h-[40px] px-3.5 py-2 rounded-xl border border-[#DCD7CD] bg-white text-xs font-medium text-[#181715] hover:border-[#B45309] hover:text-[#B45309] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <ScanBarcode size={15} />
                Scan stregkode
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#57524B] hover:bg-[#EFECE6] hover:text-[#181715] transition-colors"
              aria-label="Luk formular"
            >
              <X size={20} />
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-6 py-6 space-y-8">
          {inlineNotice && (
            <div className="rounded-xl bg-[#FEF3C7]/60 border border-[#B45309]/25 px-4 py-3 text-xs text-[#78350F] space-y-1.5">
              <p className="font-medium">{inlineNotice}</p>
              {lookupSources.length > 0 && (
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#92400E]">
                  <span>Kilder:</span>
                  {lookupSources.map((src) => (
                    <a
                      key={src.url}
                      href={src.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 underline underline-offset-2 hover:text-[#181715]"
                    >
                      {src.title}
                      <ExternalLink size={11} />
                    </a>
                  ))}
                </div>
              )}
            </div>
          )}

          {validationError && (
            <div className="rounded-xl bg-[#FEF2F2] border border-[#DC2626]/25 px-4 py-3 text-xs text-[#991B1B]">
              {validationError}
            </div>
          )}

          {/* Section 1: Basic Info + Photo */}
          <section className="space-y-5">
            <h3 className="text-sm font-semibold text-[#181715]">Øl-oplysninger</h3>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
              {/* Photo preview & upload */}
              <div className="md:col-span-4 space-y-2.5">
                <div className="aspect-[4/3] w-full rounded-xl overflow-hidden bg-[#EFECE6] border border-[#E4E0D8]">
                  <BeerImage
                    src={imageUrl}
                    alt={name || 'Forhåndsvisning af øl'}
                    style={style}
                    ebc={ebc}
                    className="w-full h-full"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <label className="flex-1 min-h-[40px] px-3 py-2 rounded-lg border border-[#DCD7CD] bg-white hover:bg-[#EFECE6] text-xs font-medium text-[#181715] inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors">
                    {photoUploading ? <Loader2 size={14} className="animate-spin" /> : <Upload size={14} />}
                    {photoUploading ? 'Uploader...' : imageUrl ? 'Skift foto' : 'Upload foto'}
                    <input
                      type="file"
                      accept="image/*"
                      disabled={photoUploading}
                      onChange={handlePhotoUpload}
                      className="hidden"
                    />
                  </label>
                  {imageUrl && !photoUploading && (
                    <button
                      type="button"
                      onClick={() => setImageUrl(undefined)}
                      className="min-h-[40px] min-w-[40px] rounded-lg border border-[#DCD7CD] bg-white text-[#6A655D] hover:text-[#DC2626] hover:border-[#DC2626]/40 flex items-center justify-center transition-colors"
                      aria-label="Fjern foto"
                    >
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>
              </div>

              {/* Fields */}
              <div className="md:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label htmlFor="beer-name" className="block text-xs font-medium text-[#57524B] mb-1">
                    Ølnavn *
                  </label>
                  <input
                    id="beer-name"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Fx 45 Days Organic Pilsner"
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#DCD7CD] bg-white text-sm text-[#181715] focus:outline-none focus:border-[#B45309] focus:ring-2 focus:ring-[#B45309]/15"
                  />
                </div>

                <div>
                  <label htmlFor="beer-brewery" className="block text-xs font-medium text-[#57524B] mb-1">
                    Bryggeri
                  </label>
                  <input
                    id="beer-brewery"
                    type="text"
                    value={brewery}
                    onChange={(e) => setBrewery(e.target.value)}
                    placeholder="Fx To Øl"
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#DCD7CD] bg-white text-sm text-[#181715] focus:outline-none focus:border-[#B45309] focus:ring-2 focus:ring-[#B45309]/15"
                  />
                </div>

                <div>
                  <label htmlFor="beer-style" className="block text-xs font-medium text-[#57524B] mb-1">
                    Øltype / Stil
                  </label>
                  <select
                    id="beer-style"
                    value={BEER_STYLES.includes(style as (typeof BEER_STYLES)[number]) ? style : 'Andet'}
                    onChange={(e) => setStyle(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#DCD7CD] bg-white text-sm text-[#181715] focus:outline-none focus:border-[#B45309] focus:ring-2 focus:ring-[#B45309]/15"
                  >
                    {BEER_STYLES.map((item) => (
                      <option key={item} value={item}>
                        {item}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="beer-abv" className="block text-xs font-medium text-[#57524B] mb-1">
                    Alkohol (ABV %)
                  </label>
                  <input
                    id="beer-abv"
                    type="text"
                    inputMode="decimal"
                    value={abv}
                    onChange={(e) => setAbv(e.target.value)}
                    placeholder="5,5"
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#DCD7CD] bg-white font-mono text-sm text-[#181715] focus:outline-none focus:border-[#B45309] focus:ring-2 focus:ring-[#B45309]/15"
                  />
                </div>

                <div>
                  <label htmlFor="beer-ibu" className="block text-xs font-medium text-[#57524B] mb-1">
                    Bitterhed (IBU)
                  </label>
                  <input
                    id="beer-ibu"
                    type="number"
                    min={0}
                    max={120}
                    value={ibu}
                    onChange={(e) => setIbu(e.target.value)}
                    placeholder="35"
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#DCD7CD] bg-white font-mono text-sm text-[#181715] focus:outline-none focus:border-[#B45309] focus:ring-2 focus:ring-[#B45309]/15"
                  />
                </div>

                <div>
                  <label htmlFor="beer-country" className="block text-xs font-medium text-[#57524B] mb-1">
                    Land
                  </label>
                  <input
                    id="beer-country"
                    type="text"
                    value={country}
                    onChange={(e) => setCountry(e.target.value)}
                    placeholder="Danmark"
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#DCD7CD] bg-white text-sm text-[#181715] focus:outline-none focus:border-[#B45309] focus:ring-2 focus:ring-[#B45309]/15"
                  />
                </div>

                <div>
                  <label htmlFor="beer-volume" className="block text-xs font-medium text-[#57524B] mb-1">
                    Volumen (ml)
                  </label>
                  <input
                    id="beer-volume"
                    type="number"
                    min={50}
                    max={5000}
                    value={volumeMl}
                    onChange={(e) => setVolumeMl(e.target.value)}
                    placeholder="440"
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#DCD7CD] bg-white font-mono text-sm text-[#181715] focus:outline-none focus:border-[#B45309] focus:ring-2 focus:ring-[#B45309]/15"
                  />
                </div>
              </div>
            </div>

            {/* Packaging + Barcode row */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <span className="block text-xs font-medium text-[#57524B] mb-1.5">Emballage</span>
                <div className="grid grid-cols-3 gap-1 p-1 bg-[#EFECE6] rounded-xl">
                  {(['Dåse', 'Flaske', 'Fad'] as PackagingType[]).map((pkg) => (
                    <button
                      key={pkg}
                      type="button"
                      onClick={() => setPackaging(pkg)}
                      className={`min-h-[38px] text-xs font-medium rounded-lg transition-colors ${
                        packaging === pkg
                          ? 'bg-white text-[#181715] shadow-xs'
                          : 'text-[#57524B] hover:text-[#181715]'
                      }`}
                    >
                      {pkg}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label htmlFor="beer-barcode" className="block text-xs font-medium text-[#57524B] mb-1.5">
                  Stregkode (EAN / UPC)
                </label>
                <div className="flex gap-2">
                  <input
                    id="beer-barcode"
                    type="text"
                    inputMode="numeric"
                    value={barcode}
                    onChange={(e) => setBarcode(e.target.value)}
                    placeholder="5740700030581"
                    className="flex-1 min-h-[44px] px-3.5 rounded-xl border border-[#DCD7CD] bg-white font-mono text-sm text-[#181715] focus:outline-none focus:border-[#B45309] focus:ring-2 focus:ring-[#B45309]/15"
                  />
                  <button
                    type="button"
                    onClick={() => void handleInlineBarcodeLookup()}
                    disabled={inlineLookupBusy}
                    className="min-h-[44px] px-3.5 rounded-xl border border-[#DCD7CD] bg-white text-xs font-medium text-[#181715] hover:border-[#B45309] hover:text-[#B45309] inline-flex items-center gap-1.5 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
                  >
                    {inlineLookupBusy ? <Loader2 size={14} className="animate-spin" /> : <Camera size={14} />}
                    Slå op
                  </button>
                </div>
              </div>
            </div>

            {/* EBC Color Swatch Picker */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-medium text-[#57524B]">Ølfarve (EBC)</span>
                <span className="font-mono text-xs tabular-nums text-[#6A655D]">EBC {ebc}</span>
              </div>
              <div className="grid grid-cols-7 gap-2">
                {EBC_SWATCHES.map((swatch) => {
                  const selected = Math.abs(ebc - swatch.ebc) <= 5;
                  return (
                    <button
                      key={swatch.ebc}
                      type="button"
                      onClick={() => setEbc(swatch.ebc)}
                      className={`group flex flex-col items-center gap-1.5 py-2 px-1 rounded-xl border transition-colors ${
                        selected
                          ? 'border-[#B45309] bg-white'
                          : 'border-transparent hover:bg-[#EFECE6]'
                      }`}
                    >
                      <span
                        className="w-7 h-7 rounded-full border border-black/15"
                        style={{ backgroundColor: swatch.hex }}
                      />
                      <span className="text-[11px] text-[#57524B] truncate max-w-full">
                        {swatch.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          <hr className="border-[#E4E0D8]" />

          {/* Section 2: Overall Score & Breakdown */}
          <section className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-[#181715]">Samlet bedømmelse</h3>
              <button
                type="button"
                onClick={applyAverageRatingFromBreakdown}
                className="text-xs font-medium text-[#B45309] hover:text-[#92400E] underline underline-offset-4"
              >
                Beregn ud fra delscores
              </button>
            </div>

            <StarRatingInput value={rating} onChange={setRating} />

            {/* 5 Tasting Breakdown Sliders */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-4 pt-2">
              {BREAKDOWN_LABELS.map(({ key, label }) => (
                <div key={key} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <label htmlFor={`breakdown-${key}`} className="font-medium text-[#57524B]">
                      {label}
                    </label>
                    <span className="font-mono font-medium tabular-nums text-[#181715]">
                      {formatDanishNumber(breakdown[key], breakdown[key] % 1 === 0 ? 1 : 2)} / 5
                    </span>
                  </div>
                  <input
                    id={`breakdown-${key}`}
                    type="range"
                    min={1}
                    max={5}
                    step={0.25}
                    value={breakdown[key]}
                    onChange={(e) =>
                      setBreakdown((prev) => ({
                        ...prev,
                        [key]: Number.parseFloat(e.target.value),
                      }))
                    }
                    className="w-full humle-range"
                  />
                </div>
              ))}
            </div>
          </section>

          <hr className="border-[#E4E0D8]" />

          {/* Section 3: Flavor notes & context */}
          <section className="space-y-5">
            <h3 className="text-sm font-semibold text-[#181715]">Smagsnoter & kontekst</h3>

            <div>
              <span className="block text-xs font-medium text-[#57524B] mb-2">
                Smagsstikord (vælg dem der passer)
              </span>
              <div className="flex flex-wrap gap-2">
                {FLAVOR_DESCRIPTORS.map((tag) => {
                  const active = flavorTags.includes(tag);
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => toggleFlavorTag(tag)}
                      aria-pressed={active}
                      className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                        active
                          ? 'bg-[#181715] text-white border-[#181715]'
                          : 'bg-white text-[#57524B] border-[#DCD7CD] hover:border-[#181715] hover:text-[#181715]'
                      }`}
                    >
                      {tag}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label htmlFor="beer-notes" className="block text-xs font-medium text-[#57524B] mb-1.5">
                Personlige smagsnoter
              </label>
              <textarea
                id="beer-notes"
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Beskriv duft, balance, kulsyre, temperatur og hvad der gjorde øllen mindeværdig..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCD7CD] bg-white text-sm text-[#181715] leading-relaxed focus:outline-none focus:border-[#B45309] focus:ring-2 focus:ring-[#B45309]/15"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="beer-date" className="block text-xs font-medium text-[#57524B] mb-1">
                  Dato smagt
                </label>
                <input
                  id="beer-date"
                  type="date"
                  value={tastedAt}
                  onChange={(e) => setTastedAt(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#DCD7CD] bg-white font-mono text-sm text-[#181715] focus:outline-none focus:border-[#B45309] focus:ring-2 focus:ring-[#B45309]/15"
                />
              </div>
              <div>
                <label htmlFor="beer-location" className="block text-xs font-medium text-[#57524B] mb-1">
                  Sted / Bar
                </label>
                <input
                  id="beer-location"
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="Fx Hjemme, Brus eller Ølbar"
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#DCD7CD] bg-white text-sm text-[#181715] focus:outline-none focus:border-[#B45309] focus:ring-2 focus:ring-[#B45309]/15"
                />
              </div>
            </div>

            <label className="flex items-center gap-3 cursor-pointer select-none pt-1">
              <input
                type="checkbox"
                checked={wouldBuyAgain}
                onChange={(e) => setWouldBuyAgain(e.target.checked)}
                className="w-5 h-5 rounded border-[#DCD7CD] accent-[#B45309]"
              />
              <span className="text-sm text-[#181715]">Vil gerne købe eller drikke denne øl igen</span>
            </label>
          </section>

          {/* Footer Actions */}
          <div className="sticky bottom-0 -mx-6 -mb-6 px-6 py-4 bg-[#FAF9F6]/95 backdrop-blur-sm border-t border-[#E4E0D8] flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-5 rounded-xl border border-[#DCD7CD] bg-white text-sm font-medium text-[#3F3B36] hover:bg-[#EFECE6] transition-colors whitespace-nowrap"
            >
              Annuller
            </button>
            <button
              type="submit"
              disabled={saving || photoUploading}
              className="min-h-[44px] px-6 rounded-xl bg-[#B45309] text-white text-sm font-medium hover:bg-[#92400E] disabled:opacity-60 inline-flex items-center gap-2 transition-colors whitespace-nowrap"
            >
              {saving && <Loader2 size={15} className="animate-spin" />}
              {saving ? 'Gemmer...' : editingBeer ? 'Gem ændringer' : 'Gem i ølkatalog'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
