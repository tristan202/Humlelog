import { useEffect, useState } from 'react';
import { Check, Pencil, Trash2, X } from 'lucide-react';
import {
  ebcToHex,
  ebcToLabel,
  formatDanishDate,
  formatDanishNumber,
} from '../data/beerConstants';
import { BeerEntry } from '../types/beer';
import { BeerImage } from './BeerImage';
import { StarRatingDisplay } from './StarRating';

interface BeerDetailDrawerProps {
  beer: BeerEntry | null;
  onClose: () => void;
  onEdit: (beer: BeerEntry) => void;
  onDelete: (id: string) => void;
}

const BREAKDOWN_ROWS: Array<{ key: keyof BeerEntry['breakdown']; label: string }> = [
  { key: 'aroma', label: 'Duft / Aroma' },
  { key: 'taste', label: 'Smag' },
  { key: 'appearance', label: 'Udseende & skum' },
  { key: 'mouthfeel', label: 'Mundfylde' },
  { key: 'aftertaste', label: 'Eftersmag' },
];

export function BeerDetailDrawer({ beer, onClose, onEdit, onDelete }: BeerDetailDrawerProps) {
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    setConfirmDelete(false);
  }, [beer?.id]);

  useEffect(() => {
    if (!beer) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [beer, onClose]);

  if (!beer) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#181715]/55 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="beer-detail-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-xl bg-[#FAF9F6] h-full shadow-2xl border-l border-[#E4E0D8] flex flex-col overflow-hidden">
        {/* Top bar */}
        <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-[#E4E0D8]">
          <span className="text-xs font-medium text-[#6A655D] truncate">
            {beer.brewery} · {beer.style}
          </span>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => onEdit(beer)}
              className="min-h-[40px] px-3 rounded-lg text-xs font-medium text-[#181715] hover:bg-[#EFECE6] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <Pencil size={14} />
              Rediger
            </button>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#57524B] hover:bg-[#EFECE6] hover:text-[#181715] transition-colors"
              aria-label="Luk detaljer"
            >
              <X size={20} />
            </button>
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto px-6 py-6 space-y-8">
          {/* Hero photo */}
          <div className="aspect-[4/3] w-full rounded-2xl overflow-hidden bg-[#EFECE6]">
            <BeerImage
              src={beer.imageUrl}
              alt={`${beer.name} fra ${beer.brewery}`}
              style={beer.style}
              ebc={beer.ebc}
              className="w-full h-full"
            />
          </div>

          {/* Title & Rating */}
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <p className="text-xs font-medium text-[#6A655D]">
                  {beer.brewery}
                  {beer.country ? ` · ${beer.country}` : ''}
                </p>
                <h2
                  id="beer-detail-title"
                  className="text-2xl sm:text-3xl font-semibold text-[#181715] tracking-tight mt-1"
                >
                  {beer.name}
                </h2>
              </div>
              <div className="shrink-0 pt-1">
                <StarRatingDisplay rating={beer.rating} size="lg" />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#6A655D]">
              <span>{beer.style}</span>
              <span aria-hidden="true">·</span>
              <span>Smagt {formatDanishDate(beer.tastedAt)}</span>
              {beer.location && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{beer.location}</span>
                </>
              )}
              {beer.wouldBuyAgain && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 text-[#15803D] font-medium">
                    <Check size={13} />
                    Vil købe igen
                  </span>
                </>
              )}
            </div>
          </div>

          {/* Key Specs Strip */}
          <dl className="grid grid-cols-2 sm:grid-cols-4 gap-y-4 gap-x-4 py-5 border-y border-[#E4E0D8]">
            <div>
              <dt className="text-xs text-[#6A655D]">Alkohol</dt>
              <dd className="font-mono text-base font-semibold tabular-nums text-[#181715] mt-0.5">
                {beer.abv != null ? `${formatDanishNumber(beer.abv, 1)}%` : '—'}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-[#6A655D]">Bitterhed</dt>
              <dd className="font-mono text-base font-semibold tabular-nums text-[#181715] mt-0.5">
                {beer.ibu != null ? `${beer.ibu} IBU` : '—'}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-[#6A655D]">Farve</dt>
              <dd className="flex items-center gap-2 text-sm font-medium text-[#181715] mt-1">
                <span
                  className="w-3.5 h-3.5 rounded-full border border-black/15 shrink-0"
                  style={{ backgroundColor: ebcToHex(beer.ebc) }}
                  aria-hidden="true"
                />
                <span>{ebcToLabel(beer.ebc)}</span>
              </dd>
            </div>
            <div>
              <dt className="text-xs text-[#6A655D]">Servering</dt>
              <dd className="font-mono text-sm font-medium tabular-nums text-[#181715] mt-1">
                {beer.volumeMl ? `${beer.volumeMl} ml` : '—'} · {beer.packaging}
              </dd>
            </div>
          </dl>

          {/* Notes */}
          {beer.notes && (
            <section className="space-y-2">
              <h3 className="text-sm font-semibold text-[#181715]">Smagsnoter</h3>
              <p className="text-sm text-[#3F3B36] leading-relaxed whitespace-pre-line">
                {beer.notes}
              </p>
            </section>
          )}

          {/* Flavor tags as clean unboxed editorial list */}
          {beer.flavorTags.length > 0 && (
            <section className="space-y-1.5">
              <h3 className="text-sm font-semibold text-[#181715]">Smagsprofil</h3>
              <p className="text-sm text-[#57524B]">
                {beer.flavorTags.join(' · ')}
              </p>
            </section>
          )}

          {/* 5-Axis Tasting Breakdown */}
          <section className="space-y-3.5">
            <h3 className="text-sm font-semibold text-[#181715]">Delbedømmelser</h3>
            <div className="space-y-3">
              {BREAKDOWN_ROWS.map(({ key, label }) => {
                const score = beer.breakdown[key];
                const pct = Math.round((score / 5) * 100);
                return (
                  <div key={key} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[#57524B]">{label}</span>
                      <span className="font-mono tabular-nums font-medium text-[#181715]">
                        {formatDanishNumber(score, score % 1 === 0 ? 1 : 2)} / 5
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-[#E4E0D8] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#B45309]"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Barcode & metadata footer */}
          <section className="pt-4 border-t border-[#E4E0D8] flex flex-wrap items-center justify-between gap-4 text-xs text-[#6A655D]">
            <div>
              {beer.barcode ? (
                <span>
                  Stregkode:{' '}
                  <span className="font-mono tabular-nums text-[#181715]">{beer.barcode}</span>
                </span>
              ) : (
                <span>Ingen stregkode registreret</span>
              )}
            </div>

            {!confirmDelete ? (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="min-h-[38px] px-3 rounded-lg text-[#991B1B] hover:bg-[#FEF2F2] inline-flex items-center gap-1.5 font-medium transition-colors"
              >
                <Trash2 size={14} />
                Slet øl
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <span className="text-[#991B1B] font-medium">Sikker?</span>
                <button
                  type="button"
                  onClick={() => onDelete(beer.id)}
                  className="min-h-[36px] px-3 rounded-lg bg-[#DC2626] text-white font-medium hover:bg-[#B91C1C] transition-colors"
                >
                  Bekræft sletning
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="min-h-[36px] px-3 rounded-lg border border-[#DCD7CD] bg-white text-[#3F3B36] hover:bg-[#EFECE6] transition-colors"
                >
                  Annuller
                </button>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
