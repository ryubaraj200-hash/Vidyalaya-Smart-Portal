import { useEffect, useState } from 'react';
import { Wifi, WifiOff } from 'lucide-react';
import { isLowBandwidthConnection } from '../lib/fastCache';

interface NetworkInfoTarget extends EventTarget {
  addEventListener: (type: string, listener: EventListenerOrEventListenerObject) => void;
  removeEventListener: (type: string, listener: EventListenerOrEventListenerObject) => void;
}

export function OfflineIndicator() {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [lowData, setLowData] = useState(() => isLowBandwidthConnection());

  useEffect(() => {
    const onOnline = () => {
      setIsOnline(true);
      setLowData(isLowBandwidthConnection());
    };
    const onOffline = () => setIsOnline(false);
    const onConnChange = () => setLowData(isLowBandwidthConnection());

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    const conn = (navigator as Navigator & { connection?: NetworkInfoTarget }).connection;
    conn?.addEventListener?.('change', onConnChange);

    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      conn?.removeEventListener?.('change', onConnChange);
    };
  }, []);

  if (!isOnline) {
    return (
      <div className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-lg bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white shadow-lg no-print">
        <WifiOff className="w-3.5 h-3.5 shrink-0" />
        <span>Offline Mode — cached data active</span>
      </div>
    );
  }

  if (lowData) {
    return (
      <div className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-lg bg-[#0f2744]/95 px-3 py-1.5 text-[11px] font-medium text-white shadow-md no-print">
        <Wifi className="w-3 h-3 shrink-0 text-amber-300" />
        <span>Low-data mode — fast cache active</span>
      </div>
    );
  }

  return null;
}
