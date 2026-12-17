import type { BoardMedia } from '../../boards/types';
import type { StoredTurn } from '../../chat/messages';
import type { EmbedItem } from '../../components/embed/types';
import type { LinkedChat } from '../../components/history/types';
import type { ContextLine, ContextSnapshot } from '../../context/types';
import { PLUGINS_SEED } from '../../mock/plugins';
import type { RuleRecord } from '../../rules/types';
import type { ChatRecord, WorkspaceSnapshot } from '../../workspace/types';
import {
  at,
  board,
  boardChat,
  buildRuleBook,
  chat,
  contextKit,
  ctx,
  daysAgo,
  DEFAULT_CONTEXT_SETTINGS,
  digestChat,
  digestChip,
  digestCite,
  digestPara,
  fading,
  FROM_EXPORT,
  ig,
  itemCard,
  makeHistory,
  media,
  news,
  nextAt,
  NOTE,
  para,
  PERSONAL,
  personal,
  plugin,
  project,
  rising,
  rule,
  scroll,
  shape,
  source,
  steady,
  step,
  text,
  tt,
  turn,
  vimeo,
  web,
  x,
  yt,
  type Draft,
  type HistoryPlan,
  type Topic,
} from '../kit';
import type { DemoAccount, DemoAnswer, DemoData, DemoItem } from '../types';

/*
 * A demo account: a second-year illustration and animation student at an art
 * school in London, making a hand-drawn degree show film, building a
 * portfolio and applying for a summer residency. Invented; what's in the
 * history is public media by museums, publications, studios and creators.
 * Our own words are in the first and second person, with no names.
 */

const yti = (id: string) => `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
const vmi = (hash: string) => `https://i.vimeocdn.com/video/${hash}-d_640x360`;

/** Everything in their history (sorted newest first in build()). */
const LIBRARY: DemoItem[] = [
  // Colour, this week.
  {
    id: 'a01',
    url: 'https://hyperallergic.com/pantone-washes-away-sins-of-yesteryear-with-aqua-splash/',
    title: 'Pantone Washes Away Sins of Yesteryear With “Aqua Splash”',
    creator: 'Hyperallergic',
    source: 'Hyperallergic',
    date: 'Dec 2, 2026',
    image: 'https://storage.ghost.io/c/51/f8/51f871d8-b6be-4a73-b958-0ca4fff0110a/content/images/size/w1200/2026/12/PTN_Aurora_Trio_Diving_in---_2160x1620_WM_CMYK_2026-1016.jpg',
    excerpt: 'A wry look at Pantone’s new colour of the year, a bright pool-water aqua.',
    caption:
      'A short review of Pantone’s colour of the year for 2027, a saturated aqua blue-green likened to swimming-pool water, set against last year’s pale off-white. Useful as a colour reference for water, teal palettes and how colour trends get named and sold.',
    keywords: 'colour of the year, aqua, teal, turquoise, pool water, palette, colour trends, design',
    saved: [0.6],
    collections: ['Degree film refs'],
  },
  {
    id: 'a02',
    url: 'https://bsky.app/profile/hyperallergic.com/post/3n3pmfre6nu2x',
    atUri: 'at://did:plc:4isvv7q3p52sbntcd3npzh7s/app.bsky.feed.post/3n3pmfre6nu2x',
    title: 'Pantone’s new color of the year is a welcome upgrade from “Cloud Dancer.”',
    creator: 'Hyperallergic',
    caption:
      'Hyperallergic’s Bluesky post sharing its review of the Pantone colour of the year, an aqua compared to pool water and a bright soft drink. Colour trend news, teal and aqua palette.',
    keywords: 'pantone, colour of the year, aqua, teal, bluesky',
    liked: [0.7],
  },
  {
    id: 'a03',
    url: 'https://bsky.app/profile/artukdotorg.bsky.social/post/3n3qvyv3x7j2g',
    atUri: 'at://did:plc:jh7rlygmyhqddpgln4yyyllc/app.bsky.feed.post/3n3qvyv3x7j2g',
    title: 'Today’s #OnlineArtExchange theme is ‘drawing together’',
    creator: 'Art UK',
    caption:
      'Art UK’s daily art exchange post on the theme of drawing together, showing a sheet of sculpture studies from a museum exhibition of drawings. A prompt to share drawings from public collections, and good figure and form study reference.',
    keywords: 'drawing, studies, museum collection, online art exchange, sketch, figure, sculpture studies',
    liked: [0.9],
  },
  // Open calls.
  {
    id: 'a04',
    url: 'https://www.thisiscolossal.com/2026/11/december-2026-opportunities-open-calls-residencies-grants-for-artists/',
    title: 'December 2026 Opportunities: Open Calls, Residencies, and Grants for Artists',
    creator: 'Colossal',
    source: 'Colossal',
    date: 'Nov 2026',
    image: 'https://www.thisiscolossal.com/wp-content/uploads/2026/11/pdia-d7c2c1d4-6b75-4428-bb4f-2a9c2716e5a3.jpg',
    excerpt: 'Colossal’s monthly list of open calls, residencies, fellowships and grants, with deadlines.',
    caption:
      'Colossal’s monthly round-up of open calls, artist residencies, fellowships, prizes and grants, each with its deadline. This month includes a film award with an animation and student category, summer fellowships open to art students, and residencies in Scotland and the US for 2027.',
    keywords: 'open calls, residency, residencies, fellowship, grants, deadlines, opportunities for artists, students, 2027, applications',
    saved: [1.4],
    collections: ['Applications'],
  },
  {
    id: 'a05',
    url: 'https://bsky.app/profile/thisiscolossal.com/post/3n3hnw3tebk2c',
    atUri: 'at://did:plc:uvhtqlf2lnpxilszteynolpt/app.bsky.feed.post/3n3hnw3tebk2c',
    title: 'It’s that time again! Start planning for 2027 fellowships, prizes, and more.',
    creator: 'Colossal',
    caption: 'Colossal’s Bluesky post pointing to its December list of open calls, residencies, fellowships and prizes for 2027. A reminder to plan applications early.',
    keywords: 'open calls, residency, residencies, fellowships, prizes, deadlines, bluesky',
    liked: [1.5],
    shared: [1.5],
  },
  {
    id: 'a06',
    url: 'https://www.sonyfuturefilmmakerawards.com/',
    title: 'Sony Future Filmmaker Awards',
    creator: 'Sony',
    source: 'Sony Future Filmmaker Awards',
    date: 'Deadline Dec 15, 2026',
    image: 'https://www.sonyfuturefilmmakerawards.com/sites/default/files/2026-10/sffa-logo.png',
    excerpt: 'An international short-film award with animation and student categories; free to enter.',
    caption:
      'The entry page for an international short film competition with categories for fiction, non-fiction, animation, immersive, student and vertical films. Shortlisted filmmakers are flown to a studio in California for an industry programme. An open call for a student animated short, closing 15 December.',
    keywords: 'open call, film award, animation category, student film, short film competition, deadline, apply',
    saved: [1.6],
    collections: ['Applications'],
  },
  {
    id: 'a07',
    url: 'https://www.ox-bow.org/fellowship-program',
    title: 'Summer Fellowship — Ox-Bow',
    creator: 'Ox-Bow School of Art',
    source: 'Ox-Bow',
    date: 'Deadline Jan 7, 2027',
    excerpt: 'A twelve-week summer fellowship in Michigan for senior BFA, MFA and early-career artists.',
    caption:
      'The page for a twelve-week summer fellowship at an artists’ residency in Michigan, with studio space and a community of eighteen fellows. Open to senior BFA students, MFA students and artists with comparable experience. A summer residency open call with a January deadline.',
    keywords: 'summer residency, fellowship, open call, art students, BFA, application, deadline, studio',
    saved: [1.7],
    collections: ['Applications'],
  },
  // Films and the film's look.
  {
    id: 'a08',
    url: 'https://vimeo.com/1234190827',
    title: 'Paper Trail',
    creator: 'don hertzfeldt',
    duration: '14:12',
    image: vmi('2210099538-c8d668916f0e1b7a9a1f5d7035e69d29c6c709c0a224f6dcfc8c3d0316455aa1'),
    caption:
      'A hand-drawn animated short film that follows a whole life through handwriting, notes and paper. Minimal line drawing, a quiet voice and long holds; a study in how little drawing a moving story needs.',
    keywords: 'hand-drawn animation, animated short film, line drawing, independent animation, festival short, vimeo, timing, storytelling',
    watched: [2.1, 9],
    liked: [2.1],
    collections: ['Degree film refs'],
  },
  {
    id: 'a09',
    url: 'https://www.thisiscolossal.com/2026/11/paper-trail-animal-don-hertzfeldt/',
    title: 'The Poignant Animation ‘Paper Trail’ Chronicles a Life in Handwriting',
    creator: 'Colossal',
    source: 'Colossal',
    date: 'Nov 2026',
    image: 'https://www.thisiscolossal.com/wp-content/uploads/2026/11/Paper-Trail-2.gif',
    excerpt: 'A feature on a new hand-drawn short told entirely through a life’s written traces.',
    caption:
      'Colossal’s write-up of a new hand-drawn animated short film that tells a life story through handwriting and paper, with stills and the full film. About restraint, line and how independent animators work alone.',
    keywords: 'hand-drawn animation, animated short film, independent animator, handwriting, line, article',
    saved: [2.3],
  },
  {
    id: 'a10',
    url: 'https://www.youtube.com/watch?v=gwLQ0cDb4cE',
    title: 'Understanding Shadow Colors (Ambient Light Part 2)',
    creator: 'Marco Bucci',
    duration: '25:18',
    progress: 0.65,
    image: yti('gwLQ0cDb4cE'),
    caption:
      'A painting lesson on why shadows take colour from the sky and the surroundings, and how ambient light tints the shadow side of a form. Covers warm light with cool shadows, colour temperature and painting shadows that aren’t just darker versions of the light.',
    keywords: 'colour theory, shadow colours, ambient light, light and colour, colour temperature, warm and cool, painting tutorial, digital painting',
    watched: [2.8, 31],
    saved: [31],
    collections: ['Colour + light'],
  },
  {
    id: 'a11',
    url: 'https://www.youtube.com/shorts/rVeb-qrJtk8',
    title: 'The Power Of Reflected Light On SKIN COLORS | #shorts',
    creator: 'Marco Bucci',
    views: '1.2M',
    image: 'https://i.ytimg.com/vi/rVeb-qrJtk8/oar2.jpg',
    caption:
      'A short painting demo showing how light bouncing off nearby surfaces changes skin colour in shadow. Reflected light, skin tones and colour in the shadow side of a face.',
    keywords: 'reflected light, skin colours, shadow colour, portrait painting, colour and light, short',
    watched: [2.9],
    liked: [2.9],
    collections: ['Colour + light'],
  },
  {
    id: 'a12',
    url: 'https://www.tiktok.com/@nationalgallerylondon/video/7571101813093518614',
    title: 'Paint made with eggs?! 😮🍳 Did you know some artists used to make paint with eggs?',
    creator: '@nationalgallerylondon',
    caption:
      'A National Gallery video for children explaining egg tempera, paint bound with egg yolk, and the paintings in the collection made with it. Painting materials and technique history in under a minute.',
    keywords: 'egg tempera, paint, pigment, painting materials, museum, national gallery, art history',
    watched: [3.2],
  },
  // Exhibitions.
  {
    id: 'a13',
    url: 'https://www.tate.org.uk/whats-on/tate-modern/frida-kahlo-the-making-of-an-icon',
    title: 'Frida: The Making of an Icon | Tate Modern',
    creator: 'Tate',
    source: 'Tate',
    date: '25 Jun 2026 – 3 Jan 2027',
    image: 'https://media.tate.org.uk/aztate-prd-ew-dg-wgtail-st1-ctr-data/images/Frida_Kahlo_lead.width-600.jpg',
    excerpt: 'Tate Modern’s exhibition on how Frida Kahlo became a global icon, open until early January.',
    caption:
      'The exhibition page for a major show at Tate Modern about Frida Kahlo’s paintings and how her image became an icon, shown with artists she influenced. Runs until 3 January 2027 in London, with timed tickets and student-priced entry.',
    keywords: 'exhibition, London, Tate Modern, painting, self-portrait, Frida Kahlo, exhibitions to see, gallery visit',
    saved: [3.5],
    collections: ['Exhibitions'],
  },
  {
    id: 'a14',
    url: 'https://www.dezeen.com/2026/10/27/other-worlds-es-devlin-exhibition-retrospective-design-museum-london-interview-video/',
    title: '“Things start in really simple gestures” says Es Devlin',
    creator: 'Dezeen',
    source: 'Dezeen',
    date: 'Oct 27, 2026',
    image: 'https://static-2026.dezeen.com/uploads/2026/10/other-worlds-es-devlin-exhibition-retrospective-design-museum-london-video-sq_dezeen_2364_col_0.jpg',
    excerpt: 'A video interview at the Design Museum retrospective of a stage designer who starts every project in drawing.',
    caption:
      'A video interview about a retrospective of a stage and installation designer at the Design Museum in London, where sketches and simple drawn gestures grow into sculptures, sets and films. Exhibition in London until April 2027.',
    keywords: 'exhibition, London, Design Museum, drawing, sketches, stage design, installation, gesture, exhibitions to see',
    saved: [4.2],
    collections: ['Exhibitions'],
  },
  {
    id: 'a15',
    url: 'https://www.timeout.com/london/art/tove-jansson-and-her-families',
    title: 'Tove Jansson and her Families | Quentin Blake Centre for Illustration | Art in London',
    creator: 'Time Out',
    source: 'Time Out',
    date: '21 Nov 2026 – 9 May 2027',
    image: 'https://media.timeout.com/images/106471343/image.jpg',
    excerpt: 'Moomin drawings, sketches and paintings at the new Quentin Blake Centre for Illustration.',
    caption:
      'A listing for an illustration exhibition at the Quentin Blake Centre for Illustration in Clerkenwell, with original Moomin drawings, sketches, paintings and photographs, and illustrations for Alice in Wonderland. A London exhibition of picture-book illustration open until May.',
    keywords: 'exhibition, London, illustration, Moomins, picture books, drawings, sketches, Quentin Blake Centre, exhibitions to see',
    saved: [4.5],
    collections: ['Exhibitions'],
  },
  {
    id: 'a16',
    url: 'https://royaldrawingschool.org/events/exhibition-drawing-year-2026-end-of-year-show',
    title: 'The Drawing Year 2026 End of Year Exhibition',
    creator: 'Royal Drawing School',
    source: 'Royal Drawing School',
    date: '2–19 Dec 2026',
    excerpt: 'Over 400 drawings, prints and works on paper by graduating postgraduate students, free to visit.',
    caption:
      'A free selling exhibition in Shoreditch of more than 400 drawings, prints and works on paper by students finishing a postgraduate drawing programme. Observational drawing, life drawing and sketchbooks; open in London until 19 December.',
    keywords: 'exhibition, London, drawing, life drawing, observational drawing, works on paper, students, free, exhibitions to see',
    saved: [5.0],
    collections: ['Exhibitions'],
  },
  {
    id: 'a17',
    url: 'https://www.nationalgallery.org.uk/exhibitions/renoir-and-love',
    title: 'Renoir and Love | Exhibitions | National Gallery, London',
    creator: 'National Gallery',
    source: 'National Gallery',
    date: '3 Oct 2026 – 31 Jan 2027',
    excerpt: 'Renoir’s paintings of love, friendship and family, with pay-what-you-wish Friday evenings.',
    caption:
      'The National Gallery’s exhibition of Renoir’s paintings of couples, friends and families, including the dance at the Moulin de la Galette shown in the UK for the first time. Pay-what-you-wish on Friday evenings; open in London until 31 January.',
    keywords: 'exhibition, London, National Gallery, Renoir, impressionism, painting, light, pay what you wish, exhibitions to see',
    saved: [5.3],
    collections: ['Exhibitions'],
  },
  // Tools for the film.
  {
    id: 'a18',
    url: 'https://www.youtube.com/watch?v=hzbmlyGDJO4',
    title: 'Learn Procreate Dreams! (Beginner Friendly Animation Class)',
    creator: 'Alex Grigg // Animation for Anyone',
    duration: '21:08',
    progress: 0.9,
    image: yti('hzbmlyGDJO4'),
    caption:
      'A beginner animation class in Procreate Dreams on the iPad: the timeline, frame-by-frame drawing, onion skins, flipbook mode and exporting. Taught by a working animator, with a small character animation built step by step.',
    keywords: 'Procreate Dreams, 2D animation, frame by frame, iPad, onion skin, animation tutorial, timeline',
    watched: [5.8, 40],
    collections: ['Degree film refs'],
  },
  {
    id: 'a19',
    url: 'https://www.youtube.com/watch?v=ZkqZRe9IXQ8',
    title: '2D Blender Grease Pencil Basics: Start Animating In 10 Minutes',
    creator: 'Micah Buzan ANIMATION',
    duration: '12:28',
    progress: 0.4,
    image: yti('ZkqZRe9IXQ8'),
    caption:
      'A quick start to 2D animation with Blender’s Grease Pencil: drawing on layers, keyframes, onion skinning and the camera. Shows how to draw frame by frame inside a 3D scene.',
    keywords: 'Blender, Grease Pencil, 2D animation, frame by frame, animation tutorial, compositing, layers',
    watched: [6.0, 13],
  },
  {
    id: 'a20',
    url: 'https://www.youtube.com/watch?v=2y6aVz0Acx0',
    title: 'ALAN BECKER - Animating Walk Cycles',
    creator: 'AlanBeckerTutorials',
    duration: '3:53',
    image: yti('2y6aVz0Acx0'),
    caption:
      'A short lesson on animating a walk cycle: contact, down, passing and up poses, weight shift and timing. Explains why a walk looks like it floats when the down pose is missing.',
    keywords: 'walk cycle, character animation, timing, contact pose, weight, animation principles, 2D animation tutorial',
    watched: [6.3, 6.3, 22],
    liked: [6.3],
    collections: ['Degree film refs'],
  },
  {
    id: 'a21',
    url: 'https://www.youtube.com/watch?v=uDqjIdI4bF4',
    title: '12 Principles of Animation (Official Full Series)',
    creator: 'AlanBeckerTutorials',
    duration: '24:03',
    progress: 0.55,
    image: yti('uDqjIdI4bF4'),
    caption:
      'All twelve principles of animation in one video: squash and stretch, anticipation, staging, slow in and slow out, arcs, timing, exaggeration and appeal, each with a drawn example. A reference for anyone animating by hand.',
    keywords: '12 principles of animation, timing, spacing, squash and stretch, anticipation, arcs, character animation, tutorial',
    watched: [6.5, 50],
    saved: [50],
    collections: ['Degree film refs'],
  },
  {
    id: 'a22',
    url: 'https://vimeo.com/1224458759',
    title: 'Busy Bodies',
    creator: 'Kate Renshaw-Lewis',
    duration: '5:45',
    image: vmi('2197923505-7b8302d6b0b0d598086e0f1780f00c5b4fbb6d48dc77d8449539db25b18af4cc'),
    caption:
      'An animated short film about bodies in motion and the everyday business of crowds, drawn with loose, characterful lines. Good timing and staging reference for groups of figures.',
    keywords: 'animated short film, hand-drawn animation, figures, crowds, character animation, vimeo, festival short',
    watched: [7.4],
    collections: ['Degree film refs'],
  },
  {
    id: 'a23',
    url: 'https://vimeo.com/1186702261',
    title: 'DUCKS',
    creator: 'AJ Jefferies',
    duration: '4:45',
    image: vmi('2163400918-5ea0901f2e570da34808b04040435cceb62823108c0747525835b7cffbce7159'),
    caption:
      'A short animated film about ducks on the water, with hand-drawn textures and dry humour. Reference for animating water surfaces, ripples and small floating characters.',
    keywords: 'animated short film, hand-drawn animation, water, ripples, ducks, texture, vimeo, festival short',
    watched: [7.5],
    liked: [7.5],
    collections: ['Degree film refs'],
  },
  {
    id: 'a24',
    url: 'https://vimeo.com/1236237071',
    title: 'Dancing on Osees',
    creator: 'Catherine Lepage',
    duration: '1:30',
    image: vmi('2212683008-9be4589f0ebd0a780d84c5d1b86310ba41e13569daf64da5a3547423e82e7159'),
    caption:
      'A ninety-second animated music video in an illustrator’s graphic, hand-drawn style, with figures dancing in bold shapes and limited colour. Shows how much a short piece can carry with a tight palette.',
    keywords: 'animated short, music video, illustration, hand-drawn animation, limited palette, dance, vimeo',
    watched: [8.1],
    liked: [8.1],
  },
  // Music and podcasts to work to.
  {
    id: 'a25',
    url: 'https://open.spotify.com/playlist/37i9dQZF1DWWQRwui0ExPn',
    title: 'lofi beats',
    creator: 'Spotify',
    caption: 'Spotify’s lo-fi hip hop playlist: slow, instrumental beats for studying and drawing. What’s on during long inking and clean-up sessions.',
    keywords: 'lo-fi, music to work to, instrumental, study music, playlist, drawing music',
    watched: [8.5, 15, 33],
    collections: ['Work music'],
  },
  {
    id: 'a26',
    url: 'https://soundcloud.com/chillhopdotcom/sets/calm-evenings-chill-ambient-lofi-beats-instrumental-mix',
    title: 'Calm Evenings 🍵 [chill ambient lofi beats / instrumental mix]',
    creator: 'Chillhop Music',
    caption: 'An instrumental mix of calm ambient lo-fi beats from a lo-fi label on SoundCloud. Background music for evening drawing and animation clean-up.',
    keywords: 'lo-fi, ambient, instrumental mix, music to work to, soundcloud, chillhop',
    watched: [9.2, 20],
    collections: ['Work music'],
  },
  {
    id: 'a27',
    url: 'https://podcasts.apple.com/us/podcast/mary-morton-on-mary-cassatt/id1480259187?i=1000797344261',
    title: 'Mary Morton on Mary Cassatt',
    creator: 'The Great Women Artists',
    duration: '49:13',
    progress: 0.8,
    caption:
      'An art history podcast episode in which a curator talks about Mary Cassatt’s paintings and prints of mothers and children, her place among the Impressionists and her printmaking. Art history to listen to while drawing.',
    keywords: 'art history podcast, Impressionism, printmaking, painting, women artists, curator interview',
    watched: [10.3],
  },
  // Figure drawing.
  {
    id: 'a28',
    url: 'https://www.youtube.com/watch?v=tSyGOZjTs5A',
    title: 'The 16 Line Gesture Method',
    creator: 'Proko and Steven Michael Hampton',
    duration: '19:31',
    image: yti('tSyGOZjTs5A'),
    caption:
      'A figure drawing lesson on capturing a pose in sixteen lines: the line of action, the torso, the limbs and their rhythm. Gesture drawing from the model in a few minutes, before any anatomy.',
    keywords: 'gesture drawing, figure drawing, life drawing, line of action, poses, rhythm, drawing tutorial',
    watched: [11],
    saved: [11],
    collections: ['Figure drawing'],
  },
  {
    id: 'a29',
    url: 'https://www.youtube.com/watch?v=2fl5LYouyoY',
    title: 'THIS Improves Your Gesture Drawing',
    creator: 'Proko',
    duration: '16:17',
    progress: 1,
    image: yti('2fl5LYouyoY'),
    caption:
      'A figure drawing tutorial on making gesture drawings feel alive: exaggerating the pose, curves against straights and drawing through the figure. Quick poses from photo reference.',
    keywords: 'gesture drawing, figure drawing, poses, life drawing, curves and straights, drawing tutorial',
    watched: [11.2],
    collections: ['Figure drawing'],
  },
  {
    id: 'a30',
    url: 'https://www.youtube.com/shorts/oTB0GUu7fFQ',
    title: 'This Makes A Drawing Better. Not Details.',
    creator: 'Proko',
    views: '849K',
    image: 'https://i.ytimg.com/vi/oTB0GUu7fFQ/oar2.jpg',
    caption: 'A one-minute drawing tip: the big shapes and gesture of a figure matter more than the details. Figure drawing advice, quick sketch demo.',
    keywords: 'figure drawing, gesture, big shapes, drawing tips, short',
    watched: [11.4],
    liked: [11.4],
    collections: ['Figure drawing'],
  },
  {
    id: 'a31',
    url: 'https://ie.pinterest.com/smashingpencils/figuregesture-drawing-reference-poses/',
    title: 'Figure/Gesture Drawing Reference Poses',
    creator: 'smashingpencils',
    source: 'Pinterest',
    excerpt: 'A Pinterest board of figure and gesture drawing reference poses.',
    caption:
      'A public Pinterest board collecting photo reference for figure and gesture drawing: standing, sitting, crouching and action poses. For timed gesture practice when there’s no model.',
    keywords: 'gesture drawing, figure drawing, reference poses, pose reference, pinterest board, life drawing',
    saved: [12],
    collections: ['Figure drawing'],
  },
  {
    id: 'a32',
    url: 'https://www.instagram.com/reel/CltFIjCDnJt/',
    title: '‘The nudes in Grant’s paintings are especially idolised…’',
    creator: 'tate',
    caption:
      'A Tate reel in which a young visitor reflects on the nude figures in Duncan Grant’s paintings and on looking at bodies in art. Figure painting, the nude and how we see bodies in a gallery.',
    keywords: 'figure painting, the nude, bodies, Tate, gallery, reflection, figure drawing',
    saved: [12.5],
    collections: ['Figure drawing'],
  },
  {
    id: 'a33',
    url: 'https://www.tiktok.com/@nationalgallerylondon/video/7421539638323449120',
    title: 'Degas and the ‘cursed medium’ 😲',
    creator: '@nationalgallerylondon',
    caption:
      'A National Gallery video looking closely at Degas’s pastel of ballet dancers and why pastel has a reputation as a difficult medium. Figures in motion, pastel technique and drawing dancers.',
    keywords: 'Degas, pastel, ballet dancers, figures in motion, figure drawing, museum, national gallery',
    watched: [13],
    liked: [13],
    collections: ['Figure drawing'],
  },
  // Gouache.
  {
    id: 'a34',
    url: 'https://www.youtube.com/watch?v=kIep1oWCB1g',
    title: 'INTRODUCTION TO GOUACHE | A Beginners Guide - Materials, Blending, Techniques and more',
    creator: 'Jess Chung',
    duration: '17:06',
    progress: 0.7,
    image: yti('kIep1oWCB1g'),
    caption:
      'A beginner’s guide to gouache painting: paints, brushes and paper, how much water to use, flat washes, blending, layering and keeping colours from going chalky. A full gouache painting process from start to finish.',
    keywords: 'gouache, gouache painting, painting process, materials, blending, layering, chalky colours, painting tutorial',
    watched: [14, 60],
    saved: [60],
    collections: ['Colour + light'],
  },
  {
    id: 'a35',
    url: 'https://www.youtube.com/watch?v=vHoQ3U5qGzw',
    title: 'Mixing, Layering, Blending - GOUACHE TUTORIAL #2',
    creator: 'Myriam Tillson',
    duration: '18:14',
    progress: 0.5,
    image: yti('vHoQ3U5qGzw'),
    caption:
      'A gouache tutorial on mixing colours, layering light over dark and blending wet into wet. Covers re-wetting dried layers and keeping darks rich in the painting process.',
    keywords: 'gouache, gouache painting, mixing colours, layering, blending, painting process, tutorial',
    watched: [14.2],
  },
  {
    id: 'a36',
    url: 'https://www.tiktok.com/@f1ufe/video/7656474869164494083',
    title: 'Gouache Frog Painting Tutorial — Sketchbook Process',
    creator: '@f1ufe',
    caption: 'A sketchbook gouache painting of a frog, from a pink underpainting through layered greens to highlights and outlines. A short gouache painting process video.',
    keywords: 'gouache, gouache painting, sketchbook, painting process, underpainting, layering, tiktok',
    watched: [14.5],
    saved: [14.5],
    collections: ['Colour + light'],
  },
  {
    id: 'a37',
    url: 'https://www.tate.org.uk/art/art-terms/g/gouache',
    title: 'Gouache | Tate',
    creator: 'Tate',
    source: 'Tate',
    image: 'https://media.tate.org.uk/aztate-prd-ew-dg-wgtail-st1-ctr-data/images/.width-600_U08BTOl.jpg',
    excerpt: 'Tate’s short definition of gouache, with works from the collection painted in it.',
    caption:
      'Tate’s art term page on gouache: an opaque water-based paint, what makes it different from watercolour and artists in the collection who used it. Gouache painting, materials and history.',
    keywords: 'gouache, opaque watercolour, painting materials, art terms, Tate',
    saved: [15.1],
  },
  // Colour scripts.
  {
    id: 'a38',
    url: 'https://www.instagram.com/reel/CKl8UNTFqRx/',
    title: 'Drawing on themes in the work of Lubaina Himid, artist and educator Sharon Walters shows us how she creates her cut-out pieces',
    creator: 'tate',
    caption:
      'A Tate reel in which an artist demonstrates her cut-paper collage process, inspired by a painter’s exhibition, and talks about representation. Collage, cut-outs, flat colour shapes and process.',
    keywords: 'collage, cut-outs, paper, flat colour, process, Tate, artist demo',
    saved: [16],
    shared: [16],
  },
  {
    id: 'a39',
    url: 'https://www.youtube.com/watch?v=OU8NoLonf4Y',
    title: "Journey Into Luca's Color Script | Color Script Chronicles | Pixar",
    creator: 'Pixar',
    duration: '1:27',
    image: yti('OU8NoLonf4Y'),
    caption:
      'A short look at the colour script of an animated feature set by the sea: a strip of small paintings that plans the colour and light of every sequence. Sea and water blues, warm sunlight, and how colour carries the story.',
    keywords: 'colour script, color script, animation, colour and light, sea, water, palette, story, Pixar',
    watched: [17, 17],
    saved: [17],
    collections: ['Degree film refs', 'Colour + light'],
  },
  {
    id: 'a40',
    url: 'https://www.youtube.com/watch?v=MCBg5Fl86x8',
    title: 'CREATING COLOUR SCRIPTS FOR 2D ANIMATION / HOW I MADE THIS',
    creator: 'kdsketch',
    duration: '6:38',
    image: yti('MCBg5Fl86x8'),
    caption: 'An animator shows how they plan a colour script for a 2D animated short: thumbnails of each shot, value first, then colour and lighting changes across the film.',
    keywords: 'colour script, 2D animation, thumbnails, values, palette, lighting, short film, process',
    watched: [17.3],
    saved: [17.3],
    collections: ['Degree film refs', 'Colour + light'],
  },
  {
    id: 'a41',
    url: 'https://www.are.na/kyle-rosenbluth/atypical-color-palettes',
    title: 'Atypical Color Palettes | Are.na',
    creator: 'Are.na',
    source: 'Are.na',
    image:
      'https://images.are.na/eyJidWNrZXQiOiJhcmVuYV9pbWFnZXMiLCJrZXkiOiIyOTk0NzY2L29yaWdpbmFsXzE5NTNkNzZlNTExNDgwMzViODhkYWJlNTU4MTRiYmQ1LmpwZyIsImVkaXRzIjp7InJlc2l6ZSI6eyJ3aWR0aCI6MTIwMCwiaGVpZ2h0Ijo2MzAsImZpdCI6ImNvdmVyIiwid2l0aG91dEVubGFyZ2VtZW50Ijp0cnVlfSwid2VicCI6eyJxdWFsaXR5Ijo4MH0sImpwZWciOnsicXVhbGl0eSI6ODB9LCJyb3RhdGUiOm51bGx9fQ==',
    excerpt: 'An Are.na channel of film stills whose colours break from the usual orange and teal.',
    caption:
      'An Are.na channel collecting film stills with unusual colour palettes, away from the common orange and teal grade. Colour reference for cinematography, colour scripts and palettes.',
    keywords: 'colour palettes, film stills, cinematography, colour reference, are.na channel, palette',
    saved: [18],
    collections: ['Colour + light'],
  },
  {
    id: 'a42',
    url: 'https://www.youtube.com/watch?v=ir_VJN7HGQY',
    title: 'Painting the Studio Ghibli Way: The Art of Yoichi Nishikawa',
    creator: 'gallerynucleus',
    duration: '4:58',
    image: yti('ir_VJN7HGQY'),
    caption:
      'A background painter from a Japanese animation studio paints a landscape background by hand, showing layering, soft edges and light through trees. Background painting for animation.',
    keywords: 'background painting, animation backgrounds, landscape, gouache, poster colour, light, Studio Ghibli',
    watched: [19],
    collections: ['Colour + light'],
  },
  {
    id: 'a43',
    url: 'https://www.behance.net/gallery/21519817/Late-One-Knight',
    title: 'Late One Knight',
    creator: 'Behance',
    source: 'Behance',
    excerpt: 'An animated short project whose colours were all made by lighting alone.',
    caption:
      'A Behance project for an animated short where characters and environments were designed in black and white and every colour came from the lighting. Colour script, lighting and background art reference.',
    keywords: 'behance, animated short, lighting, colour script, background art, environment design, values',
    saved: [21],
    collections: ['Degree film refs'],
  },
  // Animatics and careers.
  {
    id: 'a44',
    url: 'https://podcasts.apple.com/us/podcast/animation-one-to-ones-40-sarah-cox/id545949409?i=1000786959157',
    title: 'Animation One-To-Ones 40 - Sarah Cox',
    creator: 'Skwigly Animation Magazine',
    duration: '33:57',
    caption:
      'An animation podcast interview with an animation director and educator about her career, running a studio and teaching. Animation careers, independent studios and advice for students.',
    keywords: 'animation podcast, animation careers, interview, director, students, UK animation',
    watched: [23],
  },
  {
    id: 'a45',
    url: 'https://bsky.app/profile/skwigly.bsky.social/post/3mijbdr2zfk26',
    atUri: 'at://did:plc:cvyw3h7wziejtlvcxpmvz6bl/app.bsky.feed.post/3mijbdr2zfk26',
    title: 'Geared towards early-career artists, Film London’s FLAMIN Animations scheme…',
    creator: 'Skwigly Animation Magazine',
    caption:
      'A Bluesky post about a London animation funding scheme for early-career artists, giving successful applicants funding to make a three-minute animation. An open call for animators in London.',
    keywords: 'open call, animation funding, early-career, London, short animation, scheme, apply',
    liked: [25],
    collections: ['Applications'],
  },
  {
    id: 'a46',
    url: 'https://www.youtube.com/watch?v=OufIRwXCFnE',
    title: 'how to make animatics | beginners guide',
    creator: 'patchy cables',
    duration: '7:04',
    progress: 1,
    image: yti('OufIRwXCFnE'),
    caption: 'A beginner’s guide to making an animatic: from storyboard panels to timing them against sound, adding camera moves and testing the edit before animating.',
    keywords: 'animatic, storyboard, timing, editing, sound, 2D animation, short film, beginners',
    watched: [26],
    saved: [26],
    collections: ['Degree film refs'],
  },
  {
    id: 'a47',
    url: 'https://www.youtube.com/shorts/g4vG-Kxd0wY',
    title: 'SMASH ANIMATIC | BTS #art #storyboard #animation #2danimation #digitalart #2dcharacteranimation',
    creator: 'Neal Illustrator',
    views: '1.1M',
    image: 'https://i.ytimg.com/vi/g4vG-Kxd0wY/oar2.jpg',
    caption: 'A behind-the-scenes short comparing rough storyboard animatic frames with the finished 2D animation. Storyboarding, animatic timing and character animation process.',
    keywords: 'animatic, storyboard, behind the scenes, 2D animation, process, short',
    watched: [26.2],
    liked: [26.2],
  },
  {
    id: 'a49',
    url: 'https://www.tiktok.com/@sunnycat.studio/video/7336135178928082182',
    title: 'animating our illustration! 🐱🐉✨️',
    creator: '@sunnycat.studio',
    caption:
      'A small studio shows how it turns a still illustration into a short animation: preparing layered assets in a painting app, then animating them in compositing software. Process video for animated illustration.',
    keywords: 'animated illustration, animation process, layers, compositing, illustration, tiktok',
    watched: [28],
  },
  {
    id: 'a55',
    url: 'https://podcasts.apple.com/us/podcast/skwigly-podcast-122-autumn-2026/id545949409?i=1000799450203',
    title: 'Skwigly Podcast 122 - Autumn 2026',
    creator: 'Skwigly Animation Magazine',
    duration: '2:08:15',
    progress: 0.3,
    caption:
      'A long seasonal animation podcast covering festival news, new short films and features, and interviews with UK animators. Animation industry news to listen to while working.',
    keywords: 'animation podcast, festivals, short films, UK animation, industry news',
    watched: [29],
  },
  {
    id: 'a50',
    url: 'https://www.itsnicethat.com/articles/aoife-rhatigan-animation-illustration-ones-to-watch-110226',
    title: 'Aoife Rhatigan’s whimsical animations have a crayon-esque fuzziness and watercolour smears',
    creator: 'It’s Nice That',
    source: 'It’s Nice That',
    date: 'Feb 11, 2026',
    image: 'https://m.itsnicethat.com/original_images/2aoife-rhatigan-illo-int.gif?class=w1440',
    excerpt: 'An emerging animator and illustrator whose films look drawn in crayon and watercolour.',
    caption:
      'A profile of an emerging illustrator and animator whose hand-drawn animations keep crayon textures and watercolour smears. On storytelling, texture in animation and being picked as one to watch.',
    keywords: 'animation, illustration, hand-drawn, texture, crayon, watercolour, emerging artist, profile',
    saved: [30],
    collections: ['Degree film refs'],
  },
  {
    id: 'a51',
    url: 'https://www.creativebloq.com/art/animation/a-single-artist-spent-14-years-making-this-hand-drawn-animated-movie-and-every-frame-of-the-trailer-looks-stunning',
    title: 'A single artist spent 14 years making this hand-drawn animated movie, and every frame of the trailer looks stunning',
    creator: 'Creative Bloq',
    source: 'Creative Bloq',
    date: 'Aug 23, 2026',
    image: 'https://cdn.mos.cms.futurecdn.net/79xL365j8TUtPQNWwr7Y9Q-1920-80.jpg',
    excerpt: 'A one-person, hand-drawn animated feature about a fox taken by aliens, fourteen years in the making.',
    caption: 'News of a hand-drawn animated feature made almost entirely by one artist over fourteen years, with its trailer. On solo animation, scope and painterly backgrounds.',
    keywords: 'hand-drawn animation, animated feature, solo animator, trailer, painterly, backgrounds',
    saved: [33],
  },
  {
    id: 'a52',
    url: 'https://www.youtube.com/watch?v=s_lBvsCFQrY',
    title: 'accepted animation portfolio walkthrough! | calarts, sva, accd, risd + more :D',
    creator: 'celine h',
    duration: '11:37',
    progress: 0.85,
    image: yti('s_lBvsCFQrY'),
    caption:
      'A walkthrough of an animation portfolio that was accepted at several art schools: life drawing, sketchbook pages, character design and short animations, and how it was ordered.',
    keywords: 'portfolio, animation portfolio, applications, life drawing, sketchbook, character design, art school',
    watched: [36],
    saved: [36],
    collections: ['Applications'],
  },
  {
    id: 'a53',
    url: 'https://www.cluster-london.com/illustration-artist-in-residence-learn-more-2026',
    title: 'ILLUSTRATION ARTIST IN RESIDENCE LEARN MORE 2026 — CLUSTER London',
    creator: 'Cluster London',
    source: 'Cluster London',
    date: '2026 round closed',
    excerpt: 'An illustration residency in London; the 2026 round asked for a short bio, statement and goals.',
    caption:
      'The page for an illustration artist-in-residence programme in London, with what applicants send: a short bio, an artist statement and what they want from the residency. The 2026 round is closed; a model for next year’s application.',
    keywords: 'illustration residency, artist in residence, London, open call, application, artist statement, bio',
    saved: [38],
    collections: ['Applications'],
  },
  {
    id: 'a54',
    url: 'https://www.theartnewspaper.com/2023/11/13/how-tiktok-coaches-art-world-institutions-to-go-viral',
    title: 'How TikTok coaches art world institutions to go viral',
    creator: 'The Art Newspaper',
    source: 'The Art Newspaper',
    date: 'Nov 13, 2023',
    image: 'https://cdn.sanity.io/images/cxgd3urn/production/23e7de2d924baab0b5928aefe77bbd0555f6c466-3540x1602.jpg?rect=435,0,2670,1602&w=1200&h=720&q=85&fit=crop&auto=format',
    excerpt: 'How museums learned to make short videos about their collections.',
    caption:
      'A report on how museums and galleries work with TikTok to make short videos about paintings and collections, and what makes them spread. Museums on social media and art videos.',
    keywords: 'museums, TikTok, social media, short videos, galleries, art world',
    saved: [47],
  },
  // Older.
  {
    id: 'a57',
    url: 'https://www.youtube.com/watch?v=ENYeIydLtWI',
    title: 'Rembrandt: The power of his self portraits | National Gallery',
    creator: 'The National Gallery',
    duration: '28:09',
    progress: 0.6,
    image: yti('ENYeIydLtWI'),
    caption:
      'A National Gallery talk on Rembrandt’s self-portraits: how he painted his own ageing face, light falling across it and thick paint in the highlights. Portraits, light and painting from life.',
    keywords: 'museum talk, Rembrandt, self-portrait, portrait painting, light, art history, National Gallery',
    watched: [45],
    collections: ['Figure drawing'],
  },
  {
    id: 'a58',
    url: 'https://www.youtube.com/watch?v=Ude15RmhjDs',
    title: 'What Makes an Artist? Grayson Perry in Conversation with Sarah Thornton | Tate Talks',
    creator: 'Tate',
    duration: '1:20:38',
    progress: 0.35,
    image: yti('Ude15RmhjDs'),
    caption:
      'A Tate talk with an artist and a writer about what makes someone an artist, art school, the art world and making a living. Long-form conversation to listen to while drawing.',
    keywords: 'museum talk, Tate Talks, artists, art school, art world, careers, conversation',
    watched: [52],
  },
  {
    id: 'a59',
    url: 'https://soundcloud.com/jazzhopcafe/a-peaceful-place-lofi-jazzhop-chillhop-mix',
    title: 'a peaceful place. [lofi / jazzhop / chillhop mix]',
    creator: 'The Jazz Hop Café',
    caption: 'A lo-fi jazz hop and chillhop mix on SoundCloud, slow and instrumental. Music to work to during long drawing sessions.',
    keywords: 'lo-fi, jazz hop, chillhop, instrumental mix, music to work to, soundcloud',
    watched: [55, 70],
    collections: ['Work music'],
  },
  {
    id: 'a60',
    url: 'https://www.instagram.com/reel/Ct6i-8hOlkG/',
    title: 'Meet floral artist Harriet Parry! 💐',
    creator: 'tate',
    caption:
      'A Tate reel following a floral artist who buys a postcard at every exhibition and finds flower shapes, lines and textures in paintings. Looking at paintings for colour and form, and collecting references.',
    keywords: 'Tate, flowers, postcards, looking at paintings, references, colour, texture',
    saved: [64],
  },
  {
    id: 'a61',
    url: 'https://www.itsnicethat.com/articles/thomas-merceron-animation-project-160725',
    title: 'Animation is breathing new life into Thomas Merceron’s soft grainy scenes',
    creator: 'It’s Nice That',
    source: 'It’s Nice That',
    date: 'Jul 16, 2025',
    image: 'https://m.itsnicethat.com/original_images/Screenshot_2025-07-14_at_17.06.46.png?class=w1440',
    excerpt: 'An illustrator moves his soft, grainy scenes into animation.',
    caption:
      'A feature on an illustrator who began animating his soft, grainy illustrated scenes, keeping their texture and muted colour in motion. Grain, texture and limited palettes in animation.',
    keywords: 'animation, illustration, grain, texture, soft colour, muted palette, animated illustration',
    saved: [72],
    collections: ['Degree film refs'],
  },
  {
    id: 'a62',
    url: 'https://vimeo.com/1169458024',
    title: 'JOUR DE VENT',
    creator: 'École des Nouvelles Images',
    duration: '6:30',
    image: vmi('2128220288-f87baab2432f6cf32f54c76460749dbad69c3fcedae388cb2e4ca1aa30176172'),
    caption:
      'A student graduation film from an animation school in which a strong gust of wind upsets an ordinary day. Student animated short film, weather, staging and comic timing.',
    keywords: 'student film, graduation film, animated short film, hand-drawn animation, wind, timing, vimeo',
    watched: [80],
    liked: [80],
    collections: ['Degree film refs'],
  },
];

/** What a search finds outside their history. */
const OUTSIDE: EmbedItem[] = [
  {
    id: 'o1',
    url: 'https://vimeo.com/1195692931',
    title: 'Hyperborea',
    duration: '1:05',
    image: vmi('2161652475-a0c33f19d6c41b845b5c7f3f1f5f757504a7855161c4b0f78c50a26c52b7b31c'),
  },
  {
    id: 'o2',
    url: 'https://www.thisiscolossal.com/2026/10/gaia-alari-animation/',
    title: 'Gaia Alari’s Lilting Animations are Drawn Frame by Frame',
    source: 'Colossal',
    date: 'Oct 2026',
    image: 'https://www.thisiscolossal.com/wp-content/uploads/2026/10/alari-3.gif',
    excerpt: 'Soft, frame-by-frame drawn animations with grainy colour and gentle motion.',
  },
  {
    id: 'o3',
    url: 'https://vimeo.com/1165756208',
    title: 'Strange Light',
    duration: '1:00',
    image: vmi('2123154973-7f917db7e6edfade60d4940ca3d402ff816b81880529766f8a45b4cc9cd1bca6'),
  },
  {
    id: 'o4',
    url: 'https://www.youtube.com/watch?v=Hup0lsrY07I',
    title: 'Getting SCHOOLED By A Ghibli Background Artist',
    duration: '38:12',
    image: yti('Hup0lsrY07I'),
  },
  {
    id: 'o5',
    url: 'https://press.moma.org/film-media/itsalive/',
    title: 'It’s Alive! A Century of Animation from the Collection',
    source: 'MoMA',
    date: 'From Aug 1, 2026',
    excerpt: 'A century of animation drawings and films from MoMA’s collection.',
  },
  {
    id: 'o6',
    url: 'https://www.cartoonbrew.com/shorts/axolodyssey-jon-desnk-studio-fresco-260171.html',
    title: '‘Axolodyssey’: BTS And An Exclusive Clip From The Indie Short',
    source: 'Cartoon Brew',
    date: 'Apr 2026',
    image: 'https://www.cartoonbrew.com/wp-content/uploads/2026/04/Axolodyssey-Head.jpg',
    excerpt: 'Behind the scenes of an independent animated short, with a clip.',
  },
  {
    id: 'o7',
    url: 'https://motionographer.com/2026/07/27/practice-makes-magic-the-human-hands-behind-chikaboom/',
    title: 'Practice Makes Magic: The Human Hands Behind ChikaBOOM!',
    source: 'Motionographer',
    date: 'Jul 27, 2026',
    image: 'https://i0.wp.com/motionographer.com/wp-content/uploads/2026/07/Chikaboom-Still-1.jpg?fit=1200%2C675&quality=89&ssl=1',
    excerpt: 'The hand-drawn craft behind a short animated film.',
  },
  {
    id: 'o8',
    url: 'https://hyperallergic.com/deepen-your-creative-practice-at-vermont-studio-center-2/',
    title: 'Deepen Your Creative Practice at Vermont Studio Center',
    source: 'Hyperallergic',
    date: 'Aug 2026',
    image: 'https://storage.ghost.io/c/51/f8/51f871d8-b6be-4a73-b958-0ca4fff0110a/content/images/size/w1200/2026/08/Aerial-VSC-Campus-2400x1350.jpg',
    excerpt: 'A residency for artists and writers in Vermont, with sessions through 2027.',
  },
];

/** The newest time anything was done with an item, in days ago. */
const newest = (i: DemoItem) => Math.min(...[...(i.watched ?? []), ...(i.saved ?? []), ...(i.liked ?? []), ...(i.shared ?? [])]);

function build(): DemoData {
  const library = [...LIBRARY].sort((a, b) => newest(a) - newest(b));
  const byId = new Map(library.map((i) => [i.id, i]));
  const it = (id: string): DemoItem => {
    const item = byId.get(id);
    if (!item) throw new Error(`No library item ${id}`);
    return item;
  };
  const s = (...ids: string[]) => ids.map((id) => source(it(id)));
  const bm = (id: string): BoardMedia => {
    const i = it(id);
    return {
      url: i.url,
      title: i.title,
      itemId: i.id,
      ...(i.image ? { image: i.image } : {}),
      ...(i.source ? { source: i.source } : {}),
      ...(i.duration ? { duration: i.duration } : {}),
      ...(i.views ? { views: i.views } : {}),
    };
  };

  /* ---------------------------------------------------------------- Workspace */

  const projects = [
    project('degree', 'Degree show film', 70, {
      description: 'A 90-second hand-drawn short about a first winter swim at an outdoor lido, for the degree show in June',
      instructions:
        'This is my degree film: hand-drawn, animated in Procreate Dreams, composited in Blender with Grease Pencil. Point me to the films and tutorials I’ve saved before anything new, keep it practical, and remember the interim crit is about the animatic and the colour script.',
    }),
    project('portfolio', 'Portfolio and applications', 60, {
      description: 'Getting a summer residency or fellowship, and a portfolio that shows drawing and moving image',
      instructions: 'I’m a second-year student. Be honest about whether I’m eligible for something before telling me how to apply, and always give the deadline in UK time.',
    }),
    project('sketchbook', 'Sketchbook practice', 90, {
      description: 'Daily drawing, life drawing and gesture practice',
      instructions: 'Keep suggestions short enough to do before class. Ten minutes is a good default.',
    }),
    project('colour', 'Colour and light studies', 45, {
      description: 'Gouache studies, shadow colours and colour scripts',
      instructions: 'Explain with a painting I can try in one sitting, then point me to what I’ve saved on it.',
    }),
    project('exhibitions', 'Exhibitions to see (London)', 30, {
      pinned: false,
      description: 'Shows I want to get to, free or student-priced first',
    }),
    project('freelance', 'Freelance commissions', 160, {
      pinned: false,
      archivedAt: daysAgo(55),
      description: 'Small illustration jobs: a zine cover, a band poster, a café menu',
    }),
  ];

  const chats: ChatRecord[] = [
    chat('art_c1', 'Colour script for the lido scenes', 'degree', 0.4),
    chat('art_c2', 'Walk cycle that doesn’t float', 'degree', 6),
    chat('art_c3', 'Procreate Dreams or Grease Pencil for the film', 'degree', 12),
    scroll('art_s2', 'hand-drawn animated short films', 'degree', 7),
    boardChat('art_b1', 'Degree show moodboard', 'degree', 1),
    chat('art_c4', 'Which residencies can a second-year apply to', 'portfolio', 1.5),
    chat('art_c5', 'Portfolio order for the summer applications', 'portfolio', 20),
    scroll('art_s4', 'residency open calls', 'portfolio', 1.6),
    boardChat('art_b2', 'Residency application map', 'portfolio', 1.2),
    chat('art_c6', 'Ten-minute gesture warm-up', 'sketchbook', 11),
    scroll('art_s3', 'gesture drawing figure poses', 'sketchbook', 11.5),
    boardChat('art_b3', 'Figure drawing references', 'sketchbook', 10),
    chat('art_c7', 'Gouache keeps going chalky', 'colour', 14),
    scroll('art_s1', 'gouache painting process', 'colour', 14.3),
    chat('art_c8', 'December exhibition plan', 'exhibitions', 3),
    chat('art_c9', 'Invoice wording for the zine cover', 'freelance', 70),
    // Recents: not in a project.
    chat('art_r1', 'Open calls closing before Christmas', null, 1.3, ['rule']),
    chat('art_r2', 'Shadow colours on skin', null, 2.7, ['board']),
    chat('art_r3', 'Podcasts for long inking sessions', null, 9),
    chat('art_r4', 'Short films to study for timing', null, 7.3, ['rule', 'board']),
  ];

  const context = [
    ctx('dx1', 'degree', 'Cold Water: treatment.md', 40, {
      text: '# Cold Water (working title)\n\n90 seconds, hand-drawn, no dialogue.\n\nA swimmer walks out to an outdoor lido on the first frosty morning of winter, hesitates at the edge, and gets in. The film is the hesitation.\n\n## Look\n\n- Cold teal water, steel-blue sky, frost on the tiles\n- One warm light: the sodium lamp over the changing rooms\n- Grainy pencil line, flat colour, no gradients\n\n## Sound\n\nBreath, water, a radio somewhere. No music until she’s in.\n',
    }),
    ctx('dx2', 'degree', 'Animatic', 25, { kind: 'folder' }),
    ctx('dx3', 'degree', 'Shot list v3.md', 9, {
      parentId: 'dx2',
      text: '# Shot list v3\n\n1. Wide: the lido at dawn, steam on the water (4s)\n2. Feet on frosty tiles (2s)\n3. Walk to the edge, tracking (6s): **walk still floats**\n4. Toes at the edge, hold (3s)\n5. Close-up: breath (2s)\n6. The jump (1.5s)\n7. Underwater, everything goes quiet (5s)\n8. Surfacing, warm light hits the water (4s)\n',
    }),
    ctx('dx4', 'degree', 'Animatic notes.txt', 8, {
      parentId: 'dx2',
      text: 'Tutor at the last check-in: the hold at the edge is the film, make it longer. Cut shot 2 if it slows the opening. Try the surfacing shot warmer.',
    }),
    ctx('dx5', 'degree', 'Storyboard pages.pdf', 18, { parentId: 'dx2', size: 3_481_600, mime: 'application/pdf' }),
    ctx('px1', 'portfolio', 'Artist statement (draft)', 6, {
      kind: 'text',
      text: 'I draw people in small, cold, ordinary moments: waiting for a bus, standing at the edge of a pool. I work between sketchbook drawing, gouache and hand-drawn animation, and I’m interested in how long a hesitation can be held before something moves.',
    }),
    ctx('px2', 'portfolio', 'CV 2026.pdf', 22, { size: 184_320, mime: 'application/pdf' }),
    ctx('cx1', 'colour', 'Palette notes.md', 15, {
      text: '# Palette notes\n\n- Shadows take the sky’s colour: cool blue outdoors, never just darker\n- Gouache: mix darks from colour, not black. Too much white = chalky\n- For the lido: teal, steel blue, frost white, sodium orange, ink\n',
    }),
    ctx('sx1', 'sketchbook', 'Life drawing log.md', 4, {
      text: '# Life drawing log\n\n| Week | Poses | Note |\n| --- | --- | --- |\n| 1 | 30 × 1 min | Too stiff; start from the line of action |\n| 2 | 20 × 2 min | Better rhythm in the legs |\n| 3 | 10 × 5 min | Hands still guessed |\n',
    }),
  ];

  /* ---------------------------------------------------------------- Chat turns */

  const messages: Record<string, StoredTurn[]> = {
    art_c1: [
      turn(
        'art_c1',
        1,
        'Help me plan a colour script for the lido film before Thursday’s crit',
        0.4,
        [
          para(
            'Your treatment already has the shape of a colour script: everything cold until the swimmer is in the water, then one warm light. That’s a single turn, which is exactly what the short colour scripts you saved are built around.',
            [personal('Your treatment: “one warm light: the sodium lamp over the changing rooms”', true)],
            s('a39', 'a40'),
          ),
          para(
            'I’d paint it as eight thumbnails, one per shot in your shot list, no bigger than a playing card. Start in values only, as the colour-script tutorial you saved does, then lay in four colours: steel blue for the sky, teal for the water, frost white, and the sodium orange you keep for shot 8.',
            s('a40'),
            [personal('Shot list v3')],
          ),
          para(
            'For the water, look again at the sea in the Luca colour script and the ripples in DUCKS. Both keep the water flat and let the light do the work, which suits your grainy, no-gradient look. The Pantone article you saved this morning is a handy check on how far a teal can push before it reads as a swimming-pool cliché.',
            s('a39'),
            s('a23'),
            s('a01'),
          ),
          itemCard('c1-luca', it('a39')),
          step('c1-cal', 'Checking your calendar', 1.4, 'google-calendar'),
          para(
            'Your interim crit is on Thursday at 10:00. If you do the value pass tonight and the colour pass tomorrow, you’ll have a day to make the strip into one image for the crit board.',
            [personal('Interim crit, Thursday 10 December')],
          ),
        ],
        [
          ['Reading your treatment and shot list', 1.3],
          ['Looking through 9 saved colour and film references', 1.6],
        ],
      ),
      turn(
        'art_c1',
        2,
        'Should the underwater shot change colour too?',
        0.4,
        [
          para(
            'Yes, but by value more than hue. Underwater is the quiet moment in your sound notes, so drop the contrast right down: the teal goes darker and greyer, the frost white disappears, and nothing is warm. Then shot 8 surfaces into the brightest, warmest frame in the film.',
            [personal('Your treatment: “No music until she’s in”', true)],
          ),
          para(
            'That gives your strip one dip and one rise, which reads clearly from across a crit room. Shadow colour works the same way in the Marco Bucci lesson you watched a couple of nights ago: the shadow side borrows the colour around it.',
            s('a10'),
          ),
        ],
        [['Thinking', 1.2]],
      ),
    ],
    art_c2: [
      turn(
        'art_c2',
        1,
        'My swimmer’s walk to the edge looks like she’s floating. What am I missing?',
        6,
        [
          para(
            'A floating walk almost always means the down pose is missing or too shallow: the body never drops after the foot lands, so there’s no weight. It’s the first thing the walk-cycle lesson you watched twice last night points out.',
            s('a20'),
          ),
          para(
            'Try this on shot 3: keep your contact poses, add a down pose two frames after each contact where the hips drop and the knee bends, and let the head dip with them. On frosty tiles she’d also take shorter steps and keep her arms in, which adds hesitation for free.',
            s('a20', 'a21'),
          ),
          para(
            'Slow in and slow out matters too: ease into each contact rather than spacing the frames evenly. The 12 principles video covers it at about the eight-minute mark, and you’d stopped just after it.',
            s('a21'),
          ),
          itemCard('c2-walk', it('a20')),
        ],
        [
          ['Reading your shot list', 0.9],
          ['Looking through your saved animation tutorials', 1.5],
        ],
      ),
      turn('art_c2', 2, 'How many frames for the hold at the edge?', 6, [
        para(
          'Your tutor asked for it longer, and your animatic has it at three seconds. At 12 frames a second, I’d animate it as 48 frames (four seconds) but not as a still: add a small breath every 16 frames so it stays alive.',
          [personal('Animatic notes: “the hold at the edge is the film, make it longer”', true)],
        ),
        para(
          'Paper Trail, which you watched last week, holds shots far longer than that and stays alive on very small movements. It’s worth watching just for its holds.',
          s('a08'),
        ),
      ]),
    ],
    art_c3: [
      turn(
        'art_c3',
        1,
        'Should I animate the film in Procreate Dreams or Blender Grease Pencil?',
        12,
        [
          para(
            'Both, for different parts. Draw the animation in Procreate Dreams: you already know it, you finished nearly all of the class you saved, and drawing on the iPad is fastest for a grainy pencil line.',
            s('a18'),
          ),
          para(
            'Then bring the frames into Blender for the shots with camera moves, like the tracking walk in shot 3 and the underwater shot. Grease Pencil can hold your drawings on layers in a 3D scene, so the camera can move past the frosty railings without redrawing them. The basics video you started covers it; skip ahead to the camera part, which is the bit you need.',
            s('a19'),
          ),
          itemCard('c3-gp', it('a19')),
          para('Keep it to one tool per job, so a missed deadline isn’t spent learning software.', [personal('Your degree film instructions')]),
        ],
        [['Looking through your saved tutorials', 1.4]],
      ),
    ],
    art_c4: [
      turn(
        'art_c4',
        1,
        'Which of the residencies I saved can a second-year actually apply to?',
        1.5,
        [
          para('Of the four I found in what you saved, one is clearly open to you, one probably isn’t, and two are worth watching for next year.'),
          para(
            'The Sony Future Filmmaker Awards has a student category and an animation category, and it’s free to enter. It closes on 15 December, so your first-year short could go in now.',
            s('a06'),
          ),
          para(
            'The Ox-Bow Summer Fellowship is the summer residency you were hoping for, but it asks for senior BFA students, MFA students or artists with comparable experience. As a second-year in a three-year course you’re a year early, so I’d write to them before spending time on it. It closes on 7 January.',
            s('a07'),
            [personal('“A summer residency or fellowship before third year”', true)],
          ),
          para(
            'The Cluster London illustration residency and Film London’s FLAMIN Animations scheme both suit you, but their 2026 rounds are closed. Your draft statement already fits Cluster’s 100-word limit.',
            s('a53'),
            s('a45'),
            [personal('Artist statement (draft)')],
          ),
          itemCard('c4-sony', it('a06')),
          step('c4-cal', 'Checking your calendar', 1.2, 'google-calendar'),
          para('Nothing is booked on the evening of the 13th. Want me to block it out for the Sony entry?'),
        ],
        [
          ['Reading 6 open calls you saved', 1.8],
          ['Checking each one’s eligibility and deadline', 1.6],
        ],
      ),
    ],
    art_c6: [
      turn(
        'art_c6',
        1,
        'Give me a ten-minute gesture warm-up for before life class',
        11,
        [
          para(
            'Two minutes of 30-second poses from your Pinterest board, drawing only the line of action. Then four one-minute poses with the sixteen-line method from the Proko lesson you saved. Finish with one four-minute pose where you’re only allowed big shapes, as in the short you liked.',
            s('a31'),
            s('a28', 'a30'),
          ),
          para('Your log says the legs got better in week two but hands are still guessed. Leave hands out of the warm-up entirely; it’s about rhythm.', [
            personal('Life drawing log'),
          ]),
        ],
        [['Reading your life drawing log', 0.8]],
      ),
    ],
    art_c7: [
      turn(
        'art_c7',
        1,
        'Why does my gouache keep going chalky?',
        14,
        [
          para(
            'Almost always from too much white in the mix. Gouache dries lighter and duller than it looks wet, so a colour mixed with white to lighten it goes pale and flat. Both gouache tutorials you watched today mention it.',
            s('a34', 'a35'),
          ),
          para(
            'Try one small study: paint the same teal swatch three ways. Lighten one with white, one with water on white paper, and one with a lighter blue. The last two keep their colour. Then glaze your darks from colour rather than adding black.',
            [personal('Palette notes: “Too much white = chalky”', true)],
          ),
          itemCard('c7-gouache', it('a34')),
        ],
        [['Looking through your gouache saves', 1.2]],
      ),
      turn('art_c7', 2, 'And when it lifts when I paint over it?', 14, [
        para(
          'That’s gouache re-wetting: each layer softens the one under it. Load the brush with thicker paint, use less water and make one confident stroke rather than scrubbing. The frog process video you saved does exactly that over its underpainting.',
          s('a36'),
          s('a35'),
        ),
      ]),
    ],
    art_c8: [
      turn(
        'art_c8',
        1,
        'Plan which exhibitions I can get to this month',
        3,
        [
          step('c8-cal', 'Checking your calendar', 1.5, 'google-calendar'),
          para('You saved five shows. Two close soonest, so I’d put them first.'),
          para(
            'The Drawing Year end-of-year show is free and only open until 19 December. Four hundred drawings by people just a few years ahead of you; go with your sketchbook on a weekday after class.',
            s('a16'),
          ),
          para(
            'Frida at Tate Modern runs until 3 January and you’ve booked Saturday the 12th. Renoir at the National Gallery is on until the end of January, and its Friday evenings are pay-what-you-wish.',
            s('a13'),
            s('a17'),
            [personal('Your calendar: Frida, Saturday 12 December')],
          ),
          para(
            'Tove Jansson at the Quentin Blake Centre and the Es Devlin retrospective at the Design Museum both run into spring, so they can wait until January.',
            s('a15'),
            s('a14'),
          ),
          itemCard('c8-rds', it('a16')),
        ],
        [['Reading 5 exhibitions you saved', 1.2]],
      ),
    ],
    art_r1: [
      turn(
        'art_r1',
        1,
        'Which open calls close before Christmas?',
        1.3,
        [
          para(
            'Of what you saved, only the Sony Future Filmmaker Awards closes before Christmas, on 15 December. Colossal’s December list has a few more with December deadlines, but most are for painters, sculptors or US artists.',
            s('a06'),
            s('a04'),
          ),
          para('The Ox-Bow Summer Fellowship closes on 7 January.', s('a07')),
          para('Want these on your calendar automatically? I can put every open call you save on it a week before it closes.'),
        ],
        [['Reading the open calls you saved', 1.3]],
      ),
      turn('art_r1', 2, 'Yes, a week before', 1.3, [
        step('r1-cal', 'Adding a rule for your calendar', 1.1, 'google-calendar'),
        para('Done. “Open call deadlines” will put each open call or residency you save on your calendar seven days before it closes, starting with Sony on 8 December.'),
      ]),
    ],
    art_r2: [
      turn(
        'art_r2',
        1,
        'Why do shadows on skin look green or blue in some paintings?',
        2.7,
        [
          para(
            'Because shadows take their colour from what lights them. Out of direct light, skin is lit by the sky and by surfaces around it, so a shadow can lean blue outdoors or green beside foliage. The Marco Bucci lesson you watched earlier today is all about this.',
            s('a10', 'a11'),
          ),
          para('Look at the Rembrandt talk you saved, too: his shadows stay warm because his rooms were lit by warm light. Same rule, opposite result.', s('a57')),
          itemCard('r2-bucci', it('a11')),
        ],
        [['Looking through your colour and light saves', 1.3]],
      ),
    ],
    art_r4: [
      turn(
        'art_r4',
        1,
        'Which short films should I study for timing?',
        7.3,
        [
          para(
            'Start with the three you’ve watched most recently. Paper Trail for holds, DUCKS for water and small movements, and Busy Bodies for crowds. All are on Vimeo and under fifteen minutes.',
            s('a08', 'a23', 'a22'),
          ),
          para('Jour de Vent is a graduation film, so it’s the closest to the scale of yours.', s('a62')),
          itemCard('r4-ducks', it('a23')),
        ],
        [['Looking through films you’ve watched', 1.4]],
      ),
    ],
  };

  // Each chat with turns was last touched at its last turn.
  for (const c of chats) {
    const turns = messages[c.id];
    if (turns?.length) c.updatedAt = turns[turns.length - 1].at;
  }

  const workspace: WorkspaceSnapshot = { projects, chats, context };
  const linked = (id: string): LinkedChat => {
    const c = chats.find((x) => x.id === id);
    if (!c) throw new Error(`No chat ${id}`);
    return { id, title: c.title };
  };

  /* ---------------------------------------------------------------- Boards */

  const boards = [
    board(
      'art_b1',
      [
        { id: 'f1', kind: 'frame', name: 'The look', x: 40, y: 40, w: 1100, h: 520 } as Draft,
        media('m1', 80, 110, 330, 220, bm('a39'), { parentId: 'f1', rotation: -1.5, label: 'Colour turns once' }),
        media('m2', 440, 120, 330, 220, bm('a23'), { parentId: 'f1', rotation: 1, label: 'Flat water' }),
        media('m3', 800, 110, 300, 280, bm('a01'), { parentId: 'f1', rotation: -0.8 }),
        media('m4', 80, 360, 330, 180, bm('a08'), { parentId: 'f1', label: 'Long holds' }),
        text('t1', 450, 410, 620, 100, 'Everything cold until she’s in. One warm light, and only in the last shot.', NOTE, { parentId: 'f1' }),
        { id: 'g1', kind: 'group', x: 1220, y: 60, w: 64, h: 320, label: 'Lido palette' } as Draft,
        shape('sw1', 'rect', 1220, 60, 64, 64, { fill: '#4b6a86' }, { parentId: 'g1' }),
        shape('sw2', 'rect', 1220, 124, 64, 64, { fill: '#2f8f8a' }, { parentId: 'g1' }),
        shape('sw3', 'rect', 1220, 188, 64, 64, { fill: '#e7eef0' }, { parentId: 'g1' }),
        shape('sw4', 'rect', 1220, 252, 64, 64, { fill: '#e08a3c' }, { parentId: 'g1' }),
        shape('sw5', 'rect', 1220, 316, 64, 64, { fill: '#1f2430' }, { parentId: 'g1' }),
        media('m5', 1340, 60, 200, 340, bm('a47'), { rotation: 2, label: 'Animatic pace' }),
        shape('k1', 'rect', 80, 640, 260, 120, { fill: '#fdf0c4', radius: 14, fontSize: 15 }, { text: 'Shot 4: toes at the edge. Hold 48 frames, breathe every 16' }),
        shape('k2', 'diamond', 420, 630, 220, 140, { fill: '#e3eef2', fontSize: 14 }, { text: 'Grain or clean line?' }),
        shape('k3', 'ellipse', 720, 650, 190, 110, { fill: 'none', stroke: '#58463c', strokeWidth: 1.5, fontSize: 14 }, { text: 'Interim crit, Thu 10:00' }),
        text('t2', 980, 640, 320, 100, 'The grain in the It’s Nice That piece is what I want, not clean vector line.', NOTE),
        media('m6', 980, 780, 320, 260, bm('a50'), { rotation: -1 }),
        { id: 'c1', kind: 'collection', name: 'Timing references', x: 1380, y: 640, w: 260, h: 250 } as Draft,
        media('c1a', 1380, 640, 300, 220, bm('a20'), { parentId: 'c1' }),
        media('c1b', 1380, 640, 300, 220, bm('a21'), { parentId: 'c1' }),
        media('c1c', 1380, 640, 300, 220, bm('a22'), { parentId: 'c1' }),
        {
          id: 'q1',
          kind: 'comment',
          x: 560,
          y: 600,
          w: 0,
          h: 0,
          thread: [{ by: 'user', text: 'Ask at the crit whether grain on every frame is too much for 90 seconds.', at: at(1) }],
        } as Draft,
      ],
      [
        { id: 'l1', from: 'g1', to: 'f1', label: 'palette for it' },
        { id: 'l2', from: 'm4', to: 'k1', label: 'hold like this' },
        { id: 'l3', from: 'k2', to: 't2', arrow: 'end' },
        { id: 'l4', from: 't2', to: 'm6' },
        { id: 'l5', from: 'k1', to: 'k3', arrow: 'end', label: 'by Thursday' },
        { id: 'l6', from: 'c1a', to: 'k1' },
        { id: 'l7', from: 'c1b', to: 'k1' },
        { id: 'l8', from: 'c1c', to: 'k1' },
      ],
    ),
    board(
      'art_b2',
      [
        text('h0', 60, 30, 600, 44, 'Summer 2027: where to apply', { font: 'serif', fontSize: 26, color: 'var(--sd-strong)' }),
        { id: 'f1', kind: 'frame', name: 'Open now', x: 40, y: 100, w: 1060, h: 420 } as Draft,
        media('m1', 80, 160, 300, 280, bm('a06'), { parentId: 'f1', label: 'Closes 15 Dec' }),
        media('m2', 410, 160, 300, 280, bm('a07'), { parentId: 'f1', rotation: 1, label: 'Closes 7 Jan' }),
        media('m3', 740, 160, 320, 280, bm('a04'), { parentId: 'f1', rotation: -1 }),
        { id: 'f2', kind: 'frame', name: 'Next round', x: 40, y: 600, w: 760, h: 400 } as Draft,
        media('m4', 80, 660, 300, 280, bm('a53'), { parentId: 'f2', label: 'Watch for 2027' }),
        media('m5', 420, 660, 340, 200, bm('a45'), { parentId: 'f2' }),
        shape('d1', 'diamond', 900, 620, 240, 150, { fill: '#fdf0c4', fontSize: 14 }, { text: 'Second-years eligible?' }),
        shape('k1', 'rect', 1200, 140, 240, 110, { fill: '#fdf0c4', radius: 14, fontSize: 15 }, { text: 'Statement: 100 words, no jargon' }),
        shape('k2', 'rect', 1200, 290, 240, 110, { fill: '#fdf0c4', radius: 14, fontSize: 15 }, { text: 'Reel: 60 seconds, best shot first' }),
        shape('k3', 'ellipse', 1200, 450, 220, 120, { fill: 'none', stroke: '#58463c', strokeWidth: 1.5, fontSize: 14 }, { text: 'Email Ox-Bow first' }),
        text('t1', 900, 820, 360, 110, 'If Ox-Bow says no, put the time into the Sony entry and the degree film instead.', NOTE),
        { id: 'c1', kind: 'collection', name: 'Portfolio examples', x: 1320, y: 640, w: 260, h: 250 } as Draft,
        media('c1a', 1320, 640, 300, 220, bm('a52'), { parentId: 'c1' }),
        media('c1b', 1320, 640, 300, 220, bm('a43'), { parentId: 'c1' }),
        { id: 'q1', kind: 'comment', x: 1150, y: 600, w: 0, h: 0, thread: [{ by: 'user', text: 'Does a first-year short count for the student category?', at: at(1.2) }] } as Draft,
      ],
      [
        { id: 'l1', from: 'm2', to: 'd1', label: 'senior BFA only?' },
        { id: 'l2', from: 'd1', to: 'k3', arrow: 'end' },
        { id: 'l3', from: 'd1', to: 't1', arrow: 'end', label: 'if not' },
        { id: 'l4', from: 'm1', to: 'k2', label: 'needs' },
        { id: 'l5', from: 'm4', to: 'k1', label: 'needs' },
        { id: 'l6', from: 'c1a', to: 'k2' },
        { id: 'l7', from: 'c1b', to: 'k2' },
      ],
    ),
    board(
      'art_b3',
      [
        { id: 'f1', kind: 'frame', name: 'Gesture', x: 40, y: 40, w: 980, h: 460 } as Draft,
        media('m1', 80, 100, 320, 220, bm('a28'), { parentId: 'f1', rotation: -1 }),
        media('m2', 430, 110, 320, 220, bm('a29'), { parentId: 'f1', rotation: 1 }),
        media('m3', 780, 80, 200, 340, bm('a30'), { parentId: 'f1', label: 'Big shapes' }),
        text('t1', 80, 360, 640, 90, 'Line of action first. Then the torso as one shape. Hands last, or not at all.', NOTE, { parentId: 'f1' }),
        { id: 'f2', kind: 'frame', name: 'From the galleries', x: 40, y: 580, w: 980, h: 440 } as Draft,
        media('m4', 80, 640, 200, 340, bm('a33'), { parentId: 'f2', rotation: -2, label: 'Dancers in pastel' }),
        media('m5', 320, 640, 200, 340, bm('a32'), { parentId: 'f2', rotation: 1.5 }),
        media('m6', 560, 660, 420, 260, bm('a57'), { parentId: 'f2', label: 'Light on a face' }),
        media('m7', 1100, 60, 300, 260, bm('a31'), { rotation: 1.2 }),
        shape('k1', 'rect', 1100, 380, 280, 120, { fill: '#fdf0c4', radius: 14, fontSize: 15 }, { text: '30 × 30s, 4 × 1min, 1 × 4min' }),
        shape('k2', 'ellipse', 1100, 560, 220, 120, { fill: 'none', stroke: '#58463c', strokeWidth: 1.5, fontSize: 14 }, { text: 'Life class, Tue + Fri' }),
        { id: 'g1', kind: 'group', x: 1100, y: 740, w: 300, h: 64, label: 'Pencils' } as Draft,
        shape('p1', 'rect', 1100, 740, 100, 64, { fill: '#cfc8bd', fontSize: 13 }, { text: 'HB', parentId: 'g1' }),
        shape('p2', 'rect', 1200, 740, 100, 64, { fill: '#8e877d', fontSize: 13 }, { text: '4B', parentId: 'g1' }),
        shape('p3', 'rect', 1300, 740, 100, 64, { fill: '#3d3934', fontSize: 13, color: '#ffffff' }, { text: 'Charcoal', parentId: 'g1' }),
        { id: 'c1', kind: 'collection', name: 'Exhibitions with drawing', x: 1460, y: 60, w: 260, h: 250 } as Draft,
        media('c1a', 1460, 60, 300, 260, bm('a16'), { parentId: 'c1' }),
        media('c1b', 1460, 60, 300, 260, bm('a14'), { parentId: 'c1' }),
        {
          id: 'q1',
          kind: 'comment',
          x: 760,
          y: 470,
          w: 0,
          h: 0,
          thread: [{ by: 'user', text: 'Find me more dancers and swimmers in motion, not static poses.', at: at(10) }],
        } as Draft,
      ],
      [
        { id: 'l1', from: 'm7', to: 'k1', label: 'warm-up' },
        { id: 'l2', from: 'k1', to: 'k2', arrow: 'end' },
        { id: 'l3', from: 'm4', to: 'm1', label: 'same rhythm' },
        { id: 'l4', from: 'g1', to: 'k2' },
        { id: 'l5', from: 'c1a', to: 't1' },
        { id: 'l6', from: 'c1b', to: 't1' },
      ],
    ),
  ];

  /* ---------------------------------------------------------------- Personal context */

  const { ai, mine, inferred, chat: ev, throughDay, inDays } = contextKit();
  const session = (id: string) => ({ kind: 'session' as const, id });
  const calendar = (ref: string) => ({ kind: 'integration' as const, integration: 'google-calendar', ref });

  const lines: ContextLine[] = [
    ai('ctx_art_about1', 'about', 'Second-year illustration and animation student at an art school in London', 30, [ev('art_c5'), ev('art_c4')]),
    mine('ctu_art_about2', 'about', 'Left-handed; draws mostly in a pocket sketchbook and in Procreate', 40),
    ai('ctx_art_about3', 'about', 'Animates in Procreate Dreams and Blender Grease Pencil; paints in gouache', 12, [ev('art_c3'), ev('art_c7')]),
    ai('ctx_art_work1', 'working_toward', 'A 90-second hand-drawn degree film about a first winter swim at an outdoor lido', 20, [ev('art_c1'), ev('art_c2')]),
    mine('ctu_art_work2', 'working_toward', 'A summer residency or fellowship before third year', 25),
    ai('ctx_art_work3', 'working_toward', 'A portfolio of 12–15 pieces that shows both drawing and moving image', 20, [ev('art_c5')], inferred(0.7)),
    ai('ctx_art_work4', 'working_toward', 'Drawing from life every day, even for ten minutes', 11, [session('art_s3'), ev('art_c6')], inferred(0.65)),
    ai('ctx_art_now1', 'right_now', 'Interim crit on Thursday 10 December: the animatic and colour script are due', 0.4, [calendar('event:interim-crit'), ev('art_c1')], {
      expiresAt: throughDay(6),
    }),
    ai('ctx_art_now2', 'right_now', 'Entering the Sony Future Filmmaker Awards, which close on 15 December', 1.5, [ev('art_c4'), ev('art_r1')], { expiresAt: throughDay(11) }),
    ai('ctx_art_now3', 'right_now', 'Seeing Frida at Tate Modern on Saturday 12 December', 3, [calendar('event:frida-tate'), ev('art_c8')], { expiresAt: throughDay(8) }),
    ai('ctx_art_now4', 'right_now', 'Saving more open calls than usual, looking for ones that take second-years', 1.6, [session('art_s4'), ev('art_r1')], {
      expiresAt: inDays(40),
      ...inferred(0.7),
    }),
    ai('ctx_art_int1', 'interests', 'Hand-drawn animated shorts, especially soft, grainy ones', 7, [session('art_s2'), ev('art_r4')]),
    ai('ctx_art_int2', 'interests', 'Colour and light: shadow colours, warm light against cool', 0.4, [ev('art_r2'), ev('art_c1')]),
    ai('ctx_art_int3', 'interests', 'Museum talks and art history podcasts while inking', 9, [ev('art_r3')], inferred(0.6)),
    mine('ctu_art_int4', 'interests', 'Picture books, and Moomin-era illustration', 30),
    ai('ctx_art_pref1', 'preferences', 'One clear next step rather than a list of options', 14, [ev('art_c7'), ev('art_c2')], inferred(0.75)),
    mine('ctu_art_pref2', 'preferences', 'Free or student-priced exhibitions first', 28),
    ai('ctx_art_pref3', 'preferences', 'Crits, visits and deadlines go in Google Calendar', 9, [calendar('calendar:primary')]),
    mine('ctu_art_pref4', 'preferences', 'Don’t suggest paid courses or software subscriptions', 35),

    // Project memory: read by that project's chats.
    ai('ctx_art_deg1', 'working_toward', 'Palette: cold teal water, steel-blue sky, one warm sodium light from the changing rooms', 0.4, [ev('art_c1')], { projectId: 'degree' }),
    ai('ctx_art_deg2', 'right_now', 'The walk to the edge floats; adding down poses to shot 3', 6, [ev('art_c2')], { projectId: 'degree' }),
    mine('ctu_art_deg3', 'preferences', 'Animate in Procreate Dreams, composite in Blender', 12, { projectId: 'degree' }),
    ai('ctx_art_port1', 'about', 'Ox-Bow asks for senior BFA students; a second-year may need to ask first', 1.5, [ev('art_c4')], { projectId: 'portfolio', ...inferred(0.6) }),
    ai('ctx_art_col1', 'preferences', 'Gouache goes chalky with too much white; lighten with water or a lighter colour', 14, [ev('art_c7')], { projectId: 'colour' }),
    mine('ctu_art_sk1', 'preferences', 'Ten-minute gesture warm-up before every life class', 11, { projectId: 'sketchbook' }),
  ];

  const personalContext: ContextSnapshot = {
    lines,
    userInput: {
      markdown:
        'I learn by doing, so give me **one thing to try** and then point me to what I’ve already saved.\n\nI’m a student: free and cheap first. When something has a deadline, give the date and time in UK time.',
      version: 2,
      updatedAt: at(18),
    },
    neverMention: [{ id: 'nvm_art_1', text: 'the freelance client who paid late', createdAt: at(50) }],
    suggestions: [
      {
        id: 'sug_art_1',
        lineId: 'ctu_art_work2',
        op: 'update',
        text: 'A summer residency or fellowship before third year, or a funded film entry if I’m too early',
        evidence: [ev('art_c4')],
        by: 'chat',
        at: at(1.4),
      },
    ],
    settings: DEFAULT_CONTEXT_SETTINGS,
    seenAt: at(1),
  };

  /* ---------------------------------------------------------------- History */

  const LATE: string[] = Array.from({ length: 34 }, (_, k) => ['a18', 'a19', 'a20', 'a47', 'a21', 'a20', 'a22', 'a23', 'a24', 'a62', 'a30', 'a11'][k % 12]);

  const plan: HistoryPlan[] = [
    {
      daysAgo: 0,
      hour: 8,
      minute: 20,
      ids: ['a03', 'a02', 'a01', 'a05', 'a04'],
      duration: { minutes: 11 },
      chats: [linked('art_r1')],
      digest: (item) => ({
        title: 'Colour news and open calls on Bluesky',
        sections: [
          {
            id: 'summary',
            heading: 'Summary',
            paragraphs: [
              digestPara('A short morning scroll, mostly Bluesky: a drawing prompt from Art UK, the Pantone colour of the year, and Colossal’s list of open calls.'),
              digestPara('You saved ', digestCite('Hyperallergic’s review of Aqua Splash', item('a01')), ', which sits close to the teal in your lido palette.'),
              digestPara('The open calls carry on from ', digestCite('Open calls closing before Christmas', digestChat('art_r1')), '.'),
            ],
          },
        ],
      }),
    },
    {
      daysAgo: 2,
      hour: 22,
      minute: 10,
      ids: ['a08', 'a10', 'a11'],
      duration: { minutes: 44 },
      digest: () => ({ title: 'Paper Trail, then shadow colours', sections: [] }),
    },
    {
      daysAgo: 3,
      hour: 13,
      minute: 5,
      ids: ['a12', 'a13', 'a14', 'a15', 'a16', 'a17'],
      duration: { minutes: 26, estimated: true, basis: FROM_EXPORT },
      chats: [linked('art_c8')],
      digest: (item) => ({
        title: 'Planning December’s exhibitions',
        sections: [
          {
            id: 'summary',
            heading: 'Summary',
            paragraphs: [
              digestPara('A lunchtime session spent saving London exhibitions: five shows in a row, after a National Gallery video on egg tempera.'),
              digestPara('The one closing soonest is ', digestCite('The Drawing Year end-of-year show', item('a16')), ', on 19 December; it’s free.'),
              digestPara('Your plan for the month is in ', digestCite('December exhibition plan', digestChat('art_c8')), '.'),
            ],
          },
        ],
      }),
    },
    {
      daysAgo: 6,
      hour: 23,
      minute: 40,
      ids: LATE,
      duration: { minutes: 150, estimated: true, basis: FROM_EXPORT },
      chats: [linked('art_c2'), linked('art_r4')],
      digest: (item) => ({
        title: 'A late night of walk cycles and short films',
        sections: [
          {
            id: 'summary',
            heading: 'Summary',
            paragraphs: [
              digestPara('Your longest session this month: two and a half hours after midnight, going round the same animation tutorials and short films.'),
              digestPara(
                'You watched ',
                digestCite('the walk-cycle lesson', item('a20')),
                ' three times, and stopped the ',
                digestCite('12 principles video', item('a21')),
                ' at slow in and slow out.',
              ),
              digestPara(
                'It ties straight back to the floating walk in ',
                digestCite('your degree film', digestChat('art_c2')),
                ', and I’ve noted it in your ',
                digestCite('personal context.', PERSONAL),
              ),
            ],
          },
          {
            id: 'deep-dive',
            heading: 'Deep Dive',
            paragraphs: [
              digestPara(
                'Between tutorials you watched three short films on Vimeo: ',
                digestCite('Busy Bodies', item('a22')),
                ', ',
                digestCite('DUCKS', item('a23')),
                ' and ',
                digestCite('Dancing on Osees', item('a24')),
                '.',
                digestChip('vimeo', item('a23')),
              ),
              digestPara(
                'DUCKS is the one to keep: flat, hand-drawn water close to the look in your treatment. ',
                digestCite('Short films to study for timing', digestChat('art_r4')),
                ' picks it out too.',
              ),
            ],
          },
        ],
      }),
    },
    {
      daysAgo: 11,
      hour: 21,
      minute: 0,
      ids: ['a28', 'a29', 'a30', 'a31', 'a32', 'a29'],
      duration: { minutes: 38 },
      chats: [linked('art_c6')],
      digest: (item) => ({
        title: 'Gesture drawing, then reference poses',
        sections: [
          {
            id: 'summary',
            heading: 'Summary',
            paragraphs: [
              digestPara('Two Proko lessons on gesture and a short on big shapes, then a Pinterest board of poses and a Tate reel about the nude.'),
              digestPara('You came back to ', digestCite('THIS Improves Your Gesture Drawing', item('a29')), ' and finished it.'),
              digestPara('Your warm-up is now in ', digestCite('Ten-minute gesture warm-up', digestChat('art_c6')), '.'),
            ],
          },
        ],
      }),
    },
    {
      daysAgo: 14,
      hour: 19,
      minute: 30,
      ids: ['a34', 'a35', 'a36', 'a37'],
      duration: { minutes: 33 },
      chats: [linked('art_c7')],
      digest: (item) => ({
        title: 'Why gouache goes chalky',
        sections: [
          {
            id: 'summary',
            heading: 'Summary',
            paragraphs: [
              digestPara('Two long gouache tutorials, a sketchbook process video and Tate’s page on gouache.'),
              digestPara('You saved ', digestCite('the frog painting', item('a36')), ', which layers thick paint over an underpainting without lifting it.'),
              digestPara('What you asked about it is in ', digestCite('Gouache keeps going chalky', digestChat('art_c7')), '.'),
            ],
          },
        ],
      }),
    },
    {
      daysAgo: 17,
      hour: 16,
      minute: 15,
      ids: ['a38', 'a39', 'a40', 'a41', 'a39'],
      duration: { minutes: 18, estimated: true, basis: FROM_EXPORT },
      chats: [linked('art_c1')],
      digest: (item) => ({
        title: 'Colour scripts and unusual palettes',
        sections: [
          {
            id: 'summary',
            heading: 'Summary',
            paragraphs: [
              digestPara('A short session on colour: Pixar’s colour script for a film set by the sea, a 2D colour-script tutorial and an Are.na channel of film stills.'),
              digestPara('You watched ', digestCite('the Luca colour script', item('a39')), ' twice; its water is the closest thing in your saves to the lido.'),
            ],
          },
          {
            id: 'deep-dive',
            heading: 'Deep Dive',
            paragraphs: [
              digestPara('A colour script plans a whole film’s light in one strip of thumbnails, value first.', digestChip('youtube', item('a40'))),
              digestPara('You used the idea later in ', digestCite('Colour script for the lido scenes', digestChat('art_c1')), '.'),
            ],
          },
        ],
      }),
    },
    {
      daysAgo: 26,
      hour: 20,
      minute: 15,
      ids: ['a46', 'a47', 'a49', 'a44'],
      duration: { minutes: 52 },
      digest: (item) => ({
        title: 'Animatics, then an animation podcast',
        sections: [
          {
            id: 'summary',
            heading: 'Summary',
            paragraphs: [
              digestPara(
                'A beginner’s guide to animatics, a storyboard-to-final short and a TikTok on animating an illustration, then half an hour of ',
                digestCite('Skwigly’s interview', item('a44')),
                '.',
              ),
              digestPara('The animatic guide is the one you finished and saved, a month before your animatic is due.'),
            ],
          },
        ],
      }),
    },
  ];
  const history = makeHistory(plan, [...library, ...OUTSIDE]);

  /* ---------------------------------------------------------------- Rules */

  const DAY = 86_400_000;
  const rules: RuleRecord[] = [
    rule({
      id: 'rul_art_opencalls',
      kind: 'rule',
      title: 'Open call deadlines',
      text: 'Put every open call, residency or competition I save on my calendar, a week before it closes.',
      when: { type: 'deadline', offset: '-P7D' },
      status: 'active',
      source: 'chat',
      chatId: 'art_r1',
      projectId: 'portfolio',
      unseen: 1,
      allow: ['google_calendar calendar.create_event'],
      notify: { on: true, email: true },
      age: 1.3,
    }),
    rule({
      id: 'rul_art_moodboard',
      kind: 'task',
      title: 'Sunday moodboard update',
      text: 'You are my film researcher. Every Sunday evening, look through what I saved and watched this week and add the three things that best fit my degree film’s look and timing to the Degree show moodboard, with a line on why.',
      when: { type: 'schedule', cron: '0 19 * * 0' },
      status: 'active',
      projectId: 'degree',
      unseen: 1,
      nextRunAt: nextAt(19, [0]),
      permission: 'auto',
      allow: ['boards board.add'],
      notify: { on: true },
      age: 35,
    }),
    rule({
      id: 'rul_art_figure',
      kind: 'task',
      title: 'Figure drawing nudges',
      text: 'You are my sketchbook coach. A few times a week, bring back one figure-drawing video or reference I saved, and suggest a ten-minute exercise from it.',
      when: { type: 'random', perWeek: 4 },
      status: 'active',
      projectId: 'sketchbook',
      unseen: 2,
      nextRunAt: new Date(Date.now() + 9 * 3_600_000).toISOString(),
      allow: ['boards board.add'],
      age: 24,
    }),
    rule({
      id: 'rul_art_visits',
      kind: 'task',
      title: 'Before an exhibition visit',
      text: 'You are my gallery guide. When an exhibition visit is added or moved in my calendar, find what I’ve saved about that show and add a short note to my personal context before I go.',
      when: { type: 'input_event', event: 'calendar.changed' },
      status: 'active',
      projectId: 'exhibitions',
      unseen: 1,
      allow: ['google_calendar calendar.read_events', 'context context.add'],
      age: 21,
    }),
    rule({
      id: 'rul_art_portfolio',
      kind: 'rule',
      title: 'Monthly portfolio check',
      text: 'On the 1st of each month, email me the pieces I saved or made that could go in my portfolio, and which open calls they’d suit.',
      when: { type: 'schedule', cron: '0 11 1 * *' },
      status: 'on_hold',
      statusNote: 'Waiting for you to confirm its first email',
      preview: {
        text: 'Three pieces could go in this month: the lido colour script, the gouache teal studies and a page of gesture drawings. The colour script suits the Sony student category.',
        seen: false,
      },
      projectId: 'portfolio',
      unseen: 0,
      connectors: ['email'],
      age: 3,
      createdBy: 'template',
    }),
    rule({
      id: 'rul_art_colour',
      kind: 'task',
      title: 'Daily colour study',
      text: 'You are my colour tutor. Every morning, pick one painting or film still from what I saved and set me a twenty-minute gouache study of its light.',
      when: { type: 'schedule', cron: '0 8 * * 1-5' },
      status: 'paused',
      projectId: 'colour',
      unseen: 0,
      allow: ['email email.send'],
      age: 40,
    }),
    rule({
      id: 'rul_art_festivals',
      kind: 'task',
      title: 'Animation festival round-up',
      text: 'You are my festival scout. Every Saturday, find new hand-drawn short films from festivals and studios, from my feed and outside it, and add the best to a document for my degree film research.',
      when: { type: 'schedule', cron: '0 10 * * 6' },
      status: 'turned_off',
      statusNote: 'It reached this month’s credit cap',
      projectId: 'degree',
      unseen: 1,
      permission: 'auto',
      model: 'opus-5.5',
      allow: ['documents document.append'],
      access: { outside: true },
      age: 30,
    }),
    rule({
      id: 'rul_art_renoir',
      kind: 'rule',
      title: 'Renoir pay-what-you-wish reminder',
      text: 'Email me once, the Friday morning before I go, that the Renoir show is pay-what-you-wish that evening.',
      when: { type: 'once', at: new Date(new Date(Date.now() - 7 * DAY).setHours(9, 0, 0, 0)).toISOString() },
      status: 'completed',
      statusNote: 'Sent by email',
      projectId: 'exhibitions',
      unseen: 0,
      allow: ['email email.send'],
      age: 12,
    }),
  ];

  const ruleBook = buildRuleBook({
    rules,
    summaries: {
      rul_art_opencalls: ['Put the Sony Future Filmmaker Awards on your calendar for 8 December', 'Put the Ox-Bow Summer Fellowship on your calendar for 31 December'],
      rul_art_moodboard: ['Added 3 films to the Degree show moodboard', 'Added 2 colour references and a walk-cycle lesson', 'Added 3 things, one about water'],
      rul_art_figure: ['Brought back the sixteen-line gesture lesson', 'Brought back the Degas pastel video, with a dancers exercise', 'Brought back your Pinterest pose board'],
      rul_art_visits: ['Added 2 saved reviews before Frida on Saturday', 'Added the Drawing Year show’s opening times'],
      rul_art_colour: ['Set a study of the Luca colour script’s sea', 'Set a study of shadow colour on skin'],
      rul_art_festivals: ['Found 4 hand-drawn shorts, two from student festivals', 'Found 3 new shorts on Vimeo'],
      rul_art_renoir: ['Sent the reminder by email'],
    },
    failures: {
      rul_art_moodboard: [{ at: 2, error: 'Couldn’t open the Degree show moodboard. It’s working again now.' }],
      rul_art_festivals: [{ at: 0, error: 'Stopped: this month’s credit cap was reached.' }],
    },
    requests: {
      rul_art_visits: { integration: 'email', action: 'email.send', detail: 'Email you the two Frida reviews you saved before Saturday’s visit' },
    },
    waiting: { rul_art_visits: 0 },
    runCount: { rul_art_opencalls: 2, rul_art_moodboard: 5, rul_art_figure: 8, rul_art_visits: 4, rul_art_colour: 6, rul_art_festivals: 3, rul_art_renoir: 1 },
  });

  /* ---------------------------------------------------------------- Plugins */

  const installed = (days: number) => ({ state: 'installed' as const, installedAt: at(days) });
  const STATES: Record<string, Partial<(typeof PLUGINS_SEED)[number]>> = {
    instagram: installed(90),
    youtube: installed(90),
    tiktok: installed(80),
    pinterest: installed(60),
    bluesky: installed(45),
    google_calendar: installed(90),
    email: installed(90),
    google_drive: installed(50),
    notion: { state: 'available', installedAt: undefined },
  };
  const plugins = [
    ...PLUGINS_SEED.map((p) => ({ ...p, ...STATES[p.id] })),
    plugin({
      id: 'vimeo',
      categories: ['video', 'art'],
      name: 'Vimeo',
      kind: 'social',
      ...installed(70),
      description: 'Films you liked and watched, through Vimeo’s official API.',
    }),
    plugin({
      id: 'spotify',
      categories: ['music', 'podcasts'],
      name: 'Spotify',
      kind: 'social',
      ...installed(70),
      description: 'What you listened to, from the account data Spotify lets you download.',
    }),
    plugin({
      id: 'soundcloud',
      categories: ['music', 'podcasts'],
      name: 'SoundCloud',
      kind: 'social',
      ...installed(65),
      description: 'Your likes and listening history, through SoundCloud’s API.',
    }),
    plugin({
      id: 'apple_podcasts',
      categories: ['podcasts', 'learning'],
      name: 'Apple Podcasts',
      kind: 'social',
      ...installed(65),
      description: 'Shows you follow and episodes you played, from the podcasts data in your Apple data copy.',
    }),
    plugin({
      id: 'behance',
      categories: ['art', 'photos', 'boards'],
      name: 'Behance',
      kind: 'social',
      ...installed(55),
      description: 'Projects you appreciated and saved to moodboards, from your Behance data export.',
    }),
    plugin({
      id: 'arena',
      categories: ['boards', 'art', 'reading'],
      name: 'Are.na',
      kind: 'social',
      ...installed(40),
      publisher: 'Open-source contributors',
      verified: false,
      description: 'Blocks you saved to your channels, through Are.na’s open API.',
    }),
    plugin({
      id: 'instapaper',
      categories: ['articles', 'reading'],
      name: 'Instapaper',
      kind: 'social',
      state: 'available',
      description: 'Articles you saved to read later, from Instapaper’s export.',
    }),
    plugin({
      id: 'procreate',
      categories: ['art', 'files'],
      name: 'Procreate exports',
      kind: 'integration',
      state: 'available',
      publisher: 'Open-source contributors',
      verified: false,
      description: 'Files time-lapse exports you drop in a folder next to the project they belong to.',
    }),
  ];

  /* ---------------------------------------------------------------- Tracker */

  const topics: Topic[] = [
    {
      id: 'animation',
      name: 'hand-drawn animation',
      titles: ['Frame-by-frame breakdown of a festival short', 'Timing a walk cycle', 'How this short film was drawn', 'Onion skin tricks', 'Squash and stretch in one minute'],
      channels: ['Line Test Club', 'Short Film Notes'],
      platforms: [yt(6), vimeo(4), ig(2), tt(2)],
      weight: rising(14, 10),
    },
    {
      id: 'colour',
      name: 'colour and light',
      titles: ['Why shadows turn blue', 'Painting warm light', 'A colour script in ten minutes', 'Reading a palette from a film still'],
      channels: ['Colour Hours', 'Value Study'],
      platforms: [yt(7), ig(2), web(1)],
      weight: rising(10, 7),
    },
    {
      id: 'figure',
      name: 'figure drawing',
      titles: ['Thirty-second gestures', 'Drawing hands without fear', 'Line of action explained', 'Two-minute poses'],
      channels: ['Gesture Daily', 'Life Room'],
      platforms: [yt(6), ig(3), tt(2)],
      weight: steady(9),
    },
    {
      id: 'gouache',
      name: 'gouache',
      titles: ['Gouache landscape in 20 minutes', 'Fixing chalky gouache', 'Sketchbook gouache tour', 'Layering without lifting'],
      channels: ['Paper and Pigment', 'Wet Brush'],
      platforms: [tt(5), yt(4), ig(3)],
      weight: rising(8, 9),
    },
    {
      id: 'museums',
      name: 'museums and art history',
      titles: ['One painting, up close', 'How egg tempera was made', 'A curator on a self-portrait', 'Inside the conservation studio'],
      channels: ['Gallery Minutes', 'Art History Hour'],
      platforms: [tt(4), yt(4), ig(3)],
      weight: steady(8),
    },
    {
      id: 'exhibitions',
      name: 'London exhibitions',
      titles: ['Five shows to see this month', 'Free exhibitions in London', 'Review: a blockbuster retrospective', 'Late openings this week'],
      channels: [],
      platforms: [web(5), news(4), ig(2)],
      weight: rising(6, 4),
    },
    {
      id: 'opencalls',
      name: 'open calls and residencies',
      titles: ['Residencies open this month', 'Funding for early-career animators', 'How to write an artist statement', 'Student film awards closing soon'],
      channels: [],
      platforms: [web(5), news(3), x(1)],
      weight: rising(5, 3),
    },
    {
      id: 'procreate',
      name: 'Procreate and digital painting',
      titles: ['Brushes I actually use', 'Procreate Dreams timeline basics', 'Painting a scene on the iPad', 'Texture brushes for grain'],
      channels: ['Tablet Studio', 'Digital Ink'],
      platforms: [yt(6), tt(3)],
      weight: steady(7),
    },
    {
      id: 'blender',
      name: 'Blender and Grease Pencil',
      titles: ['Grease Pencil in ten minutes', '2D in a 3D camera', 'Compositing drawn frames', 'Lighting a drawn scene'],
      channels: ['Grease Lab', 'Open Shorts'],
      platforms: [yt(8), vimeo(1)],
      weight: rising(6, 5),
    },
    {
      id: 'fanart',
      name: 'fan art and anime edits',
      titles: ['Redrawing a scene in my style', 'Anime opening, frame by frame', 'Fan art speedpaint', 'Character sheet in an hour'],
      channels: ['Speedpaint Corner', 'Redraw Club'],
      platforms: [tt(6), ig(4), yt(2)],
      weight: fading(12),
    },
    {
      id: 'lettering',
      name: 'lettering and zines',
      titles: ['Hand-lettering a zine cover', 'Risograph colours explained', 'Folding an eight-page zine', 'Brush lettering drills'],
      channels: ['Small Press', 'Riso Notes'],
      platforms: [ig(5), yt(3), web(1)],
      weight: fading(8),
    },
    {
      id: 'films',
      name: 'films and trailers',
      titles: ['Every trailer this week', 'The best animated features of the year', 'Film score breakdown', 'A director’s commentary'],
      channels: ['Trailer Room', 'Reel Talk'],
      platforms: [yt(5), x(2), news(2)],
      weight: steady(5),
    },
  ];

  /* ---------------------------------------------------------------- Answers */

  const answers: DemoAnswer[] = [
    {
      match: /open call|residenc|deadline|apply|application|fellowship|competition/i,
      steps: [
        { label: 'Reading the open calls you saved', seconds: 1.4 },
        { label: 'Checking eligibility and deadlines', seconds: 1.6 },
        { label: 'Checking your calendar', seconds: 1.2 },
      ],
      blocks: [
        para(
          'Two of the open calls you saved are still open. The Sony Future Filmmaker Awards has a student and an animation category and closes on 15 December; the Ox-Bow Summer Fellowship closes on 7 January but asks for senior BFA students or comparable experience.',
          s('a06'),
          s('a07'),
        ),
        para('Colossal’s December list has more with January deadlines, and the Cluster illustration residency should open again for 2027.', s('a04'), s('a53')),
        itemCard('ans-sony', it('a06')),
        step('ans-cal', 'Checking your calendar', 1.2, 'google-calendar'),
        para('Your evenings are free on the 13th and 14th. I’d spend one on the Sony entry and use the other to email Ox-Bow about eligibility.'),
      ],
      remember: { lineId: 'ctx_art_now4', text: 'Saving more open calls than usual, looking for ones that take second-years' },
    },
    {
      match: /colou?r|palette|shadow|light|gouache|teal/i,
      steps: [
        { label: 'Looking through your colour and light saves', seconds: 1.5 },
        { label: 'Reading your palette notes', seconds: 0.9 },
      ],
      blocks: [
        para(
          'Your saves on colour keep coming back to one idea: shadows borrow the colour around them, and a film’s colour can turn just once. Marco Bucci’s lesson covers the first, the Luca colour script the second.',
          s('a10', 'a39'),
        ),
        para(
          'For the lido, keep everything cold and let the sodium orange arrive only in the last shot. In gouache, lighten the teal with water or a lighter blue rather than white, or it goes chalky.',
          [personal('Palette notes: “Too much white = chalky”', true)],
        ),
        itemCard('ans-luca', it('a39')),
      ],
    },
    {
      match: /exhibition|gallery|museum|show|see in london|visit/i,
      steps: [
        { label: 'Reading the exhibitions you saved', seconds: 1.3 },
        { label: 'Checking your calendar', seconds: 1.4 },
      ],
      blocks: [
        step('ans-ex-cal', 'Checking your calendar', 1.4, 'google-calendar'),
        para(
          'The Drawing Year end-of-year show is free and closes on 19 December, so it’s first. Frida at Tate Modern is already on your calendar for Saturday the 12th, and Renoir at the National Gallery is pay-what-you-wish on Friday evenings until January.',
          s('a16'),
          s('a13'),
          s('a17'),
        ),
        para('Tove Jansson at the Quentin Blake Centre runs until May, so it can wait.', s('a15')),
        itemCard('ans-rds', it('a16')),
      ],
    },
    {
      steps: [
        { label: 'Looking through your saves and watches', seconds: 1.3 },
        { label: 'Reading your degree film notes', seconds: 1.1 },
      ],
      blocks: [
        para(
          'Most of what you watched this week was for the degree film: walk cycles, the 12 principles and three short films on Vimeo, with the interim crit on Thursday.',
          s('a20', 'a21'),
          s('a22', 'a23', 'a24'),
          [personal('Interim crit, Thursday 10 December')],
        ),
        para(
          'The one thing I’d do next is add down poses to the walk in shot 3, then watch DUCKS again for how it keeps hand-drawn water flat. Both fix what your tutor raised.',
          s('a23'),
          [personal('Animatic notes')],
        ),
        itemCard('ans-ducks', it('a23')),
      ],
    },
  ];

  return {
    id: 'art',
    label: 'Art student',
    blurb: 'A second-year illustration and animation student: a degree film, a portfolio and a summer residency to apply for.',
    handle: 'demo-art',
    timezone: 'Europe/London',
    library,
    outside: OUTSIDE,
    workspace,
    messages,
    boards,
    context: personalContext,
    history,
    rules: ruleBook,
    plugins,
    topics,
    answers,
    offer: {
      ruleId: 'rul_art_opencalls',
      title: 'Open call deadlines',
      preview: 'Every open call, residency or competition you save goes on your calendar a week before it closes.',
    },
  };
}

export const ART: DemoAccount = {
  id: 'art',
  label: 'Art student',
  blurb: 'A second-year illustration and animation student: a degree film, a portfolio and a summer residency to apply for.',
  build,
};
