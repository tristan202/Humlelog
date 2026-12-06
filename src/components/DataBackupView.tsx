import { useRef, useState } from 'react';
import { User } from 'firebase/auth';
import { Cloud, CloudUpload, Download, FileSpreadsheet, LogIn, LogOut, RotateCcw, Upload } from 'lucide-react';
import { BeerEntry } from '../types/beer';
import {
  exportBeersAsCsv,
  exportBeersAsJson,
  parseImportedBeersJson,
} from '../utils/storage';
import { PWAInstallButton } from './PWAInstallButton';

interface DataBackupViewProps {
  beers: BeerEntry[];
  user: User | null;
  authReady: boolean;
  localBeersCount: number;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onSyncLocalToCloud: () => Promise<void>;
  onImportBeers: (beers: BeerEntry[]) => Promise<void> | void;
  onResetSamples: () => Promise<void> | void;
}

export function DataBackupView({
  beers,
  user,
  authReady,
  localBeersCount,
  onSignIn,
  onSignOut,
  onSyncLocalToCloud,
  onImportBeers,
  onResetSamples,
}: DataBackupViewProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [busyAction, setBusyAction] = useState(false);

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    try {
      setBusyAction(true);
      const text = await file.text();
      const imported = parseImportedBeersJson(text);
      await onImportBeers(imported);
      setFeedback({
        type: 'ok',
        text: `Importerede ${imported.length} øl til dit katalog.`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Kunne ikke importere filen.',
      });
    } finally {
      setBusyAction(false);
    }
  };

  return (
    <div className="space-y-10 max-w-3xl">
      <div className="space-y-2">
        <h1 className="text-3xl sm:text-4xl font-semibold text-[#181715] tracking-tight">
          Konto & sikkerhedskopi
        </h1>
        <p className="text-sm sm:text-base text-[#57524B]">
          {user
            ? `Logget ind som ${user.email || user.displayName}. Dine ${beers.length} øl synkroniseres automatisk med din private Firestore-database.`
            : `Dit katalog gemmes lokalt i browseren (${beers.length} øl). Log ind med Google for automatisk skysynkronisering på tværs af mobil og computer.`}
        </p>
      </div>

      {feedback && (
        <div
          className={`rounded-xl px-4 py-3 text-sm border ${
            feedback.type === 'ok'
              ? 'bg-[#F0FDF4] border-[#16A34A]/25 text-[#166534]'
              : 'bg-[#FEF2F2] border-[#DC2626]/25 text-[#991B1B]'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Account & Cloud Sync Section */}
      <div className="divide-y divide-[#E4E0D8] border-y border-[#E4E0D8]">
        <div className="py-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-[#181715] flex items-center gap-2">
              <Cloud size={17} className="text-[#B45309]" />
              Firebase Cloud-synkronisering
            </h2>
            <p className="text-xs text-[#6A655D]">
              {!authReady
                ? 'Kontrollerer loginstatus...'
                : user
                  ? `Aktiv for ${user.email || user.displayName}. Alle smagsnoter, billeder og bedømmelser gemmes i din private samling.`
                  : 'Log ind med din Google-konto for at gemme og synkronisere dine øl på tværs af enheder.'}
            </p>
          </div>
          {user ? (
            <button
              type="button"
              disabled={busyAction}
              onClick={async () => {
                setBusyAction(true);
                try {
                  await onSignOut();
                  setFeedback({ type: 'ok', text: 'Du er nu logget ud.' });
                } finally {
                  setBusyAction(false);
                }
              }}
              className="min-h-[44px] px-5 rounded-xl border border-[#DCD7CD] bg-white text-[#181715] text-xs font-medium hover:bg-[#EFECE6] inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0"
            >
              <LogOut size={15} />
              Log ud
            </button>
          ) : (
            <button
              type="button"
              disabled={!authReady || busyAction}
              onClick={async () => {
                setBusyAction(true);
                setFeedback(null);
                try {
                  await onSignIn();
                  setFeedback({ type: 'ok', text: 'Logget ind med Google — skysynkronisering er aktiv.' });
                } catch {
                  setFeedback({
                    type: 'err',
                    text: 'Login blev annulleret eller fejlede. Prøv igen.',
                  });
                } finally {
                  setBusyAction(false);
                }
              }}
              className="min-h-[44px] px-5 rounded-xl bg-[#B45309] text-white text-xs font-medium hover:bg-[#92400E] inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              <LogIn size={15} />
              Log ind med Google
            </button>
          )}
        </div>

        {user && localBeersCount > 0 && (
          <div className="py-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-[#181715]">
                Overfør lokale øl til skyen
              </h2>
              <p className="text-xs text-[#6A655D] mt-1">
                Du har {localBeersCount} øl gemt lokalt i denne browser. Overfør dem til din Firebase-konto.
              </p>
            </div>
            <button
              type="button"
              disabled={busyAction}
              onClick={async () => {
                setBusyAction(true);
                try {
                  await onSyncLocalToCloud();
                  setFeedback({ type: 'ok', text: 'Lokale øl er overført til din cloud-konto.' });
                } catch {
                  setFeedback({ type: 'err', text: 'Kunne ikke overføre lokale øl.' });
                } finally {
                  setBusyAction(false);
                }
              }}
              className="min-h-[44px] px-5 rounded-xl border border-[#DCD7CD] bg-white text-[#181715] text-xs font-medium hover:bg-[#EFECE6] inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0"
            >
              <CloudUpload size={15} />
              Overfør til skyen
            </button>
          </div>
        )}

        {/* Install on Android / Mobile */}
        <div className="py-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-[#181715]">Installer på Android-telefon</h2>
            <p className="text-xs text-[#6A655D] mt-1">
              Føj Humlelog til din startskærm som fuldskærms-app med offline-understøttelse og stregkodescanner.
            </p>
          </div>
          <PWAInstallButton variant="button" />
        </div>

        {/* Export JSON */}
        <div className="py-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-[#181715]">Eksporter JSON-backup</h2>
            <p className="text-xs text-[#6A655D] mt-1">
              Fuld kopi inkl. smagsnoter, delscores og billedlinks, klar til genindlæsning.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              exportBeersAsJson(beers);
              setFeedback({ type: 'ok', text: 'JSON-sikkerhedskopi hentet.' });
            }}
            className="min-h-[44px] px-5 rounded-xl bg-[#181715] text-white text-xs font-medium hover:bg-[#312E2A] inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0"
          >
            <Download size={15} />
            Hent JSON
          </button>
        </div>

        {/* Export CSV */}
        <div className="py-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-[#181715]">Eksporter til Excel (CSV)</h2>
            <p className="text-xs text-[#6A655D] mt-1">
              Semikolon-separeret tabel med dansk formatering, lige til at åbne i Excel eller Numbers.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              exportBeersAsCsv(beers);
              setFeedback({ type: 'ok', text: 'CSV-fil hentet.' });
            }}
            className="min-h-[44px] px-5 rounded-xl border border-[#DCD7CD] bg-white text-[#181715] text-xs font-medium hover:bg-[#EFECE6] inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0"
          >
            <FileSpreadsheet size={15} />
            Hent CSV
          </button>
        </div>

        {/* Import JSON */}
        <div className="py-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-[#181715]">Importer backup (JSON)</h2>
            <p className="text-xs text-[#6A655D] mt-1">
              Indlæs en tidligere eksporteret Humlelog JSON-fil.
            </p>
          </div>
          <div>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={handleFileChange}
              className="hidden"
            />
            <button
              type="button"
              disabled={busyAction}
              onClick={() => fileInputRef.current?.click()}
              className="min-h-[44px] px-5 rounded-xl border border-[#DCD7CD] bg-white text-[#181715] text-xs font-medium hover:bg-[#EFECE6] inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0"
            >
              <Upload size={15} />
              Vælg JSON-fil
            </button>
          </div>
        </div>

        {/* Reset / Add sample data */}
        <div className="py-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-[#181715]">
              {user ? 'Tilføj eksempel-øl til din konto' : 'Gendan eksempel-øl'}
            </h2>
            <p className="text-xs text-[#6A655D] mt-1">
              {user
                ? 'Indlæser 5 danske og belgiske håndværksøl som inspiration i din Firestore-samling.'
                : 'Nulstiller det lokale katalog til de 5 oprindelige danske og belgiske håndværksøl.'}
            </p>
          </div>
          {!confirmReset ? (
            <button
              type="button"
              disabled={busyAction}
              onClick={() => setConfirmReset(true)}
              className="min-h-[44px] px-5 rounded-xl border border-[#DCD7CD] bg-white text-[#991B1B] text-xs font-medium hover:bg-[#FEF2F2] hover:border-[#DC2626]/35 inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0"
            >
              <RotateCcw size={15} />
              {user ? 'Indlæs eksempler' : 'Gendan eksempler'}
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={busyAction}
                onClick={async () => {
                  setBusyAction(true);
                  try {
                    await onResetSamples();
                    setConfirmReset(false);
                    setFeedback({ type: 'ok', text: 'Eksempel-øl er indlæst.' });
                  } finally {
                    setBusyAction(false);
                  }
                }}
                className="min-h-[40px] px-4 rounded-xl bg-[#DC2626] text-white text-xs font-medium hover:bg-[#B91C1C] transition-colors whitespace-nowrap"
              >
                Bekræft
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="min-h-[40px] px-4 rounded-xl border border-[#DCD7CD] bg-white text-xs font-medium text-[#3F3B36] hover:bg-[#EFECE6] transition-colors whitespace-nowrap"
              >
                Annuller
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
