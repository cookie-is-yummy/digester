/*
 * Preview of the self-feed on its own: the screen (start screen, then a
 * search sent from it) in a window-sized frame, and under it each piece in
 * its states: the query bar, the switch, a scroll session card. Searches are
 * a stand-in (src/mock/feedSearch.ts).
 */
import { StrictMode, useCallback, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/inter';
import '@fontsource-variable/figtree';
import './styles/tokens.css';
import './selffeed-preview.css';
import { AskHero } from './components/ask/AskHero';
import { SearchGlyph } from './components/ask/glyphs';
import { PromptBox } from './components/ask/PromptBox';
import { MediaCarousel } from './components/carousel/MediaCarousel';
import { MediaEmbedCard } from './components/embed/MediaEmbedCard';
import type { EmbedItem } from './components/embed/types';
import { HOME_MOVE } from './components/home/HomeScreen';
import { embedTarget, type EmbedShape } from './components/embed/platforms';
import { FeedQuery } from './components/selffeed/FeedQuery';
import { FeedViewer } from './components/selffeed/FeedViewer';
import { useOutsideOffer } from './components/selffeed/useOutsideOffer';
import { useSuggestionFeedback, type SuggestionFeedbackEvent } from './components/selffeed/useSuggestionFeedback';
import { createMockSuggestionFeedback } from './selffeed/feedback';
import { SelfFeedScreen } from './components/selffeed/SelfFeedScreen';
import type { FeedProgressHandle } from './components/selffeed/FeedProgress';
import { useStoredSetting } from './settings/useStoredSetting';
import type { FeedSearch } from './components/selffeed/types';
import { useFeedSearch } from './components/selffeed/useFeedSearch';
import { RecentSessions } from './components/sessions/RecentSessions';
import type { SessionCardData } from './components/sessions/types';
import { Switch } from './components/switch/Switch';
import { FEED_RESULTS } from './mock/feedResults';
import { createMockFeedSearch } from './mock/feedSearch';
import { enrichResults } from './selffeed/enrich';
import { parseFeedResults } from './selffeed/results';

const SHAPES: { shape: EmbedShape; note: string }[] = [
  { shape: 'landscape', note: 'Long video: YouTube, Vimeo' },
  { shape: 'portrait', note: 'Short video: TikTok, YouTube Shorts, Instagram Reels' },
  { shape: 'post', note: 'Posts: X, Bluesky, Threads (they size themselves)' },
  { shape: 'audio', note: 'Audio: Spotify songs and podcasts, Apple Podcasts, SoundCloud' },
  { shape: 'article', note: 'Articles: no player; the picture and opening lines open in the browser' },
];

const QUERY = 'things that might inspire my next project';
const STARTED = Date.now();
const MINE = { includeOutside: false };

const SCROLL_SESSIONS: SessionCardData[] = [
  { id: 'f1', title: 'Blender showreels', updatedAt: new Date(2026, 10, 27), flags: ['scroll'] },
  { id: 'f2', title: 'Late-night design reels', updatedAt: new Date(2026, 10, 25), flags: ['scroll'] },
];

const STATES: { note: string; search: FeedSearch }[] = [
  { note: 'searching', search: { query: QUERY, options: MINE, status: { state: 'searching', startedAt: STARTED } } },
  { note: 'done, as in selffeed.svg', search: { query: QUERY, options: MINE, status: { state: 'done', results: 1028, seconds: 3 } } },
  { note: 'one result', search: { query: 'that reel about the cabin in the snow', options: MINE, status: { state: 'done', results: 1, seconds: 2 } } },
  {
    note: 'a long query',
    search: {
      query: 'videos about woodworking, small furniture and joinery that I saved over the summer but never got round to watching',
      options: MINE,
      status: { state: 'done', results: 86, seconds: 4 },
    },
  },
  { note: 'failed', search: { query: 'cooking videos', options: MINE, status: { state: 'failed', seconds: 6 } } },
];

/** Bare links to start the list demo with: the stand-in results' own links, without their titles or pictures. */
const SAMPLE_LINKS = FEED_RESULTS.slice(0, 7)
  .map((item) => item.url)
  .join('\n');

/**
 * The carousel and viewer from any list of links, as a backend or an agent
 * would send one: links one to a line, or a JSON request. "Show" starts a
 * new list; "Add" puts them at the end of the one shown, which stays on the
 * item in focus.
 */
function LinksDemo() {
  const [source, setSource] = useState(SAMPLE_LINKS);
  const [lookUp, setLookUp] = useState(true);
  const [list, setList] = useState<{ key: number; items: EmbedItem[] }>({ key: 0, items: [] });
  const [note, setNote] = useState('Paste links, one to a line (or a JSON request), and show them.');
  const [busy, setBusy] = useState(false);

  const read = async (add: boolean) => {
    let results = parseFeedResults(source);
    setBusy(true);
    if (lookUp) {
      setNote('Looking up titles and pictures…');
      results = await enrichResults(results);
    }
    setBusy(false);
    const kept = new Set(add ? list.items.map((item) => item.id) : []);
    const fresh = results.items.filter((item) => !kept.has(item.id));
    setList((prev) => (add ? { key: prev.key, items: [...prev.items, ...fresh] } : { key: prev.key + 1, items: results.items }));
    const left = results.skipped + (add ? results.items.length - fresh.length : 0);
    setNote(`${add ? `Added ${fresh.length}` : `Showing ${results.items.length}`}${left ? `; left out ${left} (not a link, or already shown)` : ''}.`);
  };

  return (
    <>
      <textarea className="sf__links" value={source} onChange={(e) => setSource(e.target.value)} rows={6} spellCheck={false} aria-label="Links to show" />
      <div className="sf__bar sf__bar--inline">
        <button type="button" className="sf__button" disabled={busy} onClick={() => void read(false)}>
          Show these
        </button>
        <button type="button" className="sf__button" disabled={busy || list.items.length === 0} onClick={() => void read(true)}>
          Add to the end
        </button>
        <label className="sf__note sf__check">
          <input type="checkbox" checked={lookUp} onChange={(e) => setLookUp(e.target.checked)} />
          Look up missing titles and pictures (oEmbed)
        </label>
        <span className="sf__note">{note}</span>
      </div>
      <div className="sf__window sf__links-window">{list.items.length > 0 && <FeedViewer key={list.key} items={list.items} />}</div>
    </>
  );
}

/** A state's bar, editable on its own: sending an edit "finishes" at once. */
function StateBar({ search }: { search: FeedSearch }) {
  const [shown, setShown] = useState(search);
  return (
    <FeedQuery
      query={shown.query}
      status={shown.status}
      onSubmit={(query) => setShown({ query, options: MINE, status: { state: 'done', results: 212, seconds: 2 } })}
    />
  );
}

function Preview() {
  const run = useMemo(() => createMockFeedSearch(), []);
  const feed = useFeedSearch(run);
  const feedItems = feed.current?.status.state === 'done' ? (feed.current.status.items ?? []) : [];
  const [outside, setOutside] = useState(false);
  const outsideOffer = useOutsideOffer(feed, outside, setOutside);
  const [autoplay, setAutoplay] = useStoredSetting('autoplay');
  // The line over the query bar, filled as the results are scrolled through.
  const feedProgress = useRef<FeedProgressHandle>(null);
  const onFeedProgress = useCallback((fraction: number) => feedProgress.current?.set(fraction), []);
  const [switchOn, setSwitchOn] = useState(true);
  const [lastSent, setLastSent] = useState<SuggestionFeedbackEvent | null>(null);
  const [sender] = useState(() => createMockSuggestionFeedback({ onSend: setLastSent }));
  const { ratings, rate } = useSuggestionFeedback(sender);
  const [carouselShown, setCarouselShown] = useState(true);
  const [carouselIndex, setCarouselIndex] = useState(0);
  const [opened, setOpened] = useState<EmbedItem | null>(null);

  return (
    <main className="sf">
      <div className="sf__bar">
        <button type="button" className="sf__button" onClick={() => feed.search(QUERY, { includeOutside: outside })}>
          Search the design’s query
        </button>
        <button type="button" className="sf__button" onClick={feed.reset} disabled={!feed.current}>
          Back to the start screen
        </button>
        <span className="sf__note">Edit the query in the bar and press Enter to search again. A query with “fail” in it fails.</span>
      </div>

      <div className="sf__window">
        <SelfFeedScreen
          search={feed.current}
          hero={<AskHero heading="Find it in what you've already seen." />}
          composer={
            <PromptBox
              placeholder="Search what you’ve watched and saved"
              submitIcon={<SearchGlyph />}
              submitLabel="Search"
              onSubmit={(text) => feed.search(text, { includeOutside: outside })}
            />
          }
          below={<RecentSessions title="Scroll sessions" sessions={SCROLL_SESSIONS} onViewAll={() => {}} />}
          onSearch={feed.search}
          includeOutside={outside}
          progressRef={feedProgress}
          options={<Switch checked={autoplay} onChange={setAutoplay} label="Autoplay videos and audio" />}
          onIncludeOutsideChange={(value) => {
            setOutside(value);
            if (feed.current) feed.search(feed.current.query, { includeOutside: value });
          }}
          resultsLayout="fill"
          results={feedItems.length > 0 ? <FeedViewer items={feedItems} feedback={ratings} onFeedback={rate} end={outsideOffer.end} autoplay={autoplay} onProgress={onFeedProgress} /> : undefined}
          askComposer={<PromptBox placeholder="Ask a question about what’s going on" onSubmit={() => {}} />}
        />
      </div>

      <section className="sf__section sf__section--wide">
        <h2 className="sf__heading">Media carousel</h2>
        <div className="sf__bar sf__bar--inline">
          <button type="button" className="sf__button" onClick={() => setCarouselShown((shown) => !shown)}>
            {carouselShown ? 'Put the carousel away' : 'Pop the carousel out'}
          </button>
          <button type="button" className="sf__button" onClick={() => setCarouselIndex(0)} disabled={carouselIndex === 0}>
            Back to the first
          </button>
          <span className="sf__note">
            {`${carouselIndex + 1} of ${FEED_RESULTS.length}: ${FEED_RESULTS[carouselIndex].title}.`}
            {opened ? ` Opened: ${opened.title}.` : ' Scroll, drag or use the arrow keys; click another to bring it in, the one in focus to open it.'}
          </span>
        </div>
        <div className="sf__window sf__carousel">
          <AnimatePresence>
            {carouselShown && (
              <motion.div
                key="carousel"
                className="sf__carousel-dock"
                initial={{ x: '100%', opacity: 0 }}
                animate={{ x: 0, opacity: 1 }}
                exit={{ x: '100%', opacity: 0 }}
                transition={HOME_MOVE}
              >
                <MediaCarousel items={FEED_RESULTS} index={carouselIndex} onIndexChange={setCarouselIndex} onOpen={setOpened} />
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </section>

      <section className="sf__section sf__section--wide">
        <h2 className="sf__heading">From a list of links</h2>
        <LinksDemo />
      </section>

      <section className="sf__section">
        <h2 className="sf__heading">Media embed cards</h2>
        <p className="sf__note sf__sent">
          {lastSent ? `Last rating sent: ${JSON.stringify(lastSent)}` : 'Rate a card: the rating shows at once and is sent (here, to a mock that logs it).'}
        </p>
        <div className="sf__states">
          {SHAPES.map(({ shape, note }) => (
            <div key={shape} className="sf__cards">
              <p className="sf__label">{note}</p>
              {FEED_RESULTS.filter((item) => embedTarget(item.url, item.atUri).shape === shape).map((item) => (
                <MediaEmbedCard key={item.id} item={item} feedback={ratings[item.id] ?? null} onFeedback={(value) => rate(item, value)} />
              ))}
            </div>
          ))}
        </div>
      </section>

      <section className="sf__section">
        <h2 className="sf__heading">Query bar</h2>
        <div className="sf__states">
          {STATES.map(({ note, search }) => (
            <div key={note}>
              <p className="sf__label">{note}</p>
              <StateBar search={search} />
            </div>
          ))}
        </div>
      </section>

      <section className="sf__section">
        <h2 className="sf__heading">Switch</h2>
        <div className="sf__states">
          <Switch checked={false} onChange={() => {}} label="off" />
          <Switch checked={switchOn} onChange={setSwitchOn} label="click to flip" />
        </div>
      </section>

      <section className="sf__section">
        <h2 className="sf__heading">Scroll session card</h2>
        <RecentSessions title="Scroll sessions" sessions={SCROLL_SESSIONS} />
      </section>
    </main>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Preview />
  </StrictMode>,
);
