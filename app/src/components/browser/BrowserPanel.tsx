import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowUpRightGlyph } from '../chat/glyphs';
import { browsableUrl } from '../chat/embeds';
import { SiteLogo } from '../chat/SiteLogo';
import { shortUrl, siteFor } from '../chat/sites';
import { HintButton } from '../tooltip/HintButton';
import { BackGlyph, ForwardGlyph, ReloadGlyph } from './glyphs';
import { addressToUrl, type InAppBrowser } from './useInAppBrowser';
import './BrowserPanel.css';

export type BrowserPanelProps = {
  browser: InAppBrowser;
  id?: string;
};

/**
 * The in-app browser, in the panel at the right of a chat: back, forward and
 * reload, an address you can edit, and the page itself below. Links from the
 * answer open here; "↗" takes the page out to a new tab.
 *
 * Pages load in a frame, so a site that refuses to be framed shows nothing
 * (YouTube and Instagram load as their players, which can be framed). The
 * desktop app can put a real web view in the frame's place.
 */
export function BrowserPanel({ browser, id }: BrowserPanelProps) {
  const { url, loadKey } = browser;
  const [draft, setDraft] = useState<string | null>(null); // what's typed, while editing
  const [invalid, setInvalid] = useState(false);
  const [loading, setLoading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (url) setLoading(true);
  }, [url, loadKey]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const next = addressToUrl(draft ?? '');
    if (!next) {
      setInvalid(true);
      return;
    }
    setDraft(null);
    inputRef.current?.blur();
    browser.navigate(next);
  };

  const site = url ? siteFor(url) : null;
  const editing = draft !== null;

  // Focusing the address shows the whole URL, selected, before anything can be typed.
  useLayoutEffect(() => {
    if (editing) inputRef.current?.select();
  }, [editing]);

  return (
    <section id={id} className="sd-browser" aria-label="Browser">
      <div className="sd-browser__bar">
        <div className="sd-browser__nav">
          <HintButton label="Back" placement="below" className="sd-browser__button" disabled={!browser.canGoBack} onClick={browser.back}>
            <BackGlyph />
          </HintButton>
          <HintButton label="Forward" placement="below" className="sd-browser__button" disabled={!browser.canGoForward} onClick={browser.forward}>
            <ForwardGlyph />
          </HintButton>
          <HintButton label="Reload" placement="below" className="sd-browser__button" disabled={!url} onClick={browser.reload}>
            <ReloadGlyph />
          </HintButton>
        </div>

        <form className="sd-browser__address" data-invalid={invalid || undefined} onSubmit={submit}>
          {url && !editing && (
            <span className="sd-browser__favicon" aria-hidden="true">
              <SiteLogo src={site?.icon ?? ''} fallbackSize={10.69} />
            </span>
          )}
          <input
            ref={inputRef}
            className="sd-browser__input"
            aria-label="Address"
            placeholder="Type a URL"
            spellCheck={false}
            autoCapitalize="off"
            autoComplete="off"
            value={editing ? draft : url ? shortUrl(url) : ''}
            onFocus={() => {
              setDraft(url ?? '');
            }}
            onChange={(e) => {
              setDraft(e.target.value);
              setInvalid(false);
            }}
            onBlur={() => {
              setDraft(null);
              setInvalid(false);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') e.currentTarget.blur();
            }}
          />
        </form>

        {url && (
          <a className="sd-browser__button sd-browser__out" href={url} target="_blank" rel="noopener noreferrer" aria-label="Open in a new tab" title="Open in a new tab">
            <ArrowUpRightGlyph size={10} />
          </a>
        )}
        <span className="sd-browser__progress" data-loading={loading || undefined} aria-hidden="true" />
      </div>

      <div className="sd-browser__page">
        {url ? (
          <iframe
            key={loadKey}
            className="sd-browser__frame"
            src={browsableUrl(url)}
            title={site ? `Page on ${site.domain}` : 'Page'}
            allow="autoplay; encrypted-media; picture-in-picture; fullscreen; clipboard-write"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
            onLoad={() => setLoading(false)}
          />
        ) : (
          <p className="sd-browser__empty">Links from the answer open here. You can also type an address above.</p>
        )}
      </div>
    </section>
  );
}
