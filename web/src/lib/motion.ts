import { useEffect, useRef, useState, useSyncExternalStore } from 'react';

const QUERY = '(prefers-reduced-motion: reduce)';

function subscribe(onChange: () => void): () => void {
  const mq = window.matchMedia(QUERY);
  mq.addEventListener('change', onChange);
  return () => mq.removeEventListener('change', onChange);
}

export function useReducedMotion(): boolean {
  return useSyncExternalStore(subscribe, () => window.matchMedia(QUERY).matches, () => false);
}

const easeOutExpo = (x: number): number => (x === 1 ? 1 : 1 - 2 ** (-10 * x));

/** Animates from the previous value to the new one; jumps straight there when motion is reduced. */
export function useCountUp(target: number, durationMs = 1400, delayMs = 0): number {
  const reduced = useReducedMotion();
  const [value, setValue] = useState(reduced ? target : 0);
  const from = useRef(reduced ? target : 0);

  useEffect(() => {
    if (reduced) {
      from.current = target;
      return;
    }
    const start = from.current;
    let raf = 0;
    let t0 = 0;
    const step = (now: number): void => {
      if (t0 === 0) t0 = now;
      const p = Math.min(1, Math.max(0, (now - t0 - delayMs) / durationMs));
      const next = start + (target - start) * easeOutExpo(p);
      from.current = next;
      setValue(next);
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, durationMs, delayMs, reduced]);

  return reduced ? target : value;
}
