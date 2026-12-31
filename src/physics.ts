import { TUNING as C } from "./config";
import { start, nearestTrack } from "./track";
import type { DrivingInput } from "./input";
export type Carry = {
  fromX: number;
  fromZ: number;
  fromYaw: number;
  toX: number;
  toZ: number;
  toYaw: number;
  duration: number;
  elapsed: number;
};
export class KartPhysics {
  x = start.x;
  z = start.z;
  yaw = start.yaw;
  speed = 0;
  donuts = 0;
  vx = 0;
  vz = 0;
  steering = 0;
  offRoad = false;
  hitWall = false;
  spinRemaining = 0;
  spinAngle = 0;
  spinImmunity = 0;
  /** Seconds of unreliable steering left. Only counts down while driving. */
  wobbleRemaining = 0;
  /** What the kart is adding to the player's steering, from -1 to 1. */
  sway = 0;
  private wobblePhase = 0;
  private wobbleElapsed = 0;
  carry: Carry | null = null;
  lift = 0;
  private spinLength: number = C.spinDuration;
  private spinTurns = 2;
  private spinLocksDriving = true;
  constructor(private random: () => number = Math.random) {}
  get topSpeed() {
    return C.maxSpeed + this.donuts * C.donutSpeed;
  }
  get spinning() {
    return this.spinRemaining > 0;
  }
  get wobbling() {
    return this.wobbleRemaining > 0;
  }
  get iceSpinning() {
    return this.spinning && !this.spinLocksDriving;
  }
  /** Samit's hands are full, so no sandwiches. */
  get busy() {
    return (this.spinning && this.spinLocksDriving) || this.carry !== null;
  }
  /** Each bag adds driving time. The ICE spin only affects the kart model. */
  hitIce() {
    if (this.carry) return false;
    if (!this.spinning) this.startSpin(1, C.iceSpinDuration, false);
    if (!this.wobbling) {
      this.wobbleElapsed = 0;
      this.wobblePhase = this.random() * Math.PI * 2;
    }
    this.donuts = 0;
    this.wobbleRemaining += C.wobbleDuration;
    return true;
  }
  /** A bouncer lifts the kart and walks it to the outside edge of the course. */
  grab() {
    if (this.spinImmunity > 0 || this.carry) return false;
    const near = nearestTrack(this.x, this.z);
    const toX = near.x + near.nx * C.carryDropOffset,
      toZ = near.z + near.nz * C.carryDropOffset;
    const walk = Math.hypot(toX - this.x, toZ - this.z);
    const share = Math.min(1, walk / (C.carryDropOffset + C.roadHalfWidth));
    // Set down angled towards the road, so full throttle avoids the barrier.
    const yaw = Math.atan2(near.tx, near.tz) - C.carryDropAngle;
    this.donuts = 0;
    this.carry = {
      fromX: this.x,
      fromZ: this.z,
      fromYaw: this.yaw,
      toX,
      toZ,
      // Turn the short way round to face back onto the track.
      toYaw:
        this.yaw +
        Math.atan2(Math.sin(yaw - this.yaw), Math.cos(yaw - this.yaw)),
      duration:
        C.carryMinDuration + (C.carryMaxDuration - C.carryMinDuration) * share,
      elapsed: 0,
    };
    this.speed = 0;
    this.vx = 0;
    this.vz = 0;
    this.steering = 0;
    return true;
  }
  private updateCarry(carry: Carry, dt: number) {
    carry.elapsed = Math.min(carry.duration, carry.elapsed + dt);
    const lifting = 0.5,
      { elapsed, duration } = carry;
    const ease = (t: number) => t * t * (3 - 2 * t);
    const walked = ease(
      Math.max(0, Math.min(1, (elapsed - lifting) / (duration - lifting * 2))),
    );
    this.lift =
      C.carryHeight *
      ease(Math.min(1, elapsed / lifting, (duration - elapsed) / lifting));
    this.x = carry.fromX + (carry.toX - carry.fromX) * walked;
    this.z = carry.fromZ + (carry.toZ - carry.fromZ) * walked;
    this.yaw = carry.fromYaw + (carry.toYaw - carry.fromYaw) * walked;
    if (elapsed < duration) return;
    this.carry = null;
    this.lift = 0;
    this.spinImmunity = C.spinImmunity;
  }
  private updateWobble(dt: number) {
    this.wobbleRemaining = Math.max(0, this.wobbleRemaining - dt);
    this.wobbleElapsed += dt;
    const time = this.wobbleElapsed;
    // Two overlapping waves drift without an obvious rhythm. Fades in and out.
    const fade = Math.min(1, time, this.wobbleRemaining);
    this.sway =
      C.wobbleStrength *
      fade *
      (0.65 * Math.sin(time * 1.7 + this.wobblePhase) +
        0.35 * Math.sin(time * 3.1 + this.wobblePhase * 2));
  }
  private clearMishaps() {
    this.donuts = 0;
    this.carry = null;
    this.lift = 0;
  }
  private startSpin(turns: number, duration: number, locksDriving: boolean) {
    this.spinTurns = turns;
    this.spinLength = duration;
    this.spinRemaining = duration;
    this.spinLocksDriving = locksDriving;
    this.spinImmunity = C.spinImmunity;
    this.spinAngle = 0;
  }
  spinOut() {
    if (this.spinImmunity > 0) return false;
    this.donuts = 0;
    this.startSpin(2, C.spinDuration, true);
    this.speed *= C.spinSpeedMultiplier;
    this.vx *= C.spinSpeedMultiplier;
    this.vz *= C.spinSpeedMultiplier;
    this.steering = 0;
    return true;
  }
  reset() {
    this.clearMishaps();
    this.wobbleRemaining = 0;
    this.sway = 0;
    this.x = start.x;
    this.z = start.z;
    this.yaw = start.yaw;
    this.speed = 0;
    this.vx = 0;
    this.vz = 0;
    this.steering = 0;
    this.offRoad = false;
    this.hitWall = false;
    this.spinRemaining = 0;
    this.spinAngle = 0;
    this.spinImmunity = 0;
  }
  recover() {
    this.clearMishaps();
    const p = nearestTrack(this.x, this.z);
    this.x = p.x;
    this.z = p.z;
    this.yaw = Math.atan2(p.tx, p.tz);
    this.speed = 0;
    this.vx = 0;
    this.vz = 0;
    this.steering = 0;
    this.offRoad = false;
    this.spinRemaining = 0;
    this.spinAngle = 0;
    this.spinImmunity = C.spinImmunity;
  }
  /** After the finish line: brake to a standstill, without reversing. */
  rollToStop(dt: number) {
    this.wobbleRemaining = 0;
    this.sway = 0;
    this.update(dt, {
      throttle: false,
      brake: this.speed > 0.5,
      left: false,
      right: false,
    });
  }
  update(dt: number, input: DrivingInput) {
    let near = nearestTrack(this.x, this.z);
    this.offRoad = near.distance > C.roadHalfWidth;
    this.hitWall = false;
    this.spinImmunity = Math.max(0, this.spinImmunity - dt);
    if (this.carry) {
      this.updateCarry(this.carry, dt);
      return;
    }
    if (this.spinning) {
      this.spinRemaining = Math.max(0, this.spinRemaining - dt);
      const progress = 1 - this.spinRemaining / this.spinLength;
      // Visual turns only; keep driving direction and chase camera stable.
      this.spinAngle = this.spinning
        ? Math.PI * 2 * this.spinTurns * (1 - (1 - progress) ** 2)
        : 0;
      if (this.spinLocksDriving) {
        const damping = Math.exp(-2.5 * dt);
        this.speed *= damping;
        this.vx *= damping;
        this.vz *= damping;
        this.x += this.vx * dt;
        this.z += this.vz * dt;
        this.contain();
        return;
      }
    }
    if (this.wobbling && Math.hypot(this.vx, this.vz) > 0.1) {
      this.updateWobble(dt);
    }
    const steer = Math.max(
      -1,
      Math.min(1, Number(input.left) - Number(input.right) + this.sway),
    );
    this.steering +=
      (steer - this.steering) *
      (1 -
        Math.exp(
          -(this.wobbling ? C.wobbleSteeringResponse : C.steeringResponse) * dt,
        ));
    if (input.brake) {
      // Down brakes first, then becomes reverse once the kart is stopped.
      this.speed -= (this.speed > 0.15 ? C.brake : C.acceleration * 0.55) * dt;
    } else if (input.throttle) this.speed += C.acceleration * dt;
    else
      this.speed = approach(
        this.speed,
        0,
        (C.rollingDrag + Math.abs(this.speed) * C.airDrag) * dt,
      );
    if (this.offRoad) this.speed = approach(this.speed, 0, C.grassDrag * dt);
    this.speed = Math.max(-C.reverseSpeed, Math.min(this.topSpeed, this.speed));
    if (this.offRoad && this.speed > C.grassMaxSpeed)
      this.speed = approach(this.speed, C.grassMaxSpeed, 16 * dt);
    const rate =
      C.turnRate * (1 - 0.3 * Math.min(1, Math.abs(this.speed) / this.topSpeed));
    this.yaw +=
      this.steering *
      rate *
      Math.min(1, Math.abs(this.speed) / 5) *
      Math.sign(this.speed) *
      dt;
    const grip = 1 - Math.exp(-(this.offRoad ? C.grassGrip : C.roadGrip) * dt);
    this.vx += (Math.sin(this.yaw) * this.speed - this.vx) * grip;
    this.vz += (Math.cos(this.yaw) * this.speed - this.vz) * grip;
    this.x += this.vx * dt;
    this.z += this.vz * dt;
    this.contain();
  }
  private contain() {
    const near = nearestTrack(this.x, this.z);
    const limit = C.barrierHalfWidth - C.kartRadius;
    if (near.distance > limit) {
      const nx = (this.x - near.x) / near.distance,
        nz = (this.z - near.z) / near.distance;
      this.x = near.x + nx * limit;
      this.z = near.z + nz * limit;
      const impact = this.vx * nx + this.vz * nz;
      if (impact > 0) {
        this.vx -= nx * impact * 1.15;
        this.vz -= nz * impact * 1.15;
        this.speed *= Math.max(0.3, 1 - impact / (Math.abs(this.speed) + 1));
        this.donuts = 0;
        this.hitWall = true;
      }
    }
  }
}
function approach(value: number, target: number, step: number) {
  return value < target
    ? Math.min(target, value + step)
    : Math.max(target, value - step);
}
