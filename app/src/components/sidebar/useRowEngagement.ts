import { useState, type FocusEvent } from 'react';

/**
 * Tracks whether a sidebar row is "engaged": hovered by the pointer, or
 * reached from the keyboard (anything in it focused with a visible focus
 * ring, the row's trailing button too). A mouse click also focuses, but that
 * doesn't count, so a clicked row doesn't stay engaged (and keep its "+" or
 * "…" showing) after the pointer leaves. Spread `rowHandlers` on the row,
 * and `focusHandlers` on the row too (anything in it) or on one element.
 */
export function useRowEngagement() {
  const [pointerInside, setPointerInside] = useState(false);
  const [keyboardFocus, setKeyboardFocus] = useState(false);

  return {
    engaged: pointerInside || keyboardFocus,
    rowHandlers: {
      onPointerEnter: () => setPointerInside(true),
      onPointerLeave: () => setPointerInside(false),
    },
    /** On the focusable element, or on the row to count anything in it. */
    focusHandlers: {
      onFocus: (e: FocusEvent<HTMLElement>) => setKeyboardFocus(e.target.matches(':focus-visible')),
      onBlur: (e: FocusEvent<HTMLElement>) => {
        if (!(e.relatedTarget instanceof Node && e.currentTarget.contains(e.relatedTarget))) setKeyboardFocus(false);
      },
    },
  };
}
