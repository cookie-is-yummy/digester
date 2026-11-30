/*
 * Preview of the chat components on their own: a sent prompt, a response
 * that streams in, and citation chips. Content is the design's (chat1.svg,
 * chat2.svg); links are placeholders.
 */
import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/inter';
import '@fontsource-variable/petrona';
import '@fontsource/pt-mono';
import './styles/tokens.css';
import './chat-preview.css';
import { Citation } from './components/chat/Citation';
import { ResponseText } from './components/chat/ResponseText';
import { SentPrompt } from './components/chat/SentPrompt';
import type { CitationData, ResponseParagraph } from './components/chat/types';
import { RECIPE_ANSWER as RESPONSE, link, recipe, reels } from './mock/recipeAnswer';

const GALLERY: { note: string; citation: CitationData }[] = [
  { note: 'one link', citation: { sources: [recipe] } },
  { note: 'six from one site', citation: { sources: reels } },
  { note: 'short link', citation: { sources: [link('https://youtu.be/example')] } },
  { note: 'any other site: its favicon', citation: { sources: [link('https://en.wikipedia.org/wiki/Pasta')] } },
  { note: 'two-part ending', citation: { sources: [link('https://www.bbc.co.uk/food/recipes')] } },
  { note: 'no logo: a globe', citation: { sources: [link('https://logo.invalid/page')] } },
  { note: 'what the app knows', citation: { sources: [{ kind: 'personal' }] } },
];

/* ---------- A fake stream: the response in token-sized pieces ---------- */

type Piece = { p: number; i: number; upto?: number };

/** Break the text into 2-9 character pieces, like model tokens; chips come whole. */
function toPieces(paragraphs: ResponseParagraph[]): Piece[] {
  let seed = 7;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const pieces: Piece[] = [];
  paragraphs.forEach((para, p) =>
    para.inlines.forEach((inline, i) => {
      if (inline.type === 'cite') return void pieces.push({ p, i });
      for (let at = 0; at < inline.text.length; ) {
        at = Math.min(inline.text.length, at + 2 + Math.floor(rand() * 8));
        pieces.push({ p, i, upto: at });
      }
    }),
  );
  return pieces;
}

/** The response as it stands once the first `n` pieces have arrived. */
function snapshot(paragraphs: ResponseParagraph[], pieces: Piece[], n: number): ResponseParagraph[] {
  if (n === 0) return [];
  const last = pieces[n - 1];
  return paragraphs.slice(0, last.p + 1).map((para, p) => {
    if (p < last.p) return para;
    const inlines = para.inlines.slice(0, last.i + 1);
    const tail = inlines[last.i];
    if (tail.type === 'text' && last.upto != null) inlines[last.i] = { type: 'text', text: tail.text.slice(0, last.upto) };
    return { ...para, inlines };
  });
}

const PIECES = toPieces(RESPONSE);
const PIECE_MS = 45;

function Preview() {
  const [run, setRun] = useState(0);
  const [arrived, setArrived] = useState(0);
  const [opened, setOpened] = useState<string>('');
  const streaming = arrived < PIECES.length;

  useEffect(() => {
    if (!streaming) return;
    const id = window.setTimeout(() => setArrived((n) => n + 1), PIECE_MS);
    return () => window.clearTimeout(id);
  }, [arrived, streaming]);

  const restart = () => {
    setRun((r) => r + 1);
    setArrived(0);
  };

  return (
    <main className="cp">
      <div className="cp__bar">
        <button type="button" className="cp__button" onClick={restart}>Stream again</button>
        <span className="cp__status">{streaming ? 'Streaming…' : 'Finished'}</span>
      </div>

      <section className="cp__chat" aria-label="Chat">
        <SentPrompt text="what are some cool recipes i can make rn" />
        <div className="cp__response">
          <ResponseText
            key={run}
            paragraphs={snapshot(RESPONSE, PIECES, arrived)}
            streaming={streaming}
            onCitationOpen={(sources) => setOpened(`Opened ${sources.length} source${sources.length === 1 ? '' : 's'}: ${sources.map((s) => (s.kind === 'link' ? s.url : 'personal context')).join(', ')}`)}
          />
        </div>
        <p className="cp__log" aria-live="polite">{opened || 'Click a chip in the response: the chat page will open it in the side panel.'}</p>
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
