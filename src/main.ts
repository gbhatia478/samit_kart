import "./style.css";
import { DonutField } from "./donuts";
import { World } from "./scene";
import { driverPortraits } from "./driver";
import { OUTFITS, loadOutfit, saveOutfit, type Outfit } from "./outfits";
import { KartPhysics } from "./physics";
import { Race, formatTime } from "./race";
import { OBSTACLES, ObstacleField } from "./obstacles";
import { SandwichLauncher } from "./sandwiches";
import { Input } from "./input";
import { TUNING } from "./config";
import { QUIPS } from "./content";
import { nearestTrack, track } from "./track";

// Keep touch capability independent of screen width (tablets and hybrid laptops).
const touchMedia = matchMedia("(pointer: coarse)");
function detectTouch() {
  document.documentElement.classList.toggle(
    "touch-layout",
    touchMedia.matches || navigator.maxTouchPoints > 0,
  );
}
detectTouch();
touchMedia.addEventListener("change", () => {
  detectTouch();
  input.clear();
});

const element = <T extends HTMLElement>(id: string) =>
  document.getElementById(id) as T;
element("lap-total").textContent = String(TUNING.totalLaps);
element("donut-limit").textContent = String(TUNING.donutLimit);
const game = element("game"),
  overlay = element("overlay"),
  startButton = element<HTMLButtonElement>("start");
const countdown = element("countdown"),
  notice = element("notice"),
  donutCount = element("donut-count"),
  donutMeter = element("donut-meter"),
  iceStatus = element("ice-status"),
  iceTime = element("ice-time"),
  iceAnnouncement = element("ice-announcement"),
  pauseButton = element<HTMLButtonElement>("pause"),
  recoverButton = element<HTMLButtonElement>("recover"),
  throwButton = element<HTMLButtonElement>("throw");
for (const gesture of ["selectstart", "contextmenu"]) {
  game.addEventListener(gesture, (event) => {
    if (game.matches(".touch-layout .race-active #game"))
      event.preventDefault();
  });
}
export const kart = new KartPhysics();
export const donuts = new DonutField();
export const race = new Race();
export const obstacles = new ObstacleField();
export const launcher = new SandwichLauncher();
let world: World;
let outfit = loadOutfit(() => localStorage);
let portraits = new Map<Outfit["id"], string>();
const gear = element("gear"),
  gearOptions = element("gear-options");
let noticeUntil = 0,
  lossUntil = 0,
  previousLap = 1,
  resultsVisible = false,
  ready = true;
try {
  world = new World(element("canvas-host"), outfit, donuts);
  try {
    portraits = driverPortraits(OUTFITS);
  } catch (error) {
    // Portrait rendering is optional; never prevent the race from loading.
    console.warn("Driver portrait unavailable", error);
  }
  buildGearPicker();
  showOutfit();
} catch (error) {
  ready = false;
  console.error(error);
  element("panel-title").textContent = "The engine needs WebGL.";
  element("panel-description").textContent =
    "Enable hardware acceleration in your browser, then reload to race.";
  startButton.disabled = true;
}
function buildGearPicker() {
  for (const option of OUTFITS) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "gear-option";
    button.dataset.outfit = option.id;
    const portrait = portraits.get(option.id);
    if (portrait) {
      const image = document.createElement("img");
      image.src = portrait;
      image.alt = "";
      button.append(image);
    }
    const name = document.createElement("span");
    name.textContent = option.name;
    button.append(name);
    button.onclick = () => {
      if (option === outfit) return;
      outfit = option;
      saveOutfit(() => localStorage, outfit);
      world.setOutfit(outfit);
      showOutfit();
    };
    gearOptions.append(button);
  }
}
function showOutfit() {
  element("driver-tagline").textContent = outfit.tagline;
  const portrait = portraits.get(outfit.id);
  const image = document.querySelector<HTMLImageElement>(".driver-portrait")!;
  if (portrait) image.src = portrait;
  image.alt = `Samit wearing ${outfit.name} gear`;
  gearOptions
    .querySelectorAll<HTMLButtonElement>(".gear-option")
    .forEach((button) =>
      button.setAttribute(
        "aria-pressed",
        String(button.dataset.outfit === outfit.id),
      ),
    );
}
function showNotice(text: string) {
  notice.textContent = text;
  noticeUntil = performance.now() + 2600;
  notice.classList.add("show");
}
export const input = new Input(
  (action) => {
    if (!ready) return;
    if (action === "KeyR") restart();
    if (action === "KeyP" || action === "Escape") togglePause();
    if (action === "KeyF") recoverKart();
  },
  () => race.phase === "racing",
);
input.bindTouchControls(element("touch-controls"));
function recoverKart() {
  // No wriggling out of the bouncer's arms.
  if (!ready || race.phase !== "racing" || kart.carry) return;
  input.clear();
  kart.recover();
  race.rebase(nearestTrack(kart.x, kart.z).progress);
  world.draw(kart, 0, true);
  showNotice(QUIPS.recover);
}
function bindTapAction(button: HTMLElement, action: () => void) {
  let touchHandled = false;
  button.addEventListener("pointerdown", (event) => {
    touchHandled = event.pointerType === "touch";
    if (!touchHandled || (button as HTMLButtonElement).disabled) return;
    event.preventDefault();
    action();
  });
  button.addEventListener("click", (event) => {
    // Touch already acted on pointerdown; retain mouse and keyboard activation.
    if (event.detail === 0 || !touchHandled) action();
  });
}
bindTapAction(recoverButton, recoverKart);
element("menu-restart").onclick = () => ready && restart();
// A resize/rotation can move a held button under the finger; release it safely.
addEventListener("resize", () => input.clear());
function focusGame() {
  game.focus({ preventScroll: true });
}
function restart() {
  input.clear();
  kart.reset();
  race.reset();
  obstacles.reset();
  donuts.reset();
  lossUntil = 0;
  notice.classList.remove("show");
  world.scatterDonuts(kart, 0);
  launcher.reset();
  iceAnnouncement.textContent = "";
  previousLap = 1;
  resultsVisible = false;
  pauseButton.setAttribute("aria-label", "Pause race");
  overlay.classList.add("hidden");
  world.draw(kart, 0, true);
  focusGame();
}
function togglePause() {
  if (race.phase === "paused") {
    race.resume();
    overlay.classList.add("hidden");
    focusGame();
  } else if (race.phase === "racing" || race.phase === "countdown") {
    race.pause();
    input.clear();
    element("panel-label").textContent = "TAKE A BREATHER";
    element("panel-title").textContent = "An excuse to pause.";
    element("panel-description").textContent =
      "Your race is frozen. Catch your breath, then get back to those questionable racing lines.";
    startButton.innerHTML = "Keep driving <span>→</span>";
    overlay.classList.remove("hidden");
  }
  pauseButton.setAttribute(
    "aria-label",
    race.phase === "paused" ? "Resume race" : "Pause race",
  );
}
startButton.onclick = () => {
  if (race.phase === "paused") {
    togglePause();
    return;
  }
  restart();
};
element("restart").onclick = () => ready && restart();
bindTapAction(pauseButton, togglePause);
addEventListener("blur", () => {
  if (race.phase === "racing" || race.phase === "countdown") togglePause();
});
document.addEventListener("visibilitychange", () => {
  if (
    document.hidden &&
    (race.phase === "racing" || race.phase === "countdown")
  )
    togglePause();
});

const map = element<HTMLCanvasElement>("minimap"),
  ctx = map.getContext("2d")!;
function drawMap() {
  ctx.clearRect(0, 0, 200, 160);
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  const mapX = (x: number) => x * 0.5 + 100,
    mapY = (z: number) => z * 0.5 + 80;
  ctx.beginPath();
  track.forEach((p, i) =>
    i ? ctx.lineTo(mapX(p.x), mapY(p.z)) : ctx.moveTo(mapX(p.x), mapY(p.z)),
  );
  ctx.strokeStyle = "#203a4c88";
  ctx.lineWidth = 13;
  ctx.stroke();
  ctx.strokeStyle = "#fff1d4";
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.save();
  ctx.translate(mapX(kart.x), mapY(kart.z));
  ctx.rotate(-kart.yaw);
  ctx.beginPath();
  ctx.moveTo(0, 7);
  ctx.lineTo(-5, -5);
  ctx.lineTo(5, -5);
  ctx.closePath();
  ctx.fillStyle = "#c8ff6c";
  ctx.strokeStyle = "#294255";
  ctx.lineWidth = 2;
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}
function updateUI() {
  const racing = race.phase === "racing";
  const driving = racing || race.phase === "countdown";
  const showResults = race.showingResults;
  element("hud").hidden = race.celebrating;
  element("touch-controls").hidden = !driving;
  recoverButton.hidden = !driving;
  recoverButton.disabled = !racing || kart.carry !== null;
  throwButton.disabled = !racing;
  // Gear is chosen between races, never in the middle of one.
  gear.hidden = !ready || (race.phase !== "ready" && !showResults);
  element("menu-restart").hidden =
    race.phase !== "paused" && !showResults;
  document.body.classList.toggle("race-active", driving);
  pauseButton.disabled = !driving && race.phase !== "paused";
  const showingLoss = racing && race.elapsed < lossUntil;
  donutMeter.classList.toggle("lost", showingLoss && kart.donuts === 0);
  const count = String(kart.donuts);
  if (donutCount.textContent !== count) {
    donutCount.textContent = count;
    donutMeter.classList.toggle("full", kart.donuts === TUNING.donutLimit);
  }
  element("lap").textContent = race.lap.toString();
  element("timer").textContent = formatTime(race.elapsed);
  element("best").textContent =
    race.best === null ? "—" : formatTime(race.best);
  iceStatus.hidden = !racing || !kart.wobbling;
  if (!iceStatus.hidden) {
    const seconds = `${Math.ceil(kart.wobbleRemaining)}s`;
    if (iceTime.textContent !== seconds) iceTime.textContent = seconds;
  }
  countdown.classList.toggle("finish", race.celebrating);
  if (race.celebrating && race.celebrationTime < 2.4) {
    countdown.textContent = "FINISH!";
  } else if (race.phase === "countdown") {
    countdown.textContent = Math.ceil(race.remaining).toString();
  } else {
    countdown.textContent = racing && race.elapsed < 0.65 ? "GO!" : "";
  }
  if (race.lap > previousLap) {
    showNotice(`Lap ${race.lap} · Last lap ${formatTime(race.splits.at(-1)!)}`);
    previousLap = race.lap;
  }
  if (showResults && !resultsVisible) {
    input.clear();
    element("panel-label").textContent = "THREE LAPS. ALL YOURS.";
    element("panel-title").textContent =
      `Finished in ${formatTime(race.elapsed)}`;
    element("panel-description").textContent =
      `Best lap: ${formatTime(race.best!)}. ${QUIPS.finish}`;
    startButton.innerHTML = "One more race <span>→</span>";
    overlay.classList.remove("hidden");
  }
  resultsVisible = showResults;
  if (race.celebrating || showingLoss || performance.now() > noticeUntil)
    notice.classList.remove("show");
  drawMap();
}
let last = performance.now(),
  accumulator = 0;
function frame(now: number) {
  const dt = document.hidden && race.celebrating
    ? 0
    : Math.min(TUNING.maxFrameTime, Math.max(0, (now - last) / 1000));
  last = now;
  accumulator += dt;
  while (accumulator >= TUNING.fixedStep) {
    const state = race.phase;
    if (state === "racing") {
      const fromX = kart.x,
        fromZ = kart.z;
      const wasWobbling = kart.wobbling;
      const previousDonuts = kart.donuts;
      kart.update(TUNING.fixedStep, input.read());
      const hit = obstacles.update(TUNING.fixedStep, kart, fromX, fromZ);
      if (hit !== null && OBSTACLES[hit].kind === "ice") {
        launcher.activate(race.lap);
        iceAnnouncement.textContent = `Iced ${Math.ceil(kart.wobbleRemaining)} seconds`;
      }
      donuts.update(TUNING.fixedStep, kart, fromX, fromZ);
      if (kart.donuts < previousDonuts) {
        world.scatterDonuts(kart, previousDonuts);
        lossUntil = race.elapsed + 1.8;
      }
      if (wasWobbling && !kart.wobbling) {
        iceAnnouncement.textContent = QUIPS.sober;
      }
      const { destroyed } = launcher.update(
        TUNING.fixedStep,
        kart,
        obstacles,
        input.takeThrow(),
        race.lap,
      );
      for (const id of destroyed) world.splat(obstacles.positions[id]);
    } else if (state === "finished") {
      // Keep the world alive behind the results, but out of harm's way.
      kart.rollToStop(TUNING.fixedStep);
      obstacles.advance(TUNING.fixedStep, kart);
      const { destroyed } = launcher.update(
        TUNING.fixedStep,
        kart,
        obstacles,
        { pressed: false, held: false },
        race.lap,
      );
      for (const id of destroyed) world.splat(obstacles.positions[id]);
    }
    race.update(TUNING.fixedStep, nearestTrack(kart.x, kart.z).progress);
    if (state === "racing" && race.celebrating) input.clear();
    accumulator -= TUNING.fixedStep;
  }
  if (ready) {
    // Before the start and while paused, bouncers and lunch stand still.
    const sceneTime =
      race.phase === "racing" || race.phase === "finished" ? dt : 0;
    world.updateObstacles(obstacles, kart, sceneTime);
    world.updateDonuts(donuts, race.celebrating ? kart : undefined);
    world.updateSandwiches(launcher.sandwiches, sceneTime);
    const braking = race.phase === "racing" && input.read().brake;
    const returningToChase =
      race.showingResults && !resultsVisible;
    world.draw(
      kart, dt, returningToChase, sceneTime, braking,
      race.celebrating ? race.celebrationTime : 0,
    );
  }
  updateUI();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
