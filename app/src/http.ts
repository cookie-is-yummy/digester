/*
 * What every HTTP store shares about a refusal. The backend refuses in words:
 * a JSON body `{ "error": "<a sentence for the person>" }` with a 4xx or 5xx
 * status (docs/12-app-backend.md › Errors). Those words are what the app
 * shows; a bare status is the fallback for a server that gave none.
 */

/** The server's own words for a refusal, else "The server answered N." Reads the body, so call it once. */
export async function serverReason(res: Response): Promise<string> {
  try {
    const body: unknown = await res.json();
    if (typeof body === 'object' && body !== null && 'error' in body && typeof body.error === 'string' && body.error.trim()) return body.error;
  } catch {
    // No reason given.
  }
  return `The server answered ${res.status}.`;
}

/** An error carrying the server's words and its status (409 and 413 mean different things to a store). */
export class ServerError extends Error {
  readonly status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'ServerError';
    this.status = status;
  }
}

/** Throws a ServerError with the server's words unless the answer is 2xx. */
export async function ensureOk(res: Response): Promise<Response> {
  if (!res.ok) throw new ServerError(await serverReason(res), res.status);
  return res;
}
