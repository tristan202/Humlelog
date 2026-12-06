import { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import {
  BarChart3,
  BookOpen,
  Building2,
  Cloud,
  CloudUpload,
  Database,
  LayoutGrid,
  List,
  Loader2,
  LogIn,
  Plus,
  ScanBarcode,
  Search,
  X,
} from 'lucide-react';
import { BarcodeScannerModal } from './components/BarcodeScannerModal';
import { BeerDetailDrawer } from './components/BeerDetailDrawer';
import { BeerFormModal } from './components/BeerFormModal';
import { BeerImage } from './components/BeerImage';
import { BreweriesView } from './components/BreweriesView';
import { DataBackupView } from './components/DataBackupView';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PWAInstallButton } from './components/PWAInstallButton';
import { StarRatingDisplay } from './components/StarRating';
import { TasteInsightsView } from './components/TasteInsightsView';
import {
  ebcToHex,
  formatDanishDate,
  formatDanishNumber,
  HERO_IMAGE_PATH,
} from './data/beerConstants';
import { INITIAL_BEERS } from './data/initialBeers';
import { auth, googleProvider } from './firebase';
import {
  deleteBeerFromFirestore,
  importBeersToFirestore,
  saveBeerToFirestore,
  subscribeUserBeers,
} from './services/beerFirestore';
import { AppView, BeerEntry, BeerLookupResult, SortOption } from './types/beer';
import { loadBeers, resetToSampleBeers, saveBeers } from './utils/storage';

export default function App() {
  // Auth state
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);

  // Local vs Cloud catalog state
  const [localBeers, setLocalBeers] = useState<BeerEntry[]>(() => loadBeers());
  const [cloudBeers, setCloudBeers] = useState<BeerEntry[]>([]);
  const [cloudLoading, setCloudLoading] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);

  const [activeView, setActiveView] = useState<AppView>('catalog');

  // Filtering & sorting
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedStyle, setSelectedStyle] = useState<string>('Alle');
  const [selectedBrewery, setSelectedBrewery] = useState<string | null>(null);
  const [sortBy, setSortBy] = useState<SortOption>('newest');
  const [layoutMode, setLayoutMode] = useState<'grid' | 'list'>('grid');

  // Modals & drawers
  const [scannerOpen, setScannerOpen] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [editingBeer, setEditingBeer] = useState<BeerEntry | null>(null);
  const [prefillLookup, setPrefillLookup] = useState<BeerLookupResult | null>(null);
  const [prefillBarcode, setPrefillBarcode] = useState<string | undefined>(undefined);
  const [selectedBeer, setSelectedBeer] = useState<BeerEntry | null>(null);

  // Toast feedback
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 3400);
  };

  // Track Firebase Auth session
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      setSyncError(null);
    });
    return unsubscribe;
  }, []);

  // Persist local catalog whenever signed out
  useEffect(() => {
    saveBeers(localBeers);
  }, [localBeers]);

  // Subscribe to Firestore live catalog strictly when auth is ready and user is signed in
  const uid = user?.uid ?? null;
  useEffect(() => {
    if (!authReady || !uid) {
      setCloudBeers([]);
      setCloudLoading(false);
      return;
    }

    setCloudLoading(true);
    const unsubscribe = subscribeUserBeers(
      uid,
      (entries) => {
        setCloudBeers(entries);
        setCloudLoading(false);
        setSyncError(null);
      },
      (err) => {
        setCloudLoading(false);
        if (err.message.includes('Quota exceeded')) {
          setSyncError('Daglig Firestore-kvote er nået. Prøv igen i morgen.');
        } else {
          setSyncError('Kunne ikke hente dine øl fra Firestore lige nu.');
        }
      }
    );

    return unsubscribe;
  }, [authReady, uid]);

  const beers = user ? cloudBeers : localBeers;

  // Derived stats
  const summaryStats = useMemo(() => {
    const count = beers.length;
    const avg = count > 0 ? beers.reduce((sum, b) => sum + b.rating, 0) / count : 0;
    const brewerySet = new Set(beers.map((b) => b.brewery.trim().toLowerCase()));
    const styleFreq = new Map<string, number>();
    for (const beer of beers) {
      styleFreq.set(beer.style, (styleFreq.get(beer.style) || 0) + 1);
    }
    let topStyle = '—';
    let topCount = 0;
    for (const [st, c] of styleFreq.entries()) {
      if (c > topCount) {
        topCount = c;
        topStyle = st;
      }
    }
    return {
      count,
      avg,
      breweries: brewerySet.size,
      topStyle,
    };
  }, [beers]);

  // Distinct styles present in catalog for interactive filter buttons
  const availableStyles = useMemo(() => {
    const styles = new Set<string>();
    for (const beer of beers) {
      styles.add(beer.style);
    }
    return ['Alle', ...Array.from(styles).sort((a, b) => a.localeCompare(b, 'da'))];
  }, [beers]);

  // Filtered and sorted beers
  const filteredBeers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = beers.filter((beer) => {
      if (selectedStyle !== 'Alle' && beer.style !== selectedStyle) return false;
      if (selectedBrewery && beer.brewery !== selectedBrewery) return false;
      if (!q) return true;
      return (
        beer.name.toLowerCase().includes(q) ||
        beer.brewery.toLowerCase().includes(q) ||
        beer.style.toLowerCase().includes(q) ||
        beer.country.toLowerCase().includes(q) ||
        beer.notes.toLowerCase().includes(q) ||
        beer.barcode.includes(q) ||
        beer.flavorTags.some((tag) => tag.toLowerCase().includes(q))
      );
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'highest') {
        return b.rating - a.rating || b.tastedAt.localeCompare(a.tastedAt);
      }
      if (sortBy === 'abv_desc') {
        return (b.abv ?? -1) - (a.abv ?? -1);
      }
      if (sortBy === 'name_asc') {
        return a.name.localeCompare(b.name, 'da');
      }
      return b.tastedAt.localeCompare(a.tastedAt) || b.createdAt.localeCompare(a.createdAt);
    });
  }, [beers, searchQuery, selectedStyle, selectedBrewery, sortBy]);

  // Auth Handlers
  const handleSignIn = async () => {
    await signInWithPopup(auth, googleProvider);
    showToast('Logget ind med Google — skysynkronisering aktiv');
  };

  const handleSignOut = async () => {
    await signOut(auth);
    setSelectedBeer(null);
    showToast('Logget ud');
  };

  const handleSyncLocalToCloud = async () => {
    if (!user || localBeers.length === 0) return;
    const count = await importBeersToFirestore(user.uid, localBeers);
    showToast(`Overførte ${count} lokale øl til skyen`);
  };

  // Catalog CRUD Handlers
  const openManualAdd = (barcode?: string) => {
    setEditingBeer(null);
    setPrefillLookup(null);
    setPrefillBarcode(barcode);
    setScannerOpen(false);
    setFormOpen(true);
  };

  const handleScannerResult = (result: BeerLookupResult) => {
    setEditingBeer(null);
    setPrefillBarcode(undefined);
    setPrefillLookup(result);
    setScannerOpen(false);
    setFormOpen(true);
  };

  const handleSaveBeer = async (entry: BeerEntry, isEdit: boolean) => {
    if (user) {
      const saved = await saveBeerToFirestore(user.uid, entry, isEdit);
      setFormOpen(false);
      setEditingBeer(null);
      setPrefillLookup(null);
      setSelectedBeer(saved);
      showToast(isEdit ? `Opdaterede "${saved.name}" i skyen` : `Gemte "${saved.name}" i skyen`);
      return;
    }

    setLocalBeers((prev) => {
      const exists = prev.some((item) => item.id === entry.id);
      if (exists) {
        return prev.map((item) => (item.id === entry.id ? entry : item));
      }
      return [entry, ...prev];
    });
    setFormOpen(false);
    setEditingBeer(null);
    setPrefillLookup(null);
    setSelectedBeer(entry);
    showToast(isEdit ? `Opdaterede "${entry.name}"` : `Tilføjede "${entry.name}" til kataloget`);
  };

  const handleDeleteBeer = async (id: string) => {
    const target = beers.find((b) => b.id === id);
    if (user) {
      await deleteBeerFromFirestore(id);
    } else {
      setLocalBeers((prev) => prev.filter((b) => b.id !== id));
    }
    setSelectedBeer(null);
    if (target) {
      showToast(`Slettede "${target.name}"`);
    }
  };

  const handleEditFromDetail = (beer: BeerEntry) => {
    setSelectedBeer(null);
    setPrefillLookup(null);
    setPrefillBarcode(undefined);
    setEditingBeer(beer);
    setFormOpen(true);
  };

  const handleImportBeers = async (imported: BeerEntry[]) => {
    if (user) {
      const count = await importBeersToFirestore(user.uid, imported);
      showToast(`Importerede ${count} øl til din cloud-konto`);
    } else {
      setLocalBeers(imported);
      showToast(`Importerede ${imported.length} øl`);
    }
  };

  const handleResetSamples = async () => {
    if (user) {
      const uniqueSamples = INITIAL_BEERS.map((beer) => ({
        ...beer,
        id: `${beer.id}-${user.uid.slice(0, 6)}`,
      }));
      await importBeersToFirestore(user.uid, uniqueSamples);
      showToast('Indlæste 5 eksempel-øl i skyen');
    } else {
      setLocalBeers(resetToSampleBeers());
      showToast('Eksempel-øl gendannet');
    }
  };

  const navItems: Array<{ id: AppView; label: string; icon: typeof BookOpen }> = [
    { id: 'catalog', label: 'Katalog', icon: BookOpen },
    { id: 'insights', label: 'Smagsprofil', icon: BarChart3 },
    { id: 'breweries', label: 'Bryggerier', icon: Building2 },
    { id: 'data', label: 'Konto', icon: Database },
  ];

  return (
    <div className="min-h-screen bg-[#F7F6F2] text-[#181715] flex flex-col pb-20 md:pb-0">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 bg-[#F7F6F2]/92 backdrop-blur-md border-b border-[#E4E0D8]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-14 md:h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single wordmark */}
          <button
            type="button"
            onClick={() => {
              setActiveView('catalog');
              setSelectedBrewery(null);
            }}
            className="font-editorial text-xl sm:text-2xl font-semibold tracking-tight text-[#181715] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B45309] rounded-md"
          >
            Humlelog
          </button>

          {/* Zone 2: Clean single-line text navigation links */}
          <nav
            aria-label="Hovednavigation"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-[#57524B]"
          >
            {navItems.map((item) => {
              const active = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveView(item.id)}
                  className={`py-1 whitespace-nowrap shrink-0 transition-colors border-b-2 ${
                    active
                      ? 'text-[#181715] border-[#B45309]'
                      : 'border-transparent hover:text-[#181715] hover:border-[#DCD7CD]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 Primary CTA */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => setScannerOpen(true)}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-[#B45309] text-white text-xs sm:text-sm font-medium hover:bg-[#92400E] inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
            >
              <ScanBarcode size={16} />
              Scan øl
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
        {activeView === 'catalog' && (
          <div className="space-y-12">
            {/* Editorial Split Hero */}
            <section className="space-y-8">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
                <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
                  <div className="space-y-3">
                    <h1 className="text-[clamp(2.25rem,4vw,3.35rem)] leading-[1.08] font-semibold text-[#181715] tracking-tight">
                      Din personlige smagsjournal for øl
                    </h1>
                    <p className="text-base text-[#57524B] leading-relaxed max-w-xl">
                      Scan stregkoden på flasken eller dåsen for automatisk at hente navn, bryggeri, øltype og alkoholprocent — og gem dine egne smagsnoter, fotos og 1–5 stjernevurdering.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() => setScannerOpen(true)}
                      className="min-h-[48px] px-6 py-3 rounded-xl bg-[#B45309] text-white text-sm font-medium hover:bg-[#92400E] inline-flex items-center gap-2 transition-colors whitespace-nowrap"
                    >
                      <ScanBarcode size={18} />
                      Scan stregkode
                    </button>
                    <button
                      type="button"
                      onClick={() => openManualAdd()}
                      className="min-h-[48px] px-5 py-3 rounded-xl border border-[#DCD7CD] bg-white text-[#181715] text-sm font-medium hover:bg-[#EFECE6] inline-flex items-center gap-2 transition-colors whitespace-nowrap"
                    >
                      <Plus size={18} />
                      Tilføj manuelt
                    </button>
                  </div>

                  {/* Subtle Cloud Sync line */}
                  {authReady && (
                    <div className="pt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#6A655D]">
                      {user ? (
                        <>
                          <span className="inline-flex items-center gap-1.5 text-[#3F3B36] font-medium">
                            <Cloud size={14} className="text-[#B45309]" />
                            Synkroniseret med {user.email || user.displayName}
                          </span>
                          <span aria-hidden="true">·</span>
                          <button
                            type="button"
                            onClick={() => void handleSignOut()}
                            className="hover:text-[#181715] underline underline-offset-4"
                          >
                            Log ud
                          </button>
                          <span aria-hidden="true">·</span>
                          <PWAInstallButton variant="inline" />
                        </>
                      ) : (
                        <>
                          <span>Gemt lokalt i browseren</span>
                          <span aria-hidden="true">·</span>
                          <button
                            type="button"
                            onClick={() => void handleSignIn()}
                            className="inline-flex items-center gap-1 font-medium text-[#B45309] hover:text-[#92400E] underline underline-offset-4"
                          >
                            <LogIn size={13} />
                            Log ind med Google
                          </button>
                          <span aria-hidden="true">·</span>
                          <PWAInstallButton variant="inline" />
                        </>
                      )}
                    </div>
                  )}
                </div>

                <div className="lg:col-span-6">
                  <div className="aspect-[16/10] lg:aspect-auto lg:h-full min-h-[240px] rounded-2xl overflow-hidden bg-[#EFECE6] border border-[#E4E0D8]">
                    <img
                      src={HERO_IMAGE_PATH}
                      alt="Tre smagsglas med lys pilsner, gylden IPA og mørk stout ved siden af en smagsnotesbog"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>
                </div>
              </div>

              {/* Full-width 4-column Summary Strip */}
              <dl className="grid grid-cols-2 lg:grid-cols-4 border-y border-[#E4E0D8] divide-y lg:divide-y-0 lg:divide-x divide-[#E4E0D8]">
                <div className="py-4 lg:py-5 lg:pr-6">
                  <dt className="text-xs text-[#6A655D]">Øl katalogiseret</dt>
                  <dd className="font-mono text-2xl font-semibold tabular-nums text-[#181715] mt-1">
                    {summaryStats.count}
                  </dd>
                </div>
                <div className="py-4 lg:py-5 lg:px-6">
                  <dt className="text-xs text-[#6A655D]">Gennemsnitlig score</dt>
                  <dd className="font-mono text-2xl font-semibold tabular-nums text-[#181715] mt-1">
                    {summaryStats.count > 0 ? `${formatDanishNumber(summaryStats.avg, 2)} / 5` : '—'}
                  </dd>
                </div>
                <div className="py-4 lg:py-5 lg:px-6">
                  <dt className="text-xs text-[#6A655D]">Bryggerier</dt>
                  <dd className="font-mono text-2xl font-semibold tabular-nums text-[#181715] mt-1">
                    {summaryStats.breweries}
                  </dd>
                </div>
                <div className="py-4 lg:py-5 lg:pl-6">
                  <dt className="text-xs text-[#6A655D]">Mest smagte øltype</dt>
                  <dd className="text-lg font-semibold text-[#181715] mt-1.5 truncate">
                    {summaryStats.topStyle}
                  </dd>
                </div>
              </dl>
            </section>

            {syncError && (
              <div className="rounded-xl bg-[#FEF2F2] border border-[#DC2626]/25 px-4 py-3 text-xs text-[#991B1B]">
                {syncError}
              </div>
            )}

            {/* Filter & Search Toolbar */}
            <section aria-label="Søg og filtrer ølkatalog" className="space-y-4">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="relative flex-1 max-w-md">
                  <Search
                    size={16}
                    className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8A8378]"
                  />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Søg øl, bryggeri, smagsnoter eller stregkode..."
                    aria-label="Søg i ølkatalog"
                    className="w-full min-h-[44px] pl-10 pr-9 rounded-xl border border-[#DCD7CD] bg-white text-sm text-[#181715] placeholder:text-[#8A8378] focus:outline-none focus:border-[#B45309] focus:ring-2 focus:ring-[#B45309]/15"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      aria-label="Ryd søgning"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#8A8378] hover:text-[#181715]"
                    >
                      <X size={15} />
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-3 flex-wrap">
                  <label className="sr-only" htmlFor="catalog-sort">
                    Sortering
                  </label>
                  <select
                    id="catalog-sort"
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as SortOption)}
                    className="min-h-[44px] px-3.5 rounded-xl border border-[#DCD7CD] bg-white text-xs sm:text-sm font-medium text-[#181715] focus:outline-none focus:border-[#B45309]"
                  >
                    <option value="newest">Nyeste smagt</option>
                    <option value="highest">Højeste score</option>
                    <option value="abv_desc">Højeste alkohol %</option>
                    <option value="name_asc">Navn (A–Å)</option>
                  </select>

                  <div className="inline-flex items-center p-1 rounded-xl bg-[#EFECE6]">
                    <button
                      type="button"
                      onClick={() => setLayoutMode('grid')}
                      aria-label="Gittervisning"
                      aria-pressed={layoutMode === 'grid'}
                      className={`min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg transition-colors ${
                        layoutMode === 'grid'
                          ? 'bg-white text-[#181715] shadow-xs'
                          : 'text-[#6A655D] hover:text-[#181715]'
                      }`}
                    >
                      <LayoutGrid size={16} />
                    </button>
                    <button
                      type="button"
                      onClick={() => setLayoutMode('list')}
                      aria-label="Listevisning"
                      aria-pressed={layoutMode === 'list'}
                      className={`min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg transition-colors ${
                        layoutMode === 'list'
                          ? 'bg-white text-[#181715] shadow-xs'
                          : 'text-[#6A655D] hover:text-[#181715]'
                      }`}
                    >
                      <List size={16} />
                    </button>
                  </div>
                </div>
              </div>

              {availableStyles.length > 1 && (
                <div className="flex items-center gap-2 overflow-x-auto pb-1">
                  {availableStyles.map((styleName) => {
                    const active = selectedStyle === styleName;
                    return (
                      <button
                        key={styleName}
                        type="button"
                        onClick={() => setSelectedStyle(styleName)}
                        className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                          active
                            ? 'bg-[#181715] text-white'
                            : 'bg-[#EFECE6] text-[#57524B] hover:text-[#181715]'
                        }`}
                      >
                        {styleName}
                      </button>
                    );
                  })}
                </div>
              )}

              {selectedBrewery && (
                <div className="flex items-center justify-between py-2 px-3.5 rounded-xl bg-[#EFECE6] text-xs text-[#3F3B36]">
                  <span>
                    Viser kun øl fra <strong className="text-[#181715]">{selectedBrewery}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedBrewery(null)}
                    className="font-medium text-[#B45309] hover:text-[#92400E] underline underline-offset-4"
                  >
                    Vis alle bryggerier
                  </button>
                </div>
              )}
            </section>

            {/* Beer Catalog Grid / List */}
            <section aria-label="Ølkatalog">
              {cloudLoading ? (
                <div className="py-16 flex flex-col items-center justify-center gap-3 text-sm text-[#6A655D]">
                  <Loader2 size={24} className="animate-spin text-[#B45309]" />
                  <span>Henter dit ølkatalog fra Firestore...</span>
                </div>
              ) : beers.length === 0 && user ? (
                <div className="py-16 text-center border border-dashed border-[#DCD7CD] rounded-2xl bg-white/70 space-y-4 px-6">
                  <h2 className="text-xl font-semibold text-[#181715]">
                    Din cloud-smagsjournal er klar
                  </h2>
                  <p className="text-sm text-[#6A655D] max-w-md mx-auto">
                    Scan din første øl med stregkodescanneren, eller overfør dine lokale øl til din Google-konto.
                  </p>
                  <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
                    <button
                      type="button"
                      onClick={() => setScannerOpen(true)}
                      className="min-h-[44px] px-5 rounded-xl bg-[#B45309] text-white text-xs font-medium hover:bg-[#92400E] inline-flex items-center gap-1.5 transition-colors"
                    >
                      <ScanBarcode size={15} />
                      Scan første øl
                    </button>
                    {localBeers.length > 0 && (
                      <button
                        type="button"
                        onClick={() => void handleSyncLocalToCloud()}
                        className="min-h-[44px] px-5 rounded-xl border border-[#DCD7CD] bg-white text-[#181715] text-xs font-medium hover:bg-[#EFECE6] inline-flex items-center gap-1.5 transition-colors"
                      >
                        <CloudUpload size={15} />
                        Overfør {localBeers.length} lokale øl
                      </button>
                    )}
                  </div>
                </div>
              ) : filteredBeers.length === 0 ? (
                <div className="py-16 text-center border border-dashed border-[#DCD7CD] rounded-2xl bg-white/60 space-y-3 px-6">
                  <h2 className="text-xl font-semibold text-[#181715]">
                    Ingen øl matcher din filtrering
                  </h2>
                  <p className="text-sm text-[#6A655D] max-w-md mx-auto">
                    Prøv at nulstille søgefeltet, eller scan en ny øl med stregkodescanneren.
                  </p>
                  <div className="pt-2 flex items-center justify-center gap-3">
                    {(searchQuery || selectedStyle !== 'Alle' || selectedBrewery) && (
                      <button
                        type="button"
                        onClick={() => {
                          setSearchQuery('');
                          setSelectedStyle('Alle');
                          setSelectedBrewery(null);
                        }}
                        className="min-h-[42px] px-4 rounded-xl border border-[#DCD7CD] bg-white text-xs font-medium text-[#181715] hover:bg-[#EFECE6] transition-colors"
                      >
                        Nulstil filtre
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setScannerOpen(true)}
                      className="min-h-[42px] px-4 rounded-xl bg-[#B45309] text-white text-xs font-medium hover:bg-[#92400E] inline-flex items-center gap-1.5 transition-colors"
                    >
                      <ScanBarcode size={15} />
                      Scan ny øl
                    </button>
                  </div>
                </div>
              ) : layoutMode === 'grid' ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-7">
                  {filteredBeers.map((beer) => (
                    <article
                      key={beer.id}
                      className="group bg-white rounded-2xl border border-[#E4E0D8] overflow-hidden hover:-translate-y-0.5 hover:shadow-md transition-all duration-200 flex flex-col"
                    >
                      <button
                        type="button"
                        onClick={() => setSelectedBeer(beer)}
                        className="text-left flex-1 flex flex-col focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#B45309]"
                      >
                        <div className="aspect-[4/3] w-full bg-[#EFECE6] overflow-hidden">
                          <BeerImage
                            src={beer.imageUrl}
                            alt={`${beer.name} fra ${beer.brewery}`}
                            style={beer.style}
                            ebc={beer.ebc}
                            className="w-full h-full group-hover:scale-[1.02] transition-transform duration-300"
                          />
                        </div>

                        <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                          <div className="space-y-1.5">
                            <p className="text-xs text-[#6A655D] truncate">
                              {beer.brewery} · {beer.style}
                              {beer.abv != null ? ` · ${formatDanishNumber(beer.abv, 1)}%` : ''}
                            </p>
                            <h2 className="text-lg font-semibold text-[#181715] leading-snug group-hover:text-[#B45309] transition-colors">
                              {beer.name}
                            </h2>
                            {beer.notes && (
                              <p className="text-xs text-[#57524B] leading-relaxed line-clamp-2 pt-0.5">
                                {beer.notes}
                              </p>
                            )}
                          </div>

                          <div className="pt-3 border-t border-[#EFECE6] flex items-center justify-between gap-3">
                            <StarRatingDisplay rating={beer.rating} size="sm" />
                            <div className="flex items-center gap-2 text-[11px] text-[#6A655D] font-mono tabular-nums">
                              <span
                                className="w-2.5 h-2.5 rounded-full border border-black/15 shrink-0"
                                style={{ backgroundColor: ebcToHex(beer.ebc) }}
                                title={`Farve EBC ${beer.ebc}`}
                              />
                              <span>{formatDanishDate(beer.tastedAt)}</span>
                            </div>
                          </div>
                        </div>
                      </button>
                    </article>
                  ))}
                </div>
              ) : (
                <div className="bg-white border border-[#E4E0D8] rounded-2xl divide-y divide-[#E4E0D8] overflow-hidden">
                  {filteredBeers.map((beer) => (
                    <button
                      key={beer.id}
                      type="button"
                      onClick={() => setSelectedBeer(beer)}
                      className="w-full p-4 sm:px-6 text-left hover:bg-[#FAF9F6] flex items-center justify-between gap-4 transition-colors"
                    >
                      <div className="flex items-center gap-4 min-w-0">
                        <div className="w-16 h-12 rounded-lg overflow-hidden bg-[#EFECE6] shrink-0">
                          <BeerImage
                            src={beer.imageUrl}
                            alt={beer.name}
                            style={beer.style}
                            ebc={beer.ebc}
                            className="w-full h-full"
                          />
                        </div>
                        <div className="min-w-0">
                          <h2 className="text-sm sm:text-base font-semibold text-[#181715] truncate">
                            {beer.name}
                          </h2>
                          <p className="text-xs text-[#6A655D] truncate">
                            {beer.brewery} · {beer.style}
                            {beer.abv != null ? ` · ${formatDanishNumber(beer.abv, 1)}%` : ''}
                            {beer.ibu != null ? ` · ${beer.ibu} IBU` : ''}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-5 shrink-0">
                        <span className="hidden sm:inline text-xs font-mono tabular-nums text-[#6A655D]">
                          {formatDanishDate(beer.tastedAt)}
                        </span>
                        <StarRatingDisplay rating={beer.rating} size="sm" />
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}

        {activeView === 'insights' && (
          <TasteInsightsView beers={beers} onSelectBeer={(beer) => setSelectedBeer(beer)} />
        )}

        {activeView === 'breweries' && (
          <BreweriesView
            beers={beers}
            onFilterByBrewery={(brewery) => {
              setSelectedBrewery(brewery);
              setSelectedStyle('Alle');
              setActiveView('catalog');
            }}
          />
        )}

        {activeView === 'data' && (
          <DataBackupView
            beers={beers}
            user={user}
            authReady={authReady}
            localBeersCount={localBeers.length}
            onSignIn={handleSignIn}
            onSignOut={handleSignOut}
            onSyncLocalToCloud={handleSyncLocalToCloud}
            onImportBeers={handleImportBeers}
            onResetSamples={handleResetSamples}
          />
        )}
      </main>

      {/* Quiet Editorial Footer */}
      <footer className="hidden md:block border-t border-[#E4E0D8] py-8 mt-12">
        <div className="max-w-7xl mx-auto px-6 lg:px-8 flex items-center justify-between text-xs text-[#6A655D]">
          <span>Humlelog · Personligt ølkatalog og smagsjournal</span>
          <button
            type="button"
            onClick={() => openManualAdd()}
            className="hover:text-[#181715] underline underline-offset-4 transition-colors"
          >
            Tilføj øl manuelt
          </button>
        </div>
      </footer>

      {/* Mobile Fixed Bottom Navigation */}
      <nav
        aria-label="Mobilnavigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-30 bg-[#FAF9F6]/95 backdrop-blur-md border-t border-[#E4E0D8]"
      >
        <div className="grid grid-cols-4 h-16">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveView(item.id)}
                className={`flex flex-col items-center justify-center gap-1 transition-colors ${
                  active ? 'text-[#B45309]' : 'text-[#6A655D]'
                }`}
              >
                <Icon size={20} />
                <span className="text-[10px] font-medium tracking-tight">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Barcode Scanner Modal */}
      <BarcodeScannerModal
        isOpen={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onResultReady={handleScannerResult}
        onSkipToManual={(code) => openManualAdd(code)}
      />

      {/* Create / Edit Beer Modal */}
      <BeerFormModal
        isOpen={formOpen}
        editingBeer={editingBeer}
        prefillLookup={prefillLookup}
        prefillBarcode={prefillBarcode}
        userId={user?.uid ?? null}
        onClose={() => {
          setFormOpen(false);
          setEditingBeer(null);
          setPrefillLookup(null);
        }}
        onSave={handleSaveBeer}
        onOpenScanner={() => {
          setFormOpen(false);
          setScannerOpen(true);
        }}
      />

      {/* Detail Slide-Over Drawer */}
      <BeerDetailDrawer
        beer={selectedBeer}
        onClose={() => setSelectedBeer(null)}
        onEdit={handleEditFromDetail}
        onDelete={(id) => void handleDeleteBeer(id)}
      />

      {/* Offline PWA connectivity notice */}
      <OfflineIndicator />

      {/* Subtle Toast Confirmation */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 md:bottom-6 right-4 sm:right-6 z-50 px-4 py-3 rounded-xl bg-[#181715] text-white text-xs sm:text-sm font-medium shadow-lg"
        >
          {toastMessage}
        </div>
      )}
    </div>
  );
}
