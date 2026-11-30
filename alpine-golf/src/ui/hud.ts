// In-game heads-up display (DOM overlay).

import type { Club } from "../physics/clubs.ts";

export class Hud {
  readonly root: HTMLElement;
  private el: Record<string, HTMLElement> = {};
  private toastTimer = 0;

  constructor(parent: HTMLElement) {
    this.root = document.createElement("div");
    this.root.className = "hud";
    this.root.innerHTML = `
      <div class="hud-top">
        <div class="hud-card hud-hole">
          <button class="hud-holebtn" data-k="holePrev" aria-label="Previous hole" title="Practice: previous hole">‹</button>
          <div>
            <div class="hud-kicker">Hole <b data-k="hole">1</b><span data-k="of">/9</span> · Par <b data-k="par">4</b></div>
            <div class="hud-title" data-k="name">Meadow Opener</div>
          </div>
          <button class="hud-holebtn" data-k="holeNext" aria-label="Next hole" title="Practice: next hole">›</button>
        </div>
        <div class="hud-card hud-stroke">
          <div class="hud-kicker">Stroke</div>
          <div class="hud-big" data-k="stroke">1</div>
          <div class="hud-total">Total <b data-k="total">E</b></div>
        </div>
        <div class="hud-card hud-wind">
          <div class="hud-kicker">Wind</div>
          <div class="hud-wind-row"><span class="hud-arrow" data-k="windArrow">➤</span><b data-k="wind">0</b><small>m/s</small></div>
        </div>
      </div>
      <div class="hud-bottom">
        <div class="hud-card hud-dist">
          <div class="hud-kicker">To pin</div>
          <div class="hud-big"><span data-k="dist">0</span><small>m</small></div>
          <div class="hud-lie" data-k="lie">Tee</div>
        </div>
        <div class="hud-card hud-club">
          <button class="hud-clubbtn" data-k="prev" aria-label="Previous club">‹</button>
          <div>
            <div class="hud-kicker" data-k="clubName">Driver</div>
            <div class="hud-big"><span data-k="carry">230</span><small>m</small></div>
          </div>
          <button class="hud-clubbtn" data-k="next" aria-label="Next club">›</button>
        </div>
        <div class="hud-swing">
          <div class="hud-swing-row">
            <button class="hud-btn hud-look" data-k="look" aria-pressed="false" title="Look at where the ball lands (F)">Look ahead <kbd>F</kbd></button>
            <div class="hud-power">
              <button class="hud-btn hud-pwr" data-k="minus" aria-label="Less power">−</button>
              <div class="hud-power-read"><span class="hud-kicker">Power</span><b data-k="pct">100%</b></div>
              <button class="hud-btn hud-pwr" data-k="plus" aria-label="More power">+</button>
            </div>
            <div class="hud-plan"><span class="hud-kicker" data-k="planLabel">Carry</span><b data-k="plan">–</b></div>
          </div>
          <div class="hud-meter" data-k="meter">
            <div class="hud-meter-fill" data-k="fill"></div>
            <div class="hud-meter-target" data-k="target"></div>
            <div class="hud-meter-label"><span>Hold <kbd>Space</kbd> · let go on the red line</span></div>
          </div>
        </div>
      </div>
      <div class="hud-toast" data-k="toast"></div>
      <div class="hud-hint" data-k="hint">← → aim · ↑ ↓ power · Q / E club · F look ahead · hold Space, let go on the red line</div>
    `;
    parent.appendChild(this.root);
    this.root.querySelectorAll<HTMLElement>("[data-k]").forEach((e) => (this.el[e.dataset.k!] = e));
  }

  on(name: "prev" | "next" | "minus" | "plus" | "look" | "holePrev" | "holeNext", fn: () => void) {
    this.el[name].addEventListener("click", (e) => { e.stopPropagation(); fn(); });
    this.el[name].addEventListener("pointerdown", (e) => e.stopPropagation());
  }

  setHole(n: number, par: number, name: string, of: number) {
    this.el.hole.textContent = String(n);
    this.el.of.textContent = `/${of}`;
    this.el.par.textContent = String(par);
    this.el.name.textContent = name;
  }

  setTotal(toPar: number) {
    this.el.total.textContent = toPar === 0 ? "E" : toPar > 0 ? `+${toPar}` : String(toPar);
  }

  setStroke(n: number) {
    this.el.stroke.textContent = String(n);
  }

  setDistance(m: number, lie: string) {
    this.el.dist.textContent = m < 10 ? m.toFixed(1) : String(Math.round(m));
    this.el.lie.textContent = lie;
  }

  setClub(c: Club) {
    this.el.clubName.textContent = c.name;
    this.el.carry.textContent = String(c.carry);
  }

  /** angle: wind direction relative to the camera view (0 = straight away from you). */
  setWind(speed: number, relAngle: number) {
    this.el.wind.textContent = speed.toFixed(1);
    this.el.windArrow.style.transform = `rotate(${(relAngle * 180) / Math.PI - 90}deg)`;
  }

  setPower(p: number, active: boolean) {
    this.el.fill.style.transform = `scaleX(${p})`;
    this.el.meter.classList.toggle("active", active);
  }

  /** The chosen shot strength and what it is expected to do. */
  setShotPlan(power: number, label: string, value: string) {
    this.el.pct.textContent = `${Math.round(power * 100)}%`;
    this.el.target.style.left = `${power * 100}%`;
    this.el.planLabel.textContent = label;
    this.el.plan.textContent = value;
  }

  setLook(on: boolean) {
    this.el.look.classList.toggle("on", on);
    this.el.look.setAttribute("aria-pressed", String(on));
  }

  showHint(show: boolean) {
    this.el.hint.classList.toggle("hidden", !show);
  }

  toast(text: string, ms = 1800, big = false) {
    const t = this.el.toast;
    t.textContent = text;
    t.classList.toggle("big", big);
    t.classList.remove("show");
    void t.offsetWidth;
    t.classList.add("show");
    clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => t.classList.remove("show"), ms);
  }

  setVisible(v: boolean) {
    this.root.classList.toggle("hidden", !v);
  }
}
