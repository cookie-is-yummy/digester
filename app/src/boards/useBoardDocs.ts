import { useCallback, useEffect, useState } from 'react';
import type { BoardDoc, BoardStore } from './types';

/**
 * Every board's contents, for the Boards page's previews and search.
 * Loaded when `active` turns on (the page is shown), so a board just
 * edited shows as it is now.
 */
export function useBoardDocs(store: BoardStore, active: boolean) {
  const [docs, setDocs] = useState<ReadonlyMap<string, BoardDoc>>(new Map());
  const reload = useCallback(() => {
    store
      .list()
      .then((list) => setDocs(new Map(list.map((d) => [d.id, d]))))
      .catch(() => undefined);
  }, [store]);
  useEffect(() => {
    if (active) reload();
  }, [active, reload]);
  return { docs, reload };
}
