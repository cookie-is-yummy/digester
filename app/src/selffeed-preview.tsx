/*
 * Preview of the self-feed components on their own. For now, the query bar:
 * send a search from the prompt box and it moves to the top, greyed while it
 * searches, then shows the count beside the edit button. Below, each of its
 * states. Searches are a stand-in (src/mock/feedSearch.ts).
 */
import { StrictMode, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/inter';
import './styles/tokens.css';
import './selffeed-preview.css';
import { PromptBox } from './components/ask/PromptBox';
import { FeedQuery } from './components/selffeed/FeedQuery';
import type { FeedSearch } from './components/selffeed/types';
import { useFeedSearch } from './components/selffeed/useFeedSearch';
import { createMockFeedSearch } from './mock/feedSearch';

const QUERY = 'things that might inspire my next project';
const STARTED = Date.now();

const STATES: { note: string; search: FeedSearch }[] = [
  { note: 'searching', search: { query: QUERY, status: { state: 'searching', startedAt: STARTED } } },
  { note: 'done, as in selffeed.svg', search: { query: QUERY, status: { state: 'done', results: 1028, seconds: 3 } } },
  { note: 'one result', search: { query: 'that reel about the cabin in the snow', status: { state: 'done', results: 1, seconds: 2 } } },
  {
    note: 'a long query',
    search: {
      query: 'videos about woodworking, small furniture and joinery that I saved over the summer but never got round to watching',
      status: { state: 'done', results: 86, seconds: 4 },
    },
  },
  { note: 'failed', search: { query: 'cooking videos', status: { state: 'failed', seconds: 6 } } },
];

/** A state's bar, editable on its own: sending an edit "finishes" at once. */
function StateBar({ search }: { search: FeedSearch }) {
  const [shown, setShown] = useState(search);
  return (
    <FeedQuery
      query={shown.query}
      status={shown.status}
      onSubmit={(query) => setShown({ query, status: { state: 'done', results: 212, seconds: 2 } })}
    />
  );
}

function Preview() {
  const run = useMemo(() => createMockFeedSearch(), []);
  const feed = useFeedSearch(run);
  const current = feed.current;

  return (
    <main className="sf">
      <div className="sf__bar">
        <button type="button" className="sf__button" onClick={() => feed.search(current?.query ?? QUERY)}>
          {current ? 'Search again' : 'Search the design’s query'}
        </button>
        {current && (
          <button type="button" className="sf__button" onClick={feed.reset}>
            New search
          </button>
        )}
        <span className="sf__note">Edit the query and press Enter to search again. A query with “fail” in it fails.</span>
      </div>

      <div className="sf__stage">
        {current ? (
          <div className="sf__top" key="top">
            <FeedQuery query={current.query} status={current.status} onSubmit={feed.search} />
          </div>
        ) : (
          <div className="sf__ask" key="ask">
            <PromptBox placeholder="Search what you’ve watched and saved" onSubmit={feed.search} />
          </div>
        )}
      </div>

      <section className="sf__section">
        <h2 className="sf__heading">States</h2>
        <div className="sf__states">
          {STATES.map(({ note, search }) => (
            <div key={note}>
              <p className="sf__label">{note}</p>
              <StateBar search={search} />
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Preview />
  </StrictMode>,
);
