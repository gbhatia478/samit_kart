import { test } from "node:test";
import assert from "node:assert/strict";
import { KartPhysics } from "../src/physics";
import { OBSTACLES, ObstacleField, TRASH_CANS } from "../src/obstacles";
import { TUNING } from "../src/config";
const throttle = { throttle: true, brake: false, left: false, right: false };
function impact() {
  const kart = new KartPhysics(),
    field = new ObstacleField(),
    // Cans are scattered, so aim at where this one landed, bystanders removed.
    can = { id: TRASH_CANS[0].id, ...field.positions[TRASH_CANS[0].id] };
  for (const { id } of OBSTACLES) if (id !== can.id) field.destroy(id);
  kart.x = can.x;
  kart.z = can.z;
  kart.yaw = can.yaw;
  kart.speed = 32;
  kart.vx = Math.sin(can.yaw) * 32;
  kart.vz = Math.cos(can.yaw) * 32;
  return { kart, field, can };
}
test("a trash-can hit cuts speed, starts a spin and knocks the can out of play", () => {
  const { kart, field, can } = impact();
  assert.equal(field.update(1 / 120, kart), can.id);
  assert.equal(kart.speed, 8);
  assert.equal(kart.spinning, true);
  assert.equal(field.cooldowns[can.id], TUNING.trashCanRespawn);
  assert.equal(field.update(1 / 120, kart), null);
});
test("a near miss leaves handling intact; swept collision catches fast crossings", () => {
  const { kart, field, can } = impact();
  kart.x = can.x + 4;
  assert.equal(field.update(1 / 120, kart), null);
  assert.equal(kart.spinning, false);
  kart.x = can.x + 10;
  kart.z = can.z;
  assert.equal(field.update(1 / 120, kart, can.x - 10, can.z), can.id);
});
test("spin suppresses steering and acceleration, then restores control with a stable heading", () => {
  const { kart, field } = impact();
  field.update(1 / 120, kart);
  const yaw = kart.yaw;
  for (let i = 0; i < 60; i++)
    kart.update(1 / 120, { ...throttle, left: true });
  assert.ok(kart.spinAngle > 0);
  assert.equal(kart.yaw, yaw);
  assert.ok(kart.speed < 8);
  assert.equal(kart.spinOut(), false);
  for (let i = 0; i < 100; i++) kart.update(1 / 120, throttle);
  assert.equal(kart.spinning, false);
  assert.equal(kart.spinAngle, 0);
  const speed = kart.speed;
  kart.update(0.1, throttle);
  assert.ok(kart.speed > speed);
});
test("restart and recovery clear a spin; obstacle respawn is controlled by simulation time", () => {
  const { kart, field, can } = impact();
  field.update(1 / 120, kart);
  kart.recover();
  assert.equal(kart.spinAngle, 0);
  assert.equal(kart.spinning, false);
  assert.ok(kart.spinImmunity > 0);
  kart.vx = 0;
  kart.vz = 0;
  field.update(2, kart);
  assert.equal(field.cooldowns[can.id], 2);
  field.update(2, kart);
  assert.equal(field.cooldowns[can.id], 0);
  kart.spinImmunity = 0;
  kart.spinOut();
  kart.reset();
  field.reset();
  assert.equal(kart.spinRemaining, 0);
  assert.equal(kart.spinImmunity, 0);
  assert.ok(field.cooldowns.every((time) => time === 0));
});
