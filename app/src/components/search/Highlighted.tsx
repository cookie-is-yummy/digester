import type { MatchRange } from '../../search/types';

/** Text with where it matched what's typed shown stronger (a <mark>, styled as weight and colour, not a background). */
export function Highlighted({ text, match }: { text: string; match?: MatchRange }) {
  if (!match || match.end <= match.start) return <>{text}</>;
  return (
    <>
      {text.slice(0, match.start)}
      <mark className="sd-finder__match">{text.slice(match.start, match.end)}</mark>
      {text.slice(match.end)}
    </>
  );
}
