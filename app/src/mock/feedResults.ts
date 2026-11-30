import type { EmbedItem } from '../components/embed/types';

/*
 * Stand-in self-feed results: one of each kind of card, so the preview
 * shows every player working. They are public posts, mostly by
 * organisations or used as a site's own example (Blender Studio's films,
 * Blender's Bluesky, TikTok's documented sample video, Instagram's most liked
 * post), plus a Short an artist posted publicly to show their work. Nobody's watch
 * history; swap any of them freely.
 */
export const FEED_RESULTS: EmbedItem[] = [
  {
    id: 'r1',
    url: 'https://www.youtube.com/watch?v=_cMxraX_5RE',
    title: 'Sprite Fright - Blender Open Movie',
  },
  {
    id: 'r2',
    url: 'https://www.tiktok.com/@scout2015/video/6718335390845095173',
    title: 'Scramble up ur name & I’ll try to guess it',
  },
  {
    id: 'r3',
    url: 'https://bsky.app/profile/blender.org/post/3n276udklon2w',
    title: 'Blender 5.3 introduces Project Setup',
  },
  {
    id: 'r4',
    url: 'https://www.cgchannel.com/2025/07/blender-4-5-lts-is-out-check-out-its-5-key-features/',
    title: 'Blender 4.5 LTS is out: check out its 5 key features',
    image: 'https://www.cgchannel.com/wp-content/uploads/2025/07/250715_Blender45_5KeyFeatures_FBXImporter-768x384.jpg',
    excerpt: 'Read our pick of the latest features in the open-source 3D software, from full Vulkan support to hidden gems like the new FBX importer.',
    source: 'CG Channel',
    date: 'Jul 15, 2025',
  },
  {
    id: 'r5',
    url: 'https://open.spotify.com/show/3iQrZmxF18bDcou2ZpN0R9',
    title: 'The Andrew Price Podcast',
  },
  {
    id: 'r6',
    url: 'https://www.youtube.com/shorts/iq3ox_6_KnM',
    title: 'Cartoon stylized animation testing',
  },
  {
    id: 'r7',
    url: 'https://x.com/jack/status/20',
    title: 'just setting up my twttr',
  },
  {
    id: 'r8',
    url: 'https://vimeo.com/1084537',
    title: 'Big Buck Bunny',
    image: 'https://i.vimeocdn.com/video/20963649-f02817456fc48e7c317ef4c07ba259cd4b40a3649bd8eb50a4418b59ec3f5af5-d_640',
  },
  {
    id: 'r9',
    url: 'https://www.instagram.com/p/BsOGulcndj-/',
    title: 'Let’s set a world record together and get the most liked post on Instagram',
  },
  {
    id: 'r10',
    url: 'https://podcasts.apple.com/us/podcast/3dway-original-3d-artists/id1878821105',
    title: '3DWay: Original 3D Artists',
  },
  {
    id: 'r11',
    url: 'https://open.spotify.com/track/3n3Ppam7vgaVa1iaRUc9Lp',
    title: 'Mr. Brightside · The Killers',
  },
];
