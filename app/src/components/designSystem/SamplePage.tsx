import { useState, type ReactNode } from 'react';
import { Dropdown } from '../dropdown/Dropdown';
import { Switch } from '../switch/Switch';
import { Checkbox } from '../checkbox/Checkbox';
import './SamplePage.css';

/*
 * The design system's pieces put together into one page of the app (a task's page, with a slice of the sidebar),
 * for Settings › Developer › Design system. Mock words only, in the first and second person. Built from
 * styles/system.css and the tokens alone, so whatever looks off here is the system's to fix.
 */

type Toast = (message: string, tone?: 'done' | 'info', action?: { label: string; onSelect: () => void }) => void;

const NAV = [
  { id: 'chat', label: 'New chat' },
  { id: 'scroll', label: 'Scroll' },
  { id: 'boards', label: 'Boards' },
  { id: 'rules', label: 'Tasks' },
  { id: 'tracker', label: 'Tracker' },
] as const;

const RECENTS = ['Weeknight dinners', 'Watercolour skin tones', 'Notes for my pitch'];

type Run = { id: string; day: string; meta: string; status: 'sent' | 'needs' | 'failed' | 'skipped' };

const RUNS: readonly Run[] = [
  { id: 'r1', day: 'Sunday 13 December', meta: '14 items · 3 new topics', status: 'sent' },
  { id: 'r2', day: 'Sunday 6 December', meta: '9 items · waiting for your yes', status: 'needs' },
  { id: 'r3', day: 'Sunday 29 November', meta: 'Your email didn’t answer', status: 'failed' },
  { id: 'r4', day: 'Sunday 22 November', meta: 'Nothing new that week', status: 'skipped' },
];

const STATUS_BADGE: Record<Run['status'], { label: string; tone: string }> = {
  sent: { label: 'Sent', tone: 'sd-badge--success' },
  needs: { label: 'Needs you', tone: 'sd-badge--warning' },
  failed: { label: 'Failed', tone: 'sd-badge--danger' },
  skipped: { label: 'Skipped', tone: '' },
};

const SUGGESTIONS = [
  { title: 'A monthly look at your drawing', text: 'You saved 31 sketches and lessons this month. Once a month, see which ones you came back to.', tag: 'From your saves' },
  { title: 'Recipes to your calendar', text: 'Put the recipes you save on a weeknight in your calendar.', tag: 'Calendar' },
  {
    title: 'What you keep coming back to',
    text: 'Topics you return to across YouTube and Instagram, every Friday, with the videos that started each one and how long you spent on it.',
    tag: 'From your history',
  },
];

const SEND_TO = [
  { value: 'email', label: 'Email' },
  { value: 'calendar', label: 'A calendar note' },
  { value: 'app', label: 'Only in the app' },
] as const;

const RANGE = [
  { value: 'month', label: 'Last 4 weeks' },
  { value: 'quarter', label: 'Last 3 months' },
  { value: 'all', label: 'Every run' },
] as const;

const SHOW = [
  { value: 'all', label: 'Everything' },
  { value: 'sent', label: 'Sent' },
  { value: 'failed', label: 'Failed' },
] as const;

const Glyph = ({ d }: { d: string }) => (
  <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={1.3} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={d} />
  </svg>
);
const MORE = 'M3.5 8h.01M8 8h.01M12.5 8h.01';
const PLAY = 'M5 3.5v9l7-4.5z';
const SEARCH = 'M7 12a5 5 0 1 0 0-10 5 5 0 0 0 0 10zM14 14l-3.5-3.5';
const NAV_ICON: Record<(typeof NAV)[number]['id'], string> = {
  chat: 'M8 3v10M3 8h10',
  scroll: 'M4 2.5h8v11H4zM6.5 6l3 2-3 2z',
  boards: 'M2.5 2.5h11v11h-11zM6 5.5h4M6 8h4M6 10.5h2',
  rules: 'M3 4.5h10M3 8h10M3 11.5h6',
  tracker: 'M3 13V8M8 13V3M13 13V6',
};

function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={`sd-sample__card${className ? ` ${className}` : ''}`}>{children}</div>;
}

export function SamplePage({ onToast }: { onToast: Toast }) {
  const [nav, setNav] = useState<(typeof NAV)[number]['id']>('rules');
  const [run, setRun] = useState('r1');
  const [range, setRange] = useState<(typeof RANGE)[number]['value']>('month');
  const [show, setShow] = useState<(typeof SHOW)[number]['value']>('all');
  const [sendTo, setSendTo] = useState<(typeof SEND_TO)[number]['value']>('email');
  const [videos, setVideos] = useState(true);
  const [tellMe, setTellMe] = useState(false);
  const [skip, setSkip] = useState(true);
  const runs = RUNS.filter((r) => show === 'all' || r.status === show);
  return (
    <div className="sd-sample" aria-label="Sample page">
      <nav className="sd-sample__sidebar" aria-label="Sample sidebar">
        {NAV.map((n) => (
          <button key={n.id} type="button" className="sd-sample__row" aria-current={nav === n.id ? 'page' : undefined} onClick={() => setNav(n.id)}>
            <Glyph d={NAV_ICON[n.id]} />
            {n.label}
          </button>
        ))}
        <p className="sd-sample__side-heading sd-type--caption">Recents</p>
        {RECENTS.map((r) => (
          <button key={r} type="button" className="sd-sample__row sd-sample__row--plain">
            {r}
          </button>
        ))}
      </nav>

      <div className="sd-sample__main">
        <p className="sd-sample__crumb sd-type--small">Tasks</p>
        <header className="sd-sample__head">
          <div className="sd-sample__title">
            <h3 className="sd-type--display">Weekly reading digest</h3>
            <span className="sd-badge sd-badge--success">On</span>
            <span className="sd-badge sd-badge--info">Every Sunday</span>
          </div>
          <div className="sd-sample__actions">
            <button type="button" className="sd-btn sd-btn--ghost sd-btn--icon" aria-label="More">
              <Glyph d={MORE} />
            </button>
            <button type="button" className="sd-btn" onClick={() => onToast('Running it now. This takes about a minute.', 'info')}>
              <Glyph d={PLAY} />
              Run now
            </button>
            <button type="button" className="sd-btn sd-btn--primary" onClick={() => onToast('Saved')}>
              Save
            </button>
          </div>
        </header>
        <p className="sd-sample__lede sd-type--body">Every Sunday at 9:00, the articles and videos you saved that week, grouped by what they’re about, in one email.</p>

        <div className="sd-sample__toolbar">
          <Dropdown label="Runs from" value={range} options={RANGE} onChange={setRange} />
          <Dropdown label="Show" value={show} options={SHOW} onChange={setShow} variant="ghost" />
          <label className="sd-sample__search">
            <Glyph d={SEARCH} />
            <input className="sd-input" placeholder="Find in your runs" aria-label="Find in your runs" />
          </label>
        </div>

        <div className="sd-sample__columns">
          <section aria-labelledby="sd-sample-runs">
            <h4 className="sd-sample__heading sd-type--heading" id="sd-sample-runs">
              Runs
            </h4>
            <div className="sd-sample__runs">
              {runs.map((r) => {
                const badge = STATUS_BADGE[r.status];
                return (
                  <button key={r.id} type="button" className="sd-sample__run" aria-current={run === r.id ? 'true' : undefined} onClick={() => setRun(r.id)}>
                    <span className="sd-sample__run-text">
                      <span className="sd-type--body">{r.day}</span>
                      <span className="sd-sample__meta sd-type--small">{r.meta}</span>
                    </span>
                    <span className={`sd-badge ${badge.tone}`}>{badge.label}</span>
                  </button>
                );
              })}
              {runs.length === 0 && (
                <div className="sd-empty">
                  <p className="sd-empty__title">Nothing here</p>
                  <p className="sd-empty__text">No runs match. Try “Everything”.</p>
                </div>
              )}
              {show === 'all' && (
                <div className="sd-sample__run sd-sample__run--loading" aria-label="Loading older runs">
                  <span>
                    <span className="sd-skeleton sd-sample__skeleton" />
                    <span className="sd-skeleton sd-sample__skeleton sd-sample__skeleton--short" />
                  </span>
                  <span className="sd-skeleton sd-sample__skeleton sd-sample__skeleton--tag" />
                </div>
              )}
            </div>
            <div className="sd-sample__note">
              <span className="sd-badge sd-badge--warning">Needs you</span>
              <span className="sd-type--small">The 6 December digest is waiting for your yes before it sends.</span>
              <button type="button" className="sd-btn sd-btn--sm" onClick={() => onToast('Sent to your email')}>
                Send it
              </button>
            </div>
          </section>

          <Card>
            <h4 className="sd-sample__heading sd-type--heading">What it sends</h4>
            <div className="sd-sample__form">
              <div className="sd-sample__field">
                <span className="sd-type--body">Send to</span>
                <Dropdown label="Send to" value={sendTo} options={SEND_TO} onChange={setSendTo} />
              </div>
              <label className="sd-sample__field">
                <span className="sd-type--body">Name</span>
                <input className="sd-input" defaultValue="Weekly reading digest" />
              </label>
              <label className="sd-sample__field">
                <span className="sd-type--body">Last day it runs</span>
                <input className="sd-input" type="date" />
                <span className="sd-sample__meta sd-type--small">Leave it empty to keep it going.</span>
              </label>
              <Switch size="md" checked={videos} onChange={setVideos} label="Include videos you only watched" />
              <Switch size="md" checked={tellMe} onChange={setTellMe} label="Tell me when it has sent" />
              <Checkbox checked={skip} onChange={setSkip} label="Skip weeks with nothing new" />
            </div>
            <div className="sd-sample__footer">
              <button type="button" className="sd-btn sd-btn--ghost">
                Cancel
              </button>
              <button type="button" className="sd-btn sd-btn--primary" onClick={() => onToast('Changes saved')}>
                Save changes
              </button>
            </div>
          </Card>
        </div>

        <Card className="sd-sample__reading">
          <h4 className="sd-sample__heading sd-type--heading">Last digest</h4>
          <p className="sd-type--reading">
            You saved fourteen things this week. Most were about colour: three watercolour lessons on skin tones, and two videos on mixing greys without black.
          </p>
          <p className="sd-sample__meta sd-type--caption">Sent Sunday 13 December at 9:00 · 14 items</p>
        </Card>

        <h4 className="sd-sample__heading sd-sample__heading--gap sd-type--section">Suggested for you</h4>
        <div className="sd-sample__suggestions">
          {SUGGESTIONS.map((s) => (
            <Card key={s.title} className="sd-sample__suggestion">
              <span className="sd-badge">{s.tag}</span>
              <p className="sd-sample__suggestion-title sd-type--heading">{s.title}</p>
              <p className="sd-sample__meta sd-type--small">{s.text}</p>
              <div className="sd-sample__suggestion-actions">
                <button type="button" className="sd-btn sd-btn--sm">
                  Set it up
                </button>
                <button type="button" className="sd-btn sd-btn--sm sd-btn--ghost">
                  Not now
                </button>
              </div>
            </Card>
          ))}
        </div>
      </div>
    </div>
  );
}
