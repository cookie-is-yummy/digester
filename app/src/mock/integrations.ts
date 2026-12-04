import type { IntegrationInfo } from '../rules/types';

/*
 * What rules can act through, as the rule page names it, until the Plugins
 * page lists the real connections. The actions are the registry's
 * (docs/06-rules-and-actions.md), plus board.add and context.add, which
 * A-004's agent tasks use.
 */
export const INTEGRATIONS: IntegrationInfo[] = [
  {
    id: 'email',
    name: 'Email',
    description: 'Sends you an email. Never to anyone else.',
    actions: [{ id: 'email.send', label: 'Send me an email' }],
  },
  {
    id: 'google_calendar',
    name: 'Google Calendar',
    description: 'Reads your events and adds new ones.',
    actions: [
      { id: 'calendar.read_events', label: 'Read events' },
      { id: 'calendar.create_event', label: 'Create an event' },
    ],
  },
  {
    id: 'boards',
    name: 'Boards',
    description: 'Adds saved items to your boards.',
    actions: [{ id: 'board.add', label: 'Add to a board' }],
  },
  {
    id: 'context',
    name: 'Personal context',
    description: 'Adds what it finds to the context your chats use.',
    actions: [{ id: 'context.add', label: 'Add to your context' }],
  },
  {
    id: 'documents',
    name: 'Documents',
    description: 'Writes its results into a document.',
    actions: [{ id: 'document.append', label: 'Add to a document' }],
  },
];
