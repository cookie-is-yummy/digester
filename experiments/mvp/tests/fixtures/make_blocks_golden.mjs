// Makes blocks_golden.json: the app's own applyResponseEvent and settleStatuses (app/src/chat/protocol.ts on the
// app branch) run on made-up streams of events with a fixed clock. Last made from the app branch at commit eee13ad.
// The Python port (mvp/appstore/blocks.py) is tested against the result.
//   node --experimental-strip-types make_blocks_golden.mjs <path to app/src/chat/protocol.ts> > blocks_golden.json
import { pathToFileURL } from 'node:url';
const { applyResponseEvent, settleStatuses } = await import(pathToFileURL(process.argv[2]).href);
const cite = (n) => ({ type: 'cite', citations: [{ sources: [{ title: `Made-up source ${n}`, url: `https://example.com/${n}` }] }] });
const media = (n) => ({ type: 'media', id: `m${n}`, media: { url: `https://example.com/v/${n}`, title: `Made-up card ${n}`, kind: 'video' } });
const streams = [
  // an answer as this server sends one
  [{ type: 'status', id: 'run', label: 'Thinking' }, { type: 'status', id: 's1', label: 'Searching what you saved' },
   { type: 'status', id: 's1', label: 'Searching what you saved', done: true }, { type: 'status', id: 's2', label: 'Reading' },
   { type: 'status', id: 's2', label: 'Reading', done: true }, { type: 'text', text: 'First block.' }, cite(1),
   { type: 'paragraph' }, { type: 'text', text: 'Second block.' }, cite(2), media(1), media(2),
   { type: 'status', id: 'run', label: 'Finished', done: true, seconds: 7 }],
  // text in pieces, a chip between, text after a card, an empty paragraph
  [{ type: 'text', text: 'One ' }, { type: 'text', text: 'two.' }, cite(1), { type: 'text', text: ' Three.' }, media(1),
   { type: 'text', text: 'After a card.' }, { type: 'paragraph' }, { type: 'paragraph' }, cite(2)],
  // status lines: left under way, given seconds, an integration kept, done taken back, the same id twice
  [{ type: 'status', id: 'a', label: 'A', integration: 'calendar' }, { type: 'status', id: 'a', label: 'A2' },
   { type: 'status', id: 'b', label: 'B', done: true }, { type: 'status', id: 'b', label: 'B2', done: false },
   { type: 'status', id: 'c', label: 'C', seconds: 3 }, { type: 'status', id: 'c', label: 'C2', done: true },
   { type: 'status', id: 'd', label: 'D' }, { type: 'text', text: 'Words.' }, { type: 'status', id: 'e', label: 'E' }],
  // events that draw nothing
  [{ type: 'chat', chatId: 'c_1', title: 'T' }, { type: 'response', id: 'r1' }, { type: 'done' }, { type: 'error', message: 'x' }],
];
const out = streams.map((events) => {
  let blocks = [];
  let now = 1_800_000_000_000;
  const steps = events.map((event) => {
    now += 1500;
    blocks = applyResponseEvent(blocks, event, now);
    return { event, now, blocks };
  });
  now += 250;
  return { steps, settleAt: now, settled: settleStatuses(blocks, now) };
});
console.log(JSON.stringify({ streams: out }, null, 1));
