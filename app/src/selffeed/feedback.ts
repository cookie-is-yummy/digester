import type { SuggestionFeedbackEvent, SuggestionFeedbackSender } from '../components/selffeed/useSuggestionFeedback';

/*
 * Where ratings of the self-feed's suggestions go, as chat ratings do
 * (chat/transports.ts): posted as JSON to the backend, or to a mock.
 */

/** Posts each rating (a SuggestionFeedbackEvent) as JSON. Any 2xx counts as received. */
export function createHttpSuggestionFeedback({ url, headers }: { url: string; headers?: Record<string, string> }): SuggestionFeedbackSender {
  return async (event) => {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify(event),
    });
    if (!res.ok) throw new Error(`The server answered ${res.status}.`);
  };
}

/** Takes ratings and does nothing with them, after a short pause, as a server would. `onSend` sees each one. */
export function createMockSuggestionFeedback({ delayMs = 250, onSend }: { delayMs?: number; onSend?: (event: SuggestionFeedbackEvent) => void } = {}): SuggestionFeedbackSender {
  return (event) =>
    new Promise((resolve) => {
      console.info('Suggestion feedback (mock):', event);
      onSend?.(event);
      window.setTimeout(resolve, delayMs);
    });
}
