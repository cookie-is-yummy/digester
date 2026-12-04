import type { ContextLine } from '../../context/types';
import type { PluginRecord } from '../../plugins/types';
import { PLUGINS_SEED } from '../../mock/plugins';
import {
  boardChat,
  buildRuleBook,
  chat,
  contextKit,
  ctx,
  DEFAULT_CONTEXT_SETTINGS,
  digestChat,
  digestCite,
  digestPara,
  fading,
  itemCard,
  makeHistory,
  news,
  nextAt,
  para,
  PERSONAL,
  personal,
  plugin,
  project,
  rising,
  rule,
  scroll,
  source,
  steady,
  step,
  web,
  x,
  yt,
  type HistoryPlan,
  type Topic,
} from '../kit';
import type { DemoAccount, DemoAnswer, DemoData, DemoItem } from '../types';
import { marketsBoards } from './markets/boards';
import { marketsMessages } from './markets/chats';
import { marketsLibrary, marketsOutside } from './markets/library';

/*
 * An economics PhD researcher who also runs their own long-term portfolio:
 * a paper on household inflation expectations, a conference talk in January,
 * and an eye on rates, AI capex and emerging markets. Invented; what's in
 * their history is public media by central banks, research institutions,
 * publications and public creators.
 */

const FROM_PODCASTS = 'Estimated from your listening history in Apple Podcasts and Spotify';

function build(): DemoData {
  const library = marketsLibrary();
  const outside = marketsOutside();
  const byId = new Map(library.map((i) => [i.id, i]));
  const it = (id: string): DemoItem => {
    const item = byId.get(id);
    if (!item) throw new Error(`No library item ${id}`);
    return item;
  };
  const S = (...ids: string[]) => ids.map((id) => source(it(id)));

  /* Projects, chats, scroll sessions and boards. */
  const workspace: DemoData['workspace'] = {
    projects: [
      project('paper', 'Paper: inflation expectations', 140, {
        description: 'Are household inflation expectations anchored, or only stable because of what people have lived through?',
        instructions:
          'I’m writing an empirical paper on household inflation expectations. Cite the papers I’ve saved before anything new, say what each source does and doesn’t show, and flag claims a referee would attack.',
      }),
      project('talk', 'Conference talk', 40, {
        description: 'Twenty minutes in January, from the paper',
        instructions: 'Mixed audience of academics and central bankers. One idea per slide; tell me which of my saves makes the best chart or quote.',
      }),
      project('portfolio', 'Portfolio', 300, {
        description: 'My long-term portfolio: index funds, reviewed twice a year',
        instructions:
          'Reason only from my own sources and my investment policy statement. No buy or sell recommendations, no price targets; tell me what would change the picture and where the evidence is thin.',
      }),
      project('macro', 'Macro watch (weekly)', 200, {
        description: 'Central banks, rates and markets, once a week',
        instructions: 'Lead with what changed this week and what is scheduled next. Fed first, then the ECB and the Bank of England, then emerging markets.',
      }),
      project('ta', 'Teaching assistant: econometrics', 95, {
        pinned: false,
        description: 'Thursday sections for the first-year econometrics course',
        instructions: 'Explain at the level of a first-year PhD student, with an example from macro or finance, and point to the short lectures I’ve saved.',
      }),
      project('jobs', 'Pre-doc job search', 900, {
        pinned: false,
        archivedAt: daysAgoIso(700),
        description: 'Research assistant roles I applied to before the PhD',
      }),
    ],
    chats: [
      chat('c_anchor', 'Are long-run expectations really anchored?', 'paper', 2),
      chat('c_lit', 'Literature map for section 2', 'paper', 9),
      chat('c_llm', 'Can LLM respondents stand in for households?', 'paper', 26),
      scroll('s_anchor', 'inflation expectations anchoring', 'paper', 5),
      boardChat('brd_argument', 'Paper argument map', 'paper', 3),
      chat('c_talk', 'Twenty-minute version of the argument', 'talk', 4),
      chat('c_slides', 'Which chart opens the talk', 'talk', 11),
      chat('c_capex', 'Who is financing AI capex?', 'portfolio', 6),
      chat('c_em', 'Emerging markets if the Fed hikes again', 'portfolio', 13),
      scroll('s_capex', 'AI capex financing', 'portfolio', 3),
      scroll('s_em', 'emerging markets central banks', 'portfolio', 14),
      boardChat('brd_thesis', 'Portfolio thesis board', 'portfolio', 7),
      chat('c_fomc', 'What to watch at next week’s FOMC', 'macro', 1),
      scroll('s_fomc', 'Warsh FOMC rate hike', 'macro', 2),
      boardChat('brd_fomc', 'FOMC week board', 'macro', 1),
      chat('c_iv', 'Explaining 2SLS for Thursday’s section', 'ta', 8),
      chat('j1', 'Which RA roles fit a macro PhD later', 'jobs', 720),
      // Recents: not in a project. Flags put a rule or board icon on the row.
      chat('r_digest', 'FOMC-week digest', null, 3, ['rule']),
      chat('r_unhedged', 'Sum up the Unhedged episode on Warsh', null, 1.5),
      chat('r_board', 'Pull my AI capex saves onto a board', null, 7, ['board']),
      chat('r_readlist', 'Weekly reading list from my saved papers', null, 16, ['rule']),
      chat('r_rg', 'New citations on ResearchGate', null, 20, ['rule']),
    ],
    context: [
      ctx('px1', 'paper', 'Draft outline.md', 6, {
        text: '# Draft outline\n\n1. Motivation: expectations look anchored in surveys\n2. Literature (four groups)\n3. Do households re-anchor once the shock passes?\n4. Design: randomized information treatments as an instrument for expectations\n5. Results and robustness (breakevens as a check)\n6. What it means for central bank communication\n',
      }),
      ctx('px2', 'paper', 'Referee reports', 30, { kind: 'folder' }),
      ctx('px3', 'paper', 'Referee 2: main points.md', 30, {
        parentId: 'px2',
        text: '# Referee 2: main points\n\n1. Motivate why households, not forecasters.\n2. Breakevens mix expectations with risk and liquidity premiums.\n3. Report the first stage in the main text.\n4. Compare vignette answers with an information-treatment benchmark.\n',
      }),
      ctx('px4', 'paper', 'Survey instrument v4.pdf', 30, { parentId: 'px2', size: 412_672, mime: 'application/pdf' }),
      ctx('px5', 'paper', 'What my advisor asked for', 12, {
        kind: 'text',
        text: 'Tighten section 3 to one testable claim. Lead the literature with the micro facts, then anchoring. A full draft of section 2 before the winter break.',
      }),
      ctx('tx1', 'talk', 'Talk outline.md', 4, {
        text: '# Talk (20 min)\n\n- Question: do households hear the 2% target as a commitment?\n- Puzzle: anchored in surveys, fragile under learning\n- Design and main result\n- Markets agree (breakevens)\n- What central banks can do\n',
      }),
      ctx('tx2', 'talk', 'Slides v3.pdf', 5, { size: 3_145_728, mime: 'application/pdf' }),
      ctx('fx1', 'portfolio', 'Investment policy statement.md', 120, {
        text: '# Investment policy statement\n\n- Horizon: 30+ years. Rebalance in January and July only.\n- Targets: US index 60%, international and EM 25% (EM fund about 8%), bonds and cash 15%.\n- No single theme above 25% of the portfolio.\n- No single stocks bought on news. Write down the reason before any change.\n',
      }),
      ctx('tax1', 'ta', 'Problem set 6.pdf', 10, { size: 268_288, mime: 'application/pdf' }),
    ],
  };

  /* Each chat's turns. */
  const messages = marketsMessages(it);

  /* The boards' contents. */
  const boards = marketsBoards(it);

  /* The personal context. */
  const { at, throughDay, chat: ev, ai, mine, inferred } = contextKit();
  const cal = (ref: string) => ({ kind: 'integration' as const, integration: 'google-calendar', ref });
  const session = (id: string) => ({ kind: 'session' as const, id });
  const lines: ContextLine[] = [
    ai('ctx_about1', 'about', 'A fourth-year economics PhD student working on **household inflation expectations**', 20, [ev('c_lit'), ev('c_anchor')]),
    mine('ctu_about2', 'about', 'Lives in New York; my calendar is in Eastern time', 60),
    ai('ctx_about3', 'about', 'Teaching assistant for first-year econometrics this term, sections on Thursdays', 8, [ev('c_iv'), cal('event:econometrics-section')]),
    mine('ctu_about4', 'about', 'I manage my own long-term portfolio: mostly index funds, reviewed in January and July', 90),
    ai('ctx_work1', 'working_toward', 'A paper showing household expectations are stable because of learning, not trust in the target', 2, [ev('c_anchor'), session('s_anchor')]),
    ai('ctx_work2', 'working_toward', 'A 20-minute conference talk from the paper in January', 4, [ev('c_talk'), cal('event:conference-talk')]),
    ai('ctx_work3', 'working_toward', 'The academic job market next autumn', 11, [ev('c_talk'), ev('c_slides')], inferred(0.55)),
    ai('ctx_now1', 'right_now', 'Following the **FOMC meeting on 8–9 December** for the paper and the portfolio', 1, [ev('c_fomc'), session('s_fomc'), cal('event:fomc-dec')], {
      expiresAt: throughDay(5),
    }),
    ai('ctx_now2', 'right_now', 'Practice run of the talk with the reading group on 17 December', 4, [ev('c_talk'), cal('event:reading-group')], { expiresAt: throughDay(13) }),
    ai('ctx_now3', 'right_now', 'A draft of section 2 is due to the advisor before the winter break', 9, [ev('c_lit')], { expiresAt: throughDay(14), ...inferred(0.7) }),
    mine('ctu_now4', 'right_now', 'Grading problem set 6 this weekend', 1, { expiresAt: throughDay(2) }),
    ai('ctx_int1', 'interests', 'How **AI capex** is financed, and what could break', 3, [ev('c_capex'), session('s_capex'), ev('r_board')]),
    ai('ctx_int2', 'interests', 'Emerging-market central banks and dollar funding', 13, [ev('c_em'), session('s_em')], inferred(0.75)),
    ai('ctx_int3', 'interests', 'How central banks talk: press conferences, speeches, statements', 2, [session('s_fomc'), ev('c_fomc')]),
    ai('ctx_int4', 'interests', 'Markets podcasts on walks: Unhedged, Odd Lots, Macro Musings', 1.5, [ev('r_unhedged'), session('s_capex')], inferred(0.8)),
    ai('ctx_pref1', 'preferences', 'Wants a source named for every claim, and the caveats kept in', 2, [ev('c_anchor'), ev('c_capex')]),
    mine('ctu_pref2', 'preferences', 'No investment advice: reason from my sources and my policy statement', 40),
    ai('ctx_pref3', 'preferences', 'Plans and deadlines go in Google Calendar', 1, [cal('calendar:primary'), ev('c_fomc')]),
    mine('ctu_pref4', 'preferences', 'American English, and numbers with their units', 30),

    // Project memory: lines about one project, read by its chats.
    ai('ctx_pp1', 'about', 'The experiment uses randomized information treatments as an instrument for expectations', 8, [ev('c_iv'), ev('c_anchor')], { projectId: 'paper' }),
    ai('ctx_pp2', 'working_toward', 'Next: soften section 3’s “re-anchor” claim and add a breakeven robustness check', 2, [ev('c_anchor')], { projectId: 'paper' }),
    ai('ctx_pt1', 'preferences', 'One idea per slide; robustness lives in the backup slides', 4, [ev('c_talk')], { projectId: 'talk' }),
    mine('ctu_pf1', 'about', 'Targets 60/25/15; the EM fund is about 8%; no theme above 25%', 120, { projectId: 'portfolio' }),
    ai('ctx_pm1', 'preferences', 'After each meeting: the dots and the dissents first', 1, [ev('c_fomc')], { projectId: 'macro', ...inferred(0.65) }),
  ];
  const context: DemoData['context'] = {
    lines,
    userInput: {
      markdown:
        'Treat me as a colleague, not a client. **Cite what you use**, say when a source is an opinion, and tell me when my own saves disagree with each other.\n\nNever tell me to buy or sell anything. For the portfolio, reason from my policy statement and my sources, and say what would change the picture.',
      version: 2,
      updatedAt: at(25),
    },
    neverMention: [
      { id: 'nvm_1', text: 'stock tips from friends', createdAt: at(60) },
      { id: 'nvm_2', text: 'crypto prices', createdAt: at(45) },
    ],
    suggestions: [
      {
        id: 'sug_1',
        lineId: 'ctx_work3',
        op: 'update',
        text: 'The academic job market next autumn, with this paper as the job market paper',
        evidence: [ev('c_talk')],
        by: 'chat',
        at: at(0.5),
      },
    ],
    settings: DEFAULT_CONTEXT_SETTINGS,
    seenAt: at(1),
  };

  /* The session history. */
  const capexLoop = ['a07', 'a15', 'a17', 'a46', 'a47', 'a31', 'a48', 'a18', 'a07', 'a49', 'a03', 'a46'];
  const plan: HistoryPlan[] = [
    {
      daysAgo: 0,
      hour: 7,
      minute: 40,
      ids: ['a01', 'a33', 'a24'],
      duration: { minutes: 26 },
      chats: [{ id: 'c_fomc', title: 'What to watch at next week’s FOMC' }],
      digest: (item) => ({
        title: 'Getting ready for the December FOMC',
        sections: [
          {
            id: 'summary',
            heading: 'Summary',
            paragraphs: [
              digestPara(
                'A short morning session on the Fed: the FT’s short on whether ',
                digestCite('a December hike', item('a01')),
                ' happens, a clip from September, then the second half of the October press conference again.',
              ),
              digestPara(
                'You went back to the October press conference for the part on inflation; ',
                digestCite('your FOMC chat', digestChat('c_fomc')),
                ' lists what to watch next week.',
              ),
            ],
          },
        ],
      }),
    },
    {
      daysAgo: 1,
      hour: 21,
      minute: 30,
      ids: ['a02', 'a19'],
      duration: { minutes: 41, estimated: true, basis: FROM_PODCASTS },
      chats: [{ id: 'r_unhedged', title: 'Sum up the Unhedged episode on Warsh' }],
      digest: (item) => ({
        title: 'Two Unhedged episodes',
        sections: [
          {
            id: 'summary',
            heading: 'Summary',
            paragraphs: [digestPara('Two FT Unhedged episodes back to back, starting with ', digestCite('the one on Warsh', item('a02')), '.')],
          },
        ],
      }),
    },
    {
      daysAgo: 3,
      hour: 23,
      minute: 20,
      ids: Array.from({ length: 48 }, (_, k) => capexLoop[k % capexLoop.length]),
      duration: { minutes: 140, estimated: true, basis: 'Estimated from the times in your watch and listening history' },
      chats: [
        { id: 's_capex', title: 'AI capex financing' },
        { id: 'c_capex', title: 'Who is financing AI capex?' },
        { id: 'r_board', title: 'Pull my AI capex saves onto a board' },
      ],
      digest: (item) => ({
        title: 'A late night on AI capex',
        sections: [
          {
            id: 'summary',
            heading: 'Summary',
            paragraphs: [
              digestPara('Your longest session this month: over two hours, past one in the morning, going round the same dozen pieces on AI capex and who pays for it.'),
              digestPara(
                'You came back to ',
                digestCite('Patrick Boyle’s video', item('a07')),
                ' and ',
                digestCite('the BIS feature on financing', item('a46')),
                ' more than anything else.',
              ),
              digestPara('I’ve added how AI capex is financed to your ', digestCite('personal context', PERSONAL), ', since it keeps coming up.'),
            ],
          },
          {
            id: 'deep-dive',
            heading: 'Deep Dive',
            paragraphs: [
              digestPara(digestCite('FactSet', item('a47')), ' gives the number you kept looking for: debt covered about a third of hyperscaler capex over the year to mid-2026.'),
              digestPara(
                'The open thread is who holds the off-balance-sheet debt; ',
                digestCite('Fortune’s piece', item('a48')),
                ' is about exactly that, and ',
                digestCite('your capex chat', digestChat('c_capex')),
                ' turned it into three things to watch.',
              ),
              digestPara('All of it is now on the ', digestCite('Portfolio thesis board', digestChat('brd_thesis')), '.'),
            ],
          },
        ],
      }),
    },
    {
      daysAgo: 5,
      hour: 14,
      minute: 5,
      ids: ['a14', 'a13', 'a05', 'a12', 'a41'],
      duration: { minutes: 52 },
      chats: [
        { id: 's_anchor', title: 'inflation expectations anchoring' },
        { id: 'c_anchor', title: 'Are long-run expectations really anchored?' },
      ],
      digest: (item) => ({
        title: 'Anchoring, from four directions',
        sections: [
          {
            id: 'summary',
            heading: 'Summary',
            paragraphs: [
              digestPara(
                'An afternoon on the paper: ',
                digestCite('Malmendier and Nagel', item('a14')),
                ', the forecasters paper, the new NBER paper on subjective models, a talk on local projections and the ECB’s anchoring box.',
              ),
              digestPara('It set up the question you took to ', digestCite('your anchoring chat', digestChat('c_anchor')), ' two days later.'),
            ],
          },
          {
            id: 'deep-dive',
            heading: 'Deep Dive',
            paragraphs: [
              digestPara(
                digestCite('The ECB box', item('a41')),
                ' and the learning story answer different questions: where expectations sit, and why. Both fit on the ',
                digestCite('argument map', digestChat('brd_argument')),
                '.',
              ),
              digestPara('The ', digestCite('local projections talk', item('a12')), ' is the one to rewatch before you settle the robustness section.'),
            ],
          },
        ],
      }),
    },
    {
      daysAgo: 9,
      hour: 19,
      minute: 10,
      ids: ['a10', 'a09', 'a09', 'a11'],
      duration: { minutes: 38 },
      chats: [{ id: 'c_iv', title: 'Explaining 2SLS for Thursday’s section' }],
      digest: (item) => ({
        title: 'Section prep: instrumental variables',
        sections: [
          {
            id: 'summary',
            heading: 'Summary',
            paragraphs: [
              digestPara('Two short econometrics lectures, the second one twice, then part of a Phillips curve lecture.'),
              digestPara(
                digestCite('The two-stage derivation', item('a09')),
                ' is the one you said you’d show in section; ',
                digestCite('your section chat', digestChat('c_iv')),
                ' has the example from your own field.',
              ),
            ],
          },
        ],
      }),
    },
    {
      daysAgo: 14,
      hour: 12,
      minute: 30,
      ids: ['a44', 'a43', 'a59', 'a20', 'a42'],
      duration: { minutes: 44, estimated: true, basis: 'Estimated from the times in your watch history export' },
      chats: [
        { id: 's_em', title: 'emerging markets central banks' },
        { id: 'c_em', title: 'Emerging markets if the Fed hikes again' },
      ],
      digest: (item) => ({
        title: 'Emerging markets and the Fed',
        sections: [
          {
            id: 'summary',
            heading: 'Summary',
            paragraphs: [
              digestPara('A lunchtime search on emerging-market central banks: two IMF pieces, a Bloomberg show on EM debt, a newsletter on India and the Brazil paper.'),
              digestPara(
                'The common thread is credibility: ',
                digestCite('the IMF on Latin America', item('a44')),
                ' and ',
                digestCite('the Brazil paper', item('a42')),
                ' both say it decides how much a Fed hike hurts.',
              ),
            ],
          },
        ],
      }),
    },
    {
      daysAgo: 21,
      hour: 8,
      minute: 15,
      ids: ['a19', 'a17', 'a18'],
      duration: { minutes: 64, estimated: true, basis: FROM_PODCASTS },
      digest: (item) => ({
        title: 'Three podcasts on the walk in',
        sections: [
          {
            id: 'summary',
            heading: 'Summary',
            paragraphs: [
              digestPara(
                'Unhedged on bonds and the Fed, then ',
                digestCite('Odd Lots on AI’s most bullish chart', item('a17')),
                ' and ',
                digestCite('Planet Money on data centers', item('a18')),
                '.',
              ),
            ],
          },
        ],
      }),
    },
    {
      daysAgo: 28,
      hour: 18,
      minute: 0,
      ids: ['a21', 'a22', 'a23', 'a24', 'a25', 'a28'],
      duration: { minutes: 96 },
      chats: [{ id: 's_fomc', title: 'Warsh FOMC rate hike' }],
      digest: (item) => ({
        title: 'Three central banks in one evening',
        sections: [
          {
            id: 'summary',
            heading: 'Summary',
            paragraphs: [
              digestPara(
                'An evening of press conferences: the Bank of England’s November report, the ECB in October, the ',
                digestCite('FOMC in October', item('a24')),
                ', and the IMF’s outlook briefing.',
              ),
              digestPara(
                'You liked the Fed’s and the ECB’s posts announcing their decisions; both are on the ',
                digestCite('FOMC week board', digestChat('brd_fomc')),
                ' with the press conference.',
              ),
            ],
          },
        ],
      }),
    },
  ];
  const history = makeHistory(plan, [...library, ...outside]);

  /* Rules and scheduled tasks. */
  const rules = [
    rule({
      id: 'rul_fomc_digest',
      kind: 'task',
      title: 'FOMC-week digest',
      text: 'You are my FOMC-week briefer. On the Monday of each FOMC week (from my calendar), read what I saved in the six weeks before, group it by question (the decision, the dots, markets, anything on expectations) and email me one page by 7 am.',
      when: { type: 'schedule', cron: '0 7 * * 1' },
      status: 'active',
      source: 'chat',
      chatId: 'r_digest',
      projectId: 'macro',
      unseen: 1,
      nextRunAt: nextAt(7, [1]),
      allow: ['email email.send', 'google_calendar calendar.read_events'],
      notify: { on: true },
      age: 30,
    }),
    rule({
      id: 'rul_reading',
      kind: 'rule',
      title: 'Weekly reading list from saved papers',
      text: 'Every Saturday morning, email me the five papers I saved this week that I haven’t opened, with a line on each and how it fits the paper.',
      when: { type: 'schedule', cron: '0 8 * * 6' },
      status: 'active',
      source: 'chat',
      chatId: 'r_readlist',
      projectId: 'paper',
      unseen: 0,
      nextRunAt: nextAt(8, [6]),
      allow: ['email email.send'],
      age: 16,
    }),
    rule({
      id: 'rul_earnings',
      kind: 'rule',
      title: 'Earnings dates on my calendar',
      text: 'When I save something about a company’s earnings or a central bank meeting, put the date on my calendar the day before, with a link to what I saved.',
      when: { type: 'deadline', offset: '-P1D' },
      status: 'active',
      projectId: 'portfolio',
      unseen: 0,
      allow: ['google_calendar calendar.create_event'],
      age: 75,
    }),
    rule({
      id: 'rul_rg',
      kind: 'task',
      title: 'New citations on ResearchGate',
      text: 'You are my citation watcher. Every Wednesday, check the papers in my “Paper: expectations” list for new citations on ResearchGate, and add any citing paper that tests anchoring to my personal context with a line on what it finds.',
      when: { type: 'schedule', cron: '0 9 * * 3' },
      status: 'on_hold',
      statusNote: 'Waiting for you to sign in to ResearchGate again',
      source: 'chat',
      chatId: 'r_rg',
      projectId: 'paper',
      unseen: 0,
      permission: 'auto',
      allow: ['context context.add'],
      connectors: ['context'],
      age: 20,
    }),
    rule({
      id: 'rul_resurface',
      kind: 'task',
      title: 'Bring back an old paper',
      text: 'You are my history librarian. A few times a week, find a paper or talk I saved months ago that bears on what I’m writing now, and add it to the Paper argument map with a sentence on why.',
      when: { type: 'random', perWeek: 3 },
      status: 'active',
      projectId: 'paper',
      unseen: 2,
      nextRunAt: new Date(Date.now() + 9 * 3_600_000).toISOString(),
      permission: 'auto',
      allow: ['boards board.add'],
      age: 50,
    }),
    rule({
      id: 'rul_capex',
      kind: 'task',
      title: 'AI capex tracker',
      text: 'You are my AI capex note-taker. Every time I save something about AI capex or how it is financed, add the key number and its source to my “AI capex” document. Never make recommendations.',
      when: { type: 'input_event', event: 'item.saved' },
      status: 'paused',
      projectId: 'portfolio',
      unseen: 1,
      permission: 'auto',
      allow: ['documents document.append'],
      age: 45,
    }),
    rule({
      id: 'rul_em',
      kind: 'task',
      title: 'Emerging-market central bank watch',
      text: 'You are my EM watcher. Every Friday evening, sum up the week’s emerging-market central bank decisions from what I saved and from outside results, and note which ones moved against the Fed.',
      when: { type: 'schedule', cron: '0 18 * * 5' },
      status: 'turned_off',
      statusNote: 'It reached this month’s credit cap',
      source: 'chat',
      chatId: 'c_em',
      projectId: 'portfolio',
      unseen: 1,
      model: 'opus-5.5',
      allow: ['email email.send'],
      access: { outside: true },
      age: 35,
    }),
    rule({
      id: 'rul_talk_refs',
      kind: 'rule',
      title: 'Talk reference list',
      text: 'Once, a month before the talk, email me the list of papers I cite in the talk outline with their links.',
      when: { type: 'once', at: new Date(new Date(Date.now() - 4 * 86_400_000).setHours(9, 0, 0, 0)).toISOString() },
      status: 'completed',
      statusNote: 'Sent by email',
      projectId: 'talk',
      unseen: 0,
      allow: ['email email.send'],
      age: 12,
    }),
    rule({
      id: 'rul_section_mail',
      kind: 'task',
      title: 'Section emails to context',
      text: 'You are my teaching inbox helper. When an email about the econometrics course arrives, add the deadline or question to my personal context. Never reply or forward anything.',
      when: { type: 'input_event', event: 'email.received' },
      status: 'active',
      projectId: 'ta',
      unseen: 3,
      permission: 'auto',
      allow: ['context context.add'],
      connectors: ['email', 'context'],
      age: 60,
    }),
  ];
  const book = buildRuleBook({
    rules,
    summaries: {
      rul_fomc_digest: ['Sent a one-page FOMC digest from 9 saves', 'Sent a one-page FOMC digest from 6 saves', 'Not an FOMC week; nothing sent'],
      rul_reading: ['Emailed 5 unread papers', 'Emailed 4 unread papers', 'Emailed 5 unread papers, two on anchoring'],
      rul_earnings: ['Put the December FOMC on your calendar', 'Put 3 earnings dates on your calendar', 'Put the ECB meeting on your calendar'],
      rul_rg: ['2 new citations of the anchoring paper', 'No new citations this week'],
      rul_resurface: [
        'Brought back the 2018 paper on expectations as a policy tool',
        'Brought back a Macro Musings episode on the price level',
        'Brought back the ECB anchoring box',
      ],
      rul_capex: ['Added FactSet’s debt share to “AI capex”', 'Added the BIS estimate to “AI capex”'],
      rul_em: ['Summed up 4 EM rate decisions', 'Summed up 3 EM rate decisions, one cut'],
      rul_talk_refs: ['Sent 14 references by email'],
      rul_section_mail: ['Added a regrade request deadline', 'Added 2 student questions', 'Nothing to add for 3 emails'],
    },
    failures: {
      rul_reading: [{ at: 2, error: 'Couldn’t reach your email. It’s connected again now.' }],
    },
    requests: {
      rul_fomc_digest: {
        integration: 'google_calendar',
        action: 'calendar.create_event',
        detail: 'Block 2:00–3:30 pm on Wednesday 9 December for the statement and press conference',
      },
    },
    waiting: { rul_fomc_digest: 0 },
    runCount: { rul_fomc_digest: 4, rul_reading: 3, rul_earnings: 6, rul_rg: 2, rul_resurface: 8, rul_capex: 5, rul_em: 4, rul_talk_refs: 1, rul_section_mail: 14 },
  });

  /* Plugins: what they use, installed. */
  const INSTALLED = new Set(['youtube', 'x', 'google_calendar', 'email', 'notion', 'gmail']);
  // Days ago each was installed.
  const installed = (days: number) => daysAgoIso(days);
  const OPEN_SOURCE = { publisher: 'Open-source contributors', verified: false } as const;
  const plugins: PluginRecord[] = [
    ...PLUGINS_SEED.map((p): PluginRecord => {
      if (INSTALLED.has(p.id)) return { ...p, state: 'installed', installedAt: p.installedAt ?? installed(400) };
      const { installedAt: _drop, ...rest } = p;
      return { ...rest, state: 'available' };
    }),
    plugin({
      id: 'spotify',
      categories: ['podcasts', 'music'],
      name: 'Spotify',
      kind: 'social',
      state: 'installed',
      installedAt: installed(120),
      description: 'Episodes you saved and played, from the data download Spotify lets you request.',
    }),
    plugin({
      id: 'apple_podcasts',
      categories: ['podcasts', 'news'],
      name: 'Apple Podcasts',
      kind: 'social',
      state: 'installed',
      installedAt: installed(120),
      description: 'Shows you follow and episodes you saved, from the export you send us.',
    }),
    plugin({
      id: 'substack',
      categories: ['articles', 'news'],
      name: 'Substack',
      kind: 'social',
      state: 'installed',
      installedAt: installed(200),
      description: 'Posts from the newsletters you read, from your Substack data export and the posts you forward.',
    }),
    plugin({
      id: 'ft',
      categories: ['articles', 'news', 'reading'],
      name: 'Financial Times',
      kind: 'social',
      state: 'installed',
      installedAt: installed(60),
      ...OPEN_SOURCE,
      description: 'Articles you save to your myFT reading list, from the list you forward or export. Paywalled text stays with the FT.',
    }),
    plugin({
      id: 'researchgate',
      categories: ['articles', 'learning'],
      name: 'ResearchGate',
      kind: 'social',
      state: 'installed',
      installedAt: installed(240),
      ...OPEN_SOURCE,
      description: 'Papers you bookmark and the citation alerts ResearchGate emails you, read from your inbox with your permission.',
    }),
    plugin({
      id: 'ssrn',
      categories: ['articles', 'learning'],
      name: 'SSRN',
      kind: 'social',
      state: 'available',
      ...OPEN_SOURCE,
      description: 'Papers in your SSRN library, from the list you download.',
    }),
    plugin({
      id: 'instapaper',
      categories: ['reading', 'articles'],
      name: 'Instapaper',
      kind: 'social',
      state: 'installed',
      installedAt: installed(300),
      ...OPEN_SOURCE,
      description: 'Your reading list and highlights, from Instapaper’s export.',
    }),
    plugin({
      id: 'zotero',
      categories: ['reading', 'notes', 'learning'],
      name: 'Zotero',
      kind: 'integration',
      state: 'installed',
      installedAt: installed(30),
      ...OPEN_SOURCE,
      description: 'Reads your library through Zotero’s web API and files the papers you save into a collection you choose.',
    }),
    plugin({
      id: 'feedly',
      categories: ['news', 'reading'],
      name: 'Feedly',
      kind: 'social',
      state: 'available',
      ...OPEN_SOURCE,
      description: 'The feeds you follow, from the OPML file Feedly exports.',
    }),
  ];

  /* Eighteen months of what they watched and read, by topic. */
  const topics: Topic[] = [
    {
      id: 'monetary-policy',
      name: 'monetary policy',
      titles: ['FOMC press conference, full', 'What the dots really say', 'Central bank balance sheets explained', 'Why the Fed hiked again', 'ECB decision day recap'],
      channels: ['Rate Desk', 'Policy Notes', 'The Central Banker'],
      platforms: [yt(5), news(4), x(3), web(2)],
      weight: steady(14),
    },
    {
      id: 'expectations',
      name: 'inflation expectations',
      titles: ['Are expectations de-anchoring?', 'Household surveys, explained', 'Breakevens vs surveys', 'Expectations and the Phillips curve'],
      channels: ['Survey Says', 'Macro Seminar'],
      platforms: [web(6), yt(2), news(2)],
      weight: rising(12, 10),
    },
    {
      id: 'ai-capex',
      name: 'AI capex',
      titles: ['Who pays for the data centers?', 'Hyperscaler earnings: capex guidance', 'The power bill for AI', 'Is this a bubble?'],
      channels: ['Compute Capital', 'Chip Ledger'],
      platforms: [news(4), yt(3), web(3), x(1)],
      weight: rising(10, 6),
    },
    {
      id: 'bonds',
      name: 'bond markets',
      titles: ['Why long yields keep rising', 'Term premium in one chart', 'The Treasury auction that went wrong', 'Bond vigilantes, again'],
      channels: ['Curve Watch', 'Duration'],
      platforms: [news(4), web(3), yt(2)],
      weight: rising(8, 8),
    },
    {
      id: 'em',
      name: 'emerging markets',
      titles: ['EM central banks vs the Fed', 'India’s growth story', 'Brazil’s real rates', 'Dollar funding stress'],
      channels: ['Frontier Notes', 'EM Weekly'],
      platforms: [news(3), yt(2), web(2)],
      weight: steady(7),
    },
    {
      id: 'econometrics',
      name: 'econometrics',
      titles: ['Instrumental variables in ten minutes', 'Local projections vs VARs', 'Clustered standard errors', 'Diff-in-diff, the new estimators'],
      channels: ['Stata Hour', 'Metrics Corner'],
      platforms: [yt(6), web(2)],
      weight: steady(5),
    },
    {
      id: 'index-investing',
      name: 'index investing',
      titles: ['Rebalancing twice a year', 'What an IPS should say', 'Fees over 30 years', 'International diversification, revisited'],
      channels: ['Slow Money', 'Boglehead Basics'],
      platforms: [yt(4), web(2)],
      weight: steady(4),
    },
    {
      id: 'china',
      name: 'China economy',
      titles: ['China’s deflation problem', 'Industrial policy and AI', 'Property and local debt'],
      channels: ['Yuan Watch'],
      platforms: [news(3), yt(2)],
      weight: steady(3),
    },
    {
      id: 'crypto',
      name: 'crypto',
      titles: ['Stablecoins and the Treasury market', 'Bitcoin ETF flows', 'What GENIUS changes'],
      channels: ['Block Report', 'Chain Notes'],
      platforms: [x(4), yt(3), news(2)],
      weight: fading(8),
    },
    {
      id: 'careers',
      name: 'research careers',
      titles: ['Pre-doc applications, what worked', 'Reading the econ job market', 'How to write a job market paper'],
      channels: ['Grad Notes'],
      platforms: [web(3), yt(2)],
      weight: fading(6),
    },
    {
      id: 'talks',
      name: 'presenting research',
      titles: ['How to give a conference talk', 'Slides that economists like', 'The 20-minute talk'],
      channels: ['Seminar Skills'],
      platforms: [yt(3), web(1)],
      weight: rising(3, 3),
    },
    {
      id: 'running',
      name: 'running',
      titles: ['First half marathon plan', 'Easy runs, slower than you think', 'Winter running gear'],
      channels: ['Easy Miles'],
      platforms: [yt(3)],
      weight: fading(4),
    },
  ];

  /* What a chat answers when there's no kept conversation for it. */
  const answers: DemoAnswer[] = [
    {
      match: /fomc|\bfed\b|warsh|rate hike|rates/i,
      steps: [
        { label: 'Checking your calendar', seconds: 1.2 },
        { label: 'Reading 8 saved items on the Fed', seconds: 1.5 },
      ],
      blocks: [
        step('cal', 'Checking your calendar', 1.2, 'google-calendar'),
        para('The next FOMC meeting is 8–9 December, with new projections. In October the Fed held at 3¾ to 4 percent, and two members wanted a hike.', S('a25'), S('a24')),
        para(
          'What you’ve saved since leans one way: the Bloomberg Government piece says officials have all but settled on a December hike, Vanguard’s note expected one, and the Unhedged episode is about whether it lands before Christmas. The open question in your saves is January, not December.',
          S('a06'),
          S('a26'),
          S('a02'),
        ),
        itemCard('fed-card', it('a06')),
      ],
    },
    {
      match: /capex|data cent|hyperscal|\bai\b/i,
      steps: [
        { label: 'Reading 11 saved items on AI capex', seconds: 1.8 },
        { label: 'Checking your portfolio notes', seconds: 0.8 },
      ],
      blocks: [
        para(
          'Your saves agree on the direction: AI capex is outgrowing hyperscalers’ cash flow, so more of it is borrowed. FactSet puts debt at about 32% of capex over the year to mid-2026, and the BIS describes vehicles that keep some of that debt off balance sheet.',
          S('a47'),
          S('a46'),
        ),
        para(
          'Where they disagree is what it means. Patrick Boyle and Odd Lots are skeptical of the most bullish readings; the Overshoot sees the boom changing shape rather than ending.',
          S('a07'),
          S('a17'),
          S('a15'),
        ),
        para('For the portfolio this stays context: your policy statement caps any theme at 25%, and you hold these companies at index weight.', [
          personal('Your investment policy statement'),
        ]),
        itemCard('capex-card', it('a46')),
      ],
      remember: { lineId: 'ctx_int1', text: 'How **AI capex** is financed, and what could break' },
    },
    {
      match: /expectation|anchor|paper|survey|household/i,
      steps: [
        { label: 'Reading 17 saved papers', seconds: 2.0 },
        { label: 'Checking the draft outline', seconds: 0.9 },
      ],
      blocks: [
        para(
          'The strongest support for your argument is Malmendier and Nagel: stable long-run expectations can come from experience rather than trust in the target. The ECB’s survey metrics say anchoring holds in levels, which describes where expectations sit, not why.',
          S('a14'),
          S('a41'),
        ),
        para(
          'For the design, the household-survey papers are your neighbors: the 25,000-household survey, the comparison of measurement designs, and the new paper on subjective models of transmission.',
          S('a37', 'a38', 'a05'),
        ),
        para('Your outline still says households “re-anchor”; the sources support “appear to”.', [personal('Your draft outline, section 3')]),
        itemCard('paper-card', it('a14')),
      ],
    },
    {
      steps: [
        { label: 'Looking through your saves and listens', seconds: 1.4 },
        { label: 'Checking the draft against your sources', seconds: 0.8 },
      ],
      blocks: [
        para(
          'This week your saves have been mostly about the December FOMC and AI capex, with two new papers in “Paper: expectations”.',
          S('a06', 'a02'),
          S('a03'),
          S('a05', 'a13'),
        ),
        para(
          'The one you haven’t opened that fits what you’re writing is the NBER paper on households’ subjective models of monetary policy; it’s on your weekend list.',
          S('a05'),
          [personal('Your “To read this weekend” list')],
        ),
        itemCard('default-card', it('a05')),
      ],
    },
  ];

  return {
    id: 'markets',
    label: 'Investor and researcher',
    blurb: 'An economics PhD writing on inflation expectations, with a conference talk and a long-term portfolio to keep an eye on.',
    handle: 'demo-markets',
    timezone: 'America/New_York',
    library,
    outside,
    workspace,
    messages,
    boards,
    context,
    history,
    rules: book,
    plugins,
    topics,
    answers,
    offer: {
      ruleId: 'rul_reading',
      title: 'Weekly reading list from saved papers',
      preview: 'Every Saturday at 8 am: the five papers you saved that week and haven’t opened, with a line on each and how it fits the paper.',
    },
  };
}

function daysAgoIso(n: number): string {
  return new Date(Date.now() - n * 86_400_000).toISOString();
}

export const MARKETS: DemoAccount = {
  id: 'markets',
  label: 'Investor and researcher',
  blurb: 'An economics PhD writing on inflation expectations, with a conference talk and a long-term portfolio to keep an eye on.',
  build,
};
