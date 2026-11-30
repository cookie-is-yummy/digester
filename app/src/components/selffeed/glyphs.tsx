import { chromeRem } from '../../styles/scale';

/** The edit button's pen, as drawn in selffeed.svg: 8.56 design units, white, on the dark circle. */
export function PenIcon() {
  return (
    <svg
      style={{ width: chromeRem(9.04), height: chromeRem(9.04), overflow: 'visible' }}
      viewBox="64.9 34 541.1 543.5"
      fill="none"
      stroke="currentColor"
      strokeWidth={54}
      aria-hidden="true"
    >
      <path d="M446.894,55.206L401.994,100.106L539.894,238.006L584.794,193.106C598.394,179.606 605.994,161.206 605.994,142.006C605.994,122.806 598.394,104.406 584.794,90.906L549.094,55.206C535.594,41.606 517.194,34.006 497.994,34.006C478.794,34.006 460.394,41.606 446.894,55.206ZM308.106,193.994L122.9,379.1C112.2,389.8 104.4,403.2 100.3,417.8L64.9,545.6C62.6,553.9 64.9,562.9 71.1,569C77.3,575.1 86.2,577.5 94.5,575.2L222.3,539.7C236.9,535.6 250.2,527.9 261,517.1L446.006,331.894L308.106,193.994Z" />
    </svg>
  );
}
