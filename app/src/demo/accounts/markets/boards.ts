import type { BoardDoc, BoardMedia, BoardStyle } from '../../../boards/types';
import { board, media, shape, text, type Draft } from '../../kit';
import type { DemoItem } from '../../types';

/*
 * The investor and researcher's boards: the paper's argument map, the
 * portfolio thesis board and next week's FOMC board. Notes are in their voice.
 */

const NOTE: BoardStyle = { font: 'serif', fontSize: 17, stroke: '#d6ccc6' };
const CLAIM: BoardStyle = { fill: '#fdf0c4', radius: 12, fontSize: 15 };
const EVIDENCE: BoardStyle = { fill: '#dcebf5', radius: 12, fontSize: 14 };
const OPEN: BoardStyle = { fill: '#f6d8d0', radius: 12, fontSize: 14 };
const AT = new Date(2026, 11, 1, 21, 15).toISOString();

export function marketsBoards(it: (id: string) => DemoItem): BoardDoc[] {
  const m = (id: string): BoardMedia => {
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

  return [
    board(
      'brd_argument',
      [
        text('t0', 60, 30, 620, 44, 'Are household expectations anchored, or just stable?', { font: 'serif', fontSize: 26, color: 'var(--sd-strong)' }),
        // Claims, on the left.
        { id: 'f_claims', kind: 'frame', name: 'Claims', x: 40, y: 110, w: 340, h: 560 } as Draft,
        shape('c1', 'rect', 70, 170, 280, 100, CLAIM, { parentId: 'f_claims', text: 'C1. Long-run expectations look anchored in surveys' }),
        shape('c2', 'rect', 70, 320, 280, 100, CLAIM, { parentId: 'f_claims', text: 'C2. The stability comes from learning, not trust in the target' }),
        shape('c3', 'rect', 70, 470, 280, 120, CLAIM, { parentId: 'f_claims', text: 'C3. So a long enough run of high inflation can unanchor them (my experiment)' }),
        // Evidence, in the middle.
        { id: 'f_evidence', kind: 'frame', name: 'Evidence', x: 440, y: 110, w: 760, h: 560 } as Draft,
        media('e1', 470, 160, 330, 220, m('a41'), { parentId: 'f_evidence', rotation: -1.5, label: 'Level anchoring holds (euro area)' }),
        media('e2', 840, 160, 330, 220, m('a14'), { parentId: 'f_evidence', rotation: 1, label: 'The learning story' }),
        media('e3', 470, 420, 330, 220, m('a44'), { parentId: 'f_evidence', rotation: 1.2, label: 'Loosening loses anchoring fast' }),
        media('e4', 840, 420, 330, 220, m('a40'), { parentId: 'f_evidence', rotation: -0.8, label: 'Markets: same direction' }),
        // Papers to cite, on the right: a closed stack of the survey experiments.
        { id: 'k1', kind: 'collection', name: 'Survey experiments', x: 1280, y: 160, w: 260, h: 250 } as Draft,
        media('k1a', 1280, 160, 300, 220, m('a35'), { parentId: 'k1' }),
        media('k1b', 1280, 160, 300, 220, m('a37'), { parentId: 'k1' }),
        media('k1c', 1280, 160, 300, 220, m('a38'), { parentId: 'k1' }),
        media('p1', 1280, 470, 300, 200, m('a36'), { rotation: 1.5, label: 'Open section 2 with this' }),
        shape('q1', 'diamond', 560, 720, 240, 150, { fill: '#fdf0c4', fontSize: 14 }, { text: 'Is breakeven data clean enough to use?' }),
        text('n1', 880, 730, 330, 110, 'Referee 2 will go straight for the breakevens. Either net out the premiums or keep them to one robustness slide.', NOTE),
        shape('o1', 'ellipse', 1280, 740, 220, 120, { fill: 'none', stroke: '#58463c', strokeWidth: 1.5, fontSize: 14 }, { text: 'Draft to advisor by 18 Dec' }),
        // Legend.
        { id: 'g_key', kind: 'group', x: 60, y: 720, w: 220, h: 156, label: 'Key' } as Draft,
        shape('gk1', 'rect', 60, 720, 220, 48, CLAIM, { parentId: 'g_key', text: 'Claim' }),
        shape('gk2', 'rect', 60, 774, 220, 48, EVIDENCE, { parentId: 'g_key', text: 'Evidence' }),
        shape('gk3', 'rect', 60, 828, 220, 48, OPEN, { parentId: 'g_key', text: 'Open question' }),
        {
          id: 'cm1',
          kind: 'comment',
          x: 1190,
          y: 400,
          w: 0,
          h: 0,
          thread: [
            { by: 'user', text: 'Is there anything newer than the ECB box that measures anchoring for households rather than forecasters?', at: AT },
            {
              by: 'agent',
              text: 'The closest in your saves is the households’ subjective-models paper from September; it measures beliefs about transmission, not anchoring itself.',
              at: AT,
            },
          ],
        } as Draft,
      ],
      [
        { id: 'la1', from: 'c1', to: 'e1', label: 'surveys' },
        { id: 'la2', from: 'c2', to: 'e2', label: 'mechanism' },
        { id: 'la3', from: 'c3', to: 'e3', label: 'EM evidence' },
        { id: 'la4', from: 'c2', to: 'k1a', arrow: 'end' },
        { id: 'la5', from: 'c2', to: 'k1b', arrow: 'end' },
        { id: 'la6', from: 'c2', to: 'k1c', arrow: 'end' },
        { id: 'la7', from: 'e4', to: 'q1', label: 'premiums?' },
        { id: 'la8', from: 'q1', to: 'n1' },
        { id: 'la9', from: 'c1', to: 'c2', arrow: 'end' },
        { id: 'la10', from: 'c2', to: 'c3', arrow: 'end' },
      ],
    ),

    board(
      'brd_thesis',
      [
        text('h0', 60, 30, 640, 44, 'AI capex: who pays, and what could break', { font: 'serif', fontSize: 26, color: 'var(--sd-strong)' }),
        { id: 'f_size', kind: 'frame', name: 'How big', x: 40, y: 100, w: 760, h: 330 } as Draft,
        media('s1', 70, 150, 330, 240, m('a49'), { parentId: 'f_size', rotation: -1.2 }),
        media('s2', 440, 150, 330, 240, m('a15'), { parentId: 'f_size', rotation: 1 }),
        { id: 'f_fin', kind: 'frame', name: 'Who finances it', x: 40, y: 470, w: 1150, h: 330 } as Draft,
        media('s3', 70, 520, 330, 240, m('a46'), { parentId: 'f_fin', rotation: 0.8, label: 'Off balance sheet' }),
        media('s4', 440, 520, 330, 240, m('a47'), { parentId: 'f_fin', rotation: -1, label: 'Debt share 9% → 32%' }),
        media('s5', 810, 520, 340, 240, m('a48'), { parentId: 'f_fin', rotation: 1.4 }),
        media('s6', 880, 110, 330, 240, m('a07'), { rotation: 2, label: 'The bear case' }),
        text('n2', 1260, 120, 320, 130, 'My exposure is index weight plus nothing extra. The question is whether to keep it that way, not whether to add.', NOTE),
        shape('r1', 'rect', 1260, 300, 300, 110, OPEN, { text: 'Risk: debt keeps rising faster than cash flow' }),
        shape('r2', 'rect', 1260, 440, 300, 110, OPEN, { text: 'Risk: private credit no one can see' }),
        shape('r3', 'diamond', 1260, 600, 300, 170, { fill: '#fdf0c4', fontSize: 14 }, { text: 'Rebalance at the January review?' }),
        { id: 'k2', kind: 'collection', name: 'Podcasts on it', x: 1640, y: 120, w: 260, h: 250 } as Draft,
        media('k2a', 1640, 120, 300, 220, m('a31'), { parentId: 'k2' }),
        media('k2b', 1640, 120, 300, 220, m('a17'), { parentId: 'k2' }),
        media('k2c', 1640, 120, 300, 220, m('a18'), { parentId: 'k2' }),
        { id: 'g_w', kind: 'group', x: 1640, y: 450, w: 64, h: 192, label: 'Target weights' } as Draft,
        shape('w1', 'rect', 1640, 450, 64, 64, { fill: '#2b3a5c' }, { parentId: 'g_w' }),
        shape('w2', 'rect', 1640, 514, 64, 64, { fill: '#5d7fa6' }, { parentId: 'g_w' }),
        shape('w3', 'rect', 1640, 578, 64, 64, { fill: '#c9d8e6' }, { parentId: 'g_w' }),
        text('w4', 1720, 450, 220, 192, 'US index 60%\nInternational and EM 25%\nBonds and cash 15%', { fontSize: 14, color: 'var(--sd-ink)' }),
      ],
      [
        { id: 'lt1', from: 's4', to: 'r1', label: 'watch this' },
        { id: 'lt2', from: 's5', to: 'r2' },
        { id: 'lt3', from: 'r1', to: 'r3', arrow: 'end' },
        { id: 'lt4', from: 'r2', to: 'r3', arrow: 'end' },
        { id: 'lt5', from: 's3', to: 's4', label: 'same story' },
        { id: 'lt6', from: 'k2a', to: 's6' },
        { id: 'lt7', from: 'k2b', to: 's6' },
        { id: 'lt8', from: 'k2c', to: 's6' },
      ],
    ),

    board(
      'brd_fomc',
      [
        text('u0', 60, 30, 560, 44, 'FOMC, 8–9 December', { font: 'serif', fontSize: 26, color: 'var(--sd-strong)' }),
        media('u1', 60, 110, 360, 230, m('a24'), { rotation: -1, label: 'October: hold, two dissents' }),
        media('u2', 470, 110, 320, 280, m('a06'), { rotation: 1.2 }),
        media('u3', 840, 90, 210, 360, m('a01'), { rotation: 2 }),
        media('u4', 1100, 110, 320, 220, m('a02')),
        shape('u5', 'diamond', 470, 460, 240, 150, { fill: '#fdf0c4', fontSize: 15 }, { text: 'Hike or hold?' }),
        shape('u6', 'rect', 60, 420, 330, 120, CLAIM, { text: 'Watch: 2027 dots, dissents, how the statement describes inflation' }),
        text('u7', 800, 500, 340, 110, 'Any line about expectations goes straight into the talk.', NOTE),
        shape('u8', 'ellipse', 1180, 400, 220, 120, { fill: 'none', stroke: '#58463c', strokeWidth: 1.5, fontSize: 14 }, { text: 'Wed 2:00 statement, 2:30 presser' }),
      ],
      [
        { id: 'lu1', from: 'u1', to: 'u5' },
        { id: 'lu2', from: 'u2', to: 'u5', label: 'officials say hike' },
        { id: 'lu3', from: 'u5', to: 'u6', arrow: 'end' },
        { id: 'lu4', from: 'u4', to: 'u8' },
      ],
    ),
  ];
}
