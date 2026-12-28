/** Every picture in the interface, drawn here in ink, cream, maple and walnut. */
import type { Reaction } from '@crok/shared';
import { svg } from './dom.ts';

const INK = '#24231f', CREAM = '#f5ecd8', MAPLE = '#d9a862', WALNUT = '#5c3a24', RED = '#a5281c', PALE = '#e9cf9f';
const line = `fill="none" stroke="${INK}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"`;

export const REACTION_LABEL: Record<Reaction, string> = { nice: 'Nice shot', wow: 'Wow', oops: 'Oops', thinking: 'Hmm', laugh: 'Ha ha', gg: 'Good game' };
const ICONS: Record<Reaction, string> = {
  // thumb up, from a shirt cuff
  nice: `<path d="M7 19h7v17H7z" fill="${MAPLE}" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"/><path d="M14 21l6-3 4-11c4-1 6 2 5 6l-1.5 5H37c3 0 4 3.5 2 5 2 1 2 4 0 5 1.5 1.5 1 4-1 4.5 1 2-.5 3.5-3 3.5H22l-8-3z" ${line}/>`,
  // a disc dropping into the hole
  wow: `<ellipse cx="22" cy="33" rx="15" ry="6" fill="${INK}"/><path d="M11 21a11 4.5 0 0 1 22 0v6a11 4.5 0 0 1-22 0z" fill="${MAPLE}" stroke="${INK}" stroke-width="2.4"/><path d="M11 21a11 4.5 0 0 0 22 0" ${line}/><path d="M22 4v7M9 7l4 6M35 7l-4 6" ${line}/>`,
  // a disc over the edge of the board
  oops: `<path d="M3 16h20v5H3zM23 21v16h18" ${line}/><g transform="rotate(38 32 21)"><rect x="24" y="17" width="17" height="7.5" rx="2" fill="${MAPLE}" stroke="${INK}" stroke-width="2.4"/></g><path d="M29 6c4 0 7 2 9 5" ${line}/>`,
  // a mug, going cold
  thinking: `<path d="M9 19h20v13c0 4-2 6-6 6h-8c-4 0-6-2-6-6z" fill="${MAPLE}" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"/><path d="M29 22h4c5 0 5 9 0 9h-4M14 13c-2-3 2-4 0-8M21 13c-2-3 2-4 0-8" ${line}/>`,
  // two hands slapping the table
  laugh: `<path d="M4 34h36" ${line}/><path d="M9 28c0-5 3-8 8-8 4 0 5 3 4 8zM35 28c0-5-3-8-8-8-4 0-5 3-4 8z" fill="${MAPLE}" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"/><path d="M22 6v7M11 9l3 6M33 9l-3 6" ${line}/>`,
  // two discs, one of each side, touching
  gg: `<circle cx="15" cy="22" r="10.5" fill="${PALE}" stroke="${INK}" stroke-width="2.4"/><circle cx="15" cy="22" r="5.5" ${line}/><circle cx="31" cy="22" r="10.5" fill="${WALNUT}" stroke="${INK}" stroke-width="2.4"/><circle cx="31" cy="22" r="5.5" fill="none" stroke="${CREAM}" stroke-width="2"/>`,
};
export const reactionIcon = (r: Reaction) => svg('0 0 44 44', ICONS[r], 'icon');
export const menuIcon = () => svg('0 0 44 44', `<path d="M10 14h24M10 22h24M10 30h24" ${line} stroke-width="3"/>`, 'icon');
export const speakIcon = () => svg('0 0 44 44', `<path d="M8 9h28v19H21l-8 8v-8H8z" ${line}/><path d="M15 16h14M15 21.5h9" ${line}/>`, 'icon');

/** Board seen from above; one unit is an inch, so it is the real layout. */
function board(extra = '', pegs = true): string {
  let p = ''; const s = Math.SQRT1_2;
  if (pegs) for (let i = 0; i < 8; i++) { const a = Math.PI / 8 + (i * Math.PI) / 4; p += `<circle cx="${(4 * Math.sin(a)).toFixed(2)}" cy="${(4 * Math.cos(a)).toFixed(2)}" r=".34" fill="${INK}"/>`; }
  const spokes = [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([x, y]) => `M${8 * s * x!} ${8 * s * y!}L${12 * s * x!} ${12 * s * y!}`).join('');
  return `<circle r="15.8" fill="${WALNUT}"/><circle r="13" fill="${MAPLE}"/>${extra}<g fill="none" stroke="${INK}" stroke-width=".18"><circle r="12"/><circle r="8"/><circle r="4"/><path d="${spokes}"/></g><circle r=".8" fill="${INK}"/>${p}`;
}
const disc = (x: number, y: number, mine: boolean, o = 1) => `<g opacity="${o}"><circle cx="${x}" cy="${y}" r=".78" fill="${mine ? CREAM : INK}" stroke="${INK}" stroke-width=".16"/><circle cx="${x}" cy="${y}" r=".4" fill="none" stroke="${mine ? INK : CREAM}" stroke-width=".1"/></g>`;
const num = (x: number, y: number, t: string, size = 1.7) => `<text x="${x}" y="${y}" font-family="Young Serif, serif" font-size="${size}" text-anchor="middle" fill="${INK}">${t}</text>`;
const arrow = (d: string, c = RED) => `<path d="${d}" fill="none" stroke="${c}" stroke-width=".3" stroke-linecap="round" stroke-linejoin="round"/>`;
const cross = (x: number, y: number, r = 1.1) => arrow(`M${x - r} ${y - r}l${2 * r} ${2 * r}M${x + r} ${y - r}l${-2 * r} ${2 * r}`);

export const SEAT_VIEW = '0 0 120 58';
/** Chair seat from the front: two cushion pads on a rail. */
export const seatDrawing = () => `<path d="M8 44h104v6H8zM16 50h7v8h-7zM97 50h7v8h-7z" fill="${WALNUT}"/>
<g class="pad pad-l"><path d="M13 44c-5-4-4-18 4-20 10-2 28-2 36 0 6 2 7 16 3 20z" fill="${MAPLE}" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"/><path d="M16 38c12 2 26 2 38 0" fill="none" stroke="${INK}" stroke-width="1.4"/><circle cx="35" cy="30" r="1.8" fill="${INK}"/></g>
<g class="pad pad-r"><path d="M64 44c-4-4-3-18 3-20 8-2 26-2 36 0 8 2 9 16 4 20z" fill="${MAPLE}" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"/><path d="M66 38c12 2 26 2 38 0" fill="none" stroke="${INK}" stroke-width="1.4"/><circle cx="85" cy="30" r="1.8" fill="${INK}"/></g>`;

const crop = '-13.5 1.2 27 15';
export const STEPS: ReadonlyArray<{ title: string; text: string; art: () => SVGSVGElement }> = [
  { title: 'Set your disc and flick', text: 'Move your disc along the outer line and click to set it down. Click it to put your hand on it. Point at your target and click, pull the mouse back for power, then click to shoot. On a touch screen, pull back from the disc and let go. Settings has other ways to shoot.',
    art: () => svg(crop, `${board()}${arrow('M3 10.5L.6 2.6M.2 3.9l.4-1.3 1.1.7')}${disc(3.3, 11.54, true)}${arrow('M-1.5 14.2A14 14 0 0 1-8.2 11.6M-7 11.7l-1.2-.1.3 1.1', CREAM)}${arrow('M7 12.3A14 14 0 0 0 9.7 10.3M8.6 10.5l1.1-.2-.1 1.1', CREAM)}`) },
  { title: 'Hit one of theirs', text: 'If your opponent has a disc on the board, your shot must touch one, straight on or off another disc. If it does not, it comes off the board, along with any of your own discs it hit.',
    art: () => svg(crop, `${board()}${arrow('M-2 10.5L.4 7.1')}${disc(-2.6, 11.7, true)}${disc(.9, 6.4, true, .5)}${disc(1.8, 5.1, false)}${arrow('M2.5 4.3L4.7 1.9M4.5 3.1l.2-1.2-1.2.1')}${arrow('M-3 10.5L-6.5 5', INK)}${disc(-6.9, 4.4, true, .5)}${cross(-6.9, 4.4)}`) },
  { title: 'Nobody there? Reach the middle', text: 'With none of their discs on the board, your shot must finish inside the ring of pegs, or touching its line. Short of that, it comes off.',
    art: () => svg(crop, `${board(`<circle r="4" fill="${CREAM}"/>`)}${arrow('M2.6 10.6L.9 3.9')}${disc(2.8, 11.7, true)}${disc(.7, 3.2, true, .999)}${disc(-5, 6, true, .5)}${cross(-5, 6)}`) },
  { title: 'Count the round', text: 'A disc in the hole is 20 and is set aside at once. The rest score 15, 10 or 5. On a line, it takes the lower number, and on the outer line it is out. The higher total earns 2 points, a tie 1 each. Most points after four rounds wins.',
    art: () => svg('-15.8 -4.6 31.6 17.6', `${board()}${num(0, 2.9, '15', 1.5)}${num(0, 6.6, '10', 2.2)}${num(0, 10.4, '5', 2.2)}<circle r=".95" fill="${CREAM}" stroke="${INK}" stroke-width=".16"/>${num(0, -1.5, '20', 1.5)}${disc(-3.45, 7.22, false)}${num(-4.3, 10.9, '5', 2.2).replace(INK, RED)}${arrow('M-3.8 8.3l-.3.8')}`) },
  { title: 'One cheek stays on the chair', text: 'Move the mouse, or drag beside the board, to lean and look from other angles. Part of your seat must stay on the chair. If both cheeks leave it, that is a scratch: you lose the disc and the turn.',
    art: () => svg('0 0 270 150', `<rect width="270" height="150" fill="${PALE}"/><g transform="translate(8 52)">${seatDrawing().replace('pad pad-r"', '" transform="rotate(-16 64 44) translate(0 -9)"')}</g><g transform="translate(142 52)">${seatDrawing().replace('pad pad-l"', '" transform="translate(0 -24)"').replace('pad pad-r"', '" transform="translate(0 -24)"')}</g><path d="M56 130l8 8 16-18" fill="none" stroke="${INK}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/><path d="M194 120l16 18M210 120l-16 18" stroke="${RED}" stroke-width="5" stroke-linecap="round"/>`) },
];

/** The rose of the stained-glass board, small enough to read at chip size. */
const roseChip = ['#1b49b8', '#a81420', '#1b49b8', '#e09a22'].map((c, i) => `<circle r="${[10.5, 6.2, 4.5, 2.4][i]}" fill="${c}"/>`).join('') +
  Array.from({ length: 8 }, (_, i) => `<g transform="rotate(${i * 45})"><path d="M0-10.2q2.6 2.6 0 5.2q-2.6-2.6 0-5.2" fill="${i % 2 ? '#0f8048' : '#c01822'}"/><path d="M0 0V-10.5" stroke="#14120f" stroke-width=".45" transform="rotate(22.5)"/></g>`).join('');
export const skinChip = (s: { field: string; rail: string; line: string; discs: [string, string]; rose?: boolean }) =>
  svg('-16 -16 32 32', `<circle r="15.5" fill="${s.rail}"/><circle r="12.5" fill="${s.field}"/>${s.rose ? roseChip : ''}<g fill="none" stroke="${s.line}" stroke-width="1"><circle r="10.5"/><circle r="4.5"/></g><circle cx="-4" cy="7" r="2.6" fill="${s.discs[0]}"/><circle cx="6.5" cy="-4" r="2.6" fill="${s.discs[1]}"/>`, 'chip');
