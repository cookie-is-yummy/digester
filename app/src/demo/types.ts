import type { BoardDoc } from '../boards/types';
import type { StoredTurn } from '../chat/messages';
import type { ResponseBlock } from '../components/chat/types';
import type { EmbedItem } from '../components/embed/types';
import type { ContextSnapshot } from '../context/types';
import type { ScrollSessionRecord, SessionDigestRecord } from '../history/types';
import type { Topic } from '../mock/consumption';
import type { RunOutcome } from '../rules/stores';
import type { RuleRecord, RuleRun } from '../rules/types';
import type { PluginRecord } from '../plugins/types';
import type { WorkspaceSnapshot } from '../workspace/types';

/*
 * A demo account: a made-up person's whole account, as data. Each is written
 * once (src/demo/accounts/) and used three ways:
 *
 * - in the app with no backend, every store starts from it (backend.ts);
 * - `npm run demo:export` writes it out for the backend (backendData.ts):
 *   its history as the exports a person hands over (an Instagram download,
 *   a YouTube Takeout), which the backend's own importer builds a library
 *   from, and everything the app keeps (projects, chats and their turns,
 *   the personal context, rules, boards) as the records its stores exchange;
 * - `npm run demo:seed` sends both to a running backend: the exports as an
 *   import, the records through its own app routes, as the app writes them.
 *
 * Nobody's real data (AGENTS.md rule 9): the people are invented, and what's
 * in their history is public media by organisations and creators, as the
 * playground's stand-ins are. Our own words in it are in the first and
 * second person, with no names.
 */

/** What the person did with an item, and when: days before now (fractions are hours), newest first. */
export type ItemTimes = {
  watched?: readonly number[];
  saved?: readonly number[];
  liked?: readonly number[];
  shared?: readonly number[];
};

/**
 * One thing in the person's history: what the self-feed finds and shows
 * (EmbedItem), plus what the backend's library needs to search it.
 */
export type DemoItem = EmbedItem &
  ItemTimes & {
    /** Who made it: a channel or handle, as the site names them. */
    creator?: string;
    /** The words the site has with it: a post's caption, a video's description, an article's standfirst. Searched. */
    caption?: string;
    /** More words it's found by in the app's stand-in search (topics, techniques). Not shown. */
    keywords?: string;
    /** The person's own lists it's in: a playlist, a saved collection, a reading list. */
    collections?: readonly string[];
  };

/** The steps an answer shows while it's written, and the answer. `match` picks it by the prompt; the first without one is the default. */
export type DemoAnswer = {
  match?: RegExp;
  steps: readonly { label: string; seconds: number }[];
  blocks: ResponseBlock[];
  /** A line it adds to the personal context (an id of `context.lines`, so Undo finds it). */
  remember?: { lineId: string; text: string };
};

/** A demo account's data: every date in it counts back from when it was made. */
export type DemoData = {
  id: string;
  /** Who it is, in a few words: "Art student". Shown where the account's name is. */
  label: string;
  /** One line under it in Settings › Demo. */
  blurb: string;
  /** The person the backend knows it as (people.json), and their time zone. */
  handle: string;
  timezone: string;
  /** Everything in their history, newest saves and watches first. */
  library: DemoItem[];
  /** What a search finds outside it, once "include outside" is on. */
  outside: EmbedItem[];
  workspace: WorkspaceSnapshot;
  /** Each chat's turns, by chat id. */
  messages: Record<string, StoredTurn[]>;
  boards: BoardDoc[];
  context: ContextSnapshot;
  history: { sessions: ScrollSessionRecord[]; digests: SessionDigestRecord[] };
  rules: { seed: RuleRecord[]; runs: RuleRun[]; outcome: (r: RuleRecord) => RunOutcome };
  plugins: PluginRecord[];
  /** What their eighteen months of watching look like, by topic, for the tracker. */
  topics: readonly Topic[];
  answers: readonly DemoAnswer[];
  /** A rule an answer can offer to set up, for a prompt that asks for something regular (an id of `rules.seed`). */
  offer?: { ruleId: string; title: string; preview: string };
};

/** A demo account as written: its name, and its data, made when it's opened (dated back from then). */
export type DemoAccount = {
  id: string;
  label: string;
  blurb: string;
  build: () => DemoData;
};
