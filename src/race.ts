import { TUNING } from "./config";
export type Phase = "ready" | "countdown" | "racing" | "paused" | "finished";
export class Race {
  phase: Phase = "ready";
  previousPhase: Phase = "racing";
  remaining: number = TUNING.countdown;
  elapsed = 0;
  celebrationTime = 0;
  progress = 0;
  previousProgress = 0;
  gates = 0;
  lapStart = 0;
  splits: number[] = [];
  get celebrating() {
    return this.phase === "finished" && this.celebrationTime < TUNING.celebrationDuration;
  }
  get showingResults() {
    return this.phase === "finished" && !this.celebrating;
  }
  get lap() {
    return Math.min(TUNING.totalLaps, Math.floor(this.gates / 4) + 1);
  }
  get best() {
    return this.splits.length ? Math.min(...this.splits) : null;
  }
  start() {
    this.phase = "countdown";
  }
  reset() {
    this.phase = "countdown";
    this.remaining = TUNING.countdown;
    this.elapsed = 0;
    this.celebrationTime = 0;
    this.progress = 0;
    this.previousProgress = 0;
    this.gates = 0;
    this.lapStart = 0;
    this.splits = [];
  }
  pause() {
    if (this.phase === "racing" || this.phase === "countdown") {
      this.previousPhase = this.phase;
      this.phase = "paused";
    }
  }
  resume() {
    if (this.phase === "paused") this.phase = this.previousPhase;
  }
  rebase(progress: number) {
    this.previousProgress = progress;
  }
  update(dt: number, position: number) {
    if (this.phase === "countdown") {
      this.remaining = Math.max(0, this.remaining - dt);
      if (this.remaining <= 1e-8) {
        this.phase = "racing";
        this.previousProgress = position;
      }
      return;
    }
    if (this.celebrating) {
      const next = this.celebrationTime + dt;
      this.celebrationTime = next >= TUNING.celebrationDuration - 1e-8
        ? TUNING.celebrationDuration
        : next;
      return;
    }
    if (this.phase !== "racing") return;
    this.elapsed += dt;
    let delta = position - this.previousProgress;
    if (delta < -0.5) delta += 1;
    if (delta > 0.5) delta -= 1;
    this.previousProgress = position;
    // Reject discontinuities such as recovery; reverse travel must be earned back.
    if (Math.abs(delta) > 0.1) return;
    this.progress += delta;
    while (
      this.gates < TUNING.totalLaps * 4 &&
      this.progress >= (this.gates + 1) / 4
    ) {
      this.gates++;
      if (this.gates % 4 === 0) {
        this.splits.push(this.elapsed - this.lapStart);
        this.lapStart = this.elapsed;
      }
    }
    if (this.gates === TUNING.totalLaps * 4) this.phase = "finished";
  }
}
export function formatTime(seconds: number) {
  const centiseconds = Math.floor(seconds * 100 + 1e-7);
  return `${Math.floor(centiseconds / 6000)
    .toString()
    .padStart(
      2,
      "0",
    )}:${Math.floor(centiseconds / 100) % 60 < 10 ? "0" : ""}${Math.floor(centiseconds / 100) % 60}.${(centiseconds % 100).toString().padStart(2, "0")}`;
}
