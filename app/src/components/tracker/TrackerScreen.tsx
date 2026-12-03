import { AnimatePresence } from 'motion/react';
import { useRef, useState, type ReactNode } from 'react';
import { MEDIA_KIND_NAMES, SOURCE_KIND_NAMES, fromKey } from '../../tracker/stats';
import { minutesLabel, NOTICE_LIMITS, useTrackerSettings } from '../../tracker/settings';
import type { MediaKind, SourceKind, TrackerAction, TrackerFilters, TrackerRange, TrackerStore } from '../../tracker/types';
import { useTrackerDay, useTrackerStats } from '../../tracker/useTracker';
import { Menu, MenuDivider, MenuHeading, MenuOption, MenuSubmenu } from '../menu/Menu';
import { ChevronDownGlyph } from '../menu/glyphs';
import { CloseGlyph, SlidersToolGlyph } from '../rules/glyphs';
import { Breakdown } from './Breakdown';
import { DayPanel } from './DayPanel';
import { HeatLegend, Heatmap } from './Heatmap';
import { Records } from './Records';
import { TopicsChart } from './TopicsChart';
import './TrackerScreen.css';

/*
 * The tracker (A-012): "Your consumption history", as in history.svg, made
 * to be explored. Every part is a filter on the rest: a kind of media in the
 * heatmap's header, a topic's column, a platform or kind of source in the
 * breakdowns. What's on shows as chips that each let go. A day (from the
 * heatmap or a record) opens under the heatmap. Everything here is counts,
 * so it costs no model calls; sections that wait on processing say so and
 * fill in when they're ready.
 */

const ACTIONS: { id: TrackerAction; label: string }[] = [
  { id: 'all', label: 'Everything' },
  { id: 'watched', label: 'Watched' },
  { id: 'saved', label: 'Saved' },
  { id: 'shared', label: 'Shared' },
  { id: 'liked', label: 'Liked' },
];

const rangeLabel = (r: TrackerRange) => (r.kind === 'last12' ? 'Last 12 months' : r.kind === 'all' ? 'All time' : String(r.year));
const shortDate = (key: string) => fromKey(key).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
/** Instagram's export keeps views for its last ~10 days only (04-intake.md). */
const INSTAGRAM_VIEW_DAYS = 10;

export type TrackerScreenProps = {
  store: TrackerStore;
  platformName: (id: string) => string;
  /** Opens the Rules page, where the notice's rule is listed. */
  onOpenRules?: () => void;
};

export function TrackerScreen({ store, platformName, onOpenRules }: TrackerScreenProps) {
  const [range, setRange] = useState<TrackerRange>({ kind: 'last12' });
  const [action, setAction] = useState<TrackerAction>('all');
  const [filters, setFilters] = useState<TrackerFilters>({});
  const [openDay, setOpenDay] = useState<string | null>(null);
  const [menu, setMenu] = useState<'range' | 'action' | 'options' | null>(null);
  const [settings, updateSettings] = useTrackerSettings();
  const rangeRef = useRef<HTMLButtonElement>(null);
  const actionRef = useRef<HTMLButtonElement>(null);
  const optionsRef = useRef<HTMLButtonElement>(null);

  const query = { range, action, filters };
  const { stats, error, loading, retry } = useTrackerStats(store, query);
  const { day, error: dayError } = useTrackerDay(store, openDay, query);

  const filter = <K extends keyof TrackerFilters>(key: K, value: TrackerFilters[K] | null) =>
    setFilters((f) => {
      const next = { ...f };
      if (value === null || value === undefined) delete next[key];
      else next[key] = value;
      return next;
    });

  const topicName = (id: string) => (stats?.topics.status === 'ready' ? stats.topics.data.find((t) => t.id === id)?.name : undefined) ?? id;
  const chips: { key: string; label: string; clear: () => void }[] = [
    ...(action !== 'all' ? [{ key: 'action', label: ACTIONS.find((a) => a.id === action)!.label, clear: () => setAction('all') }] : []),
    ...(filters.mediaKind ? [{ key: 'mediaKind', label: MEDIA_KIND_NAMES[filters.mediaKind][1], clear: () => filter('mediaKind', null) }] : []),
    ...(filters.topic ? [{ key: 'topic', label: topicName(filters.topic), clear: () => filter('topic', null) }] : []),
    ...(filters.platform ? [{ key: 'platform', label: platformName(filters.platform), clear: () => filter('platform', null) }] : []),
    ...(filters.sourceKind ? [{ key: 'sourceKind', label: SOURCE_KIND_NAMES[filters.sourceKind], clear: () => filter('sourceKind', null) }] : []),
  ];

  const unit: [string, string] = filters.mediaKind ? MEDIA_KIND_NAMES[filters.mediaKind] : ['thing', 'things'];
  const today = Date.now();
  const instagramNote = (date: string) =>
    (filters.platform === 'instagram' || (!filters.platform && action === 'watched')) && today - fromKey(date).getTime() > INSTAGRAM_VIEW_DAYS * 86_400_000
      ? 'Instagram’s export keeps views for about 10 days, so earlier Instagram days show only likes, saves and shares.'
      : null;

  const h = stats?.headline;
  const rangeDays = stats ? Math.round((fromKey(stats.to).getTime() - fromKey(stats.from).getTime()) / 86_400_000) + 1 : 0;

  return (
    <div className="sd-tracker">
      <div className="sd-tracker__column">
        <header className="sd-tracker__top">
          <h1 className="sd-tracker__heading">Your consumption history</h1>
          <button
            ref={optionsRef}
            type="button"
            className="sd-tracker__tool"
            aria-label="Tracker options"
            aria-haspopup="menu"
            aria-expanded={menu === 'options'}
            data-open={menu === 'options' || undefined}
            onClick={() => setMenu((m) => (m === 'options' ? null : 'options'))}
          >
            <SlidersToolGlyph />
          </button>
          <Menu anchorRef={optionsRef} open={menu === 'options'} onClose={() => setMenu(null)} placement="bottom-end" width={260} aria-label="Tracker options">
            <MenuHeading>Breakdowns as</MenuHeading>
            <MenuOption title="Bars" checked={settings.chart === 'bars'} onSelect={() => updateSettings((s) => ({ ...s, chart: 'bars' }))} />
            <MenuOption title="Pies" checked={settings.chart === 'pies'} onSelect={() => updateSettings((s) => ({ ...s, chart: 'pies' }))} />
            <MenuDivider />
            <MenuHeading>Entertainment notice</MenuHeading>
            <MenuOption
              role="menuitemcheckbox"
              keepOpen
              title="Tell me past a limit"
              description="Counts only time scrolled in the app. Off unless you turn it on."
              checked={settings.notice.on}
              onSelect={() => updateSettings((s) => ({ ...s, notice: { ...s.notice, on: !s.notice.on } }))}
            />
            {settings.notice.on && (
              <>
                <MenuSubmenu id="limit" label="Limit" value={minutesLabel(settings.notice.limitMinutes)} width={150}>
                  {NOTICE_LIMITS.map((m) => (
                    <MenuOption
                      key={m}
                      title={minutesLabel(m)}
                      checked={settings.notice.limitMinutes === m}
                      onSelect={() => updateSettings((s) => ({ ...s, notice: { ...s.notice, limitMinutes: m } }))}
                    />
                  ))}
                </MenuSubmenu>
                <MenuSubmenu id="period" label="Per" value={settings.notice.period} width={150}>
                  <MenuOption title="Day" checked={settings.notice.period === 'day'} onSelect={() => updateSettings((s) => ({ ...s, notice: { ...s.notice, period: 'day' } }))} />
                  <MenuOption
                    title="Week"
                    checked={settings.notice.period === 'week'}
                    onSelect={() => updateSettings((s) => ({ ...s, notice: { ...s.notice, period: 'week' } }))}
                  />
                </MenuSubmenu>
              </>
            )}
          </Menu>
        </header>

        {settings.notice.on && (
          <p className="sd-tracker__notice">
            You’ll get a notice when entertainment you scroll in the app passes {minutesLabel(settings.notice.limitMinutes)} a {settings.notice.period}. It’s a rule you can pause
            {onOpenRules ? (
              <>
                {' '}
                on the{' '}
                <button type="button" className="sd-tracker__link" onClick={onOpenRules}>
                  Rules page
                </button>
              </>
            ) : (
              ' on the Rules page'
            )}
            .
          </p>
        )}

        {error && !stats ? (
          <p className="sd-tracker__empty">
            Couldn’t load your history: {error}{' '}
            <button type="button" className="sd-tracker__link" onClick={retry}>
              Try again
            </button>
          </p>
        ) : !stats || !h ? (
          <p className="sd-tracker__pending" aria-busy="true">
            Counting your history…
          </p>
        ) : (
          <div className="sd-tracker__body" data-loading={loading || undefined}>
            <ul className="sd-tiles">
              <Tile label="In this range" value={h.total.toLocaleString()} detail={`${shortDate(stats.from)} to ${shortDate(stats.to)}`} />
              <Tile label="Days active" value={h.daysActive.toLocaleString()} detail={`of ${rangeDays.toLocaleString()}`} />
              <Tile
                label="Longest streak"
                value={`${h.longestStreak.days} ${h.longestStreak.days === 1 ? 'day' : 'days'}`}
                detail={h.longestStreak.from ? `from ${shortDate(h.longestStreak.from)}` : undefined}
                onClick={h.longestStreak.from ? () => setOpenDay(h.longestStreak.from!) : undefined}
              />
              <Tile
                label="Busiest day"
                value={h.busiestDay ? h.busiestDay.count.toLocaleString() : '–'}
                detail={h.busiestDay ? shortDate(h.busiestDay.date) : undefined}
                onClick={h.busiestDay ? () => setOpenDay(h.busiestDay!.date) : undefined}
              />
              <Tile
                label="Time"
                value={`~${minutesLabel(h.estMinutes).replace(/ \d+m$/, '')}`}
                detail="estimated"
                hint="Estimated from what kind of media each thing was: exports say what you watched, not for how long. Time scrolled in the app is measured."
              />
            </ul>

            {chips.length > 0 && (
              <div className="sd-chips" role="group" aria-label="Filters">
                {chips.map((c) => (
                  <button key={c.key} type="button" className="sd-chip" data-chip={c.key} onClick={c.clear} aria-label={`Stop filtering by ${c.label}`}>
                    {c.label}
                    <CloseGlyph />
                  </button>
                ))}
                {chips.length > 1 && (
                  <button
                    type="button"
                    className="sd-tracker__link"
                    onClick={() => {
                      setFilters({});
                      setAction('all');
                    }}
                  >
                    Clear all
                  </button>
                )}
              </div>
            )}

            <section className="sd-tracker__section" aria-label="Activity">
              <div className="sd-heat-bar">
                <button
                  ref={rangeRef}
                  type="button"
                  className="sd-picker"
                  aria-haspopup="menu"
                  aria-expanded={menu === 'range'}
                  data-open={menu === 'range' || undefined}
                  onClick={() => setMenu((m) => (m === 'range' ? null : 'range'))}
                >
                  {rangeLabel(range)}
                  <ChevronDownGlyph />
                </button>
                <Menu
                  anchorRef={rangeRef}
                  open={menu === 'range'}
                  onClose={() => setMenu(null)}
                  placement="bottom-start"
                  width={180}
                  aria-label="Range"
                  initialFocus='[aria-checked="true"]'
                >
                  {([{ kind: 'last12' }, { kind: 'all' }, ...stats.years.map((year) => ({ kind: 'year', year }))] as TrackerRange[]).map((r) => (
                    <MenuOption key={rangeLabel(r)} title={rangeLabel(r)} checked={rangeLabel(r) === rangeLabel(range)} onSelect={() => setRange(r)} />
                  ))}
                </Menu>
                <button
                  ref={actionRef}
                  type="button"
                  className="sd-picker sd-picker--quiet"
                  aria-haspopup="menu"
                  aria-expanded={menu === 'action'}
                  data-open={menu === 'action' || undefined}
                  onClick={() => setMenu((m) => (m === 'action' ? null : 'action'))}
                >
                  {ACTIONS.find((a) => a.id === action)!.label.toLowerCase()}
                  <ChevronDownGlyph />
                </button>
                <Menu
                  anchorRef={actionRef}
                  open={menu === 'action'}
                  onClose={() => setMenu(null)}
                  placement="bottom-start"
                  width={160}
                  aria-label="What to count"
                  initialFocus='[aria-checked="true"]'
                >
                  {ACTIONS.map((a) => (
                    <MenuOption key={a.id} title={a.label} checked={a.id === action} onSelect={() => setAction(a.id)} />
                  ))}
                </Menu>
                <ul className="sd-kinds" aria-label="Kinds of media">
                  {h.kinds.map((k) => (
                    <li key={k.kind}>
                      <button
                        type="button"
                        className="sd-kind"
                        aria-pressed={filters.mediaKind === k.kind}
                        data-faded={(filters.mediaKind && filters.mediaKind !== k.kind) || undefined}
                        onClick={() => filter('mediaKind', filters.mediaKind === k.kind ? null : (k.kind as MediaKind))}
                      >
                        {k.count.toLocaleString()} {MEDIA_KIND_NAMES[k.kind][k.count === 1 ? 0 : 1]}
                      </button>
                    </li>
                  ))}
                </ul>
                <HeatLegend />
              </div>
              <Heatmap
                from={stats.from}
                to={stats.to}
                counts={stats.heatmap}
                selected={openDay}
                onOpenDay={(d) => setOpenDay((o) => (o === d ? null : d))}
                unit={unit}
                noteFor={instagramNote}
              />
              <AnimatePresence initial={false}>
                {openDay && <DayPanel key="day" date={openDay} day={day} error={dayError} platformName={platformName} onClose={() => setOpenDay(null)} />}
              </AnimatePresence>
            </section>

            <Section title="Topics">
              <TopicsChart topics={stats.topics} selected={filters.topic} onSelect={(id) => filter('topic', id)} />
            </Section>

            <Section title="Where it comes from">
              <div className="sd-breakdowns">
                <Breakdown
                  title="By platform"
                  kind="platform"
                  parts={stats.sources.platforms}
                  style={settings.chart}
                  selected={filters.platform}
                  onSelect={(id) => filter('platform', id)}
                />
                <Breakdown
                  title="By kind of source"
                  kind="sourceKind"
                  parts={stats.sources.kinds}
                  style={settings.chart}
                  selected={filters.sourceKind}
                  onSelect={(id) => filter('sourceKind', id as SourceKind | null)}
                />
              </div>
            </Section>

            <Section title="Records">
              <Records records={stats.records} onOpenDay={setOpenDay} />
            </Section>
          </div>
        )}
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="sd-tracker__section" aria-label={title}>
      <h2 className="sd-tracker__title">{title}</h2>
      {children}
    </section>
  );
}

function Tile({ label, value, detail, onClick, hint }: { label: string; value: string; detail?: string; onClick?: () => void; hint?: string }) {
  const body = (
    <>
      <span className="sd-tile__label">{label}</span>
      <span className="sd-tile__value">{value}</span>
      {detail && <span className="sd-tile__detail">{detail}</span>}
    </>
  );
  return (
    <li>
      {onClick ? (
        <button type="button" className="sd-tile" onClick={onClick} title={hint}>
          {body}
        </button>
      ) : (
        <div className="sd-tile" title={hint}>
          {body}
        </div>
      )}
    </li>
  );
}
