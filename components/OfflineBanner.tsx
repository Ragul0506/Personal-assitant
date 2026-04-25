"use client";

import { WifiOff } from "lucide-react";
import { useEffect, useState } from "react";

export function OfflineBanner() {
  // Default to true so SSR and first hydration render nothing.
  // useEffect corrects the value after mount without a layout flash.
  const [isOnline, setIsOnline] = useState(true);

  useEffect(() => {
    // Sync with the actual browser state immediately after hydration.
    setIsOnline(navigator.onLine);

    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  if (isOnline) return null;

  return (
    // Sits fixed just below the sticky header (h-16 = 4rem = top-16).
    // lg:left-72 accounts for the sidebar so the banner fills only the
    // content area on large screens.
    <div
      role="status"
      aria-live="polite"
      className="fixed left-0 right-0 top-16 z-30 lg:left-72"
    >
      <div className="flex items-center justify-center gap-2 bg-yellow-500/95 px-4 py-2 text-sm font-medium text-yellow-950 shadow-sm backdrop-blur-sm">
        <WifiOff className="h-4 w-4 flex-shrink-0" aria-hidden="true" />
        <span>You&apos;re offline — changes will sync when you&apos;re back online.</span>
      </div>
    </div>
  );
}
