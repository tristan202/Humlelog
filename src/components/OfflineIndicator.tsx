import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-20 md:bottom-6 left-4 sm:left-6 z-40 inline-flex items-center gap-2 rounded-xl bg-[#78350F] px-3.5 py-2 text-xs font-medium text-white shadow-lg"
    >
      <WifiOff size={14} />
      <span>Offline-tilstand — viser gemt ølkatalog</span>
    </div>
  );
}
