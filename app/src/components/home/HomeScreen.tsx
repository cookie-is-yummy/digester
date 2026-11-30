import type { ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import './HomeScreen.css';

export type HomeScreenMode = 'ask' | 'chat';

export type HomeScreenProps = {
  /** ask: the empty home screen. chat: a conversation, prompt box at the bottom. */
  mode: HomeScreenMode;
  /** Logo and heading above the prompt box (ask). */
  hero: ReactNode;
  /** The prompt box and the options under it. Stays mounted, so its text and focus survive the move. */
  composer: ReactNode;
  /** Under the prompt box on the ask screen (recent sessions). */
  below?: ReactNode;
  /** The conversation (chat). */
  thread?: ReactNode;
};

/** The prompt box's glide from the middle of the screen to the bottom. */
export const HOME_MOVE = { duration: 0.55, ease: [0.32, 0.72, 0, 1] as const };

/**
 * The home screen and the chat it turns into. Sending the first prompt fades
 * the heading and recent sessions away while the prompt box glides down to
 * the bottom, and the conversation opens above it. Going back reverses it.
 */
export function HomeScreen({ mode, hero, composer, below, thread }: HomeScreenProps) {
  return (
    <div className={`sd-home sd-home--${mode}`}>
      <AnimatePresence mode="popLayout" initial={false}>
        {mode === 'ask' && (
          <motion.div
            key="hero"
            className="sd-home__hero"
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0, transition: { ...HOME_MOVE, delay: 0.12 } }}
            exit={{ opacity: 0, y: -10, transition: { duration: 0.22, ease: 'easeOut' } }}
          >
            {hero}
          </motion.div>
        )}
      </AnimatePresence>

      {mode === 'chat' && thread}

      <motion.div layout="position" transition={HOME_MOVE} className="sd-home__composer">
        {composer}
      </motion.div>

      <AnimatePresence mode="popLayout" initial={false}>
        {mode === 'ask' && below && (
          <motion.div
            key="below"
            className="sd-home__below"
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0, transition: { ...HOME_MOVE, delay: 0.12 } }}
            exit={{ opacity: 0, y: 14, transition: { duration: 0.22, ease: 'easeOut' } }}
          >
            {below}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
