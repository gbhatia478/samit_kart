import { test } from "node:test";
import assert from "node:assert/strict";
import { TouchState } from "../src/touch-state";
import { KartPhysics } from "../src/physics";
const empty = { throttle: false, brake: false, left: false, right: false };
test("two thumbs can steer and accelerate; releasing steering leaves the pedal held", () => {
  const touch = new TouchState();
  touch.hold(1, "throttle");
  touch.hold(2, "left");
  assert.deepEqual(touch.read(), { ...empty, throttle: true, left: true });
  touch.release(2);
  assert.deepEqual(touch.read(), { ...empty, throttle: true });
  touch.release(1);
  assert.deepEqual(touch.read(), empty);
});
test("two fingers on one button remain independent, and cancellation clears only that finger", () => {
  const touch = new TouchState();
  touch.hold(1, "left");
  touch.hold(2, "left");
  touch.hold(3, "brake");
  touch.release(1);
  assert.equal(touch.read().left, true);
  touch.release(2);
  assert.equal(touch.read().left, false);
  assert.equal(touch.read().brake, true);
  touch.clear();
  assert.deepEqual(touch.read(), empty);
  touch.release(3);
  assert.deepEqual(touch.read(), empty);
});
test("held touch pedals drive the real simulation forward, then brake and reverse", () => {
  const touch = new TouchState(),
    kart = new KartPhysics();
  touch.hold(1, "throttle");
  for (let i = 0; i < 120; i++) kart.update(1 / 120, touch.read());
  assert.ok(kart.speed > 15);
  touch.release(1);
  touch.hold(2, "brake");
  for (let i = 0; i < 200; i++) kart.update(1 / 120, touch.read());
  assert.ok(kart.speed < 0);
  touch.clear();
  const reverseSpeed = kart.speed;
  for (let i = 0; i < 60; i++) kart.update(1 / 120, touch.read());
  assert.ok(kart.speed > reverseSpeed);
});
