import { test } from "node:test";
import assert from "node:assert/strict";
import { KartPhysics } from "../src/physics";
import {
  BOUNCERS,
  ICE_BAGS,
  OBSTACLES,
  ObstacleField,
  TRASH_CANS,
  type Obstacle,
} from "../src/obstacles";
import { SandwichLauncher } from "../src/sandwiches";
import { nearestTrack, pointAt } from "../src/track";
import { TUNING } from "../src/config";

const STEP = 1 / 120;
const coast = { throttle: false, brake: false, left: false, right: false };
const throttle = { ...coast, throttle: true };
const idle = { pressed: false, held: false };
const tap = { pressed: true, held: true };
const hold = { pressed: false, held: true };
function driveInto(obstacle: Obstacle, sideways = 0) {
  const kart = new KartPhysics(),
    field = new ObstacleField();
  const { x, z } = field.positions[obstacle.id];
  // Clear anything random that happens to be in the same place.
  for (const { id } of OBSTACLES) if (id !== obstacle.id) field.destroy(id);
  kart.x = x + Math.cos(obstacle.yaw) * sideways;
  kart.z = z - Math.sin(obstacle.yaw) * sideways;
  kart.yaw = obstacle.yaw;
  kart.speed = 30;
  kart.vx = Math.sin(kart.yaw) * 30;
  kart.vz = Math.cos(kart.yaw) * 30;
  assert.equal(field.update(STEP, kart), obstacle.id);
  return { kart, field };
}
/** Holds or taps Space for a number of seconds and counts the throws. */
function countThrows(degenerate: boolean, input: typeof tap, seconds: number) {
  const kart = new KartPhysics(),
    field = new ObstacleField(),
    launcher = new SandwichLauncher();
  if (degenerate) launcher.activate(1);
  let thrown = 0;
  for (let i = 0; i < Math.round(seconds / STEP); i++)
    if (launcher.update(STEP, kart, field, input, 1).thrown) thrown++;
  return thrown;
}

test("14 bags, 14 bouncers and 11 cans, with bags and bouncers spaced out at the start", () => {
  assert.equal(ICE_BAGS.length, 14);
  assert.equal(BOUNCERS.length, 14);
  assert.equal(TRASH_CANS.length, 11);
  OBSTACLES.forEach((obstacle, i) => {
    assert.equal(obstacle.id, i);
    assert.ok(nearestTrack(obstacle.x, obstacle.z).distance < 7);
    if (obstacle.kind === "can") return;
    for (const other of OBSTACLES.slice(i + 1))
      assert.ok(Math.hypot(obstacle.x - other.x, obstacle.z - other.z) > 9);
  });
});
test("an ICE plays one visual spin while steering, throttle and throwing stay available", () => {
  const { kart, field } = driveInto(ICE_BAGS[0]);
  assert.equal(kart.iceSpinning, true);
  assert.equal(new SandwichLauncher().update(STEP, kart, field, tap, 1).thrown, true);
  const speed = kart.speed;
  kart.update(STEP, { ...throttle, left: true });
  assert.ok(kart.speed > speed);
  assert.ok(kart.steering > 0);
  let turned = 0;
  while (kart.spinning) {
    kart.update(STEP, throttle);
    turned = Math.max(turned, kart.spinAngle);
  }
  assert.ok(turned > Math.PI * 1.9 && turned <= Math.PI * 2);
  assert.equal(kart.iceSpinning, false);
  assert.equal(kart.wobbling, true);
});
test("a second ICE with five seconds left adds ten seconds", () => {
  const { kart, field } = driveInto(ICE_BAGS[0]);
  const second = ICE_BAGS[1];
  kart.wobbleRemaining = 5;
  field.cooldowns[second.id] = 0;
  Object.assign(kart, field.positions[second.id]);
  assert.equal(field.update(STEP, kart), second.id);
  assert.equal(kart.wobbleRemaining, 15);
  assert.equal(field.update(STEP, kart), null, "one bag cannot add time twice");
});
test("every bouncer takes 3 to 5 seconds, longer from further inside", () => {
  const durations = BOUNCERS.map((bouncer) => {
    const { kart, field } = driveInto(bouncer);
    let seconds = 0,
      highest = 0;
    while (kart.carry) {
      kart.update(STEP, throttle);
      field.update(STEP, kart);
      highest = Math.max(highest, kart.lift);
      seconds += STEP;
    }
    assert.ok(seconds >= 3 && seconds <= 5.02, `${seconds}s`);
    assert.ok(highest > 3);
    assert.equal(kart.lift, 0);
    const near = nearestTrack(kart.x, kart.z);
    const outside = (kart.x - near.x) * near.nx + (kart.z - near.z) * near.nz;
    assert.ok(outside > TUNING.roadHalfWidth, "dropped off the road, outside");
    assert.ok(outside < TUNING.barrierHalfWidth - TUNING.kartRadius);
    // Full throttle from the drop must not grind along the barrier.
    for (let i = 0; i < 120; i++) {
      kart.update(STEP, throttle);
      assert.equal(kart.hitWall, false);
    }
    return { offset: nearestTrack(bouncer.x, bouncer.z), bouncer, seconds };
  });
  const inner = durations[3].seconds,
    outer = durations[5].seconds;
  assert.ok(inner > outer + 0.5);
});
test("normal throws need a tap each and are limited to one every two seconds", () => {
  assert.equal(countThrows(false, hold, 3), 0);
  assert.equal(countThrows(false, tap, 5.99), 3);
});
test("DEGENERATE MODE throws five every two seconds while held, and only for its lap", () => {
  assert.equal(countThrows(true, hold, 3.99), 10);
  const launcher = new SandwichLauncher();
  launcher.activate(2);
  assert.equal(launcher.isDegenerate(2), true);
  assert.equal(launcher.isDegenerate(3), false);
  launcher.reset();
  assert.equal(launcher.isDegenerate(2), false);
});
test("Samit cannot throw during a trash-can spin or while being carried", () => {
  for (const obstacle of [TRASH_CANS[0], BOUNCERS[0]]) {
    const { kart, field } = driveInto(obstacle);
    const launcher = new SandwichLauncher();
    while (kart.busy) {
      assert.equal(launcher.update(STEP, kart, field, tap, 1).thrown, false);
      kart.update(STEP, coast);
    }
    assert.equal(launcher.update(STEP, kart, field, tap, 1).thrown, true);
  }
});
/** Which way the track runs beside a point. */
function nearestYaw({ x, z }: { x: number; z: number }) {
  const { tx, tz } = nearestTrack(x, z);
  return Math.atan2(tx, tz);
}
test("a sandwich destroys each kind of obstacle, clearing the way until it returns", () => {
  for (const { id: target } of [TRASH_CANS[1], ICE_BAGS[1], BOUNCERS[1]]) {
    const kart = new KartPhysics(),
      field = new ObstacleField(),
      launcher = new SandwichLauncher();
    const obstacle = { id: target, ...field.positions[target] };
    obstacle.yaw = nearestYaw(obstacle);
    // Clear any bystanders out of the line of fire.
    for (const { id } of OBSTACLES) if (id !== obstacle.id) field.destroy(id);
    kart.x = obstacle.x - Math.sin(obstacle.yaw) * 20;
    kart.z = obstacle.z - Math.cos(obstacle.yaw) * 20;
    kart.yaw = obstacle.yaw;
    launcher.update(STEP, kart, field, tap, 1);
    let hit: number[] = [];
    for (let i = 0; i < 120 && !hit.length; i++)
      hit = launcher.update(STEP, kart, field, idle, 1).destroyed;
    assert.deepEqual(hit, [obstacle.id]);
    assert.equal(launcher.sandwiches.length, 0);
    kart.x = obstacle.x;
    kart.z = obstacle.z;
    kart.vx = 20;
    assert.equal(field.update(STEP, kart), null);
    kart.x = pointAt(0).x;
    kart.z = pointAt(0).z - 100;
    field.update(TUNING.destroyedRespawn, kart);
    assert.equal(field.cooldowns[obstacle.id], 0);
    assert.equal(field.destroyed[obstacle.id], false);
  }
});
test("restart clears a carry and resets the obstacles", () => {
  const { kart, field } = driveInto(BOUNCERS[0]);
  kart.update(0.5, coast);
  kart.reset();
  field.destroy(3);
  field.reset();
  assert.equal(kart.busy, false);
  assert.equal(kart.lift, 0);
  assert.equal(field.carrier, null);
  assert.ok(field.cooldowns.every((time) => time === 0));
  assert.ok(field.destroyed.every((gone) => !gone));
});

test("bouncers roam in different directions but never leave the course", () => {
  const field = new ObstacleField(),
    kart = new KartPhysics();
  const headings = BOUNCERS.map(({ id }) => field.positions[id].yaw);
  const others = field.positions
    .slice(0, BOUNCERS[0].id)
    .map((p) => ({ ...p }));
  const travelled = BOUNCERS.map(() => 0);
  for (let i = 0; i < 120 * 90; i++) {
    const before = BOUNCERS.map(({ id }) => ({ ...field.positions[id] }));
    field.update(STEP, kart);
    BOUNCERS.forEach(({ id }, n) => {
      const { x, z } = field.positions[id];
      const step = Math.hypot(x - before[n].x, z - before[n].z);
      assert.ok(
        step <= TUNING.bouncerWalkSpeed * STEP + 1e-6,
        "no teleporting",
      );
      travelled[n] += step;
      if (i % 60 === 0)
        assert.ok(nearestTrack(x, z).distance < TUNING.barrierHalfWidth - 1);
    });
  }
  assert.ok(new Set(headings.map((yaw) => yaw.toFixed(2))).size > 7);
  assert.ok(travelled.every((distance) => distance > 300));
  assert.deepEqual(field.positions.slice(0, BOUNCERS[0].id), others);
  field.reset();
  for (const { id, x, z } of BOUNCERS)
    assert.deepEqual([field.positions[id].x, field.positions[id].z], [x, z]);
});
test("a bouncer is hit where it is now, not where it started", () => {
  const field = new ObstacleField(),
    parked = new KartPhysics(),
    bouncer = BOUNCERS[0];
  for (let i = 0; i < 120 * 200; i++) {
    field.update(STEP, parked);
    const { x, z } = field.positions[bouncer.id];
    if (Math.hypot(x - bouncer.x, z - bouncer.z) > 10) break;
  }
  for (const { id } of OBSTACLES) if (id !== bouncer.id) field.destroy(id);
  const kart = new KartPhysics();
  Object.assign(kart, field.positions[bouncer.id], { vx: 20 });
  assert.equal(field.update(STEP, kart), bouncer.id);
  while (kart.carry) {
    kart.update(STEP, coast);
    field.update(STEP, kart);
  }
  const { x, z } = field.positions[bouncer.id];
  assert.ok(Math.hypot(x - kart.x, z - kart.z) < 1, "walks on from the drop");
});
test("a sandwiched bouncer waits for the kart to move on before returning", () => {
  const field = new ObstacleField(),
    kart = new KartPhysics(),
    { id } = BOUNCERS[0];
  Object.assign(kart, field.positions[id]);
  field.destroy(id);
  field.update(TUNING.destroyedRespawn + 1, kart);
  assert.equal(field.destroyed[id], true);
  Object.assign(kart, pointAt(0.6));
  field.update(TUNING.destroyedRespawn + 1, kart);
  assert.equal(field.destroyed[id], false);
});
test("after an ice the kart strays for ten seconds of driving, then behaves", () => {
  const { kart } = driveInto(ICE_BAGS[0]);
  assert.equal(kart.wobbling, true);
  let seconds = 0,
    left = 0,
    right = 0;
  for (let i = 0; i < 120 * 15 && kart.wobbling; i++) {
    if (Math.hypot(kart.vx, kart.vz) > 0.1) seconds += STEP;
    // No steering input at all, so any turning is the kart's own idea.
    kart.update(STEP, throttle);
    left = Math.max(left, kart.steering);
    right = Math.min(right, kart.steering);
  }
  assert.equal(kart.wobbling, false);
  assert.ok(Math.abs(seconds - 10) < 0.02, `${seconds}s`);
  assert.ok(left > 0.3 && right < -0.3, "weaves both ways");
  for (let i = 0; i < 240; i++) kart.update(STEP, coast);
  assert.ok(Math.abs(kart.steering) < 0.01);
});
test("being parked does not spend the ICE steering penalty", () => {
  const kart = new KartPhysics();
  kart.hitIce();
  const before = { x: kart.x, z: kart.z, remaining: kart.wobbleRemaining };
  for (let i = 0; i < 120 * 11; i++) kart.update(STEP, coast);
  assert.deepEqual(
    { x: kart.x, z: kart.z, remaining: kart.wobbleRemaining },
    before,
  );
  for (let i = 0; i < 120; i++) kart.update(STEP, throttle);
  assert.ok(kart.wobbleRemaining < before.remaining);
});
test("the wobble can be steered against and recovery does not sober Samit up", () => {
  const { kart } = driveInto(ICE_BAGS[0]);
  while (kart.spinning) kart.update(STEP, coast);
  kart.recover();
  assert.equal(kart.busy, false);
  assert.equal(kart.wobbling, true);
  for (let i = 0; i < 120 * 9; i++) {
    kart.update(STEP, { ...coast, left: true });
    if (i > 120) assert.ok(kart.steering > 0, "full lock always wins");
  }
  kart.reset();
  assert.equal(kart.wobbling, false);
  assert.equal(kart.sway, 0);
});

test("cans land in new, passable places every race", () => {
  const field = new ObstacleField();
  let last = "";
  for (let race = 0; race < 200; race++) {
    field.reset();
    const cans = TRASH_CANS.map(({ id }) => field.positions[id]);
    assert.notEqual(JSON.stringify(cans), last);
    last = JSON.stringify(cans);
    const bags = ICE_BAGS.map(({ id }) => field.positions[id]);
    cans.forEach((can, i) => {
      assert.ok(nearestTrack(can.x, can.z).distance <= 7.01);
      assert.ok(Math.hypot(can.x - pointAt(0).x, can.z - pointAt(0).z) > 12);
      for (const other of [...cans.slice(i + 1), ...bags])
        assert.ok(
          Math.hypot(can.x - other.x, can.z - other.z) >=
            TUNING.trashCanSpacing,
        );
    });
  }
});

test("after the finish the kart rolls to a stop and nothing can grab it", () => {
  const field = new ObstacleField(),
    kart = new KartPhysics();
  kart.speed = 38;
  kart.vx = Math.sin(kart.yaw) * 38;
  kart.vz = Math.cos(kart.yaw) * 38;
  kart.wobbleRemaining = 8;
  const from = { x: kart.x, z: kart.z },
    before = field.positions.map((p) => ({ ...p }));
  for (let i = 0; i < 120 * 5; i++) {
    kart.rollToStop(STEP);
    if (i < 60) Object.assign(field.positions[BOUNCERS[1].id], kart);
    field.advance(STEP, kart);
    assert.equal(kart.busy, false);
  }
  assert.ok(Math.hypot(kart.x - from.x, kart.z - from.z) > 10);
  assert.ok(Math.hypot(kart.vx, kart.vz) < 0.1);
  assert.ok(
    BOUNCERS.some(
      ({ id }) =>
        Math.hypot(
          field.positions[id].x - before[id].x,
          field.positions[id].z - before[id].z,
        ) > 1,
    ),
    "bouncers keep strolling",
  );
});
