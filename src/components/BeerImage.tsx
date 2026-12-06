import { useState } from 'react';
import { ebcToHex, getStyleDefaultImage } from '../data/beerConstants';

interface BeerImageProps {
  src?: string;
  alt: string;
  style?: string;
  ebc?: number;
  className?: string;
}

export function BeerImage({ src, alt, style, ebc = 12, className = '' }: BeerImageProps) {
  const defaultSrc = getStyleDefaultImage(style);
  const [failedPrimary, setFailedPrimary] = useState(false);
  const [failedFallback, setFailedFallback] = useState(false);

  const activeSrc = !failedPrimary && src ? src : !failedFallback ? defaultSrc : null;

  if (!activeSrc) {
    const beerHex = ebcToHex(ebc);
    return (
      <div
        className={`relative flex flex-col items-center justify-center bg-[#EFECE6] text-[#6A655D] ${className}`}
        aria-label={alt}
      >
        <svg
          width="42"
          height="56"
          viewBox="0 0 42 56"
          fill="none"
          aria-hidden="true"
          className="mb-2 opacity-90"
        >
          <path
            d="M11 6H31L28.5 34C28.1 38.2 24.9 41 21 41C17.1 41 13.9 38.2 13.5 34L11 6Z"
            fill={beerHex}
            fillOpacity="0.88"
            stroke="#181715"
            strokeWidth="1.5"
          />
          <path
            d="M11.6 13H30.4"
            stroke="#FFFFFF"
            strokeWidth="3"
            strokeLinecap="round"
            strokeOpacity="0.9"
          />
          <path d="M21 41V51M14 51H28" stroke="#181715" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
        <span className="text-xs font-medium tracking-tight text-[#57524B] px-3 text-center truncate max-w-full">
          {style || 'Håndværksøl'}
        </span>
      </div>
    );
  }

  return (
    <img
      src={activeSrc}
      alt={alt}
      referrerPolicy="no-referrer"
      loading="lazy"
      onError={() => {
        if (!failedPrimary && src && src !== defaultSrc) {
          setFailedPrimary(true);
        } else {
          setFailedFallback(true);
        }
      }}
      className={`object-cover ${className}`}
    />
  );
}
