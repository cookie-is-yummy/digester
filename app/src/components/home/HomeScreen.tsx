import type { CSSProperties, ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { panelWidthCss } from '../resize/usePanelWidth';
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
  /** The bar across the top of a chat (its tabs). */
  top?: ReactNode;
  /** The conversation (chat). */
  thread?: ReactNode;
  /** The panel at the right of a chat (the in-app browser), under the top bar. */
  aside?: ReactNode;
  /** Whether that panel is out. It slides in and the conversation makes room. */
  asideOpen?: boolean;
  /** Its width in design px, as dragged (resize/usePanelWidth.ts). Default: 334.4px, as drawn. */
  asideWidth?: number;
  /** While its edge is dragged: it and the conversation follow the pointer, without easing. */
  asideResizing?: boolean;
  /** At its left edge while it's out: a ResizeHandle. */
  asideHandle?: ReactNode;
};

/** The prompt box's glide from the middle of the screen to the bottom. */
export const HOME_MOVE = { duration: 0.55, ease: [0.32, 0.72, 0, 1] as const };

/**
 * The home screen and the chat it turns into. Sending the first prompt fades
 * the heading and recent sessions away while the prompt box glides down to
 * the bottom, and the conversation opens above it under the chat's top bar.
 * Going back reverses it. In a chat, a panel can slide out at the right,
 * under the top bar; the conversation and prompt box move over to make room.
 */
export function HomeScreen({
  mode, hero, composer, below, top, thread, aside, asideOpen = false, asideWidth, asideResizing = false, asideHandle,
}: HomeScreenProps) {
  const out = mode === 'chat' && aside && asideOpen;
  return (
    <div
      className="sd-home-frame"
      data-resizing={asideResizing || undefined}
      style={
        {
          '--sd-aside-inset': out ? 'var(--sd-aside-width)' : '0px',
          ...(asideWidth !== undefined && { '--sd-aside-width': panelWidthCss(asideWidth) }),
        } as CSSProperties
      }
    >
      <AnimatePresence mode="popLayout" initial={false}>
        {mode === 'chat' && top && (
          <motion.div
            key="top"
            className="sd-home__top"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1, transition: { duration: 0.3, ease: 'easeOut', delay: HOME_MOVE.duration * 0.45 } }}
            exit={{ opacity: 0, transition: { duration: 0.18, ease: 'easeOut' } }}
          >
            {top}
          </motion.div>
        )}
      </AnimatePresence>

      <div className="sd-home-frame__body">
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

          {mode === 'chat' && <div className="sd-home__thread">{thread}</div>}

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
        {mode === 'chat' && aside && (
          <div className="sd-home__aside" inert={!asideOpen}>
            <div className="sd-home__aside-inner">{aside}</div>
          </div>
        )}
        {out && asideHandle && <div className="sd-home__aside-edge">{asideHandle}</div>}
      </div>
    </div>
  );
}
