import { discValue, type Disc, type RoundScore, type Seat } from '@crok/shared';

export interface Row { label: string; each: number; n: [number, number] }
/** Rows for the running count. If the board on hand does not add up to the official score, one honest line replaces the regions. */
export function rows(score: RoundScore, board: Disc[]): Row[] {
  const r: Row[] = [{ label: 'Twenties', each: 20, n: [...score.twenties] }, { label: 'Fifteens', each: 15, n: [0, 0] }, { label: 'Tens', each: 10, n: [0, 0] }, { label: 'Fives', each: 5, n: [0, 0] }];
  for (const d of board) { const v = discValue(d); if (v) r[v === 15 ? 1 : v === 10 ? 2 : 3]!.n[d.owner]++; }
  const sum = (s: Seat) => r.slice(1).reduce((a, x) => a + x.each * x.n[s], 0);
  return sum(0) === score.onBoard[0] && sum(1) === score.onBoard[1] ? r : [r[0]!, { label: 'On the board', each: 1, n: [...score.onBoard] }];
}
