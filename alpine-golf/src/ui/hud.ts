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
          <div class="hud-kicker">Hole <b data-k="hole">1</b> · Par <b data-k="par">4</b></div>
          <div class="hud-title" data-k="name">Meadow Opener</div>
        </div>
        <div class="hud-card hud-stroke">
          <div class="hud-kicker">Stroke</div>
          <div class="hud-big" data-k="stroke">1</div>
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
        <div class="hud-meter" data-k="meter">
          <div class="hud-meter-fill" data-k="fill"></div>
          <div class="hud-meter-label"><span>Hold <kbd>Space</kbd> · release to hit</span></div>
        </div>
      </div>
      <div class="hud-toast" data-k="toast"></div>
      <div class="hud-hint" data-k="hint">← → aim · Q / E club · hold Space to swing</div>
    `;
    parent.appendChild(this.root);
    this.root.querySelectorAll<HTMLElement>("[data-k]").forEach((e) => (this.el[e.dataset.k!] = e));
  }

  on(name: "prev" | "next", fn: () => void) {
    this.el[name].addEventListener("click", (e) => { e.stopPropagation(); fn(); });
    this.el[name].addEventListener("pointerdown", (e) => e.stopPropagation());
  }

  setHole(n: number, par: number, name: string) {
    this.el.hole.textContent = String(n);
    this.el.par.textContent = String(par);
    this.el.name.textContent = name;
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
