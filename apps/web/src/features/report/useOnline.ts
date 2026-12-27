import { useSyncExternalStore } from 'react';

const watchNetwork = (changed: () => void) => {
  window.addEventListener('online', changed);
  window.addEventListener('offline', changed);
  return () => {
    window.removeEventListener('online', changed);
    window.removeEventListener('offline', changed);
  };
};

export const useOnline = () => useSyncExternalStore(watchNetwork, () => navigator.onLine, () => true);
