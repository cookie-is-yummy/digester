/*
 * Preview of the self-feed on its own: the screen (start screen, then a
 * search sent from it) in a window-sized frame, and under it each piece in
 * its states: the query bar, the switch, a scroll session card. Searches are
 * a stand-in (src/mock/feedSearch.ts).
 */
import { StrictMode, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/inter';
import '@fontsource-variable/figtree';
import './styles/tokens.css';
import './selffeed-preview.css';
import { AskHero } from './components/ask/AskHero';
import { SearchGlyph } from './components/ask/glyphs';
import { PromptBox } from './components/ask/PromptBox';
import { FeedQuery } from './components/selffeed/FeedQuery';
import { SelfFeedScreen } from './components/selffeed/SelfFeedScreen';
import type { FeedSearch } from './components/selffeed/types';
import { useFeedSearch } from './components/selffeed/useFeedSearch';
import { RecentSessions } from './components/sessions/RecentSessions';
import type { SessionCardData } from './components/sessions/types';
import { Switch } from './components/switch/Switch';
import { createMockFeedSearch } from './mock/feedSearch';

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
  const [outside, setOutside] = useState(false);
  const [switchOn, setSwitchOn] = useState(true);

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
          onIncludeOutsideChange={(value) => {
            setOutside(value);
            if (feed.current) feed.search(feed.current.query, { includeOutside: value });
          }}
          askComposer={<PromptBox placeholder="Ask a question about what’s going on" onSubmit={() => {}} />}
        />
      </div>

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
