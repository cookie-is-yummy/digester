import { Fragment, type ReactNode } from 'react';
import { siteFor } from '../chat/sites';
import type { EmbedItem } from '../embed/types';
import { PlatformMark } from '../embed/platformMarks';
import { embedTarget, PLATFORM_NAMES, type PlatformId } from '../embed/platforms';
import { sessionDateTime, sessionDuration } from './sessionDates';
import type { DigestAsk, DigestInline, DigestRef, DigestView, LinkedChat, ScrollSession } from './types';
import '../rules/buttons.css';
import './SessionDigest.css';

/** Sites shown by their mark on the media chip; any more are counted ("+1"). */
const MEDIA_MARKS = 2;

/*
 * The chip icons, from session.svg and chatchip.svg (Font Awesome Free 7,
 * CC BY 4.0), each cropped to its own box.
 */
function CalendarGlyph() {
  return (
    <svg className="sd-digest__glyph sd-digest__glyph--calendar" viewBox="96 64 448 480" aria-hidden="true">
      <path d="M216,64C229.3,64 240,74.7 240,88L240,128L400,128L400,88C400,74.7 410.7,64 424,64C437.3,64 448,74.7 448,88L448,128L480,128C515.3,128 544,156.7 544,192L544,480C544,515.3 515.3,544 480,544L160,544C124.7,544 96,515.3 96,480L96,192C96,156.7 124.7,128 160,128L192,128L192,88C192,74.7 202.7,64 216,64ZM480,176L160,176C151.2,176 144,183.2 144,192L144,240L496,240L496,192C496,183.2 488.8,176 480,176ZM144,288L144,480C144,488.8 151.2,496 160,496L480,496C488.8,496 496,488.8 496,480L496,288L144,288Z" />
    </svg>
  );
}

function ClockGlyph() {
  return (
    <svg className="sd-digest__glyph sd-digest__glyph--clock" viewBox="64 64 512 512" aria-hidden="true">
      <path d="M528,320C528,434.9 434.9,528 320,528C205.1,528 112,434.9 112,320C112,205.1 205.1,112 320,112C434.9,112 528,205.1 528,320ZM64,320C64,461.4 178.6,576 320,576C461.4,576 576,461.4 576,320C576,178.6 461.4,64 320,64C178.6,64 64,178.6 64,320ZM296,184L296,320C296,328 300,335.5 306.7,340L402.7,404C413.7,411.4 428.6,408.4 436,397.3C443.4,386.2 440.4,371.4 429.3,364L344,307.2L344,184C344,170.7 333.3,160 320,160C306.7,160 296,170.7 296,184Z" />
    </svg>
  );
}

function MediaGlyph() {
  return (
    <svg className="sd-digest__glyph sd-digest__glyph--media" viewBox="0 64 640 480" aria-hidden="true">
      <path d="M192,128C192,92.7 220.7,64 256,64L576,64C611.3,64 640,92.7 640,128L640,352C640,387.3 611.3,416 576,416L256,416C220.7,416 192,387.3 192,352L192,128ZM320,160C320,142.3 305.7,128 288,128C270.3,128 256,142.3 256,160C256,177.7 270.3,192 288,192C305.7,192 320,177.7 320,160ZM476.5,171.5C472.1,164.4 464.4,160 456,160C447.6,160 439.9,164.4 435.5,171.5L381.5,259.8L363.6,234.2C359.1,227.8 351.8,224 343.9,224C336,224 328.7,227.8 324.2,234.2L268.2,314.2C263.1,321.5 262.4,331.1 266.6,339C270.8,346.9 279.1,352 288,352L544,352C552.7,352 560.7,347.3 564.9,339.7C569.1,332.1 569,322.9 564.4,315.4L476.4,171.4L476.5,171.5ZM144,192L144,352C144,413.9 194.1,464 256,464L448,464L448,480C448,515.3 419.3,544 384,544L64,544C28.7,544 0,515.3 0,480L0,256C0,220.7 28.7,192 64,192L144,192ZM52,260L52,284C52,292.8 59.2,300 68,300L92,300C100.8,300 108,292.8 108,284L108,260C108,251.2 100.8,244 92,244L68,244C59.2,244 52,251.2 52,260ZM68,340C59.2,340 52,347.2 52,356L52,380C52,388.8 59.2,396 68,396L92,396C100.8,396 108,388.8 108,380L108,356C108,347.2 100.8,340 92,340L68,340ZM68,436C59.2,436 52,443.2 52,452L52,476C52,484.8 59.2,492 68,492L92,492C100.8,492 108,484.8 108,476L108,452C108,443.2 100.8,436 92,436L68,436Z" />
    </svg>
  );
}

function ExternalLinkGlyph() {
  return (
    <svg className="sd-digest__glyph sd-digest__glyph--open" viewBox="64 64 512 512" aria-hidden="true">
      <path d="M384,64C366.3,64 352,78.3 352,96C352,113.7 366.3,128 384,128L466.7,128L265.3,329.4C252.8,341.9 252.8,362.2 265.3,374.7C277.8,387.2 298.1,387.2 310.6,374.7L512,173.3L512,256C512,273.7 526.3,288 544,288C561.7,288 576,273.7 576,256L576,96C576,78.3 561.7,64 544,64L384,64ZM144,160C99.8,160 64,195.8 64,240L64,496C64,540.2 99.8,576 144,576L400,576C444.2,576 480,540.2 480,496L480,416C480,398.3 465.7,384 448,384C430.3,384 416,398.3 416,416L416,496C416,504.8 408.8,512 400,512L144,512C135.2,512 128,504.8 128,496L128,240C128,231.2 135.2,224 144,224L224,224C241.7,224 256,209.7 256,192C256,174.3 241.7,160 224,160L144,160Z" />
    </svg>
  );
}

/** A speech bubble, for a chip that points to a chat. */
function ChatGlyph() {
  return (
    <svg className="sd-digest__glyph sd-digest__glyph--chat" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={1.6} aria-hidden="true">
      <path d="M2.5 3.5h11v7.2H7.2L4.3 13v-2.3H2.5z" strokeLinejoin="round" />
    </svg>
  );
}

/** The sites watched in a session, most watched first, each once. */
function sitesOf(items: readonly EmbedItem[]): { platform: PlatformId; favicon?: string; key: string }[] {
  const counts = new Map<string, { platform: PlatformId; favicon?: string; key: string; n: number; first: number }>();
  items.forEach((item, i) => {
    const platform = embedTarget(item.url, item.atUri).platform;
    const site = siteFor(item.url);
    const key = platform === 'web' ? site?.domain ?? item.url : platform;
    const seen = counts.get(key);
    if (seen) seen.n += 1;
    else counts.set(key, { platform, favicon: site?.icon, key, n: 1, first: i });
  });
  return [...counts.values()].sort((a, b) => b.n - a.n || a.first - b.first);
}

export type SessionDigestProps = {
  session: ScrollSession;
  /** A linked chat, or words citing one, was clicked: open that chat. */
  onOpenChat?: (chat: LinkedChat) => void;
  /** Words or a chip citing something watched in the session were clicked: open it. */
  onOpenItem?: (item: EmbedItem) => void;
  /** Words or a chip citing something watched were pointed at or focused: show it (the History page moves its carousel there). */
  onShowItem?: (item: EmbedItem) => void;
  /** The session's digest, or where it is (src/history/useScrollHistory.ts fetches it). */
  digest: DigestView;
  /** Fetching the digest failed and the person asked to try again. */
  onRetry?: () => void;
  /** Shown in place of the sections while the digest isn't written yet. */
  pending?: ReactNode;
  /** Digests written on request: "Write a digest", and how many are left today. Without it, `pending` is shown. */
  ask?: DigestAsk;
};

/** "2 private items and 3 friends’ posts aren’t listed." Counts only (rule 8). */
function notListedLine({ private: hidden, friends }: { private: number; friends: number }): string {
  const parts = [
    ...(hidden ? [`${hidden} private ${hidden === 1 ? 'item' : 'items'}`] : []),
    ...(friends ? [`${friends} ${friends === 1 ? 'friend’s post' : 'friends’ posts'}`] : []),
  ];
  return `${parts.join(' and ')} ${hidden + friends === 1 ? 'isn’t' : 'aren’t'} listed.`;
}

/**
 * What the agent took from a scroll session, as in session.svg: a heading
 * saying what it was about (FS Brabo; Petrona stands in), chips for when it
 * was, how long it lasted ("~" when that's an estimate, and on hover what
 * it's worked out from) and what was watched (how many, and on which sites),
 * then its sections ("Summary", "Deep Dive"), set like an answer, whose words
 * can cite the session's chats and what was watched, and last the chats
 * linked to the session, each a chip that opens it. The session's own facts
 * and chats show at once; the digest's heading and sections when it comes.
 */
export function SessionDigest({
  session,
  digest: view,
  onOpenChat,
  onOpenItem,
  onShowItem,
  onRetry,
  pending = 'The digest of this session isn’t written yet. It comes shortly after a session ends.',
  ask,
}: SessionDigestProps) {
  const digest = view.status === 'ready' ? view.digest : null;
  const sites = sitesOf(session.items);
  const shownSites = sites.slice(0, MEDIA_MARKS);
  const moreSites = sites.length - shownSites.length;
  const count = session.items.length;
  const chats = session.chats ?? [];
  const chatById = new Map(chats.map((c) => [c.id, c]));
  const itemById = new Map(session.items.map((item) => [item.id, item]));

  /** What clicking a reference does, and its accessible name; null if it goes nowhere. */
  const target = (ref: DigestRef): { open: () => void; name: string } | null => {
    if (ref.kind === 'chat') {
      const chat = chatById.get(ref.chatId);
      return chat && onOpenChat ? { open: () => onOpenChat(chat), name: `Open the chat “${chat.title}”` } : null;
    }
    if (ref.kind === 'item') {
      const item = itemById.get(ref.itemId);
      return item && onOpenItem ? { open: () => onOpenItem(item), name: `Open “${item.title}”` } : null;
    }
    return null;
  };

  /** Pointing at or focusing a citation of something watched shows it. */
  const showing = (ref: DigestRef) => {
    const item = ref.kind === 'item' && onShowItem ? itemById.get(ref.itemId) : undefined;
    return item ? { onMouseEnter: () => onShowItem?.(item), onFocus: () => onShowItem?.(item) } : {};
  };

  const inline = (part: DigestInline, k: number): ReactNode => {
    if (part.type === 'text') return <Fragment key={k}>{part.text}</Fragment>;
    const to = target(part.ref);
    const show = showing(part.ref);
    if (part.type === 'cite') {
      // Not a <button>: a button can't break across lines, and cited words run on like the rest.
      return to ? (
        <span
          key={k}
          role="button"
          tabIndex={0}
          className="sd-digest__cite sd-digest__cite--link"
          title={to.name}
          onClick={to.open}
          {...show}
          onKeyDown={(e) => {
            if (e.key !== 'Enter' && e.key !== ' ') return;
            e.preventDefault();
            to.open();
          }}
        >
          {part.text}
        </span>
      ) : (
        <span key={k} className="sd-digest__cite" {...show}>
          {part.text}
        </span>
      );
    }
    const item = part.ref.kind === 'item' ? itemById.get(part.ref.itemId) : undefined;
    const mark =
      part.ref.kind === 'chat' ? (
        <ChatGlyph />
      ) : item ? (
        <PlatformMark platform={embedTarget(item.url, item.atUri).platform} favicon={siteFor(item.url)?.icon} size={8.2} />
      ) : null;
    const body = (
      <>
        {mark && (
          <span className="sd-digest__chip-mark" aria-hidden="true">
            {mark}
          </span>
        )}
        <span className="sd-digest__chip-label">{part.label}</span>
      </>
    );
    // A space first, so the line can break before the chip.
    return (
      <Fragment key={k}>
        {' '}
        {to ? (
          <button type="button" className="sd-digest__chip" aria-label={to.name} onClick={to.open} {...show}>
            {body}
          </button>
        ) : (
          <span className="sd-digest__chip" {...show}>
            {body}
          </span>
        )}
      </Fragment>
    );
  };

  return (
    <article className="sd-digest" aria-label="Session digest" aria-busy={view.status === 'loading' || undefined}>
      <header className="sd-digest__head">
        <h2 className="sd-digest__title" data-placeholder={digest ? undefined : ''}>
          {digest?.title ?? 'Session digest'}
        </h2>
        <ul className="sd-digest__facts">
          {session.running && (
            <li className="sd-digest__fact sd-digest__fact--live">
              <span className="sd-digest__live" aria-hidden="true" />
              Still going
            </li>
          )}
          <li className="sd-digest__fact">
            <CalendarGlyph />
            <time dateTime={session.startedAt.toISOString()}>{sessionDateTime(session.startedAt)}</time>
          </li>
          {session.duration && (
            <li className="sd-digest__fact" title={session.duration.estimated ? session.duration.basis ?? 'An estimate' : undefined}>
              <ClockGlyph />
              <span>
                {sessionDuration(session.duration)}
                {session.duration.estimated && <span className="sd-digest__hidden"> (estimated)</span>}
              </span>
            </li>
          )}
          <li className="sd-digest__fact">
            <MediaGlyph />
            <span className="sd-digest__hidden">
              {count} {count === 1 ? 'item' : 'items'}
              {sites.length > 0 && `, from ${sites.map((s) => (s.platform === 'web' ? s.key : PLATFORM_NAMES[s.platform])).join(', ')}`}
            </span>
            <span aria-hidden="true">{count}</span>
            {shownSites.length > 0 && (
              <>
                <span className="sd-digest__dot" aria-hidden="true">
                  ·
                </span>
                <span className="sd-digest__marks" aria-hidden="true">
                  {shownSites.map((s) => (
                    <span key={s.key} className="sd-digest__mark">
                      <PlatformMark platform={s.platform} favicon={s.favicon} size={10.6} />
                    </span>
                  ))}
                </span>
              </>
            )}
            {moreSites > 0 && (
              <span className="sd-digest__more" aria-hidden="true">
                +{moreSites}
              </span>
            )}
          </li>
          {session.source === 'imported' && (
            <li className="sd-digest__fact sd-digest__fact--plain" title="Worked out from an export you sent">
              Imported
            </li>
          )}
        </ul>
        {session.notListed && <p className="sd-digest__unlisted">{notListedLine(session.notListed)}</p>}
      </header>

      {digest ? (
        digest.sections.map((section) => (
          <section key={section.id} className="sd-digest__section">
            <h3 className="sd-digest__heading">{section.heading}</h3>
            {section.paragraphs.map((p, i) => (
              <p key={i} className="sd-digest__paragraph">
                {p.inlines.map(inline)}
              </p>
            ))}
          </section>
        ))
      ) : view.status === 'writing' ? (
        <p className="sd-digest__note sd-digest__note--writing" role="status">
          Writing the digest of this session…
        </p>
      ) : view.status === 'pending' && ask?.onWrite ? (
        <div className="sd-digest__ask">
          <p className="sd-digest__note" role={view.error ? 'alert' : undefined}>
            {view.error ?? 'There’s no digest of this session yet. Ask for one, and it’s written from what you watched in it.'}
          </p>
          <span className="sd-digest__ask-row">
            <button type="button" className="sd-rule-btn" onClick={ask.onWrite} disabled={ask.left === 0}>
              {view.error ? 'Try again' : 'Write a digest'}
            </button>
            {ask.left !== undefined && (
              <span className="sd-digest__quota">{ask.left === 0 ? 'None left today' : `${ask.left}${ask.limit ? ` of ${ask.limit}` : ''} left today`}</span>
            )}
          </span>
        </div>
      ) : view.status === 'pending' ? (
        <p className="sd-digest__note">{view.error ?? pending}</p>
      ) : view.status === 'failed' ? (
        <p className="sd-digest__note" role="alert">
          The digest couldn’t be loaded: {view.error}
          {onRetry && (
            <>
              {' '}
              <button type="button" className="sd-digest__retry" onClick={onRetry}>
                Try again
              </button>
            </>
          )}
        </p>
      ) : null}

      {chats.length > 0 && (
        <section className="sd-digest__section sd-digest__chats">
          <h3 className="sd-digest__heading">Linked chats</h3>
          <ul className="sd-digest__chat-list">
            {chats.map((chat) => (
              <li key={chat.id}>
                <button type="button" className="sd-digest__chat" onClick={() => onOpenChat?.(chat)} aria-label={`Open the chat “${chat.title}”`}>
                  <span className="sd-digest__chat-title">{chat.title}</span>
                  <ExternalLinkGlyph />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </article>
  );
}
