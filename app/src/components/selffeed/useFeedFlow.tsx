import { useEffect, useMemo, useRef, type ReactNode } from 'react';
import { forgetPlace, placeOf, rememberPlace } from '../../selffeed/places';
import type { EmbedItem } from '../embed/types';
import { FeedEndPrompt } from './FeedEndPrompt';
import { FeedLoading } from './FeedLoading';
import type { FeedViewerProps } from './FeedViewer';
import type { FeedSearch } from './types';
import type { useFeedSearch } from './useFeedSearch';

type FeedSearchState = ReturnType<typeof useFeedSearch>;

/** A query as quoted in a line: cut short past this many characters. */
const QUOTE_MAX = 40;
const quote = (query: string) => `“${query.length > QUOTE_MAX ? `${query.slice(0, QUOTE_MAX - 1).trimEnd()}…` : query}”`;

/** Fetching more for it now. */
const busy = (s: FeedSearch) => !!(s.paging || s.extending);

/**
 * What a session's results scroll through, for FeedViewer: the searches made
 * in it one after another, the latest last, each one's end an empty stop.
 *
 * Past the latest's last result: while more can be found, a loading card in
 * the next result's place (with skeleton thumbnails on the wheel), and
 * scrolling into it asks for them; what's found comes in in its place. While
 * it looks only through the person's watches and saves, the card offers to
 * search the web too, and once those run out a prompt asks whether to.
 *
 * Between an earlier search and the next: a prompt to search more for the
 * earlier one (its next page, or the web) or to go on to the next.
 *
 * In a kept session, where the person was is remembered (selffeed/places.ts)
 * and the viewer starts there; a new search starts at its first result.
 */
export function useFeedFlow(feed: FeedSearchState, includeOutside: boolean, setIncludeOutside: (value: boolean) => void) {
  const cur = feed.current?.status.state === 'done' && feed.current.status.items?.length ? feed.current : null;
  const searches = useMemo(() => (cur ? [...feed.earlier, cur] : []), [cur, feed.earlier]);
  const sessionId = cur?.sessionId;

  // A new search in a session starts at its first result.
  const searching = feed.current?.status.state === 'searching' ? feed.current.sessionId : undefined;
  useEffect(() => {
    if (searching) forgetPlace(searching);
  }, [searching, feed.current?.id]);

  const { items, breaks, owner } = useMemo(() => {
    const items: EmbedItem[] = [];
    const breaks: number[] = [];
    /** The search each break ends, by the index of the item after it. */
    const owner = new Map<number, number>();
    const seen = new Set<string>();
    searches.forEach((s, k) => {
      if (k > 0) {
        breaks.push(items.length);
        owner.set(items.length, k - 1);
      }
      // An item found again in a later search shows there only once more, under its own id there.
      for (const item of s.status.state === 'done' ? (s.status.items ?? []) : []) {
        const id = seen.has(item.id) ? `${item.id}~${k}` : item.id;
        seen.add(id);
        items.push(id === item.id ? item : { ...item, id });
      }
    });
    return { items, breaks, owner };
  }, [searches]);

  /** When each search's loading began, so its line counts from then. */
  const since = useRef(new Map<number, number>());
  const startedAt = (s: FeedSearch) => {
    const id = s.id ?? 0;
    if (!since.current.has(id)) since.current.set(id, Date.now());
    return since.current.get(id) as number;
  };
  // Done loading: the next time counts afresh.
  searches.forEach((s) => {
    if (!busy(s) && s.id !== undefined) since.current.delete(s.id);
  });

  /** The person asked for the web too, but this search looked only through their own. */
  const wantsWeb = (s: FeedSearch) => includeOutside && !s.options.includeOutside;
  const canFetch = (s: FeedSearch) => !!s.more || wantsWeb(s);
  const fetchMore = (s: FeedSearch, web = false) => {
    if (busy(s)) return;
    if (s.more && !web) feed.more(s.id);
    else if (web || wantsWeb(s)) feed.extend({ ...s.options, includeOutside: true }, s.id);
  };
  const searchWeb = (s: FeedSearch) => {
    setIncludeOutside(true);
    fetchMore(s, true);
  };

  const loading = !!cur && (busy(cur) || canFetch(cur));
  const end: FeedViewerProps['end'] = !cur
    ? undefined
    : loading
      ? () => (
          <FeedLoading
            label={cur.extending || (!cur.more && wantsWeb(cur)) ? 'Searching the web' : 'Finding more'}
            startedAt={startedAt(cur)}
            offer={!includeOutside ? { label: 'Also search the web', onAccept: () => setIncludeOutside(true) } : null}
          />
        )
      : !cur.options.includeOutside
        ? ({ back, active }) => (
            <FeedEndPrompt
              active={active}
              question="That’s everything in your watches and saves. Search the web for more?"
              acceptLabel="Search the web"
              onAccept={() => searchWeb(cur)}
              onDecline={back}
            />
          )
        : undefined;

  const between: FeedViewerProps['between'] = (before, { forward, active }): ReactNode => {
    const k = owner.get(before);
    const s = k === undefined ? undefined : searches[k];
    const next = k === undefined ? undefined : searches[k + 1];
    if (!s || !next) return null;
    if (busy(s)) return <FeedLoading label={s.extending ? 'Searching the web' : `Finding more for ${quote(s.query)}`} startedAt={startedAt(s)} />;
    const more = s.more || !s.options.includeOutside;
    return (
      <FeedEndPrompt
        active={active}
        question={`That’s the end of ${quote(s.query)}.`}
        acceptLabel="Search more"
        onAccept={more ? () => (s.more ? fetchMore(s) : searchWeb(s)) : undefined}
        declineLabel={`Back to ${quote(next.query)}`}
        onDecline={forward}
      />
    );
  };

  /** The latest search's first result, as listed (an item found again is listed under another id). */
  const latestFirst = items[breaks.at(-1) ?? 0]?.id;
  const viewer: Pick<FeedViewerProps, 'items' | 'breaks' | 'between' | 'end' | 'endLoading' | 'onReachEnd' | 'startAt' | 'onFocusChange'> = {
    items,
    breaks,
    between,
    end,
    endLoading: loading,
    onReachEnd: () => {
      if (cur && canFetch(cur)) fetchMore(cur);
    },
    startAt: (sessionId && placeOf(sessionId)) || latestFirst,
    onFocusChange: (item) => {
      if (sessionId && item) rememberPlace(sessionId, item.id);
    },
  };

  /** Changes when the viewer should start over: another session, or a new search. */
  const key = cur ? `${sessionId ?? ''}:${cur.id ?? ''}` : '';
  return { viewer, key };
}
