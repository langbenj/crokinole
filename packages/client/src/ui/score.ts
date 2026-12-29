import { discValue, type Disc, type RoundScore, type Seat } from '@crok/shared';

/** ids: the discs on the board that are counted in this row, by seat. Twenties have none: they lie in the trays. */
export interface Row { label: string; each: number; n: [number, number]; ids: [number[], number[]] }
/** Rows for the running count. If the board on hand does not add up to the official score, one honest line replaces the regions. */
export function rows(score: RoundScore, board: Disc[]): Row[] {
  const row = (label: string, each: number, n: [number, number] = [0, 0]): Row => ({ label, each, n: [...n], ids: [[], []] }), r = [row('Twenties', 20, score.twenties), row('Fifteens', 15), row('Tens', 10), row('Fives', 5)], one = row('On the board', 1, score.onBoard);
  for (const d of board) { const v = discValue(d); if (!v) continue; const q = r[v === 15 ? 1 : v === 10 ? 2 : 3]!; q.n[d.owner]++; q.ids[d.owner].push(d.id); one.ids[d.owner].push(d.id); }
  const sum = (s: Seat) => r.slice(1).reduce((a, x) => a + x.each * x.n[s], 0);
  return sum(0) === score.onBoard[0] && sum(1) === score.onBoard[1] ? r : [r[0]!, one];
}
