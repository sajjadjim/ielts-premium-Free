'use client';

import { useEffect, useRef } from 'react';

const FLUSH_INTERVAL_SECONDS = 60;
const IDLE_TIMEOUT_MS = 2 * 60 * 1000; // Pause counting after 2 min without interaction

/**
 * Automatically tracks active study time whenever the user has the website open
 * in a visible, active browser tab. Flushes accumulated seconds every 60s and
 * safely sends remaining seconds on tab hide/close using keepalive fetch.
 */
export function ActiveStudyTracker() {
  const accumulatedRef = useRef(0);
  const lastActivityRef = useRef(Date.now());
  const flushingRef = useRef(false);

  useEffect(() => {
    const markActivity = () => {
      lastActivityRef.current = Date.now();
    };

    const flush = async (useKeepalive = false) => {
      const secs = Math.floor(accumulatedRef.current);
      if (secs < 5 || flushingRef.current) return;

      accumulatedRef.current = 0;
      flushingRef.current = true;

      try {
        await fetch('/api/activity/heartbeat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ seconds: Math.min(120, secs) }),
          keepalive: useKeepalive,
        });
      } catch {
        // Put seconds back on transient network failure (capped to avoid burst)
        accumulatedRef.current = Math.min(120, secs);
      } finally {
        flushingRef.current = false;
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        flush(true);
      } else {
        lastActivityRef.current = Date.now();
      }
    };

    const handlePageHide = () => {
      flush(true);
    };

    const events = ['mousemove', 'mousedown', 'keydown', 'scroll', 'touchstart'];
    events.forEach((evt) => window.addEventListener(evt, markActivity, { passive: true }));
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pagehide', handlePageHide);

    const tick = setInterval(() => {
      const isVisible = document.visibilityState === 'visible';
      const isIdle = Date.now() - lastActivityRef.current > IDLE_TIMEOUT_MS;

      if (isVisible && !isIdle) {
        accumulatedRef.current += 1;
        if (accumulatedRef.current >= FLUSH_INTERVAL_SECONDS) {
          flush(false);
        }
      }
    }, 1000);

    return () => {
      clearInterval(tick);
      events.forEach((evt) => window.removeEventListener(evt, markActivity));
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pagehide', handlePageHide);
      flush(true);
    };
  }, []);

  return null;
}
