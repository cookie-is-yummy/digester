import { useLayoutEffect, useRef, useState } from 'react';

/** Round numbers for an axis, from 0 to just over the biggest: three to five steps of 1, 2, 2.5 or 5 × 10ⁿ, whichever wastes least room. */
export function ticks(max: number): number[] {
  if (max <= 0) return [0, 1];
  const p = 10 ** Math.floor(Math.log10(max));
  const steps = [0.1, 0.2, 0.25, 0.5, 1, 2].map((m) => m * p).filter((s) => s >= 1);
  const fits = steps.filter((s) => Math.ceil(max / s) >= 3 && Math.ceil(max / s) <= 5);
  const step = (fits.length ? fits : steps).reduce((best, s) => (Math.ceil(max / s) * s < Math.ceil(max / best) * best ? s : best));
  const out: number[] = [];
  for (let v = 0; v < max + step; v += step) out.push(v);
  return out;
}

/** An element's width in CSS px, kept up to date, for charts drawn to their box. */
export function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    setWidth(el.clientWidth);
    const ro = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, width] as const;
}

/** "1h 30m"-style hours for an axis or a number: "312h", "45m". */
export const hoursLabel = (minutes: number) => (minutes >= 60 ? `${Math.round(minutes / 60).toLocaleString()}h` : `${Math.round(minutes)}m`);
