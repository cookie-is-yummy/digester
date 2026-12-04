/**
 * What kind of session a card shows, which picks its illustration:
 * 'board' for a vision board, 'calendar' for a calendar, 'scroll' for a
 * scroll session (a self-feed search and what it turned up).
 */
export type SessionFlag = 'board' | 'calendar' | 'scroll';

/** One recent session, as the ask screen lists it. */
export type SessionCardData = {
  id: string;
  title: string;
  updatedAt: Date;
  flags?: SessionFlag[];
};
