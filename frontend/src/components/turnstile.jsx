import { useEffect, useRef } from 'react';
import { TURNSTILE_SITE_KEY } from '../config';

export default function Turnstile({ onToken, resetKey = 0 }) {
  const container = useRef(null);

  useEffect(() => {
    let widgetId;
    let timer;
    let cancelled = false;

    // A fresh inner box every time: Turnstile can't draw twice into the same element,
    // and React (in development) draws every component twice on purpose.
    const host = document.createElement('div');
    container.current.appendChild(host);

    const draw = () => {
      if (cancelled) return true;
      if (!window.turnstile) return false; // Cloudflare script not loaded yet
      widgetId = window.turnstile.render(host, {
        sitekey: TURNSTILE_SITE_KEY,
        callback: (token) => { if (!cancelled) onToken(token); }, // Cloudflare gives us the token
        'expired-callback': () => onToken(''),
        'error-callback': () => onToken(''),
      });
      return true;
    };
    if (!draw()) timer = setInterval(() => { if (draw()) clearInterval(timer); }, 200);

    return () => {
      cancelled = true;
      clearInterval(timer);
      if (widgetId !== undefined && window.turnstile) {
        try { window.turnstile.remove(widgetId); } catch { /* already gone */ }
      }
      host.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resetKey]);

  return <div ref={container} className="turnstile" />;
}