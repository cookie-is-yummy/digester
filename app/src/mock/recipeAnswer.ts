/*
 * A hard-coded answer, from the design (chat1.svg, chat2.svg), for the mock
 * chat backend and the previews. Links are placeholders.
 */
import type { CitationSource, ResponseBlock } from '../components/chat/types';

export const link = (url: string, title?: string): CitationSource => ({ kind: 'link', url, title });
export const reels = Array.from({ length: 6 }, (_, i) => link(`https://www.instagram.com/reel/example-${i + 1}/`, `Saved pasta reel ${i + 1}`));
const videos = Array.from({ length: 3 }, (_, i) => link(`https://www.youtube.com/watch?v=example${i + 1}`, `Watched mushroom video ${i + 1}`));
export const recipe = link('https://cooking.nytimes.com/recipes/lemony-roasted-mushroom-pasta', 'Lemony Roasted Mushroom Pasta');

/*
 * Status blocks play as steps in the mock: under way for `seconds`, then done.
 * The mock adds "Thinking" / "Finished" over the whole answer itself.
 */
export const RECIPE_ANSWER: ResponseBlock[] = [
  {
    inlines: [
      { type: 'text', text: "You've recently watched and saved many pasta reels and YouTube videos, yet you still have a NYT Cooking recipe saved to your reading list that you have not checked out yet." },
      { type: 'cite', citations: [{ sources: reels }, { sources: videos }, { sources: [recipe] }] },
    ],
  },
  {
    inlines: [
      { type: 'text', text: 'I suggest you to check out McKinnon\'s "Lemony Roasted Mushroom Pasta", which is similar to the recipe you saved, but has a bit more zing to it. It also fits with the YouTube videos you\'ve recently been watching about mushrooms and should be a comfortable challenge for your current skill level in cooking.' },
      { type: 'cite', citations: [{ sources: [recipe] }, { sources: [{ kind: 'personal', title: 'Your cooking level, from what you save and watch' }] }] },
    ],
  },
  { type: 'status', id: 'calendar', label: 'Checking your calendar', done: false, seconds: 1.6 },
  { type: 'status', id: 'think-2', label: 'Thinking', done: false, seconds: 2.4 },
  {
    inlines: [
      { type: 'text', text: 'Checking your calendar now, you have 5 hours of time to prepare and cook this recipe before 10PM which should be more than enough. Let me know how it goes!' },
    ],
  },
];
