/*
 * A hard-coded answer, from the design (chat1.svg, chat2.svg), for the mock
 * chat backend and the previews. Links are placeholders.
 */
import type { CitationSource, MediaPreview, ResponseBlock } from '../components/chat/types';
import mushroomVideo from './media/mushroom-video.svg';
import pastaBowl from './media/pasta-bowl.svg';
import pastaReel from './media/pasta-reel.svg';

export const link = (url: string, title?: string): CitationSource => ({ kind: 'link', url, title });
export const reels = Array.from({ length: 6 }, (_, i) => link(`https://www.instagram.com/reel/example-${i + 1}/`, `Saved pasta reel ${i + 1}`));
const videos = Array.from({ length: 3 }, (_, i) => link(`https://www.youtube.com/watch?v=example${i + 1}`, `Watched mushroom video ${i + 1}`));
const RECIPE_URL = 'https://cooking.nytimes.com/recipes/lemony-roasted-mushroom-pasta';
export const recipe = link(RECIPE_URL, 'Lemony Roasted Mushroom Pasta');

/*
 * Link previews. The pictures are made-up drawings (src/mock/media), and the
 * video and reel are placeholders: their players won't find anything.
 */
export const RECIPE_CARD: MediaPreview = {
  kind: 'article',
  url: RECIPE_URL,
  title: 'Lemony Roasted Mushroom Pasta',
  image: pastaBowl,
  creator: { name: 'Hetty Lui McKinnon' },
  date: 'Updated April 9, 2025',
  siteName: 'NYT Cooking',
};
export const VIDEO_CARD: MediaPreview = {
  kind: 'video',
  url: 'https://www.youtube.com/watch?v=example1',
  title: 'Roasting mushrooms, three ways',
  image: mushroomVideo,
  creator: { name: 'Field Kitchen' },
  date: '2 weeks ago',
  siteName: 'YouTube',
};
export const REEL_CARD: MediaPreview = {
  kind: 'reel',
  url: 'https://www.instagram.com/reel/example-1/',
  title: '10-minute garlic parmesan pasta',
  image: pastaReel,
  creator: { name: 'weeknightpasta' },
  date: 'April 12',
  siteName: 'Instagram',
};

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
  { type: 'media', id: 'recipe-card', media: RECIPE_CARD },
  { type: 'status', id: 'calendar', label: 'Checking your calendar', done: false, seconds: 1.6, integration: 'google-calendar' },
  { type: 'status', id: 'think-2', label: 'Thinking', done: false, seconds: 2.4 },
  {
    inlines: [
      { type: 'text', text: 'Checking your calendar now, you have 5 hours of time to prepare and cook this recipe before 10PM which should be more than enough, and you said you like to cook on weeknights. Let me know how it goes!' },
      { type: 'cite', citations: [{ sources: [{ kind: 'personal', title: '“I like to cook on weeknights”', verbatim: true }] }] },
    ],
  },
];

/** The steps the stand-in shows under "Thinking" before its answer; the one about a draft isn't shown (ThinkingSteps). */
export const RECIPE_STEPS = [
  { label: 'Looking through your saves and watches', seconds: 1.2 },
  { label: 'Reading 14 reels and 6 videos about pasta', seconds: 1.4 },
  { label: 'Checking the draft against your sources', seconds: 0.8 },
];
