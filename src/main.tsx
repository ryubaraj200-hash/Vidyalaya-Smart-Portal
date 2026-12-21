import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

if ('serviceWorker' in navigator) {
  const cleanupDevSw = async () => {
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
      if ((import.meta.env.DEV || hadStaleDev) && 'caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k).catch(() => false)));
      }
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

  void cleanupDevSw();
}

createRoot(document.getElementById('root')!).render(<App />);
