/*
 * Preview of the chat components on their own: a sent prompt, a response
 * that streams in (with status lines), citation chips, and the top bar with
 * the Sources list. Content is the design's (chat1.svg,
 * chat2.svg); links are placeholders.
 */
import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/inter';
import '@fontsource-variable/petrona';
import '@fontsource/pt-mono';
import './styles/tokens.css';
import './chat-preview.css';
import { ChatPanels } from './components/chat/ChatPanels';
import { ChatTopBar, type ChatTabData } from './components/chat/ChatTopBar';
import { Citation } from './components/chat/Citation';
import { collectSources } from './components/chat/sources';
import { SourcesList } from './components/chat/SourcesList';
import { AnswerIcon, SourcesIcon } from './components/chat/tabIcons';
import { MediaCard } from './components/chat/MediaCard';
import { ResponseFooter } from './components/chat/ResponseFooter';
import { ResponseText } from './components/chat/ResponseText';
import { SentPrompt } from './components/chat/SentPrompt';
import { StatusLine } from './components/chat/StatusLine';
import type { CitationData, ResponseBlock, ResponseFeedback } from './components/chat/types';
import { createMockTransport } from './chat/transports';
import { useChat } from './chat/useChat';
import { RECIPE_ANSWER as RESPONSE, RECIPE_CARD, REEL_CARD, VIDEO_CARD, link, recipe, reels } from './mock/recipeAnswer';

const STARTED = Date.now();

// The recipe answer as chat2.svg has it: after the calendar, Gmail too.
const WITH_GMAIL: ResponseBlock[] = [
  ...RESPONSE,
  { type: 'status', id: 'mail', label: 'Reading your inbox', done: true, seconds: 2, integration: 'gmail' },
];

const GALLERY: { note: string; citation: CitationData }[] = [
  { note: 'one link', citation: { sources: [recipe] } },
  { note: 'six from one site', citation: { sources: reels } },
  { note: 'short link', citation: { sources: [link('https://youtu.be/example')] } },
  { note: 'any other site: its favicon', citation: { sources: [link('https://en.wikipedia.org/wiki/Pasta')] } },
  { note: 'two-part ending', citation: { sources: [link('https://www.bbc.co.uk/food/recipes')] } },
  { note: 'no logo: a globe', citation: { sources: [link('https://logo.invalid/page')] } },
  { note: 'what the app knows', citation: { sources: [{ kind: 'personal' }] } },
];

const TABS: ChatTabData[] = [
  { id: 'answer', label: 'Answer', icon: AnswerIcon },
  { id: 'sources', label: 'Sources', icon: SourcesIcon },
];
const RECIPE_SOURCES = [{ id: 'recipe', sources: collectSources(RESPONSE) }];

// The same mock the playground uses: the design's answer in token-sized pieces.
const TRANSPORT = createMockTransport({ answer: () => RESPONSE });
const PROMPT = 'what are some cool recipes i can make rn';
const OPTIONS = { projectId: null, model: 'haiku-5.5', effort: 'low', permission: 'auto' };

function Preview() {
  const chat = useChat(TRANSPORT);
  const [opened, setOpened] = useState<string>('');
  const [tab, setTab] = useState('sources');
  const [rating, setRating] = useState<ResponseFeedback | null>(null);
  const turn = chat.turns[chat.turns.length - 1];
  const { send, reset } = chat;
  const restart = () => {
    reset();
    send(PROMPT, OPTIONS);
  };
  useEffect(() => {
    send(PROMPT, OPTIONS);
  }, [send]);

  return (
    <main className="cp">
      <div className="cp__bar">
        <button type="button" className="cp__button" onClick={restart}>Stream again</button>
        <span className="cp__status">{chat.busy ? 'Streaming…' : 'Finished'}</span>
      </div>

      <section className="cp__chat" aria-label="Chat">
        <SentPrompt text={PROMPT} />
        <div className="cp__response">
          {turn && (
            <ResponseText
              key={turn.id}
              blocks={turn.blocks}
              streaming={turn.status === 'waiting' || turn.status === 'streaming'}
              onCitationOpen={(sources) => setOpened(`Opened ${sources.length} source${sources.length === 1 ? '' : 's'}: ${sources.map((s) => (s.kind === 'link' ? s.url : 'personal context')).join(', ')}`)}
            />
          )}
          {turn?.status === 'done' && (
            <ResponseFooter
              blocks={turn.blocks}
              feedback={turn.feedback}
              onFeedback={(value) => chat.rate(turn.id, value)}
              onSourcesOpen={() => setOpened('"Sources" opens the Sources tab in the chat.')}
            />
          )}
        </div>
        <p className="cp__log" aria-live="polite">{opened || 'Click a chip in the response: the chat page will open it in the side panel.'}</p>
      </section>

      <section className="cp__section" aria-labelledby="cp-media">
        <h2 id="cp-media" className="cp__heading">Media cards: an article (opens it), a video and a reel (click the picture to pop the player out; these links are placeholders, so the players find nothing)</h2>
        <div className="cp__media">
          <MediaCard media={RECIPE_CARD} />
          <MediaCard media={VIDEO_CARD} />
          <MediaCard media={REEL_CARD} />
        </div>
      </section>

      <section className="cp__section" aria-labelledby="cp-foot">
        <h2 id="cp-foot" className="cp__heading">Answer footer, with two integrations as in chat2.svg (hover for the tooltips)</h2>
        <ResponseFooter blocks={WITH_GMAIL} feedback={rating} onFeedback={setRating} onSourcesOpen={() => setOpened('"Sources" opens the Sources tab in the chat.')} />
      </section>

      <section className="cp__section" aria-labelledby="cp-status">
        <h2 id="cp-status" className="cp__heading">Status lines: under way, and done</h2>
        <div className="cp__statuses">
          <StatusLine status={{ type: 'status', id: 'a', label: 'Removing event from calendar', done: false, startedAt: STARTED }} />
          <StatusLine status={{ type: 'status', id: 'b', label: 'Thinking', done: true, seconds: 3 }} />
        </div>
      </section>

      <section className="cp__section" aria-labelledby="cp-top">
        <h2 id="cp-top" className="cp__heading">Top bar: Answer and Sources (the sources the answer cites, each once)</h2>
        <div className="cp__tabs">
          <ChatTopBar tabs={TABS} value={tab} onChange={setTab} />
          <ChatPanels
            value={tab}
            panels={[
              { id: 'answer', content: <div className="cp__answer"><ResponseText blocks={RESPONSE.filter((b) => b.type !== 'status')} /></div> },
              { id: 'sources', content: <SourcesList groups={RECIPE_SOURCES} /> },
            ]}
          />
        </div>
      </section>

      <section className="cp__section" aria-labelledby="cp-long">
        <h2 id="cp-long" className="cp__heading">A longer prompt</h2>
        <SentPrompt text={'can you find the pasta video i saved last week, the one with the lemon and mushrooms?\nand check if i have time to make it tonight'} />
      </section>

      <section className="cp__section" aria-labelledby="cp-chips">
        <h2 id="cp-chips" className="cp__heading">Citation chips (these open the link)</h2>
        <ul className="cp__chips">
          {GALLERY.map((g) => (
            <li key={g.note}>
              <Citation citation={g.citation} />
              <span className="cp__note">{g.note}</span>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Preview />
  </StrictMode>,
);
