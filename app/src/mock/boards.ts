import { generateNKeysBetween } from 'fractional-indexing';
import type { BoardDoc, BoardElement, BoardLink, BoardMedia, BoardStyle, ShapeKind } from '../boards/types';
import mushroomVideo from './media/mushroom-video.svg';
import pastaBowl from './media/pasta-bowl.svg';
import pastaReel from './media/pasta-reel.svg';

/*
 * Stand-in boards, made up for the playground: what's on them is public
 * media (the Blender Foundation's open films, as on the self-feed) or
 * drawn placeholders, and the notes are in the person's own voice. Their
 * names and projects are the workspace seed's (mock/workspace.ts).
 */

const AT = new Date(2026, 10, 28, 18, 30).toISOString();

export type Draft = Omit<BoardElement, 'order' | 'createdBy' | 'createdAt' | 'updatedAt' | 'rotation' | 'parentId'> & { rotation?: number; parentId?: string | null };

export function board(id: string, drafts: Draft[], links: (Omit<BoardLink, 'createdBy' | 'createdAt' | 'arrow'> & { arrow?: BoardLink['arrow'] })[]): BoardDoc {
  const orders = generateNKeysBetween(null, null, drafts.length);
  const elements = drafts.map((d, i) => ({ rotation: 0, parentId: null, ...d, order: orders[i], createdBy: 'user', createdAt: AT, updatedAt: AT }) as BoardElement);
  return {
    id,
    elements,
    links: links.map((l) => ({ arrow: 'none', ...l, createdBy: 'user', createdAt: AT }) as BoardLink),
    settings: { snap: true },
    updatedAt: AT,
  };
}

export const media = (id: string, x: number, y: number, w: number, h: number, m: BoardMedia, more: Partial<Draft> = {}): Draft => ({ id, kind: 'media', x, y, w, h, media: m, ...more }) as Draft;
export const text = (id: string, x: number, y: number, w: number, h: number, body: string, style: BoardStyle = {}, more: Partial<Draft> = {}): Draft =>
  ({ id, kind: 'text', x, y, w, h, text: body, style, ...more }) as Draft;
export const shape = (id: string, s: ShapeKind, x: number, y: number, w: number, h: number, style: BoardStyle, more: Partial<Draft> & { text?: string } = {}): Draft =>
  ({ id, kind: 'shape', shape: s, x, y, w, h, style, ...more }) as Draft;

export const NOTE: BoardStyle = { font: 'serif', fontSize: 17, stroke: '#d6ccc6' };

export const BOARD_SEED: BoardDoc[] = [
  board(
    'brd_room',
    [
      { id: 'f1', kind: 'frame', name: 'Lighting references', x: 40, y: 40, w: 780, h: 470 } as Draft,
      media('m1', 80, 110, 330, 250, { url: 'https://www.youtube.com/watch?v=WhWc3b3KhnY', title: 'Spring - Blender Open Movie', duration: '7:44' }, { parentId: 'f1', rotation: -2, label: 'Soft morning light' }),
      media('m2', 450, 130, 330, 250, { url: 'https://www.youtube.com/watch?v=_cMxraX_5RE', title: 'Sprite Fright - Blender Open Movie', duration: '20:47' }, { parentId: 'f1', rotation: 1.5 }),
      text('t0', 84, 410, 640, 60, 'Both films light a small space with one warm source and let the rest fall into blue.', { fontSize: 14, color: 'var(--sd-ink)' }, { parentId: 'f1' }),
      text('t1', 900, 70, 330, 84, 'Idea: model the room in low-poly first, then light it like the night scenes in these films', NOTE),
      media(
        'm4',
        900,
        230,
        330,
        290,
        {
          url: 'https://www.cgchannel.com/2025/07/blender-4-5-lts-is-out-check-out-its-5-key-features/',
          title: 'Blender 4.5 LTS is out: check out its 5 key features',
          image: 'https://www.cgchannel.com/wp-content/uploads/2025/07/250715_Blender45_5KeyFeatures_FBXImporter-768x384.jpg',
          source: 'CG Channel',
          excerpt: 'From full Vulkan support to hidden gems like the new FBX importer.',
        },
        { rotation: -1.2 },
      ),
      { id: 'g1', kind: 'group', x: 300, y: 600, w: 64, h: 256, label: 'Night palette' } as Draft,
      shape('s1', 'rect', 300, 600, 64, 64, { fill: '#e9b872' }, { parentId: 'g1' }),
      shape('s2', 'rect', 300, 664, 64, 64, { fill: '#c9784a' }, { parentId: 'g1' }),
      shape('s3', 'rect', 300, 728, 64, 64, { fill: '#5d4b78' }, { parentId: 'g1' }),
      shape('s4', 'rect', 300, 792, 64, 64, { fill: '#2b3a5c' }, { parentId: 'g1' }),
      media('m5', 1320, 90, 210, 360, { url: 'https://www.youtube.com/shorts/iq3ox_6_KnM', title: 'Cartoon stylized animation testing', image: 'https://i.ytimg.com/vi/iq3ox_6_KnM/oar2.jpg', views: '1.1M' }, { rotation: 2.5 }),
      shape('s5', 'rect', 520, 640, 250, 120, { fill: '#fdf0c4', radius: 14, fontSize: 15 }, { text: 'Try: one warm lamp by the bed, everything else cool blue' }),
      shape('s6', 'ellipse', 900, 640, 170, 110, { fill: 'none', stroke: '#58463c', strokeWidth: 1.5, fontSize: 14 }, { text: 'Render test on Friday' }),
      // A closed collection: its films are hidden in the stack, and their ties to m5 bundle into one, marked 3.
      { id: 'c1', kind: 'collection', name: 'Night scenes', x: 1290, y: 560, w: 260, h: 250 } as Draft,
      media('c1a', 1290, 560, 300, 230, { url: 'https://www.youtube.com/watch?v=PVGeM40dABA', title: 'Coffee Run - Blender Open Movie' }, { parentId: 'c1' }),
      media('c1b', 1290, 560, 300, 230, { url: 'https://www.youtube.com/watch?v=UXqq0ZvbOnk', title: 'Charge - Blender Open Movie' }, { parentId: 'c1' }),
      media('c1c', 1290, 560, 300, 230, { url: 'https://www.youtube.com/watch?v=mN0zPOpADL4', title: 'Agent 327: Operation Barbershop' }, { parentId: 'c1' }),
    ],
    [
      { id: 'l1', from: 'm2', to: 'm4', label: 'same tools' },
      { id: 'l2', from: 't1', to: 'f1' },
      { id: 'l3', from: 'g1', to: 's5', label: 'palette for it' },
      { id: 'l4', from: 'm4', to: 'm5' },
      { id: 'l5', from: 's5', to: 's6', arrow: 'end' },
      { id: 'l6', from: 'c1a', to: 'm5' },
      { id: 'l7', from: 'c1b', to: 'm5' },
      { id: 'l8', from: 'c1c', to: 'm5' },
    ],
  ),
  board(
    'brd_dinners',
    [
      text('d0', 60, 40, 420, 40, 'Five dinners I can make after work', { font: 'serif', fontSize: 24, color: 'var(--sd-strong)' }),
      media('d1', 60, 120, 300, 250, { url: 'https://www.instagram.com/reel/example-1/', title: 'One-pan pasta in twelve minutes', image: pastaReel, source: 'Instagram' }, { rotation: -1.5 }),
      media('d2', 410, 130, 300, 250, { url: 'https://www.youtube.com/watch?v=example1', title: 'Crispy mushrooms, three ways', image: mushroomVideo, duration: '9:12' }, { rotation: 1 }),
      media('d3', 760, 110, 300, 250, { url: 'https://cooking.example.com/lemony-pasta', title: 'Lemony white bean pasta', image: pastaBowl, source: 'A recipe site' }),
      shape('d4', 'diamond', 430, 470, 200, 130, { fill: '#fdf0c4', fontSize: 14 }, { text: 'Cook on Sunday?' }),
      text('d5', 760, 440, 300, 110, '"Salt the water like the sea" keeps coming up. Try it with the bean pasta.', { ...NOTE, fontSize: 16 }),
    ],
    [
      { id: 'dl1', from: 'd1', to: 'd4' },
      { id: 'dl2', from: 'd2', to: 'd4' },
      { id: 'dl3', from: 'd3', to: 'd5', label: 'tip' },
    ],
  ),
  board(
    'brd_study',
    [
      shape('q1', 'rect', 80, 80, 220, 90, { fill: '#fdf0c4', radius: 12, fontSize: 15 }, { text: 'Eigenvectors' }),
      shape('q2', 'rect', 420, 40, 220, 90, { fill: '#fdf0c4', radius: 12, fontSize: 15 }, { text: 'Change of basis' }),
      shape('q3', 'rect', 420, 200, 220, 90, { fill: '#fdf0c4', radius: 12, fontSize: 15 }, { text: 'Diagonalisation' }),
      text('q4', 740, 120, 280, 70, 'Still shaky on this one: redo the 2×2 example first.', NOTE),
      { id: 'q5', kind: 'comment', x: 600, y: 210, w: 0, h: 0, thread: [{ by: 'user', text: 'Find a short video that shows this one with a picture, not just the algebra.', at: AT }] } as Draft,
    ],
    [
      { id: 'ql1', from: 'q1', to: 'q2' },
      { id: 'ql2', from: 'q1', to: 'q3' },
      { id: 'ql3', from: 'q2', to: 'q3', arrow: 'end' },
      { id: 'ql4', from: 'q2', to: 'q4' },
    ],
  ),
];
