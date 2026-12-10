'use strict';

let timer = null;

self.onmessage = (event) => {
  const data = event && event.data;
  if (!data || typeof data !== 'object') return;

  if (data.type === 'start') {
    if (timer !== null) {
      clearInterval(timer);
      timer = null;
    }
    const rawInterval = Number(data.intervalMs);
    const intervalMs = Number.isFinite(rawInterval)
      ? Math.min(60000, Math.max(5000, rawInterval))
      : 20000;
    timer = setInterval(() => {
      self.postMessage({ type: 'tick', now: Date.now() });
    }, intervalMs);
    return;
  }

  if (data.type === 'stop') {
    if (timer !== null) {
      clearInterval(timer);
      timer = null;
    }
  }
};
