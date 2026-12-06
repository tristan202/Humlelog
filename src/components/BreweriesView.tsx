import { ArrowUpRight } from 'lucide-react';
import { formatDanishNumber } from '../data/beerConstants';
import { BeerEntry } from '../types/beer';
import { StarRatingDisplay } from './StarRating';

interface BreweriesViewProps {
  beers: BeerEntry[];
  onFilterByBrewery: (brewery: string) => void;
}

export function BreweriesView({ beers, onFilterByBrewery }: BreweriesViewProps) {
  const breweryMap = new Map<
    string,
    {
      name: string;
      country: string;
      count: number;
      avgRating: number;
      topBeer: BeerEntry;
    }
  >();

  for (const beer of beers) {
    const key = beer.brewery.trim() || 'Ukendt bryggeri';
    const existing = breweryMap.get(key);
    if (!existing) {
      breweryMap.set(key, {
        name: key,
        country: beer.country || 'Ukendt',
        count: 1,
        avgRating: beer.rating,
        topBeer: beer,
      });
    } else {
      const nextCount = existing.count + 1;
      existing.avgRating = (existing.avgRating * existing.count + beer.rating) / nextCount;
      existing.count = nextCount;
      if (beer.rating > existing.topBeer.rating) {
        existing.topBeer = beer;
      }
    }
  }

  const breweries = Array.from(breweryMap.values()).sort(
    (a, b) => b.count - a.count || b.avgRating - a.avgRating
  );

  return (
    <div className="space-y-10">
      <div className="space-y-2">
        <h1 className="text-3xl sm:text-4xl font-semibold text-[#181715] tracking-tight">
          Bryggerier
        </h1>
        <p className="text-sm sm:text-base text-[#57524B] max-w-2xl">
          Alle {breweries.length} bryggerier du har logget smagninger fra. Klik på et bryggeri for at filtrere dit katalog.
        </p>
      </div>

      {breweries.length === 0 ? (
        <p className="py-12 text-sm text-[#6A655D]">Ingen bryggerier registreret endnu.</p>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {breweries.map((item) => (
            <button
              key={item.name}
              type="button"
              onClick={() => onFilterByBrewery(item.name)}
              className="group text-left bg-white border border-[#E4E0D8] rounded-2xl p-6 hover:border-[#B45309]/50 hover:-translate-y-0.5 transition-all duration-200 flex flex-col justify-between gap-5"
            >
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-3">
                  <p className="text-xs text-[#6A655D]">
                    {item.country} · {item.count} {item.count === 1 ? 'øl' : 'øl'}
                  </p>
                  <ArrowUpRight
                    size={16}
                    className="text-[#8A8378] group-hover:text-[#B45309] transition-colors shrink-0"
                  />
                </div>
                <h2 className="text-xl font-semibold text-[#181715]">{item.name}</h2>
              </div>

              <div className="pt-4 border-t border-[#EFECE6] flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[11px] text-[#6A655D]">Bedst bedømt</p>
                  <p className="text-xs font-medium text-[#181715] truncate">
                    {item.topBeer.name} ({formatDanishNumber(item.topBeer.rating, 1)})
                  </p>
                </div>
                <StarRatingDisplay rating={item.avgRating} size="sm" />
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
