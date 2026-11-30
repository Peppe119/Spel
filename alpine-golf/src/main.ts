import "./style.css";
import { Game } from "./game.ts";
import { HOLES } from "./holes/index.ts";
import { World } from "./scene/world.ts";
import { settings } from "./settings.ts";

const app = document.getElementById("app")!;
app.innerHTML = `
  <canvas class="view" tabindex="0" aria-label="Golf course"></canvas>
  <div class="overlay"></div>
  <div class="loading" role="status">
    <div class="loading-title">ALPINE GOLF <span>3D</span></div>
    <div class="loading-bar"><div></div></div>
    <div class="loading-text">Shaping the mountains…</div>
  </div>
`;
const canvas = app.querySelector<HTMLCanvasElement>("canvas.view")!;
const overlay = app.querySelector<HTMLElement>(".overlay")!;
const loading = app.querySelector<HTMLElement>(".loading")!;

const nextFrame = () => new Promise<void>((r) => requestAnimationFrame(() => setTimeout(r, 0)));

async function boot() {
  await nextFrame();
  const world = new World(canvas, settings.quality);
  const game = new Game(world, overlay, HOLES);
  const t0 = performance.now();
  game.loadHole(0);
  (window as unknown as { __golf: Game }).__golf = game;
  console.info(`Hole built in ${Math.round(performance.now() - t0)} ms`);
  // Compile shaders before the first visible frame.
  world.renderer.compile(world.scene, world.camera);
  loading.classList.add("done");

  let last = performance.now();
  const loop = (now: number) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    game.update(dt);
    world.render();
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}

boot().catch((err) => {
  console.error(err);
  loading.querySelector(".loading-text")!.textContent = "Something went wrong: " + (err as Error).message;
});
