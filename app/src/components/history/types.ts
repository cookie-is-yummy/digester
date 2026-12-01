import type { EmbedItem } from '../embed/types';

/**
 * One scroll session, as the session history lists it: when it began and
 * what was watched, in the order it was watched. An app-side draft (like the
 * workspace store's records): more is added as the history page grows (how
 * long it lasted, what the agent took from it, the chats tied to it).
 */
export type ScrollSession = {
  id: string;
  startedAt: Date;
  items: readonly EmbedItem[];
};
