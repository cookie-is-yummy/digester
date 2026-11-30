import { useEffect, useState, type RefObject } from 'react';
import { blueskyPlayer, type EmbedPlayer, type EmbedTarget, type ResizeProtocol } from './platforms';

/*
 * Embeds that size themselves post their height to the page. What they send
 * is third-party data, so it's read for one number only, and only from the
 * card's own frame.
 */

/** The height in a message, or null. */
function heightIn(protocol: ResizeProtocol, data: unknown): number | null {
  let value: unknown;
  if (protocol === 'x') {
    // { "twttr.embed": { method: "twttr.private.resize", params: [{ height }] } }
    const call = (data as Record<string, { method?: string; params?: { height?: unknown }[] }> | null)?.['twttr.embed'];
    if (call?.method === 'twttr.private.resize') value = call.params?.[0]?.height;
  } else if (protocol === 'bluesky') {
    // { id, height }
    value = (data as { height?: unknown } | null)?.height;
  } else {
    // Instagram and Threads: '{"type":"MEASURE","details":{"height":…}}'
    try {
      const parsed = (typeof data === 'string' ? JSON.parse(data) : data) as { type?: string; details?: { height?: unknown } } | null;
      if (parsed?.type === 'MEASURE') value = parsed.details?.height;
    } catch {
      return null;
    }
  }
  return typeof value === 'number' && Number.isFinite(value) && value > 40 ? Math.min(Math.ceil(value), 2400) : null;
}

/** The embed's height: the player's starting height until the embed reports its own. */
export function useEmbedHeight(frame: RefObject<HTMLIFrameElement | null>, player: EmbedPlayer | null): number | undefined {
  const [reported, setReported] = useState<number | null>(null);
  const protocol = player?.resize;

  useEffect(() => {
    setReported(null);
    if (!protocol) return;
    const onMessage = (e: MessageEvent) => {
      if (!frame.current || e.source !== frame.current.contentWindow) return;
      const height = heightIn(protocol, e.data);
      if (height) setReported(height);
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [frame, protocol, player?.src]);

  return reported ?? player?.height;
}

const didCache = new Map<string, Promise<string | null>>();

/** A Bluesky handle's DID, from Bluesky's public API (the site the link points at). */
function resolveHandle(handle: string): Promise<string | null> {
  let pending = didCache.get(handle);
  if (!pending) {
    pending = fetch(`https://public.api.bsky.app/xrpc/com.atproto.identity.resolveHandle?handle=${encodeURIComponent(handle)}`)
      .then((r) => (r.ok ? (r.json() as Promise<{ did?: unknown }>) : null))
      .then((body) => (typeof body?.did === 'string' && body.did.startsWith('did:') ? body.did : null))
      .catch(() => null);
    didCache.set(handle, pending);
  }
  return pending;
}

/**
 * The player for a target. Only a Bluesky post linked by handle needs work:
 * its DID is looked up, and until then (or if that fails) there's no player.
 */
export function useResolvedPlayer(target: EmbedTarget): { player: EmbedPlayer | null; failed: boolean } {
  const lookup = target.bluesky;
  const [found, setFound] = useState<{ key: string; did: string | null } | null>(null);
  const handle = lookup?.handle ?? '';
  const key = lookup ? `${lookup.handle}/${lookup.rkey}` : '';

  // Keyed on the strings, not `lookup`: the target is worked out afresh on
  // every render, so depending on the object would look the handle up (and
  // set state) on every render, without end.
  useEffect(() => {
    if (!handle) return;
    let live = true;
    void resolveHandle(handle).then((did) => {
      if (live) setFound((prev) => (prev?.key === key && prev.did === did ? prev : { key, did }));
    });
    return () => {
      live = false;
    };
  }, [handle, key]);

  if (!lookup) return { player: target.player, failed: false };
  if (found?.key !== key) return { player: null, failed: false };
  return found.did ? { player: blueskyPlayer(`${found.did}/app.bsky.feed.post/${lookup.rkey}`), failed: false } : { player: null, failed: true };
}
