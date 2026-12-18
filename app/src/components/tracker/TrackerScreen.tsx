import { AnimatePresence } from 'motion/react';
import { useRef, useState, type ReactNode } from 'react';
import { MEDIA_KIND_NAMES, SOURCE_KIND_NAMES, WEEKDAY_NAMES, fromKey, hourLabel } from '../../tracker/stats';
import { minutesLabel, NOTICE_LIMITS, useTrackerSettings, type BarColour } from '../../tracker/settings';
import type { MediaKind, SourceKind, TrackerAction, TrackerBar, TrackerBarKind, TrackerFilters, TrackerRange, TrackerStats, TrackerStore } from '../../tracker/types';
import { useTrackerDay, useTrackerStats } from '../../tracker/useTracker';
import { Menu, MenuDivider, MenuHeading, MenuOption, MenuSubmenu } from '../menu/Menu';
import { ChevronDownGlyph } from '../menu/glyphs';
import { CloseGlyph, SlidersToolGlyph } from '../rules/glyphs';
import { Breakdown } from './Breakdown';
import { DayPanel } from './DayPanel';
import { HeatLegend, Heatmap } from './Heatmap';
import { Records } from './Records';
import { AdvancedStats } from './AdvancedStats';
import { BarsChart } from './BarsChart';
import { SourcesIn } from './SourcesIn';
import './TrackerScreen.css';

/*
 * The tracker (A-012): "Your consumption history", as in history.svg, made
 * to be explored. Every part is a filter on the rest: a kind of media in the
 * heatmap's header, a column of the bar chart (topic, channel, weekday,
 * hour), a platform or kind of source in the breakdowns. What's on shows as chips that each let go. A day (from the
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
  /**
   * Whether to offer the entertainment notice. Off on the backend until it can
   * measure what's scrolled in the app and send the notice (search-loop A-046,
   * A-013 F30); until then it would promise what nothing does.
   */
  notice?: boolean;
};

export function TrackerScreen({ store, platformName, onOpenRules, notice = true }: TrackerScreenProps) {
  const [range, setRange] = useState<TrackerRange>({ kind: 'last12' });
  const [action, setAction] = useState<TrackerAction>('all');
  const [filters, setFilters] = useState<TrackerFilters>({});
  const [openDay, setOpenDay] = useState<string | null>(null);
  const [menu, setMenu] = useState<'range' | 'action' | 'options' | 'bars' | null>(null);
  const [settings, updateSettings] = useTrackerSettings();
  const rangeRef = useRef<HTMLButtonElement>(null);
  const actionRef = useRef<HTMLButtonElement>(null);
  const optionsRef = useRef<HTMLButtonElement>(null);
  const barsRef = useRef<HTMLButtonElement>(null);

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

  const topicName = (id: string) => (stats?.bars.topics.status === 'ready' ? stats.bars.topics.data.find((t) => t.id === id)?.label : undefined) ?? id;
  const chips: { key: string; label: string; clear: () => void }[] = [
    ...(action !== 'all' ? [{ key: 'action', label: ACTIONS.find((a) => a.id === action)!.label, clear: () => setAction('all') }] : []),
    ...(filters.mediaKind ? [{ key: 'mediaKind', label: MEDIA_KIND_NAMES[filters.mediaKind][1], clear: () => filter('mediaKind', null) }] : []),
    ...(filters.topic ? [{ key: 'topic', label: topicName(filters.topic), clear: () => filter('topic', null) }] : []),
    ...(filters.platform ? [{ key: 'platform', label: platformName(filters.platform), clear: () => filter('platform', null) }] : []),
    ...(filters.sourceKind ? [{ key: 'sourceKind', label: SOURCE_KIND_NAMES[filters.sourceKind], clear: () => filter('sourceKind', null) }] : []),
    ...(filters.channel ? [{ key: 'channel', label: filters.channel, clear: () => filter('channel', null) }] : []),
    ...(filters.weekday !== undefined ? [{ key: 'weekday', label: `${WEEKDAY_NAMES[filters.weekday]}s`, clear: () => filter('weekday', null) }] : []),
    ...(filters.hour !== undefined ? [{ key: 'hour', label: `${hourLabel(filters.hour)}–${hourLabel((filters.hour + 1) % 24)}`, clear: () => filter('hour', null) }] : []),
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
            className="sd-btn sd-btn--ghost sd-btn--icon sd-tracker__tool"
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
            <MenuHeading>Colour bar charts by</MenuHeading>
            {BAR_COLOURS.map((c) => (
              <MenuOption key={c.id} title={c.label} checked={settings.barColour === c.id} onSelect={() => updateSettings((s) => ({ ...s, barColour: c.id }))} />
            ))}
            {notice && (
              <>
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
                      <MenuOption
                        title="Day"
                        checked={settings.notice.period === 'day'}
                        onSelect={() => updateSettings((s) => ({ ...s, notice: { ...s.notice, period: 'day' } }))}
                      />
                      <MenuOption
                        title="Week"
                        checked={settings.notice.period === 'week'}
                        onSelect={() => updateSettings((s) => ({ ...s, notice: { ...s.notice, period: 'week' } }))}
                      />
                    </MenuSubmenu>
                  </>
                )}
              </>
            )}
          </Menu>
        </header>

        {stats && <SourcesIn sources={stats.sourcesIn} platformName={platformName} selected={filters.platform} onSelect={(id) => filter('platform', id)} />}

        {notice && settings.notice.on && (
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
                  className="sd-select sd-select--ghost sd-picker"
                  aria-haspopup="menu"
                  aria-expanded={menu === 'range'}
                  data-open={menu === 'range' || undefined}
                  onClick={() => setMenu((m) => (m === 'range' ? null : 'range'))}
                >
                  <span className="sd-select__value">{rangeLabel(range)}</span>
                  <span className="sd-select__chevron">
                    <ChevronDownGlyph />
                  </span>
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
                  className="sd-select sd-select--ghost sd-picker sd-picker--quiet"
                  aria-haspopup="menu"
                  aria-expanded={menu === 'action'}
                  data-open={menu === 'action' || undefined}
                  onClick={() => setMenu((m) => (m === 'action' ? null : 'action'))}
                >
                  <span className="sd-select__value">{ACTIONS.find((a) => a.id === action)!.label.toLowerCase()}</span>
                  <span className="sd-select__chevron">
                    <ChevronDownGlyph />
                  </span>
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

            <section className="sd-tracker__section" data-section="bars" aria-label={BAR_KINDS[settings.barKind].label}>
              <h2 className="sd-tracker__title">
                <button
                  ref={barsRef}
                  type="button"
                  className="sd-title-picker"
                  aria-haspopup="menu"
                  aria-expanded={menu === 'bars'}
                  data-open={menu === 'bars' || undefined}
                  onClick={() => setMenu((m) => (m === 'bars' ? null : 'bars'))}
                >
                  {BAR_KINDS[settings.barKind].label}
                  <ChevronDownGlyph />
                </button>
              </h2>
              <Menu
                anchorRef={barsRef}
                open={menu === 'bars'}
                onClose={() => setMenu(null)}
                placement="bottom-start"
                width={190}
                aria-label="Chart"
                initialFocus='[aria-checked="true"]'
              >
                {(Object.keys(BAR_KINDS) as TrackerBarKind[]).map((k) => (
                  <MenuOption
                    key={k}
                    title={BAR_KINDS[k].label}
                    description={BAR_KINDS[k].note}
                    checked={k === settings.barKind}
                    onSelect={() => updateSettings((s) => ({ ...s, barKind: k }))}
                  />
                ))}
              </Menu>
              <BarChartFor kind={settings.barKind} stats={stats} filters={filters} filter={filter} colourBy={settings.barColour} />
            </section>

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

            <Section title="Advanced stats" note="How it changed over time. Follows the filters above, over its own period.">
              <AdvancedStats store={store} action={action} filters={filters} colourBy={settings.barColour} version={stats} />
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

function Section({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <section className="sd-tracker__section" aria-label={title}>
      <h2 className="sd-tracker__title">{title}</h2>
      {note && <p className="sd-tracker__note">{note}</p>}
      {children}
    </section>
  );
}

const BAR_COLOURS: { id: BarColour; label: string }[] = [
  { id: 'none', label: 'One colour' },
  { id: 'platform', label: 'Platform' },
  { id: 'sourceKind', label: 'Kind of source' },
];

const BAR_KINDS: Record<TrackerBarKind, { label: string; note: string }> = {
  topics: { label: 'Topics', note: 'What it was about' },
  channels: { label: 'Channels', note: 'Who made it' },
  weekdays: { label: 'Days of the week', note: 'When in the week' },
  hours: { label: 'Times of day', note: 'When in the day' },
};

/** The picked bar chart, each filtering by what its columns are. */
function BarChartFor({
  kind,
  stats,
  filters,
  filter,
  colourBy,
}: {
  kind: TrackerBarKind;
  stats: TrackerStats;
  filters: TrackerFilters;
  filter: <K extends keyof TrackerFilters>(key: K, value: TrackerFilters[K] | null) => void;
  colourBy: BarColour;
}) {
  if (kind === 'topics' || kind === 'channels') {
    const section = stats.bars[kind];
    if (section.status === 'pending')
      return (
        <div className="sd-bars--pending" aria-busy="true">
          <div className="sd-bars__ghosts" aria-hidden="true">
            {[92, 80, 66, 58, 51, 44, 36, 30, 22, 17, 12, 9].map((h, i) => (
              <i key={i} style={{ height: `${h}%` }} />
            ))}
          </div>
          <p className="sd-tracker__pending">{section.reason}</p>
        </div>
      );
    const key = kind === 'topics' ? 'topic' : 'channel';
    return (
      <>
        <BarsChart bars={section.data} selected={filters[key]} onSelect={(id) => filter(key, id)} colourBy={colourBy} />
        {kind === 'channels' && <p className="sd-tracker__note">Friends’ accounts are left out. Sites on the web have no channel.</p>}
      </>
    );
  }
  const key = kind === 'weekdays' ? 'weekday' : 'hour';
  const bars: TrackerBar[] = kind === 'weekdays' ? stats.bars.weekdays : stats.bars.hours;
  return (
    <BarsChart
      bars={bars}
      selected={filters[key] === undefined ? undefined : String(filters[key])}
      onSelect={(id) => filter(key, id === null ? null : Number(id))}
      colourBy={colourBy}
      slant={false}
      all
      describe={(b) => (kind === 'weekdays' ? `${WEEKDAY_NAMES[Number(b.id)]}s` : `${b.label}–${hourLabel((Number(b.id) + 1) % 24)}`)}
    />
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
