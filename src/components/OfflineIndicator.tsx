import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="sticky top-0 z-50 w-full bg-[#FEF3C7] border-b border-[#F59E0B]/40 text-[#92400E] px-3 pt-[calc(0.5rem+env(safe-area-inset-top))] pb-2 text-xs sm:text-sm font-medium flex items-center justify-center gap-2 text-center no-print"
    >
      <WifiOff className="w-4 h-4 shrink-0" />
      <span>Offline — viewing saved app. Alerts resume once connected.</span>
    </div>
  );
}
