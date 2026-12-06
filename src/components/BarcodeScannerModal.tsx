import { useEffect, useRef, useState } from 'react';
import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode';
import { Camera, ImageUp, Keyboard, Loader2, Search, X } from 'lucide-react';
import { QUICK_TEST_BARCODES } from '../data/beerConstants';
import { BeerLookupResult } from '../types/beer';

interface BarcodeScannerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onResultReady: (result: BeerLookupResult) => void;
  onSkipToManual: (barcode?: string) => void;
}

type ScannerMode = 'camera' | 'manual' | 'search';

const SUPPORTED_BARCODE_FORMATS = [
  Html5QrcodeSupportedFormats.EAN_13,
  Html5QrcodeSupportedFormats.EAN_8,
  Html5QrcodeSupportedFormats.UPC_A,
  Html5QrcodeSupportedFormats.UPC_E,
  Html5QrcodeSupportedFormats.CODE_128,
];

export function BarcodeScannerModal({
  isOpen,
  onClose,
  onResultReady,
  onSkipToManual,
}: BarcodeScannerModalProps) {
  const [mode, setMode] = useState<ScannerMode>('camera');
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [manualCode, setManualCode] = useState('');
  const [nameQuery, setNameQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [lookupError, setLookupError] = useState<string | null>(null);

  const scannerRef = useRef<Html5Qrcode | null>(null);
  const busyScanRef = useRef(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const stopCamera = async () => {
    const instance = scannerRef.current;
    if (instance) {
      try {
        if (instance.isScanning) {
          await instance.stop();
        }
        instance.clear();
      } catch {
        // Ignore teardown race conditions when unmounting
      }
      scannerRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    if (!isOpen) {
      void stopCamera();
      setLookupError(null);
      setStatusMessage(null);
      setCameraError(null);
      busyScanRef.current = false;
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      void stopCamera();
    };
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!isOpen || mode !== 'camera') {
      void stopCamera();
      return;
    }

    let cancelled = false;

    const startScanner = async () => {
      setCameraError(null);
      busyScanRef.current = false;
      try {
        // Ensure DOM container is mounted
        await new Promise((resolve) => setTimeout(resolve, 120));
        if (cancelled) return;
        const container = document.getElementById('humle-qr-reader');
        if (!container) return;

        const qr = new Html5Qrcode('humle-qr-reader', {
          formatsToSupport: SUPPORTED_BARCODE_FORMATS,
          verbose: false,
        });
        scannerRef.current = qr;

        await qr.start(
          { facingMode: 'environment' },
          {
            fps: 10,
            qrbox: { width: 260, height: 130 },
            aspectRatio: 1.5,
          },
          (decodedText) => {
            const digitsOnly = decodedText.replace(/\D/g, '');
            if (busyScanRef.current || digitsOnly.length < 8) return;
            busyScanRef.current = true;
            void stopCamera();
            void lookupBarcode(digitsOnly);
          },
          () => {
            // Normal per-frame scan miss; ignore silently
          }
        );

        if (!cancelled) {
          setCameraActive(true);
        }
      } catch {
        if (!cancelled) {
          setCameraActive(false);
          setCameraError(
            'Kameraet kunne ikke startes i denne browser. Du kan uploade et billede af stregkoden eller indtaste stregkoden manuelt herunder.'
          );
        }
      }
    };

    void startScanner();

    return () => {
      cancelled = true;
      void stopCamera();
    };
  }, [isOpen, mode]);

  const lookupBarcode = async (code: string) => {
    const cleaned = code.replace(/\D/g, '');
    if (cleaned.length < 8 || cleaned.length > 14) {
      setLookupError('En stregkode skal bestå af 8 til 14 cifre (fx EAN-13).');
      return;
    }

    setLoading(true);
    setLookupError(null);
    setStatusMessage(`Slår stregkode ${cleaned} op...`);

    try {
      const response = await fetch(`/api/barcode/${encodeURIComponent(cleaned)}`);
      const data = (await response.json()) as BeerLookupResult;

      if (!response.ok) {
        setLookupError(data.error || 'Kunne ikke slå stregkoden op.');
        setLoading(false);
        setStatusMessage(null);
        busyScanRef.current = false;
        return;
      }

      if (!data.found) {
        setLookupError(
          `Stregkoden ${cleaned} blev ikke fundet i databasen. Du kan fortsætte og udfylde øllen manuelt med stregkoden gemt.`
        );
        setManualCode(cleaned);
        setLoading(false);
        setStatusMessage(null);
        busyScanRef.current = false;
        return;
      }

      setLoading(false);
      setStatusMessage(null);
      onResultReady({ ...data, barcode: cleaned });
    } catch {
      setLookupError('Netværksfejl under opslag. Prøv igen eller indtast øllen manuelt.');
      setLoading(false);
      setStatusMessage(null);
      busyScanRef.current = false;
    }
  };

  const handleScanImageFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setLookupError(null);
    setLoading(true);
    setStatusMessage('Aflæser stregkode fra billede...');
    await stopCamera();

    try {
      const tempScanner = new Html5Qrcode('humle-qr-file-helper', {
        formatsToSupport: SUPPORTED_BARCODE_FORMATS,
        verbose: false,
      });
      const decoded = await tempScanner.scanFile(file, false);
      tempScanner.clear();
      const digitsOnly = decoded.replace(/\D/g, '');
      if (digitsOnly.length >= 8) {
        await lookupBarcode(digitsOnly);
      } else {
        setLookupError('Stregkoden på billedet var ikke et gyldigt EAN/UPC-nummer.');
        setLoading(false);
        setStatusMessage(null);
      }
    } catch {
      setLookupError(
        'Kunne ikke aflæse en skarp stregkode fra billedet. Prøv med bedre lys, eller indtast cifrene manuelt.'
      );
      setLoading(false);
      setStatusMessage(null);
    }
  };

  const handleNameSearch = async (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = nameQuery.trim();
    if (trimmed.length < 2) {
      setLookupError('Skriv mindst 2 tegn, fx "To Øl 45 Days" eller "Mikkeller Burst".');
      return;
    }

    setLoading(true);
    setLookupError(null);
    setStatusMessage(`Henter øloplysninger for "${trimmed}"...`);

    try {
      const response = await fetch('/api/beer-search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: trimmed }),
      });
      const data = (await response.json()) as BeerLookupResult;

      if (!response.ok || !data.found) {
        setLookupError(
          data.error ||
            `Kunne ikke finde oplysninger for "${trimmed}". Prøv et mere præcist bryggeri- og ølnavn.`
        );
        setLoading(false);
        setStatusMessage(null);
        return;
      }

      setLoading(false);
      setStatusMessage(null);
      onResultReady(data);
    } catch {
      setLookupError('Kunne ikke kontakte søgetjenesten. Prøv igen eller opret øllen manuelt.');
      setLoading(false);
      setStatusMessage(null);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-[#181715]/60 backdrop-blur-xs p-0 md:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="scanner-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-xl bg-[#FAF9F6] rounded-t-3xl md:rounded-2xl border border-[#E4E0D8] shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-5 border-b border-[#E4E0D8]">
          <div>
            <h2
              id="scanner-modal-title"
              className="text-xl font-semibold text-[#181715] tracking-tight"
            >
              Scan stregkode
            </h2>
            <p className="text-xs text-[#6A655D] mt-0.5">
              Henter automatisk navn, bryggeri, stil, alkoholprocent og smagsprofil
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#57524B] hover:bg-[#EFECE6] hover:text-[#181715] transition-colors"
            aria-label="Luk scanner"
          >
            <X size={20} />
          </button>
        </div>

        {/* Mode Segmented Control */}
        <div className="px-6 pt-5">
          <div className="grid grid-cols-3 gap-1 p-1 bg-[#EFECE6] rounded-xl">
            <button
              type="button"
              onClick={() => {
                setLookupError(null);
                setMode('camera');
              }}
              className={`min-h-[40px] px-3 py-2 text-xs font-medium rounded-lg flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                mode === 'camera'
                  ? 'bg-white text-[#181715] shadow-xs'
                  : 'text-[#57524B] hover:text-[#181715]'
              }`}
            >
              <Camera size={15} />
              Kamera
            </button>
            <button
              type="button"
              onClick={() => {
                setLookupError(null);
                setMode('manual');
              }}
              className={`min-h-[40px] px-3 py-2 text-xs font-medium rounded-lg flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                mode === 'manual'
                  ? 'bg-white text-[#181715] shadow-xs'
                  : 'text-[#57524B] hover:text-[#181715]'
              }`}
            >
              <Keyboard size={15} />
              Indtast EAN
            </button>
            <button
              type="button"
              onClick={() => {
                setLookupError(null);
                setMode('search');
              }}
              className={`min-h-[40px] px-3 py-2 text-xs font-medium rounded-lg flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                mode === 'search'
                  ? 'bg-white text-[#181715] shadow-xs'
                  : 'text-[#57524B] hover:text-[#181715]'
              }`}
            >
              <Search size={15} />
              Søg navn
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-5">
          {/* Hidden mount element for file decoding */}
          <div id="humle-qr-file-helper" className="hidden" />

          {loading ? (
            <div className="py-12 flex flex-col items-center justify-center text-center space-y-3">
              <Loader2 size={28} className="text-[#B45309] animate-spin" />
              <p className="text-sm font-medium text-[#181715]">{statusMessage}</p>
              <p className="text-xs text-[#6A655D]">
                Matcher øltype, bryggeri, ABV og IBU fra databasen
              </p>
            </div>
          ) : (
            <>
              {mode === 'camera' && (
                <div className="space-y-4">
                  <div className="relative rounded-2xl bg-[#181715] overflow-hidden min-h-[240px] flex items-center justify-center">
                    <div id="humle-qr-reader" className="w-full h-full" />
                    {cameraActive && (
                      <div
                        className="pointer-events-none absolute inset-0 flex items-center justify-center"
                        aria-hidden="true"
                      >
                        <div className="w-[260px] h-[130px] border-2 border-[#F59E0B] rounded-xl shadow-[0_0_0_9999px_rgba(24,23,21,0.38)]" />
                      </div>
                    )}
                    {!cameraActive && !cameraError && (
                      <div className="absolute inset-0 flex flex-col items-center justify-center text-[#E4E0D8] gap-2">
                        <Loader2 size={22} className="animate-spin text-[#F59E0B]" />
                        <span className="text-xs">Starter kamera...</span>
                      </div>
                    )}
                  </div>

                  {cameraError && (
                    <p className="text-xs leading-relaxed text-[#7C2D12] bg-[#FEF3C7]/60 border border-[#F59E0B]/30 rounded-xl px-4 py-3">
                      {cameraError}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      capture="environment"
                      onChange={handleScanImageFile}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="min-h-[44px] px-4 py-2.5 rounded-xl border border-[#DCD7CD] bg-white text-xs font-medium text-[#181715] hover:bg-[#EFECE6] inline-flex items-center gap-2 transition-colors"
                    >
                      <ImageUp size={16} />
                      Upload billede af stregkode
                    </button>
                    <button
                      type="button"
                      onClick={() => onSkipToManual()}
                      className="min-h-[44px] px-3 py-2 text-xs font-medium text-[#57524B] hover:text-[#181715] underline underline-offset-4 transition-colors"
                    >
                      Opret uden stregkode
                    </button>
                  </div>
                </div>
              )}

              {mode === 'manual' && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void lookupBarcode(manualCode);
                  }}
                  className="space-y-4"
                >
                  <div>
                    <label
                      htmlFor="manual-ean-input"
                      className="block text-xs font-medium text-[#57524B] mb-1.5"
                    >
                      Stregkodenummer (EAN-13 / UPC)
                    </label>
                    <div className="flex gap-2">
                      <input
                        id="manual-ean-input"
                        type="text"
                        inputMode="numeric"
                        value={manualCode}
                        onChange={(e) => setManualCode(e.target.value)}
                        placeholder="Fx 5740700030581"
                        autoFocus
                        className="flex-1 min-h-[44px] px-3.5 rounded-xl border border-[#DCD7CD] bg-white font-mono text-sm text-[#181715] placeholder:text-[#9A948A] focus:outline-none focus:border-[#B45309] focus:ring-2 focus:ring-[#B45309]/15"
                      />
                      <button
                        type="submit"
                        className="min-h-[44px] px-5 rounded-xl bg-[#B45309] text-white text-sm font-medium hover:bg-[#92400E] transition-colors whitespace-nowrap shrink-0"
                      >
                        Slå op
                      </button>
                    </div>
                  </div>
                </form>
              )}

              {mode === 'search' && (
                <form onSubmit={handleNameSearch} className="space-y-4">
                  <div>
                    <label
                      htmlFor="beer-name-search-input"
                      className="block text-xs font-medium text-[#57524B] mb-1.5"
                    >
                      Bryggeri og ølnavn (oplagt til fadøl uden stregkode)
                    </label>
                    <div className="flex gap-2">
                      <input
                        id="beer-name-search-input"
                        type="text"
                        value={nameQuery}
                        onChange={(e) => setNameQuery(e.target.value)}
                        placeholder="Fx Mikkeller Hazy IPA eller Jacobsen Brown Ale"
                        autoFocus
                        className="flex-1 min-h-[44px] px-3.5 rounded-xl border border-[#DCD7CD] bg-white text-sm text-[#181715] placeholder:text-[#9A948A] focus:outline-none focus:border-[#B45309] focus:ring-2 focus:ring-[#B45309]/15"
                      />
                      <button
                        type="submit"
                        className="min-h-[44px] px-5 rounded-xl bg-[#B45309] text-white text-sm font-medium hover:bg-[#92400E] transition-colors whitespace-nowrap shrink-0"
                      >
                        Find øl
                      </button>
                    </div>
                  </div>
                </form>
              )}

              {lookupError && (
                <div className="rounded-xl border border-[#DC2626]/25 bg-[#FEF2F2] px-4 py-3 space-y-2">
                  <p className="text-xs text-[#991B1B] leading-relaxed">{lookupError}</p>
                  {manualCode.replace(/\D/g, '').length >= 8 && (
                    <button
                      type="button"
                      onClick={() => onSkipToManual(manualCode.replace(/\D/g, ''))}
                      className="text-xs font-semibold text-[#B45309] hover:text-[#92400E] underline underline-offset-4"
                    >
                      Udfyld manuelt med stregkode {manualCode.replace(/\D/g, '')}
                    </button>
                  )}
                </div>
              )}

              {/* Quick test real EANs */}
              <div className="pt-4 border-t border-[#E4E0D8]">
                <p className="text-xs font-medium text-[#6A655D] mb-2.5">
                  Test automatisk stregkodeopslag med en kendt EAN-kode
                </p>
                <div className="flex flex-wrap gap-2">
                  {QUICK_TEST_BARCODES.map((sample) => (
                    <button
                      key={sample.code}
                      type="button"
                      onClick={() => {
                        setManualCode(sample.code);
                        void lookupBarcode(sample.code);
                      }}
                      className="min-h-[38px] px-3 py-1.5 rounded-lg border border-[#DCD7CD] bg-white hover:border-[#B45309] hover:text-[#B45309] text-xs font-medium text-[#3F3B36] transition-colors whitespace-nowrap"
                    >
                      {sample.label}
                      <span className="ml-1.5 font-mono text-[11px] text-[#8A8378]">
                        {sample.code.slice(-4)}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
