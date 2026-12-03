import { useEffect, useRef, useState } from 'react';

/** Time between reveal steps. One word a step, more when the stream has run ahead. */
const STEP_MS = 45;
/** When behind, each step shows 1/CATCH_UP of the words still waiting. */
const CATCH_UP = 12;

/**
 * How many of `total` words to show. While a response streams in, words are
 * let out at an even pace (about 22 a second, faster when the stream bursts
 * ahead) so each one can fade in, rather than arriving in network-sized
 * clumps. A response that mounts already finished shows at once.
 *
 * The same pacing reveals whole paragraphs and cards (ResponseText's
 * `reveal: 'block'`), with a slower step and no catching up.
 *
 * Returns the count, and whether words should animate as they appear.
 */
export function useWordReveal(
  total: number,
  streaming: boolean,
  { stepMs = STEP_MS, catchUp = CATCH_UP }: { stepMs?: number; catchUp?: number } = {},
): { shown: number; animate: boolean } {
  // Once a response has streamed, keep pacing until every word is out.
  const animateRef = useRef(streaming);
  if (streaming) animateRef.current = true;
  const animate = animateRef.current;

  const [shown, setShown] = useState(animate ? 0 : total);

  useEffect(() => {
    if (!animate || shown >= total) return;
    const id = window.setTimeout(() => {
      setShown((s) => Math.min(total, s + Math.max(1, Math.ceil((total - s) / catchUp))));
    }, stepMs);
    return () => window.clearTimeout(id);
  }, [animate, shown, total, stepMs, catchUp]);

  return { shown: animate ? Math.min(shown, total) : total, animate };
}
