import { useState } from 'react';
import { Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'inline' | 'button';
}

export function PWAInstallButton({ variant = 'button' }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  // Suppress install UI when already running as an installed standalone Android/iOS app
  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (!accepted) return;
      return;
    }
    setShowGuide(true);
  };

  return (
    <>
      {variant === 'inline' ? (
        <button
          type="button"
          onClick={() => void handleClick()}
          className="inline-flex items-center gap-1 font-medium text-[#3F3B36] hover:text-[#B45309] underline underline-offset-4 transition-colors"
        >
          <Smartphone size={13} />
          Installer på Android
        </button>
      ) : (
        <button
          type="button"
          onClick={() => void handleClick()}
          className="min-h-[44px] px-5 rounded-xl border border-[#DCD7CD] bg-white text-[#181715] text-xs font-medium hover:border-[#B45309] hover:text-[#B45309] inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0"
        >
          <Smartphone size={15} />
          {isInstallable ? 'Installer app på Android' : 'Installer som mobilapp'}
        </button>
      )}

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#181715]/60 backdrop-blur-xs p-0 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-guide-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowGuide(false);
          }}
        >
          <div className="w-full max-w-md bg-[#FAF9F6] rounded-t-3xl sm:rounded-2xl border border-[#E4E0D8] p-6 shadow-2xl space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 id="pwa-guide-title" className="font-editorial text-xl font-semibold text-[#181715]">
                  {isIOS ? 'Installer Humlelog på iPhone' : 'Installer Humlelog på Android'}
                </h3>
                <p className="text-xs text-[#6A655D] mt-1">
                  Kører i fuld skærm med eget app-ikon, kamera-scanner og offline-adgang
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Luk vejledning"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-[#57524B] hover:bg-[#EFECE6]"
              >
                <X size={18} />
              </button>
            </div>

            {isIOS ? (
              <ol className="space-y-2.5 text-sm text-[#3F3B36] list-decimal list-inside leading-relaxed">
                <li>
                  Åbn Humlelog i <strong>Safari</strong> på din iPhone eller iPad.
                </li>
                <li>
                  Tryk på <strong>Del</strong>-knappen nederst på skærmen.
                </li>
                <li>
                  Vælg <strong>Føj til hjemmeskærm</strong> og tryk <strong>Tilføj</strong>.
                </li>
              </ol>
            ) : (
              <ol className="space-y-2.5 text-sm text-[#3F3B36] list-decimal list-inside leading-relaxed">
                <li>
                  Åbn appens URL i <strong>Google Chrome</strong> på din Android-telefon.
                </li>
                <li>
                  Tryk på menuen <strong>⋮</strong> øverst til højre i Chrome.
                </li>
                <li>
                  Vælg <strong>Installer app</strong> (eller <strong>Føj til startskærm</strong>) og bekræft.
                </li>
              </ol>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="w-full min-h-[44px] rounded-xl bg-[#181715] text-white text-sm font-medium hover:bg-[#312E2A] transition-colors"
            >
              Forstået
            </button>
          </div>
        </div>
      )}
    </>
  );
}
