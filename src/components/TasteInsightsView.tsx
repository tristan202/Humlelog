import { formatDanishNumber } from '../data/beerConstants';
import { BeerEntry } from '../types/beer';
import { StarRatingDisplay } from './StarRating';

interface TasteInsightsViewProps {
  beers: BeerEntry[];
  onSelectBeer: (beer: BeerEntry) => void;
}

export function TasteInsightsView({ beers, onSelectBeer }: TasteInsightsViewProps) {
  if (beers.length === 0) {
    return (
      <div className="py-20 text-center space-y-2">
        <h2 className="text-2xl font-semibold text-[#181715]">Ingen smagsdata endnu</h2>
        <p className="text-sm text-[#6A655D]">
          Scan eller log din første øl for at opbygge din personlige smagsprofil.
        </p>
      </div>
    );
  }

  // Average metrics
  const avgRating = beers.reduce((sum, b) => sum + b.rating, 0) / beers.length;
  const abvList = beers.map((b) => b.abv).filter((v): v is number => v != null);
  const avgAbv = abvList.length > 0 ? abvList.reduce((s, v) => s + v, 0) / abvList.length : null;
  const buyAgainPct = Math.round(
    (beers.filter((b) => b.wouldBuyAgain).length / beers.length) * 100
  );

  // Score buckets (5, 4, 3, 2, 1)
  const buckets = [5, 4, 3, 2, 1].map((tier) => {
    const count = beers.filter((b) => Math.round(b.rating) === tier).length;
    return { tier, count, pct: Math.round((count / beers.length) * 100) };
  });

  // Styles breakdown
  const styleMap = new Map<string, { count: number; totalRating: number }>();
  for (const beer of beers) {
    const curr = styleMap.get(beer.style) || { count: 0, totalRating: 0 };
    curr.count += 1;
    curr.totalRating += beer.rating;
    styleMap.set(beer.style, curr);
  }
  const topStyles = Array.from(styleMap.entries())
    .map(([style, stats]) => ({
      style,
      count: stats.count,
      avg: stats.totalRating / stats.count,
    }))
    .sort((a, b) => b.count - a.count || b.avg - a.avg)
    .slice(0, 7);

  // Flavor descriptor frequency
  const tagCounts = new Map<string, number>();
  for (const beer of beers) {
    for (const tag of beer.flavorTags) {
      tagCounts.set(tag, (tagCounts.get(tag) || 0) + 1);
    }
  }
  const topTags = Array.from(tagCounts.entries())
    .map(([tag, count]) => ({ tag, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 8);
  const maxTagCount = topTags[0]?.count || 1;

  // Top rated beers
  const topRated = [...beers].sort((a, b) => b.rating - a.rating).slice(0, 5);

  return (
    <div className="space-y-12">
      <div className="space-y-2">
        <h1 className="text-3xl sm:text-4xl font-semibold text-[#181715] tracking-tight">
          Din smagsprofil
        </h1>
        <p className="text-sm sm:text-base text-[#57524B] max-w-2xl">
          Overblik over hvilke øltyper, smagsnoter og alkoholprocenter du bedømmer højest på tværs af dine smagninger.
        </p>
      </div>

      {/* Summary KPI Row */}
      <dl className="grid grid-cols-2 lg:grid-cols-4 border-y border-[#E4E0D8] divide-y lg:divide-y-0 lg:divide-x divide-[#E4E0D8]">
        <div className="py-5 lg:pr-6">
          <dt className="text-xs text-[#6A655D]">Gennemsnitlig score</dt>
          <dd className="font-mono text-2xl font-semibold tabular-nums text-[#181715] mt-1">
            {formatDanishNumber(avgRating, 2)} / 5
          </dd>
        </div>
        <div className="py-5 lg:px-6">
          <dt className="text-xs text-[#6A655D]">Gennemsnitlig ABV</dt>
          <dd className="font-mono text-2xl font-semibold tabular-nums text-[#181715] mt-1">
            {avgAbv != null ? `${formatDanishNumber(avgAbv, 1)}%` : '—'}
          </dd>
        </div>
        <div className="py-5 lg:px-6">
          <dt className="text-xs text-[#6A655D]">Vil købe igen</dt>
          <dd className="font-mono text-2xl font-semibold tabular-nums text-[#181715] mt-1">
            {buyAgainPct}%
          </dd>
        </div>
        <div className="py-5 lg:pl-6">
          <dt className="text-xs text-[#6A655D]">Forskellige øltyper</dt>
          <dd className="font-mono text-2xl font-semibold tabular-nums text-[#181715] mt-1">
            {styleMap.size}
          </dd>
        </div>
      </dl>

      {/* Two-column analytics */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
        {/* Left: Style Ranking + Flavor frequency */}
        <div className="lg:col-span-7 space-y-10">
          <section className="space-y-4">
            <h2 className="text-xl font-semibold text-[#181715]">Øltyper i dit katalog</h2>
            <div className="divide-y divide-[#E4E0D8] border-t border-b border-[#E4E0D8]">
              {topStyles.map((item) => (
                <div
                  key={item.style}
                  className="py-3.5 flex items-center justify-between gap-4 text-sm"
                >
                  <div className="min-w-0">
                    <span className="font-medium text-[#181715]">{item.style}</span>
                    <span className="ml-2 text-xs text-[#6A655D] font-mono tabular-nums">
                      {item.count} {item.count === 1 ? 'øl' : 'øl'}
                    </span>
                  </div>
                  <StarRatingDisplay rating={item.avg} size="sm" />
                </div>
              ))}
            </div>
          </section>

          {topTags.length > 0 && (
            <section className="space-y-4">
              <h2 className="text-xl font-semibold text-[#181715]">Hyppigste smagsnoter</h2>
              <div className="space-y-3">
                {topTags.map((item) => (
                  <div key={item.tag} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-[#3F3B36]">{item.tag}</span>
                      <span className="font-mono tabular-nums text-[#6A655D]">
                        {item.count}×
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-[#EFECE6] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#B45309]"
                        style={{ width: `${Math.round((item.count / maxTagCount) * 100)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>

        {/* Right: Score distribution & Hall of Fame */}
        <div className="lg:col-span-5 space-y-10">
          <section className="space-y-4">
            <h2 className="text-xl font-semibold text-[#181715]">Scorefordeling</h2>
            <div className="space-y-2.5">
              {buckets.map((b) => (
                <div key={b.tier} className="flex items-center gap-3 text-xs">
                  <span className="w-12 font-mono tabular-nums text-[#57524B] shrink-0">
                    {b.tier} stj.
                  </span>
                  <div className="flex-1 h-2.5 rounded-full bg-[#EFECE6] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#181715]"
                      style={{ width: `${b.pct}%` }}
                    />
                  </div>
                  <span className="w-8 text-right font-mono tabular-nums text-[#181715] shrink-0">
                    {b.count}
                  </span>
                </div>
              ))}
            </div>
          </section>

          <section className="space-y-4">
            <h2 className="text-xl font-semibold text-[#181715]">Højest bedømte øl</h2>
            <div className="divide-y divide-[#E4E0D8] border-t border-b border-[#E4E0D8]">
              {topRated.map((beer, idx) => (
                <button
                  key={beer.id}
                  type="button"
                  onClick={() => onSelectBeer(beer)}
                  className="w-full py-3.5 text-left flex items-center justify-between gap-4 hover:bg-[#EFECE6]/60 px-2 -mx-2 rounded-lg transition-colors"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#181715] truncate">
                      <span className="font-mono text-xs text-[#8A8378] mr-2">
                        0{idx + 1}.
                      </span>
                      {beer.name}
                    </p>
                    <p className="text-xs text-[#6A655D] truncate pl-7">
                      {beer.brewery} · {beer.style}
                    </p>
                  </div>
                  <StarRatingDisplay rating={beer.rating} size="sm" />
                </button>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
