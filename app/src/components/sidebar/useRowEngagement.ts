import { useState, type FocusEvent } from 'react';

/**
 * Tracks whether a sidebar row is "engaged": hovered by the pointer, or
 * focused from the keyboard. A mouse click also focuses, but that doesn't
 * count, so a clicked row doesn't stay highlighted after the pointer leaves.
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
    focusHandlers: {
      onFocus: (e: FocusEvent<HTMLElement>) => {
        if (e.currentTarget.matches(':focus-visible')) setKeyboardFocus(true);
      },
      onBlur: () => setKeyboardFocus(false),
    },
  };
}
