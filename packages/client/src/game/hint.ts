const LET_GO = 'Let go to shoot.', AGAIN = 'Right-click to aim again.';
/** By what the controls say is going on: step, then method or what the player is using. */
const TEXT: Record<string, string> = {
  'float.mouse': 'Move the mouse to choose a spot. Click to set your disc down.', 'float.touch': 'Tap where you want your disc. Slide to move it.', 'float.keys': 'A and D move your disc. Enter sets it down.',
  'set.mouse': 'Click the disc to put your hand on it. Right-click lifts it again.', 'set.touch': 'Hold your finger down for power, let go to shoot.', 'set.keys': 'Enter puts your hand on the disc. Escape picks it up again.',
  'aim.lock': 'Point at what you want to hit, then click.', 'load.lock': `Pull the mouse back for power. Click to shoot. ${AGAIN}`,
  'aim.point': 'Point at what you want to hit. Hold the button for power. Right-click picks the disc up.', 'load.point': `${LET_GO} ${AGAIN}`,
  'aim.meter': 'Point at what you want to hit, then click.', 'load.meter': `Click to stop the power and shoot. ${AGAIN}`,
  'aim.touch': 'Tap your target to aim. Then hold your finger down for power and let go to shoot.', 'load.touch': 'Let go to shoot. A second finger cancels.', 'aim.keys': 'Left and right aim. Hold Space for power, let go to shoot.', 'load.keys': LET_GO,
  'armed.mouse': 'Move the mouse back to build power. Click to shoot.', 'pull.mouse': 'Click to shoot. Right-click takes your hand off.', 'armed.touch': 'Hold your finger down for power, let go to shoot.', 'pull.touch': LET_GO,
  'powder.rub': 'Tap the powder in the gutter to rub your disc in it.', 'powder.ready': 'Powdered: this disc slides further, so shoot softer.',
  'armed.flick': 'Press behind the disc and swipe through it.', 'pull.flick': 'Swipe through the disc.',
};
/** One line at the foot of the table saying what to do now. Each line retires after it has been acted on a few times. */
export class Hint {
  private tall = matchMedia('(orientation: portrait)'); private fit = () => { const t = this.tall.matches; this.el.style.top = t ? 'calc(82px + env(safe-area-inset-top))' : 'auto'; this.el.style.bottom = t ? 'auto' : 'max(8px,env(safe-area-inset-bottom))'; this.el.style.maxWidth = t ? '84%' : '46%'; this.snug(); };
  /** Balanced lines are shorter than the room they are given; the dark glass goes no further than the words. */
  private snug() { const s = this.el.style, r = document.createRange(); s.width = 'max-content'; if (!this.el.textContent) return; r.selectNodeContents(this.el); const w = r.getBoundingClientRect().width; if (w > 0) s.width = `${Math.ceil(w) + 30}px`; }
  /** The power button is under the left thumb. */
  private lefty = false;
  private el = document.createElement('div'); private now: string | null = null; private seen: Record<string, number> = {}; private key = '';
  constructor(parent: HTMLElement) {
    this.el.className = 'crok-hint'; this.el.setAttribute('role', 'status');
    this.el.style.cssText = 'position:absolute;left:50%;transform:translateX(-50%);width:max-content;box-sizing:border-box;padding:6px 14px;color:#fff3da;background:#1a0f08de;border-radius:8px;box-shadow:0 2px 12px #0005;text-shadow:0 1px 2px #000a;font:600 clamp(17px,1.25vw,21px)/1.3 Cabin,system-ui,sans-serif;text-align:center;pointer-events:none;opacity:0;transition:opacity .2s;z-index:4;text-wrap:balance';
    // On an upright phone the tray and the power button are at the foot of the screen, so the line goes to the top.
    this.fit(); this.tall.addEventListener('change', this.fit); parent.appendChild(this.el);
  }
  show(say: string | null, lefty = false) {
    if (lefty !== this.lefty) { this.lefty = lefty; this.fit(); }
    if (say !== this.now) { if (this.now && say) this.seen[this.now] = (this.seen[this.now] ?? 0) + 1; this.now = say; }
    const on = say !== null && (this.seen[say] ?? 0) < 3 && !!TEXT[say], key = on ? say : ''; if (key === this.key) return; this.key = key;
    if (on) { this.el.textContent = TEXT[say]!; this.snug(); } this.el.style.opacity = on ? '1' : '0';
  }
  /** A click with no power behind it: say again what is missing. */
  bump() { if (this.now) { this.seen[this.now] = 0; this.key = ''; } if (!matchMedia('(prefers-reduced-motion: reduce)').matches) this.el.animate?.([{ marginBottom: '0' }, { marginBottom: '9px' }, { marginBottom: '0' }], { duration: 260, easing: 'ease-out' }); }
  dispose() { this.tall.removeEventListener('change', this.fit); this.el.remove(); }
}
