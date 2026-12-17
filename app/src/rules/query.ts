import { describeTrigger } from './describe';
import type { RuleKind, RuleRecord, RuleSource, RuleStatus, RuleTemplate } from './types';
import { STATUS_LABEL } from './view';

/*
 * Searching, filtering and sorting the Rules page: what the search field,
 * the filter menu and the sort menu choose, and the rules (or templates)
 * that answer it.
 */

export type RulesSort = 'next' | 'name';

export type RulesQuery = {
  /** Words that must all appear in the title, the prompt, the project, when it runs or its status. */
  search: string;
  kind: 'all' | RuleKind;
  source: 'all' | RuleSource;
  /** Completed one-offs aren't a status to filter by: "Include completed" shows them. */
  status: 'all' | Exclude<RuleStatus, 'completed'>;
  sort: RulesSort;
  includeCompleted: boolean;
};

export const DEFAULT_RULES_QUERY: RulesQuery = { search: '', kind: 'all', source: 'all', status: 'all', sort: 'next', includeCompleted: false };

/** The filter menu chooses something other than "All". */
export const isFiltered = (q: RulesQuery) => q.kind !== 'all' || q.source !== 'all' || q.status !== 'all';

const words = (search: string) => search.toLowerCase().split(/\s+/).filter(Boolean);
const matches = (haystack: string, terms: string[]) => {
  const h = haystack.toLowerCase();
  return terms.every((t) => h.includes(t));
};

/**
 * Next run: the soonest first; then those that run when something happens
 * (no set time), then those not running; each of those by name. Name: A to Z.
 */
function compare(sort: RulesSort) {
  const name = (a: RuleRecord, b: RuleRecord) => a.title.localeCompare(b.title, undefined, { sensitivity: 'base' }) || a.id.localeCompare(b.id);
  if (sort === 'name') return name;
  const group = (r: RuleRecord) => (r.status !== 'active' ? 2 : r.nextRunAt ? 0 : 1);
  return (a: RuleRecord, b: RuleRecord) =>
    group(a) - group(b) || (a.nextRunAt && b.nextRunAt ? a.nextRunAt.localeCompare(b.nextRunAt) : 0) || name(a, b);
}

export function queryRules(rules: readonly RuleRecord[], q: RulesQuery, projectName: (id: string) => string | undefined = () => undefined): RuleRecord[] {
  const terms = words(q.search);
  return rules
    .filter((r) => q.includeCompleted || r.status !== 'completed')
    .filter((r) => q.kind === 'all' || r.kind === q.kind)
    .filter((r) => q.source === 'all' || r.source === q.source)
    .filter((r) => q.status === 'all' || r.status === q.status)
    .filter(
      (r) =>
        terms.length === 0 ||
        matches([r.title, r.text, r.projectId ? (projectName(r.projectId) ?? '') : '', describeTrigger(r.when), STATUS_LABEL[r.status]].join('\n'), terms),
    )
    .sort(compare(q.sort));
}

export function queryTemplates(templates: readonly RuleTemplate[], search: string): RuleTemplate[] {
  const terms = words(search);
  if (terms.length === 0) return [...templates];
  return templates.filter((t) => matches([t.title, t.description, describeTrigger(t.when)].join('\n'), terms));
}
