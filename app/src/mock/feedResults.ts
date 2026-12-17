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
    duration: '20:47',
    progress: 0.62,
  },
  {
    id: 'r12',
    url: 'https://www.youtube.com/watch?v=WhWc3b3KhnY',
    title: 'Spring - Blender Open Movie',
    duration: '7:44',
    progress: 0.18,
  },
  {
    id: 'r2',
    url: 'https://www.tiktok.com/@scout2015/video/6718335390845095173',
    title: 'Scramble up ur name & I’ll try to guess it',
    views: '35.2K',
  },
  {
    id: 'r3',
    url: 'https://bsky.app/profile/blender.org/post/3n276udklon2w',
    title: 'Blender 5.3 introduces Project Setup',
    image: 'https://cdn.bsky.app/img/feed_thumbnail/plain/did:plc:m2m2ijgl2f2xdbxfwlzujswx/bafkreihjxmfhbzznqytivvrgarbwh4y2bgmwfw7ickd7dwssvspc77docy',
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
    image: 'https://image-cdn-ak.spotifycdn.com/image/ab6772ab000015be90d168bfc79e8fc671199c2e',
  },
  {
    id: 'r6',
    url: 'https://www.youtube.com/shorts/iq3ox_6_KnM',
    title: 'Cartoon stylized animation testing',
    image: 'https://i.ytimg.com/vi/iq3ox_6_KnM/oar2.jpg',
    views: '1.1M',
  },
  {
    id: 'r13',
    url: 'https://www.youtube.com/watch?v=UXqq0ZvbOnk',
    title: 'CHARGE - Blender Open Movie',
    duration: '3:59',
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
    duration: '9:56',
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
    image: 'https://is1-ssl.mzstatic.com/image/thumb/Podcasts221/v4/7d/97/33/7d973313-923e-39da-0b7c-4f8a65d53aff/mza_13027699351715812441.jpg/600x600bb.jpg',
  },
  {
    id: 'r11',
    url: 'https://open.spotify.com/track/3n3Ppam7vgaVa1iaRUc9Lp',
    title: 'Mr. Brightside · The Killers',
    image: 'https://image-cdn-fa.spotifycdn.com/image/ab67616d00001e029c284a6855f4945dc5a3cd73',
  },
];

/*
 * Stand-ins for suggestions from outside the person's watches and saves:
 * the Blender Foundation's open films, as they publish them on YouTube.
 */
export const OUTSIDE_RESULTS: EmbedItem[] = [
  { id: 'o1', url: 'https://www.youtube.com/watch?v=mN0zPOpADL4', title: 'Agent 327: Operation Barbershop' },
  { id: 'o2', url: 'https://www.youtube.com/watch?v=SkVqJ1SGeL0', title: 'Caminandes 3: Llamigos' },
  { id: 'o3', url: 'https://www.youtube.com/watch?v=Y-rmzh0PI3c', title: 'Cosmos Laundromat - First Cycle' },
  { id: 'o4', url: 'https://www.youtube.com/watch?v=eRsGyueVLvQ', title: 'Sintel - Open Movie by Blender Foundation' },
  { id: 'o5', url: 'https://www.youtube.com/watch?v=R6MlUcmOul8', title: 'Tears of Steel - Blender VFX Open Movie' },
];
