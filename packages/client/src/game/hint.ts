import type { Stage } from './controls.ts';

type Step = Stage | 'pull';
export type By = 'mouse' | 'touch' | 'keys';
const DRAG = 'Let go to shoot. Return to the disc to cancel.';
const TEXT: Record<Step, Record<By, string>> = {
  float: { mouse: 'Move the mouse to choose a spot. Click to set your disc down.', touch: 'Slide your disc along the line. Let go to set it down.', keys: 'A and D move your disc. Enter sets it down.' },
  set: { mouse: 'Click the disc to put your hand on it. Right-click lifts it again.', touch: 'Pull back from the disc to aim. Hold it to pick it up again.', keys: 'Enter puts your hand on the disc. Escape picks it up again.' },
  armed: { mouse: 'Move the mouse back to build power. Click to shoot.', touch: 'Pull back from the disc, then let go to shoot.', keys: 'Down arrow builds power, left and right aim. Enter shoots.' },
  pull: { mouse: 'Click to shoot. Right-click takes your hand off.', touch: DRAG, keys: 'Enter shoots. Escape takes your hand off.' },
};
/** One line at the foot of the table saying what to do now. Each line retires after it has been acted on a few times. */
export class Hint {
  private tall = matchMedia('(orientation: portrait)'); private fit = () => { const t = this.tall.matches; this.el.style.bottom = t ? '222px' : 'max(4px,env(safe-area-inset-bottom))'; this.el.style.maxWidth = t ? 'calc(100% - 24px)' : 'max(240px,calc(100% - 340px))'; };
  private el = document.createElement('div'); private now: Step | null = null; private seen: Record<Step, number> = { float: 0, set: 0, armed: 0, pull: 0 }; private key = '';
  constructor(parent: HTMLElement) {
    this.el.className = 'crok-hint'; this.el.setAttribute('role', 'status');
    this.el.style.cssText = 'position:absolute;left:50%;transform:translateX(-50%);width:max-content;box-sizing:border-box;padding:4px 12px;background:#f6eed8;color:#231f1a;font:500 clamp(13.5px,1.1vw,17px)/1.25 Cabin,system-ui,sans-serif;text-align:center;pointer-events:none;opacity:0;transition:opacity .2s;z-index:4;text-wrap:balance';
    // On an upright phone the score and seat cards fill the foot of the screen, and the fine-aim wheel lies over them, so the line sits above all three.
    this.fit(); this.tall.addEventListener('change', this.fit); parent.appendChild(this.el);
  }
  show(step: Step | null, by: By) {
    if (step !== this.now) { if (this.now && step) this.seen[this.now]++; this.now = step; }
    const on = step !== null && this.seen[step] < 3, key = on ? `${step}${by}` : ''; if (key === this.key) return; this.key = key;
    if (on) this.el.textContent = TEXT[step!][by]; this.el.style.opacity = on ? '1' : '0';
  }
  /** A click with no power behind it: say again what is missing. */
  bump() { if (this.now) { this.seen[this.now] = 0; this.key = ''; } if (!matchMedia('(prefers-reduced-motion: reduce)').matches) this.el.animate?.([{ marginBottom: '0' }, { marginBottom: '9px' }, { marginBottom: '0' }], { duration: 260, easing: 'ease-out' }); }
  dispose() { this.tall.removeEventListener('change', this.fit); this.el.remove(); }
}
