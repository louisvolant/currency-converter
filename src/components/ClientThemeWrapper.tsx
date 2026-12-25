// src/components/ClientThemeWrapper.tsx
import { ReactNode, useEffect } from 'react';

export default function ClientThemeWrapper({ children }: { children: ReactNode }) {
  useEffect(() => {
    // Auto-reload only when an existing service worker is replaced by a newer version
    let refreshing = false;
    const hadController =
      'serviceWorker' in navigator && Boolean(navigator.serviceWorker.controller);
    const handleControllerChange = () => {
      if (hadController && !refreshing) {
        refreshing = true;
        window.location.reload();
      }
    };
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('controllerchange', handleControllerChange);
    }

    return () => {
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.removeEventListener('controllerchange', handleControllerChange);
      }
    };
  }, []);

  return <>{children}</>;
}