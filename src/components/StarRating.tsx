import { Star } from 'lucide-react';
import { formatDanishNumber } from '../data/beerConstants';

interface StarRatingDisplayProps {
  rating: number;
  size?: 'sm' | 'md' | 'lg';
}

export function StarRatingDisplay({ rating, size = 'md' }: StarRatingDisplayProps) {
  const iconSize = size === 'sm' ? 14 : size === 'lg' ? 20 : 16;
  const textClass =
    size === 'sm'
      ? 'text-xs font-semibold'
      : size === 'lg'
        ? 'text-xl font-semibold'
        : 'text-sm font-semibold';

  return (
    <div className="inline-flex items-center gap-1.5" aria-label={`Bedømmelse ${rating} ud af 5`}>
      <div className="inline-flex items-center gap-0.5" aria-hidden="true">
        {[1, 2, 3, 4, 5].map((star) => {
          const fillRatio = Math.max(0, Math.min(1, rating - (star - 1)));
          return (
            <span key={star} className="relative inline-flex">
              <Star size={iconSize} className="text-[#DCD7CD] fill-[#DCD7CD]" />
              {fillRatio > 0 && (
                <span
                  className="absolute inset-0 overflow-hidden"
                  style={{ width: `${Math.round(fillRatio * 100)}%` }}
                >
                  <Star size={iconSize} className="text-[#B45309] fill-[#B45309]" />
                </span>
              )}
            </span>
          );
        })}
      </div>
      <span className={`font-mono tabular-nums text-[#181715] ${textClass}`}>
        {formatDanishNumber(rating, rating % 1 === 0 ? 1 : 2)}
      </span>
    </div>
  );
}

interface StarRatingInputProps {
  value: number;
  onChange: (value: number) => void;
}

export function StarRatingInput({ value, onChange }: StarRatingInputProps) {
  const stepDown = () => onChange(Math.max(1, Number((value - 0.25).toFixed(2))));
  const stepUp = () => onChange(Math.min(5, Number((value + 0.25).toFixed(2))));

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-1" role="group" aria-label="Vælg samlet score fra 1 til 5">
          {[1, 2, 3, 4, 5].map((star) => {
            const fillRatio = Math.max(0, Math.min(1, value - (star - 1)));
            return (
              <button
                key={star}
                type="button"
                onClick={() => onChange(star)}
                className="min-h-[44px] min-w-[40px] flex items-center justify-center rounded-lg hover:bg-[#EFECE6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B45309] transition-colors"
                aria-label={`${star} ud af 5 stjerner`}
              >
                <span className="relative inline-flex">
                  <Star size={26} className="text-[#DCD7CD] fill-[#DCD7CD]" />
                  {fillRatio > 0 && (
                    <span
                      className="absolute inset-0 overflow-hidden"
                      style={{ width: `${Math.round(fillRatio * 100)}%` }}
                    >
                      <Star size={26} className="text-[#B45309] fill-[#B45309]" />
                    </span>
                  )}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={stepDown}
            className="min-h-[40px] min-w-[40px] rounded-lg border border-[#DCD7CD] bg-white text-sm font-medium text-[#181715] hover:bg-[#EFECE6] transition-colors"
            aria-label="Sænk score med 0,25"
          >
            −
          </button>
          <span className="min-w-[68px] text-center font-mono text-xl font-semibold tabular-nums text-[#181715]">
            {formatDanishNumber(value, 2)}
          </span>
          <button
            type="button"
            onClick={stepUp}
            className="min-h-[40px] min-w-[40px] rounded-lg border border-[#DCD7CD] bg-white text-sm font-medium text-[#181715] hover:bg-[#EFECE6] transition-colors"
            aria-label="Hæv score med 0,25"
          >
            +
          </button>
        </div>
      </div>

      <input
        type="range"
        min={1}
        max={5}
        step={0.25}
        value={value}
        onChange={(e) => onChange(Number.parseFloat(e.target.value))}
        aria-label="Finjuster samlet score fra 1 til 5"
        className="w-full humle-range"
      />
    </div>
  );
}
