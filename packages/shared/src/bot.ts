import type { GameState, Seat, Shot } from './types.ts';
import { resolveShot, speedToPower } from './physics.ts';
export type BotLevel = 'easy' | 'medium' | 'hard';
export function chooseShot(state: GameState, seat: Seat, level: BotLevel, rand: () => number): Shot {
  const s = level === 'easy' ? 0.03 : level === 'medium' ? 0.015 : 0.012;
  const foe = state.board.find((d) => d.owner !== seat);
  let aim = 0, speed = 1.35;
  if (foe) { const k = seat === 0 ? 1 : -1; aim = Math.atan2(foe.x * k, 0.3048 - foe.z * k); speed = 2.2; }
  return resolveShot(state.board, seat, { place: 0, aim: aim + (rand() - 0.5) * 5 * s, power: speedToPower(speed * (1 + (rand() - 0.5) * 4 * s)) });
}
