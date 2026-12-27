import { test } from "node:test";
import assert from "node:assert/strict";
import { KartPhysics } from "../src/physics";
import { ObstacleField } from "../src/obstacles";
import { Race } from "../src/race";
import { nearestTrack, track, trackLength } from "../src/track";

test("the kart can drive three continuous laps with every obstacle active using throttle and steering only", () => {
  // A fixed sequence, so bouncers and wobbles repeat exactly in this test.
  let seed = 1;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const kart = new KartPhysics(random),
    race = new Race(),
    obstacles = new ObstacleField(random);
  race.start();
  race.update(3, 0);
  let hits = 0,
    grass = 0,
    spins = 0,
    returning = false;
  for (let tick = 0; tick < 120 * 300 && race.phase !== "finished"; tick++) {
    const near = nearestTrack(kart.x, kart.z);
    const distance =
      (near.progress * trackLength + Math.max(9, Math.abs(kart.speed) * 0.65)) %
      trackLength;
    const b = track.findIndex((p) => p.distance >= distance),
      a = Math.max(0, b - 1);
    const ratio =
      (distance - track[a].distance) /
      (track[b].distance - track[a].distance || 1);
    const x = track[a].x + (track[b].x - track[a].x) * ratio,
      z = track[a].z + (track[b].z - track[a].z) * ratio;
    const desired = Math.atan2(x - kart.x, z - kart.z),
      error = Math.atan2(
        Math.sin(desired - kart.yaw),
        Math.cos(desired - kart.yaw),
      );
    const fromX = kart.x,
      fromZ = kart.z;
    kart.update(1 / 120, {
      throttle: true,
      brake: false,
      left: error > 0.045,
      right: error < -0.045,
    });
    if (obstacles.update(1 / 120, kart, fromX, fromZ) !== null) spins++;
    race.update(1 / 120, nearestTrack(kart.x, kart.z).progress);
    // Weaving onto the grass after an ICE is the whole point of it.
    if (kart.wobbling) returning = true;
    if (kart.hitWall && !kart.wobbling) hits++;
    // Being dropped on the grass by a bouncer is expected; driving onto it is not.
    if (kart.carry) returning = true;
    else if (!kart.offRoad) returning = false;
    if (kart.offRoad && !returning) grass++;
  }
  assert.equal(race.phase, "finished");
  assert.equal(race.splits.length, 3);
  assert.equal(hits, 0);
  assert.equal(grass, 0);
  assert.ok(race.elapsed < 300);
  assert.ok(spins > 0);
});
