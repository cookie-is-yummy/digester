import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useState, type ReactNode } from 'react';
import { MediaCarousel } from '../carousel/MediaCarousel';
import type { EmbedItem } from '../embed/types';
import { SessionDigest } from './SessionDigest';
import { SessionWheel, type WheelPictures } from './SessionWheel';
import type { DigestAsk, DigestView, LinkedChat, ScrollSession } from './types';
import './SessionHistoryScreen.css';

/** Changing session: the old carousel fades out as the new one fades in. */
const SWAP = { duration: 0.35, ease: [0.32, 0.72, 0, 1] as const };
/** Older sessions are asked for (`onNearEnd`) once the focus is this close to the last one loaded. */
const NEAR_END = 3;
const NO_DIGEST: DigestView = { status: 'pending' };

export type SessionHistoryScreenProps = {
  /** Newest first. */
  sessions: readonly ScrollSession[];
  /** The session in focus, if the parent steers it; it starts on the newest. */
  index?: number;
  onIndexChange?: (index: number) => void;
  /** The session in focus on the wheel was clicked: reopen that scroll session. */
  onReopen?: (session: ScrollSession) => void;
  /** The item in focus in the carousel was clicked: open its link. */
  onOpenItem?: (item: EmbedItem, session: ScrollSession) => void;
  /** A chat linked to the session in focus was clicked (at the digest's foot, or cited in it): open it. */
  onOpenChat?: (chat: LinkedChat, session: ScrollSession) => void;
  /** Each session's digest, or where it is (useScrollHistory's `digestOf`). Without it, every digest is shown as not written yet. */
  digestOf?: (session: ScrollSession) => DigestView;
  /** A session came into focus (and the first one, at the start): fetch its digest (useScrollHistory's `requestDigest`). */
  onFocusSession?: (session: ScrollSession) => void;
  /** What to say of a session with no digest yet, where the default ("comes shortly after a session ends") isn't so. */
  pendingFor?: (session: ScrollSession) => string | undefined;
  /** Digests written on request: what the session in focus offers ("Write a digest", how many are left today). */
  askFor?: (session: ScrollSession) => DigestAsk | undefined;
  /** Fetching the digest of the session in focus failed, and the person asked to try again. */
  onRetryDigest?: (session: ScrollSession) => void;
  /** The focus is near the oldest session loaded: load older ones, if there are (useScrollHistory's `loadMore`). */
  onNearEnd?: () => void;
  /** What's shown between the wheel and the carousel for the session in focus, in place of its digest. */
  digest?: (session: ScrollSession) => ReactNode;
  /** As SessionWheel's: when the wheel shows thumbnails instead of plain cards. */
  pictures?: WheelPictures;
  /** "Today" and "Yesterday" are worked out from this; by default, now. */
  now?: Date;
  /** The first sessions are still on their way: nothing is shown yet. */
  loading?: boolean;
  /** Shown when there are no sessions (or they couldn't be loaded: the parent says so here). */
  empty?: ReactNode;
};

/**
 * The session history, as in session.svg: the past scroll sessions on a
 * wheel at the left (SessionWheel), what the agent took from the one in
 * focus in the middle (SessionDigest, each session's scrolling on its own
 * and cross-fading as the wheel turns), and what was watched in it on the
 * media carousel at the right edge, where the self-feed has it. The carousel
 * is on its own here, narrower, with no player beside it, so it scrolls only
 * under the pointer, and it
 * rests out of focus until the pointer (or the keyboard) is on it; clicking
 * the item in focus opens its link. Turning the wheel to another session
 * swaps the carousel for that session's, starting at its first item.
 *
 * The sessions and their digests come from the parent, usually from
 * useScrollHistory (src/history/): it is told which session comes into
 * focus (to fetch its digest) and when the wheel nears the oldest session
 * loaded (to load older ones).
 */
export function SessionHistoryScreen({
  sessions,
  index,
  onIndexChange,
  onReopen,
  onOpenItem,
  onOpenChat,
  digestOf,
  onFocusSession,
  onRetryDigest,
  askFor,
  pendingFor,
  onNearEnd,
  digest,
  pictures,
  now,
  loading = false,
  empty = 'No scroll sessions yet.',
}: SessionHistoryScreenProps) {
  const [own, setOwn] = useState(0);
  const current = Math.min(index ?? own, Math.max(0, sessions.length - 1));
  const session = sessions[current] as ScrollSession | undefined;
  const change = (i: number) => {
    setOwn(i);
    onIndexChange?.(i);
  };
  // The carousel's item in focus: it follows the carousel, and a citation pointed at in the digest moves it. Back to the first for each session.
  const [shown, setShown] = useState({ sessionId: session?.id, index: 0 });
  if (shown.sessionId !== session?.id) setShown({ sessionId: session?.id, index: 0 });
  const shownIndex = shown.sessionId === session?.id ? shown.index : 0;
  const showItem = (index: number) => setShown({ sessionId: session?.id, index });

  // The session in focus wants its digest; near the end of what's loaded, older sessions are wanted.
  useEffect(() => {
    if (session) onFocusSession?.(session);
    // Only when the focus moves to another session, not when the callback or the session object changes.
  }, [session?.id]);
  const nearEnd = sessions.length > 0 && current >= sessions.length - 1 - NEAR_END;
  useEffect(() => {
    if (nearEnd) onNearEnd?.();
  }, [nearEnd, sessions.length, onNearEnd]);

  if (!session) return <div className="sd-history sd-history--empty">{loading ? null : empty}</div>;

  return (
    <div className="sd-history">
      <div className="sd-history__wheel">
        <SessionWheel sessions={sessions} index={current} onIndexChange={change} onOpen={(s) => onReopen?.(s)} pictures={pictures} now={now} />
      </div>
      <div className="sd-history__digest">
        <AnimatePresence initial={false}>
          <motion.div
            key={session.id}
            className="sd-history__digest-page"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1, transition: { ...SWAP, delay: 0.1 } }}
            exit={{ opacity: 0, transition: SWAP }}
          >
            {digest ? (
              digest(session)
            ) : (
              <SessionDigest
                session={session}
                digest={digestOf?.(session) ?? NO_DIGEST}
                onRetry={onRetryDigest && (() => onRetryDigest(session))}
                ask={askFor?.(session)}
                {...(pendingFor?.(session) ? { pending: pendingFor(session) } : {})}
                onOpenChat={(chat) => onOpenChat?.(chat, session)}
                onOpenItem={(item) => onOpenItem?.(item, session)}
                onShowItem={(item) => {
                  const i = session.items.findIndex((it) => it.id === item.id);
                  if (i >= 0) showItem(i);
                }}
              />
            )}
          </motion.div>
        </AnimatePresence>
      </div>
      <div className="sd-history__carousel">
        <AnimatePresence initial={false}>
          <motion.div
            key={session.id}
            className="sd-history__carousel-layer"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1, transition: { ...SWAP, delay: 0.1 } }}
            exit={{ opacity: 0, transition: SWAP }}
          >
            <MediaCarousel
              items={session.items}
              label="What you watched"
              resting
              narrow
              index={shownIndex}
              onIndexChange={showItem}
              onOpen={(item) => onOpenItem?.(item, session)}
            />
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}
