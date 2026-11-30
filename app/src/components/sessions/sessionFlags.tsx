import type { ComponentType } from 'react';
import { CalendarIllustration } from './illustrations/CalendarIllustration';
import { ScrollSessionIllustration } from './illustrations/ScrollSessionIllustration';
import { VisionBoardIllustration } from './illustrations/VisionBoardIllustration';
import type { SessionFlag } from './types';

/**
 * Each session flag's illustration and the words a screen reader hears.
 * A session with several flags shows the first one listed here.
 */
export const SESSION_FLAGS: Record<SessionFlag, { illustration: ComponentType; label: string }> = {
  board: { illustration: VisionBoardIllustration, label: 'Vision board' },
  calendar: { illustration: CalendarIllustration, label: 'Calendar' },
  scroll: { illustration: ScrollSessionIllustration, label: 'Scroll session' },
};

/** The flag whose illustration a session shows, if any. */
export function primaryFlag(flags: readonly SessionFlag[] = []): SessionFlag | undefined {
  return (Object.keys(SESSION_FLAGS) as SessionFlag[]).find((flag) => flags.includes(flag));
}
