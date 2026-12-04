/*
 * The media cards on the page that open a player over it (MediaPopout), in
 * the order they're shown, so the one open can hand over to the next one or
 * the one before as the person scrolls.
 */

const openers = new Map<Element, () => void>();

/** Adds a card (its element, and what opens its player); the returned function takes it off again. */
export function registerOpener(element: Element, open: () => void): () => void {
  openers.set(element, open);
  return () => {
    if (openers.get(element) === open) openers.delete(element);
  };
}

/**
 * Opens the player of the card `by` places from `from` (1: the next, -1:
 * the one before), with the page scrolled to it underneath so closing the
 * player leaves the person there. False when there's none that way.
 */
export function openNeighbour(from: Element, by: 1 | -1): boolean {
  const cards = [...openers.keys()].filter((card) => card.isConnected).sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
  const next = cards[cards.indexOf(from) + by];
  if (!next || cards.indexOf(from) === -1) return false;
  next.scrollIntoView({ block: 'center', behavior: 'instant' as ScrollBehavior });
  openers.get(next)?.();
  return true;
}
