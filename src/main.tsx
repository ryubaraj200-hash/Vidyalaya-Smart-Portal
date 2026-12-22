import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { cleanStaleBrowserCaches, pruneExpiredCache } from './lib/fastCache';
import './index.css';

// Layer 6: Instant startup hygiene for expired app caches & stale browser caches
pruneExpiredCache();

if ('serviceWorker' in navigator) {
  const cleanupAndRefreshSw = async () => {
    try {
      const regs = await navigator.serviceWorker.getRegistrations();
      let hadStaleDev = false;
      for (const reg of regs) {
        const scriptUrl =
          reg.active?.scriptURL || reg.waiting?.scriptURL || reg.installing?.scriptURL || '';
        const isDevSw = scriptUrl.includes('dev-sw.js');
        if (import.meta.env.DEV || isDevSw) {
          hadStaleDev = hadStaleDev || isDevSw;
          await reg.unregister().catch(() => {});
        } else {
          void reg.update().catch(() => {});
        }
      }
      await cleanStaleBrowserCaches(import.meta.env.DEV || hadStaleDev);
    } catch {
      // ignore SW check errors
    }
  };

  if (!import.meta.env.DEV) {
    let refreshing = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (refreshing) return;
      refreshing = true;
      window.location.reload();
    });
  }

  void cleanupAndRefreshSw();
}

createRoot(document.getElementById('root')!).render(<App />);
