/**
 * Whether the person allowed web search, and the press that allows it
 * (search-loop A-062, Proposed): the backend's `GET` and `PATCH /app/settings`.
 * Only the "Allow web search" card under an answer uses it; the rest of
 * Settings is still kept on this device.
 */
export type WebConsent = {
  /** Whether web search is allowed now (their yes names the open web). */
  allowed: () => Promise<boolean>;
  /** Their yes. Rejects, with the backend's own words where it gave some, if it didn't go through. */
  allow: () => Promise<void>;
};

type Settings = { web?: { open?: unknown } };

export function createHttpWebConsent({ url }: { url: string }): WebConsent {
  const open = async (res: Response) => {
    if (!res.ok) {
      const said = (await res.json().catch(() => null)) as { error?: string } | null;
      throw new Error(said?.error ?? `The server said ${res.status}.`);
    }
    return ((await res.json()) as Settings).web?.open === true;
  };
  return {
    allowed: async () => open(await fetch(url)),
    allow: async () => {
      const on = await open(
        await fetch(url, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ web: { consent: true } }) }),
      );
      if (!on) throw new Error('Web search is not available on this server.');
    },
  };
}
