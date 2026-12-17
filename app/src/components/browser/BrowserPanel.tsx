import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowUpRightGlyph } from '../chat/glyphs';
import { browsableUrl } from '../chat/embeds';
import { SiteLogo } from '../chat/SiteLogo';
import { shortUrl, siteFor } from '../chat/sites';
import { HintButton } from '../tooltip/HintButton';
import { BackGlyph, CloseTabGlyph, ForwardGlyph, NewTabGlyph, ReloadGlyph } from './glyphs';
import { addressToUrl, type InAppBrowser } from './useInAppBrowser';
import './BrowserPanel.css';

export type BrowserPanelProps = {
  browser: InAppBrowser;
  id?: string;
  /** Shows the tabs (the board's side browser): each keeps its page loaded while another shows. */
  tabbed?: boolean;
  /** What an empty tab says. */
  empty?: string;
};

/** A page dragged out of the browser (its tab, or the site's mark by the address): as a link, which a board takes as media. */
function dragPage(e: React.DragEvent, url: string) {
  e.dataTransfer.effectAllowed = 'copy';
  e.dataTransfer.setData('text/uri-list', url);
  e.dataTransfer.setData('text/plain', url);
}

/**
 * The in-app browser, in the panel at the right of a chat: back, forward and
 * reload, an address you can edit, and the page itself below. Links from the
 * answer open here; "↗" takes the page out to a new tab.
 *
 * Pages load in a frame, so a site that refuses to be framed shows nothing
 * (YouTube and Instagram load as their players, which can be framed). The
 * desktop app can put a real web view in the frame's place.
 */
export function BrowserPanel({ browser, id, tabbed = false, empty = 'Links from the answer open here. You can also type an address above.' }: BrowserPanelProps) {
  const { url, activeTab } = browser;
  const [draft, setDraft] = useState<string | null>(null); // what's typed, while editing
  const [invalid, setInvalid] = useState(false);
  // Tabs whose page is loading.
  const [loading, setLoading] = useState<ReadonlySet<string>>(new Set());
  const inputRef = useRef<HTMLInputElement>(null);
  const shown = tabbed ? browser.tabs : browser.tabs.filter((t) => t.id === activeTab);

  // A tab given a page (or reloaded) is loading until its frame says it's done.
  const loads = useRef(new Map<string, string>());
  useEffect(() => {
    const started: string[] = [];
    for (const t of browser.tabs) {
      const key = `${t.url}:${t.loadKey}`;
      if (t.url && loads.current.get(t.id) !== key) started.push(t.id);
      loads.current.set(t.id, key);
    }
    if (started.length) setLoading((l) => new Set([...l, ...started]));
  }, [browser.tabs]);
  const loaded = (tab: string) =>
    setLoading((l) => {
      const next = new Set(l);
      next.delete(tab);
      return next;
    });

  // A new, empty tab puts the cursor in the address.
  const tabCount = browser.tabs.length;
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (tabbed && !url) inputRef.current?.focus();
  }, [tabbed, tabCount, activeTab, url]);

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
    <section id={id} className="sd-browser" data-tabbed={tabbed || undefined} aria-label="Browser">
      {tabbed && (
        <div className="sd-browser__tabs" role="tablist" aria-label="Tabs">
          {browser.tabs.map((t) => {
            const tabSite = t.url ? siteFor(t.url) : null;
            return (
              <div key={t.id} className="sd-browser__tab" data-active={t.id === activeTab || undefined}>
                <button
                  type="button"
                  role="tab"
                  className="sd-browser__tab-button"
                  aria-selected={t.id === activeTab}
                  draggable={!!t.url}
                  title={t.url ? `${shortUrl(t.url)}\nDrag onto the board to add it` : 'New tab'}
                  onDragStart={(e) => t.url && dragPage(e, t.url)}
                  onClick={() => browser.selectTab(t.id)}
                >
                  {tabSite && (
                    <span className="sd-browser__favicon" aria-hidden="true">
                      <SiteLogo src={tabSite.icon} fallbackSize={12} />
                    </span>
                  )}
                  <span className="sd-browser__tab-name">{tabSite ? tabSite.domain : 'New tab'}</span>
                </button>
                <button type="button" className="sd-browser__tab-close" aria-label="Close tab" title="Close tab" onClick={() => browser.closeTab(t.id)}>
                  <CloseTabGlyph />
                </button>
              </div>
            );
          })}
          <HintButton label="New tab" placement="below" className="sd-browser__button sd-browser__new-tab" onClick={() => browser.newTab()}>
            <NewTabGlyph />
          </HintButton>
        </div>
      )}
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
            <span
              className="sd-browser__favicon"
              aria-hidden="true"
              draggable={tabbed}
              title={tabbed ? 'Drag onto the board to add this page' : undefined}
              onDragStart={(e) => dragPage(e, url)}
            >
              <SiteLogo src={site?.icon ?? ''} fallbackSize={12} />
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
            <ArrowUpRightGlyph size={11.5} />
          </a>
        )}
        <span className="sd-browser__progress" data-loading={loading.has(activeTab) || undefined} aria-hidden="true" />
      </div>

      <div className="sd-browser__page">
        {shown.map(
          (t) =>
            t.url && (
              <iframe
                key={`${t.id}:${t.loadKey}`}
                className="sd-browser__frame"
                hidden={t.id !== activeTab}
                src={browsableUrl(t.url)}
                title={`Page on ${siteFor(t.url)?.domain ?? "the web"}`}
                allow="autoplay; encrypted-media; picture-in-picture; fullscreen; clipboard-write"
                allowFullScreen
                referrerPolicy="strict-origin-when-cross-origin"
                onLoad={() => loaded(t.id)}
              />
            ),
        )}
        {!url && <p className="sd-browser__empty">{empty}</p>}
      </div>
    </section>
  );
}
