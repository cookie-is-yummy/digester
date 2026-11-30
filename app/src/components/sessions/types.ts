/**
 * What kind of session a card shows, which picks its illustration:
 * 'board' for a vision board, 'calendar' for a calendar.
 */
export type SessionFlag = 'board' | 'calendar';

/** One recent session, as the ask screen lists it. */
export type SessionCardData = {
  id: string;
  title: string;
  updatedAt: Date;
  flags?: SessionFlag[];
};
