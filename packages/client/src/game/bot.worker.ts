import { chooseShot, type GameState, type Seat } from './core.ts';
self.onmessage = (e: MessageEvent<{ n: number; state: GameState; seat: Seat; level: 'easy' | 'medium' | 'hard' }>) => {
  const { n, state, seat, level } = e.data; let shot = null; try { shot = chooseShot(state, seat, level, Math.random); } catch (err) { console.error('[bot]', err); }
  (self as unknown as Worker).postMessage({ n, shot });
};
