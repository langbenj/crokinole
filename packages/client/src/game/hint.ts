import type { Stage } from './controls.ts';

type Step = Stage | 'pull' | 'close';
const TEXT: Record<Step, [mouse: string, touch: string]> = {
  float: ['Move the mouse to choose a spot. Click to set your disc down.', 'Slide your disc along the line. Let go to set it down.'],
  set: ['Click the disc to aim. Right-click to pick it up again.', 'Tap the disc to aim. Hold it to pick it up again.'],
  armed: ['Pull back from the disc, then let go to shoot.', 'Pull back from the disc, then let go to shoot.'],
  close: ['Move the mouse to look around. Scroll back out when you are done.', 'Drag to look around. Press the glass again to sit back.'],
  pull: ['Farther back is harder. Return to the disc to cancel.', 'Farther back is harder. Return to the disc to cancel.'],
};
/** One line at the foot of the table saying what to do now. Each line retires after it has been acted on a few times. */
export class Hint {
  private tall = matchMedia('(orientation: portrait)'); private fit = () => { this.el.style.bottom = this.tall.matches ? '172px' : 'max(10px,env(safe-area-inset-bottom))'; };
  private el = document.createElement('div'); private now: Step | null = null; private seen: Record<Step, number> = { float: 0, set: 0, armed: 0, pull: 0, close: 0 }; private key = '';
  constructor(parent: HTMLElement) {
    this.el.className = 'crok-hint'; this.el.setAttribute('role', 'status');
    this.el.style.cssText = 'position:absolute;left:50%;transform:translateX(-50%);max-width:min(440px,calc(100% - 24px));padding:7px 14px;background:#f6eed8;color:#231f1a;font:500 15px/1.3 Cabin,system-ui,sans-serif;text-align:center;pointer-events:none;opacity:0;transition:opacity .2s;z-index:4;text-wrap:balance';
    // On an upright phone the score and seat cards fill the foot of the screen, so the line sits above them.
    this.fit(); this.tall.addEventListener('change', this.fit); parent.appendChild(this.el);
  }
  show(step: Step | null, touch: boolean) {
    if (step !== this.now) { if (this.now && step) this.seen[this.now]++; this.now = step; }
    const on = step !== null && this.seen[step] < 3, key = on ? `${step}${touch}` : ''; if (key === this.key) return; this.key = key;
    if (on) this.el.textContent = TEXT[step!][touch ? 1 : 0]; this.el.style.opacity = on ? '1' : '0';
  }
  dispose() { this.tall.removeEventListener('change', this.fit); this.el.remove(); }
}
