import { AnimatePresence, motion } from 'motion/react';
import { useState, type ReactNode } from 'react';
import { MediaCarousel } from '../carousel/MediaCarousel';
import type { EmbedItem } from '../embed/types';
import { SessionDigest } from './SessionDigest';
import { SessionWheel, type WheelPictures } from './SessionWheel';
import type { LinkedChat, ScrollSession } from './types';
import './SessionHistoryScreen.css';

/** Changing session: the old carousel fades out as the new one fades in. */
const SWAP = { duration: 0.35, ease: [0.32, 0.72, 0, 1] as const };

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
  /** What's shown between the wheel and the carousel for the session in focus; by default its digest (SessionDigest). */
  digest?: (session: ScrollSession) => ReactNode;
  /** As SessionWheel's: when the wheel shows thumbnails instead of plain cards. */
  pictures?: WheelPictures;
  /** "Today" and "Yesterday" are worked out from this; by default, now. */
  now?: Date;
  /** Shown when there are no sessions yet. */
  empty?: ReactNode;
};

/**
 * The session history, as in session.svg: the past scroll sessions on a
 * wheel at the left (SessionWheel), what the agent took from the one in
 * focus in the middle (SessionDigest, each session's scrolling on its own
 * and cross-fading as the wheel turns), and what was watched in it on the media carousel at the
 * right edge, where the self-feed has it. The carousel is on its own here,
 * with no player beside it, so it scrolls only under the pointer, and it
 * rests out of focus until the pointer (or the keyboard) is on it; clicking
 * the item in focus opens its link. Turning the wheel to another session
 * swaps the carousel for that session's, starting at its first item.
 */
export function SessionHistoryScreen({
  sessions,
  index,
  onIndexChange,
  onReopen,
  onOpenItem,
  onOpenChat,
  digest,
  pictures,
  now,
  empty = 'No scroll sessions yet.',
}: SessionHistoryScreenProps) {
  const [own, setOwn] = useState(0);
  const current = Math.min(index ?? own, Math.max(0, sessions.length - 1));
  const session = sessions[current] as ScrollSession | undefined;
  const change = (i: number) => {
    setOwn(i);
    onIndexChange?.(i);
  };

  if (!session) return <div className="sd-history sd-history--empty">{empty}</div>;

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
              <SessionDigest session={session} onOpenChat={(chat) => onOpenChat?.(chat, session)} onOpenItem={(item) => onOpenItem?.(item, session)} />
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
            <MediaCarousel items={session.items} label="What you watched" resting onOpen={(item) => onOpenItem?.(item, session)} />
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}
