import { test } from "node:test";
import assert from "node:assert/strict";
import { Race } from "../src/race";
import { KartPhysics } from "../src/physics";
import { nearestTrack, pointAt } from "../src/track";
import { TUNING } from "../src/config";
const neutral = { throttle: false, brake: false, left: false, right: false };
function racing() {
  const race = new Race();
  race.start();
  race.update(3, 0);
  return race;
}
function advance(race: Race, start: number, end: number) {
  for (let i = Math.round(start * 100) + 1; i <= Math.round(end * 100); i++)
    race.update(0.1, (i / 100) % 1);
}

test("countdown freezes race time; pause freezes countdown and race", () => {
  const race = new Race();
  race.start();
  race.update(1, 0);
  race.pause();
  race.update(20, 0.5);
  assert.equal(race.remaining, 2);
  assert.equal(race.elapsed, 0);
  race.resume();
  race.update(2, 0);
  assert.equal(race.phase, "racing");
  race.update(1, 0);
  race.pause();
  race.update(10, 0.2);
  assert.equal(race.elapsed, 1);
  race.resume();
  assert.equal(race.phase, "racing");
});
test("ordered quarter gates require three full laps and produce three splits", () => {
  const race = racing();
  advance(race, 0, 0.99);
  assert.equal(race.lap, 1);
  assert.equal(race.gates, 3);
  advance(race, 0.99, 1.01);
  assert.equal(race.lap, 2);
  assert.equal(race.splits.length, 1);
  advance(race, 1.01, 2.99);
  assert.equal(race.phase, "racing");
  assert.equal(race.lap, 3);
  race.update(0.1, 0.01);
  assert.equal(race.phase, "finished");
  assert.equal(race.splits.length, 3);
  const elapsed = race.elapsed;
  const splits = [...race.splits];
  assert.equal(race.celebrating, true);
  assert.equal(race.showingResults, false);
  for (let i = 0; i < 1199; i++) race.update(TUNING.fixedStep, 0.3);
  assert.equal(race.showingResults, false);
  race.update(TUNING.fixedStep, 0.3);
  assert.equal(race.showingResults, true);
  assert.equal(race.celebrationTime, 10);
  assert.equal(race.elapsed, elapsed);
  assert.deepEqual(race.splits, splits);
  race.reset();
  assert.equal(race.celebrationTime, 0);
  assert.equal(race.showingResults, false);
});
test("reverse finish crossings and skipped checkpoints do not grant laps", () => {
  const race = racing();
  race.update(0.1, 0.99);
  assert.equal(race.gates, 0);
  race.update(0.1, 0);
  assert.equal(race.gates, 0);
  race.update(0.1, 0.5);
  assert.equal(race.gates, 0);
  assert.ok(Math.abs(race.progress) < 1e-8);
});
test("reverse travel must be regained; recovery cannot advance race progress", () => {
  const race = racing();
  advance(race, 0, 0.4);
  const progress = race.progress;
  race.rebase(0.8);
  race.update(0.1, 0.8);
  assert.equal(race.progress, progress);
  for (let i = 79; i >= 70; i--) race.update(0.1, i / 100);
  for (let i = 71; i <= 80; i++) race.update(0.1, i / 100);
  assert.ok(Math.abs(race.progress - progress) < 1e-8);
  assert.equal(race.gates, 1);
});
test("restart clears all race and kart state", () => {
  const race = racing();
  advance(race, 0, 1.3);
  race.reset();
  assert.equal(race.gates, 0);
  assert.equal(race.elapsed, 0);
  assert.equal(race.best, null);
  assert.equal(race.progress, 0);
  assert.equal(race.remaining, 3);
  const k = new KartPhysics();
  k.speed = 30;
  k.x += 30;
  k.steering = 0.7;
  k.reset();
  assert.equal(k.speed, 0);
  assert.equal(k.steering, 0);
  assert.equal(nearestTrack(k.x, k.z).distance, 0);
});
test("acceleration, braking and reverse respond to inputs", () => {
  const k = new KartPhysics();
  for (let i = 0; i < 120; i++)
    k.update(1 / 120, { ...neutral, throttle: true });
  assert.ok(k.speed > 15);
  const fast = k.speed;
  for (let i = 0; i < 30; i++) k.update(1 / 120, { ...neutral, brake: true });
  assert.ok(k.speed < fast - 5);
  for (let i = 0; i < 150; i++) k.update(1 / 120, { ...neutral, brake: true });
  assert.ok(k.speed < 0);
  assert.ok(k.speed >= -TUNING.reverseSpeed);
});
test("barrier contains the kart and recovery aligns it with the circuit", () => {
  const k = new KartPhysics(),
    p = pointAt(0.15, 25);
  k.x = p.x;
  k.z = p.z;
  k.speed = 30;
  k.update(1 / 120, neutral);
  assert.ok(
    nearestTrack(k.x, k.z).distance <=
      TUNING.barrierHalfWidth - TUNING.kartRadius + 0.02,
  );
  k.recover();
  assert.ok(nearestTrack(k.x, k.z).distance < 0.02);
  assert.equal(k.speed, 0);
  assert.equal(k.vx, 0);
});
