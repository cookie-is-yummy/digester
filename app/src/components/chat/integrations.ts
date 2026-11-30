import gmailIcon from './site-icons/gmail.png';
import googleCalendarIcon from './site-icons/google-calendar.png';
import type { ResponseBlock } from './types';

/** An app the assistant can act in (read mail, change the calendar). */
export type IntegrationInfo = { id: string; name: string; icon: string };

/** Integrations the app knows. A new one is an entry here and its logo in site-icons/. */
export const INTEGRATIONS: Record<string, IntegrationInfo> = {
  gmail: { id: 'gmail', name: 'Gmail', icon: gmailIcon },
  'google-calendar': { id: 'google-calendar', name: 'Google Calendar', icon: googleCalendarIcon },
};

/** An integration by id. One the app doesn't know yet keeps its id as its name, with no logo. */
export function integrationFor(id: string): IntegrationInfo {
  return INTEGRATIONS[id] ?? { id, name: id, icon: '' };
}

/** Every integration an answer used (from its status lines), each once, in order. */
export function collectIntegrations(blocks: readonly ResponseBlock[]): IntegrationInfo[] {
  const ids = new Set<string>();
  for (const block of blocks) if (block.type === 'status' && block.integration) ids.add(block.integration);
  return [...ids].map(integrationFor);
}
