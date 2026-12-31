import { test } from "node:test";
import assert from "node:assert/strict";
import { TUNING as C } from "../src/config";
import { DonutField } from "../src/donuts";
import { KartPhysics } from "../src/physics";
import { pointAt } from "../src/track";

const throttle = { throttle: true, brake: false, left: false, right: false };

test("each donut unlocks a higher speed under throttle, up to ten", () => {
  const kart = new KartPhysics();
  const field = new DonutField();
  kart.speed = C.maxSpeed;
  for (const [i, spot] of field.pickups.slice(0, 11).entries()) {
    Object.assign(kart, spot, { vx: 10 });
    field.update(C.fixedStep, kart, spot.x, spot.z);
    assert.equal(kart.donuts, Math.min(i + 1, 10));
    for (let j = 0; j < 4; j++) kart.update(C.fixedStep, throttle);
    assert.equal(kart.speed, C.maxSpeed + Math.min(i + 1, 10) * C.donutSpeed);
  }
  assert.equal(field.pickups[10].cooldown, 0);
});

test("crossing a pickup counts once, then it returns after seven racing seconds", () => {
  const kart = new KartPhysics();
  const field = new DonutField();
  const spot = field.pickups[0];
  Object.assign(kart, { x: spot.x + 5, z: spot.z, vx: 42 });
  field.update(C.fixedStep, kart, spot.x - 5, spot.z);
  assert.equal(kart.donuts, 1);
  Object.assign(kart, spot);
  field.update(C.fixedStep, kart, kart.x, kart.z);
  assert.equal(kart.donuts, 1);
  for (let i = 1; i < C.donutRespawn / C.fixedStep; i++)
    field.update(C.fixedStep, kart, kart.x, kart.z);
  assert.equal(spot.cooldown, 0);
  kart.vx = 0;
  field.update(C.fixedStep, kart, kart.x, kart.z);
  assert.equal(kart.donuts, 1);
  kart.vx = 10;
  field.update(C.fixedStep, kart, kart.x, kart.z);
  assert.equal(kart.donuts, 2);
  field.reset();
  assert.ok(field.pickups.every(p => p.cooldown === 0));
});

test("a hit clears the whole stack and prevents collecting during a spin or carry", () => {
  for (const hit of ["spinOut", "grab", "hitIce"] as const) {
    const kart = new KartPhysics();
    const field = new DonutField();
    Object.assign(kart, field.pickups[0], { donuts: 10, vx: 30 });
    assert.equal(kart[hit](), true);
    assert.equal(kart.topSpeed, C.maxSpeed);
    kart.vx = 10;
    field.update(C.fixedStep, kart, kart.x, kart.z);
    assert.equal(kart.donuts, 0);
  }
});

test("grass keeps donuts, but barrier impacts, recovery and restart clear them", () => {
  const kart = new KartPhysics();
  Object.assign(kart, pointAt(0.2, 12), { donuts: 5 });
  kart.update(C.fixedStep, throttle);
  assert.equal(kart.offRoad, true);
  assert.equal(kart.donuts, 5);
  const edge = pointAt(0.2, C.barrierHalfWidth);
  Object.assign(kart, edge, { vx: Math.cos(edge.yaw) * 12, vz: -Math.sin(edge.yaw) * 12 });
  kart.update(C.fixedStep, throttle);
  assert.equal(kart.hitWall, true);
  assert.equal(kart.donuts, 0);
  kart.donuts = 3;
  kart.recover();
  assert.equal(kart.donuts, 0);
  kart.donuts = 2;
  kart.reset();
  assert.equal(kart.donuts, 0);
});
