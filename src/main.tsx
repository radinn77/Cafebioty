import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';

if (typeof window !== 'undefined') {
  const isAlohaDetectorNoise = (val: unknown): boolean => {
    const text =
      typeof val === 'string'
        ? val
        : val instanceof Error
        ? `${val.message}\n${val.stack || ''}`
        : String(val ?? '');
    return text.includes('[Aloha] fullscreen_player_detect') || (text.includes('prepareAllElements') && text.includes('user-script'));
  };

  const origConsoleError = console.error.bind(console);
  console.error = (...args: unknown[]) => {
    if (args.some(isAlohaDetectorNoise)) return;
    origConsoleError(...args);
  };

  window.addEventListener(
    'error',
    (event) => {
      if (
        event.filename?.startsWith('user-script:') ||
        isAlohaDetectorNoise(event.message) ||
        isAlohaDetectorNoise(event.error)
      ) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    },
    true
  );

  if ('serviceWorker' in navigator) {
    registerSW({ immediate: true });
  }
}

if (typeof document !== 'undefined') {
  document.addEventListener('gesturestart', (e) => e.preventDefault(), { passive: false });
  document.addEventListener('gesturechange', (e) => e.preventDefault(), { passive: false });
  document.addEventListener('gestureend', (e) => e.preventDefault(), { passive: false });
}

createRoot(document.getElementById('root')!).render(<App />);
