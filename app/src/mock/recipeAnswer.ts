/*
 * A hard-coded answer, from the design (chat1.svg, chat2.svg), for the mock
 * chat backend and the previews. Links are placeholders.
 */
import type { CitationSource, ResponseParagraph } from '../components/chat/types';

export const link = (url: string, title?: string): CitationSource => ({ kind: 'link', url, title });
export const reels = Array.from({ length: 6 }, (_, i) => link(`https://www.instagram.com/reel/example-${i + 1}/`, 'Saved reel'));
const videos = Array.from({ length: 3 }, (_, i) => link(`https://www.youtube.com/watch?v=example${i + 1}`, 'Watched video'));
export const recipe = link('https://cooking.nytimes.com/recipes/lemony-roasted-mushroom-pasta', 'Lemony Roasted Mushroom Pasta');

export const RECIPE_ANSWER: ResponseParagraph[] = [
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
  {
    inlines: [
      { type: 'text', text: 'Checking your calendar now, you have 5 hours of time to prepare and cook this recipe before 10PM which should be more than enough. Let me know how it goes!' },
    ],
  },
];
