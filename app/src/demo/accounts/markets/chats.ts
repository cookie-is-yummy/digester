import type { StoredTurn } from '../../../chat/messages';
import { itemCard, para, personal, source, step, turn } from '../../kit';
import type { DemoItem } from '../../types';

/*
 * The investor and researcher's kept conversations: answers grounded in
 * what they saved, careful about what each source does and doesn't show,
 * and never advice beyond reasoning from their own sources.
 */

export function marketsMessages(it: (id: string) => DemoItem): Record<string, StoredTurn[]> {
  const S = (...ids: string[]) => ids.map((id) => source(it(id)));

  return {
    c_anchor: [
      turn(
        'c_anchor',
        0,
        'Are long-run inflation expectations actually anchored, or does it only look that way?',
        2,
        [
          para(
            'Your saves give two answers that are less opposed than they sound. Malmendier and Nagel argue that the stability of long-run expectations comes from people learning from the inflation they have lived through, not from trust in the target, so it can look like anchoring and still give way after a long enough run of high inflation.',
            S('a14'),
          ),
          para(
            'The ECB box you saved measures anchoring directly from surveys and finds level anchoring broadly holds in the euro area. That is a statement about where expectations sit, not why they sit there, so it fits with the learning story rather than refuting it.',
            S('a41'),
          ),
          para(
            'The emerging-market evidence is where the distinction bites. The IMF’s Latin America work finds tightening surprises buy anchoring slowly while loosening surprises lose it fast, and the Brazil paper separates credibility from how hard the central bank is believed to react. Both are mechanisms, and both would be invisible in a plain level measure.',
            S('a44', 'a42'),
          ),
          para(
            'Your outline’s section 3 says households “re-anchor once the shock passes”. On these sources I’d soften that to “appear to re-anchor”, and make the learning channel the thing your experiment tests.',
            [personal('Your draft outline, section 3')],
          ),
          itemCard('anchor-card', it('a14')),
        ],
        [
          ['Reading 9 saved papers on anchoring', 1.8],
          ['Checking the draft outline in this project', 0.9],
        ],
      ),
      turn('c_anchor', 1, 'Which part of that would a referee push back on hardest?', 2, [
        para(
          'Probably anything that leans on market-based measures. The San Francisco Fed letter you saved is clear that breakevens carry risk and liquidity premiums as well as expectations, so a referee will ask how you separate them before you call a move “de-anchoring”.',
          S('a40'),
        ),
        para(
          'The second is design. The NBER comparison of information treatments, vignettes and event studies finds the same direction from all three but much larger effects from vignettes. If any of your results come from hypotheticals, show the size against an information-treatment benchmark.',
          S('a38'),
        ),
        para('Both are already on the referee’s list you uploaded, as points 2 and 4.', [personal('Referee 2: main points')]),
      ]),
    ],

    c_lit: [
      turn(
        'c_lit',
        0,
        'Map the literature for section 2 from what I’ve saved, in three or four groups',
        9,
        [
          para(
            'Four groups cover almost everything in your “Paper: expectations” list. First, survey experiments on how households update: the supermarket-prices experiments, the 25,000-household survey on what people think tightening does, the comparison of measurement designs, and the newer paper on households’ subjective models of transmission.',
            S('a37', 'a38', 'a05'),
            S('a35'),
          ),
          para(
            'Second, whether anchoring is real: Malmendier and Nagel on learning, the ECB’s survey-based metrics, and the IMF’s Latin America evidence.',
            S('a14'),
            S('a41'),
            S('a44'),
          ),
          para(
            'Third, forecasters and models: the paper on who saw 2021 coming, where the source of the prior mattered more than the model, and the LLM survey paper, which is your methods footnote.',
            S('a13', 'a39'),
          ),
          para(
            'Fourth, a survey to open with: D’Acunto, Malmendier and Weber on what the micro data say. It sets up the facts (high, dispersed, driven by everyday prices) the other three groups explain.',
            S('a36'),
          ),
          itemCard('lit-card', it('a36')),
        ],
        [
          ['Reading the 17 items in “Paper: expectations”', 2.1],
          ['Grouping them by question', 1.2],
        ],
      ),
    ],

    c_llm: [
      turn(
        'c_llm',
        0,
        'Could LLM “respondents” stand in for one wave of the household survey?',
        26,
        [
          para(
            'Not on the evidence you have saved. The Bank of England paper puts a language model through its own Inflation Attitudes Survey and finds it has no consistent model of consumer price inflation, which is exactly what your wave is meant to measure.',
            S('a39'),
          ),
          para(
            'There’s a second problem: even real people answer hypotheticals differently from information treatments, by a lot. A simulated respondent is one step further from behavior than a vignette.',
            S('a38'),
          ),
          para('Where it could help is piloting: checking question wording before you pay for a wave. That keeps it out of the results, which is where you said you wanted it.', [
            personal('“I don’t want a methods section a referee can sink in one paragraph”', true),
          ]),
        ],
        [['Reading 2 saved papers on survey methods', 1.3]],
      ),
    ],

    c_talk: [
      turn(
        'c_talk',
        0,
        'Turn the paper into a 20-minute talk, one idea per slide',
        4,
        [
          step('cal', 'Checking your calendar', 1.4, 'google-calendar'),
          para('Your talk is on 8 January, and you have a practice run with your reading group on 17 December, so this outline aims to be ready a week before that.', [
            personal('Calendar: “Conference talk” and “Reading group practice”'),
          ]),
          para(
            'Open with the question, not the literature: the Fed chair’s Jackson Hole keynote framed the 2% target as a firm commitment, and your paper asks whether households hear it that way. One slide, the speech on it, no bullet points.',
            S('a51'),
          ),
          para(
            'Then the puzzle in one chart: expectations look anchored in surveys (the ECB box) but the learning story says that can be fragile (Malmendier and Nagel). Slides 3 to 8 are your design and the main result; the MIT Phillips curve lecture is a good model for how slowly to build the expectations term for a mixed audience.',
            S('a41'),
            S('a14'),
            S('a11'),
          ),
          para(
            'Close on the market side: the San Francisco Fed’s breakeven results show the same direction as your households, which makes a clean last slide before questions.',
            S('a40'),
          ),
          itemCard('talk-card', it('a51')),
        ],
        [['Reading your talk outline and draft', 1.6]],
      ),
      turn('c_talk', 1, 'Cut it to 12 slides', 4, [
        para(
          'Twelve: question (1), puzzle (2), why households (3), design (4–5), main result (6–7), mechanism (8), robustness in one table (9), markets agree (10), what it means for central banks (11), thanks (12). Robustness moves to backup slides; you said questions usually go there anyway.',
          [personal('Your talk outline')],
        ),
      ]),
    ],

    c_capex: [
      turn(
        'c_capex',
        0,
        'Who is actually financing the AI capex boom?',
        6,
        [
          para(
            'Increasingly, lenders. The BIS feature you saved says hyperscalers’ investment has outgrown what they usually spend, so a rising share is borrowed, mainly through corporate bonds, with some moved off balance sheet into vehicles that raise private debt against data center leases.',
            S('a46'),
          ),
          para(
            'FactSet puts numbers on it: debt covered about 32% of hyperscaler capex over the twelve months to mid-2026, up from 9% in fiscal 2024, and equity issuance is back in the mix too.',
            S('a47'),
          ),
          para(
            'The open question in your saves is who holds the off-balance-sheet part. Fortune’s piece is about exactly that gap at the Fed, and the Unhedged episode on hyperscaler debt covers the market side.',
            S('a48'),
            S('a31'),
          ),
          para(
            'For your own holdings this is context, not a signal: your policy statement caps any one theme at 25%, and your index funds already carry these companies at market weight.',
            [personal('Your investment policy statement')],
          ),
          itemCard('capex-card', it('a46')),
        ],
        [
          ['Reading 11 saved items on AI capex', 1.9],
          ['Checking your portfolio notes', 0.8],
        ],
      ),
      turn('c_capex', 1, 'What would tell me the financing is getting stretched?', 6, [
        para(
          'From your own sources, three things to watch: the debt share of capex keeps rising past FactSet’s 32%; more of it moves into off-balance-sheet vehicles of the kind the BIS describes; and spending keeps growing faster than the cash flow it was meant to come from.',
          S('a47'),
          S('a46'),
        ),
        para('The Overshoot’s latest adds a fourth: AI labs turning into builders themselves, which spreads the borrowing to firms with thinner cash flow.', S('a15')),
        para('If you’d like, a rule could add each new save on this to the Portfolio thesis board, so the evidence stays in one place.'),
      ]),
    ],

    c_em: [
      turn(
        'c_em',
        0,
        'If the Fed hikes again, what do my saves say about emerging markets?',
        13,
        [
          para(
            'They point to credibility as the dividing line. The IMF’s Latin America post finds anchored expectations cushioned the oil shock, and its working paper on eleven inflation-targeting emerging markets finds transmission depends on the state of the economy, so the same Fed hike lands differently.',
            S('a44', 'a43'),
          ),
          para(
            'The Brazil paper adds that markets judge credibility and the strength of the central bank’s reaction separately; a central bank can be trusted on the target and still be expected to move slowly.',
            S('a42'),
          ),
          para('On the dollar side, the Macro Musings episode on sanctions and correspondent banking is the background for why dollar funding matters at all.', S('a04')),
          para(
            'Your emerging-markets fund is about 8% of the portfolio, inside the range you set. Nothing here says to change that; it says which countries’ central banks to read when the Fed moves.',
            [personal('Your investment policy statement')],
          ),
          itemCard('em-card', it('a44')),
        ],
        [['Reading 7 saved items on emerging markets', 1.5]],
      ),
    ],

    c_fomc: [
      turn(
        'c_fomc',
        0,
        'What should I watch at next week’s FOMC?',
        1,
        [
          step('cal', 'Checking your calendar', 1.2, 'google-calendar'),
          para(
            'The meeting is Tuesday and Wednesday, 8–9 December, with a new Summary of Economic Projections. The statement comes Wednesday at 2:00 pm and the press conference at 2:30; your Wednesday afternoon is free apart from office hours at 4.',
            [personal('Calendar: Wednesday 9 December')],
          ),
          para(
            'In October the Fed held at 3¾ to 4 percent with two dissents for a hike. The Bloomberg Government piece you saved says officials have all but settled on a December hike, and that the debate has moved to January.',
            S('a25', 'a24'),
            S('a06'),
          ),
          para(
            'So the things that will move your read: the dots for 2027, whether the dissents switch sides, and how the statement describes inflation. The Unhedged episode and the FT short from this week are both on whether a hike lands before Christmas.',
            S('a02'),
            S('a01'),
          ),
          para('For the paper, keep an ear on how the chair talks about expectations; you said you want quotes for the talk.', [
            personal('“Save me any line about expectations for the talk”', true),
          ]),
          itemCard('fomc-card', it('a24')),
        ],
        [['Reading 8 saved items on the FOMC', 1.6]],
      ),
      turn('c_fomc', 1, 'Put the statement and the press conference on my calendar', 1, [
        step('add', 'Adding 2 events to your calendar', 1.1, 'google-calendar'),
        para('Done: “FOMC statement” at 2:00 pm and “FOMC press conference” at 2:30 pm on Wednesday 9 December, each with a link to the FOMC week board.'),
      ]),
    ],

    c_iv: [
      turn(
        'c_iv',
        0,
        'Explain 2SLS for Thursday’s section, with an example from my field',
        8,
        [
          para(
            'Start with Ben Lambert’s introduction for why OLS fails when a regressor is endogenous, then his two-stage derivation: first regress the endogenous variable on the instrument, then the outcome on the fitted values.',
            S('a10', 'a09'),
          ),
          para(
            'An example your students can picture: does a household’s inflation expectation change its spending? Expectations are endogenous (people who spend more notice more prices). A randomized information treatment, like the ones in the supermarket-prices experiments, shifts expectations but has no other reason to change spending, so it can instrument for them.',
            S('a35'),
          ),
          para(
            'First stage: expectations on the treatment. Second stage: spending on predicted expectations. It also sets up question 3 of problem set 6, which asks for the exclusion restriction in words.',
            [personal('Problem set 6')],
          ),
          itemCard('iv-card', it('a09')),
        ],
        [['Reading your section notes and problem set', 1.1]],
      ),
    ],

    r_digest: [
      turn('r_digest', 0, 'Every FOMC week, send me a digest of what I’ve saved about the meeting', 3, [
        step('cal', 'Reading the FOMC dates on your calendar', 1.0, 'google-calendar'),
        para(
          'Set up as “FOMC-week digest”. On the Monday of each FOMC week it reads your saves from the six weeks before, groups them by question (the decision, the dots, markets, anything on expectations) and emails you one page by 7 am.',
        ),
        para(
          'The next one goes out Monday 7 December. From what you have now it would lead with the Bloomberg Government piece and the Unhedged episode, and put the October press conference at the bottom as background.',
          S('a06'),
          S('a02'),
          S('a24'),
        ),
        para('It asks before it adds anything to your calendar; you can let it always do that from the rule’s page.'),
      ]),
    ],
  };
}
