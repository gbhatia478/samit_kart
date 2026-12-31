import { DONUT_SPOTS, pointAt } from "./track";
import { TUNING } from "./config";
import type { KartPhysics } from "./physics";

export type ObstacleKind = "can" | "ice" | "bouncer";
const place = (kind: ObstacleKind, firstId: number, spots: number[][]) =>
  spots.map(([progress, offset], i) => ({
    id: firstId + i,
    kind,
    progress,
    ...pointAt(progress, offset),
  }));

// Positions are shared by rendering and collision. Leave both sides passable.
// Positive offsets are towards the outside of the circuit.
// Trash cans only start here: ObstacleField scatters them for every race.
export const TRASH_CANS = place("can", 0, [
  [0.065, 0],
  [0.19, -3],
  [0.33, 2.5],
  [0.47, 0],
  [0.61, -2.5],
  [0.76, 3],
  [0.9, 0],
  [0.13, 2],
  [0.4, -2],
  [0.69, 1],
  [0.83, -1],
]);
export const ICE_BAGS = place("ice", 11, [
  [0.107, -4.5],
  [0.237, 4],
  [0.377, -3],
  [0.517, 5],
  [0.66, 2],
  [0.807, -4],
  [0.94, 4.5],
  [0.045, 5],
  [0.17, 1],
  [0.307, 5],
  [0.447, -5.5],
  [0.588, 3],
  [0.735, 5.5],
  [0.877, -5],
]);
// Where bouncers start each race. They wander off as soon as it begins.
export const BOUNCERS = place("bouncer", 25, [
  [0.149, 4.5],
  [0.284, -5],
  [0.424, 3],
  [0.564, -5.5],
  [0.71, -3],
  [0.853, 5],
  [0.98, -4.5],
  [0.086, 6],
  [0.213, 5.5],
  [0.355, -6],
  [0.494, -5],
  [0.635, 6],
  [0.783, -1],
  [0.92, -6],
]);
export const OBSTACLES = [...TRASH_CANS, ...ICE_BAGS, ...BOUNCERS];
export type Obstacle = (typeof OBSTACLES)[number];

export const OBSTACLE_RADIUS: Record<ObstacleKind, number> = {
  can: TUNING.trashCanRadius,
  ice: TUNING.iceBagRadius,
  bouncer: TUNING.bouncerRadius,
};

/** Closest approach of a moving point, so fast movers cannot skip a target. */
export function sweptDistance(
  target: { x: number; z: number },
  fromX: number,
  fromZ: number,
  toX: number,
  toZ: number,
) {
  const dx = toX - fromX,
    dz = toZ - fromZ,
    lengthSquared = dx * dx + dz * dz;
  const t = lengthSquared
    ? Math.max(
        0,
        Math.min(
          1,
          ((target.x - fromX) * dx + (target.z - fromZ) * dz) / lengthSquared,
        ),
      )
    : 0;
  return Math.hypot(fromX + dx * t - target.x, fromZ + dz * t - target.z);
}

export class ObstacleField {
  /** Where everything is right now. Bouncers move; the rest stay put. */
  positions = OBSTACLES.map(({ x, z, yaw }) => ({ x, z, yaw }));
  private walks = new Map<number, { progress: number; x: number; z: number }>();
  constructor(private random: () => number = Math.random) {
    this.scatterCans();
    this.startWalks();
  }
  private scatterCans() {
    const placed = ICE_BAGS.map(({ x, z }) => ({ x, z }));
    for (const { id } of TRASH_CANS) {
      let spot = this.randomSpot();
      while (
        DONUT_SPOTS.some(({ x, z }) => Math.hypot(x - spot.x, z - spot.z) < 6) ||
        placed.some(
          ({ x, z }) =>
            Math.hypot(x - spot.x, z - spot.z) < TUNING.trashCanSpacing,
        )
      )
        spot = this.randomSpot();
      placed.push(spot);
      this.positions[id] = spot;
    }
  }
  private randomSpot() {
    // Leaves the start line clear for a fair launch.
    return pointAt(
      0.04 + this.random() * 0.93,
      (this.random() * 2 - 1) * TUNING.trashCanSpread,
    );
  }
  private startWalks() {
    // Placement and walks both use pointAt() progress.
    for (const { id, x, z, progress } of BOUNCERS) {
      this.positions[id] = { x, z, yaw: 0 };
      this.walks.set(id, { progress, x, z });
      this.chooseWalk(id);
    }
  }
  /** Any direction: up the road, back down it, or across. */
  private chooseWalk(id: number) {
    const spread = () => this.random() * 2 - 1;
    const progress =
      this.walks.get(id)!.progress + spread() * TUNING.bouncerRoam;
    const { x, z } = pointAt(progress, spread() * TUNING.bouncerRoamOffset);
    this.walks.set(id, { progress, x, z });
    this.face(id);
  }
  private face(id: number) {
    const position = this.positions[id],
      target = this.walks.get(id)!;
    position.yaw = Math.atan2(target.x - position.x, target.z - position.z);
  }
  private walk(id: number, dt: number) {
    const position = this.positions[id],
      target = this.walks.get(id)!,
      distance = Math.hypot(target.x - position.x, target.z - position.z),
      step = TUNING.bouncerWalkSpeed * dt;
    if (distance <= step) {
      position.x = target.x;
      position.z = target.z;
      this.chooseWalk(id);
      return;
    }
    position.x += ((target.x - position.x) / distance) * step;
    position.z += ((target.z - position.z) / distance) * step;
  }
  private updateBouncers(dt: number, kart: KartPhysics) {
    for (const { id } of BOUNCERS) {
      if (id === this.carrier) {
        // Walks on from wherever the kart is put down.
        this.positions[id].x = kart.x;
        this.positions[id].z = kart.z;
        this.face(id);
      } else if (!this.destroyed[id]) this.walk(id, dt);
    }
  }
  cooldowns = OBSTACLES.map(() => 0);
  /** True while an obstacle is gone because a sandwich hit it. */
  destroyed = OBSTACLES.map(() => false);
  /** The bouncer currently carrying the kart. */
  carrier: number | null = null;
  reset() {
    this.cooldowns.fill(0);
    this.destroyed.fill(false);
    this.carrier = null;
    this.scatterCans();
    this.startWalks();
  }
  /** Moves bouncers and timers on without letting anything hit the kart. */
  advance(dt: number, kart: KartPhysics) {
    if (!kart.carry) this.carrier = null;
    this.updateBouncers(dt, kart);
    for (let i = 0; i < this.cooldowns.length; i++) {
      // A bouncer is only free again once the kart is on the ground.
      if (i === this.carrier) continue;
      const remaining = Math.max(0, this.cooldowns[i] - dt);
      if (
        remaining === 0 &&
        this.destroyed[i] &&
        OBSTACLES[i].kind === "bouncer" &&
        Math.hypot(this.positions[i].x - kart.x, this.positions[i].z - kart.z) <
          TUNING.bouncerReturnDistance
      )
        continue;
      this.cooldowns[i] = remaining;
      if (this.cooldowns[i] === 0) this.destroyed[i] = false;
    }
  }
  update(dt: number, kart: KartPhysics, fromX = kart.x, fromZ = kart.z) {
    this.advance(dt, kart);
    if (Math.hypot(kart.vx, kart.vz) < 1.5) return null;
    for (const obstacle of OBSTACLES) {
      if (kart.spinImmunity > 0 && obstacle.kind !== "ice") continue;
      if (this.cooldowns[obstacle.id] > 0) continue;
      const distance = sweptDistance(
        this.positions[obstacle.id],
        fromX,
        fromZ,
        kart.x,
        kart.z,
      );
      if (distance >= TUNING.kartRadius + OBSTACLE_RADIUS[obstacle.kind])
        continue;
      if (!this.collide(obstacle, kart)) continue;
      this.cooldowns[obstacle.id] = TUNING.trashCanRespawn;
      return obstacle.id;
    }
    return null;
  }
  private collide(obstacle: Obstacle, kart: KartPhysics) {
    if (obstacle.kind === "can") return kart.spinOut();
    if (obstacle.kind === "ice") return kart.hitIce();
    if (!kart.grab()) return false;
    this.carrier = obstacle.id;
    return true;
  }
  destroy(id: number) {
    if (this.cooldowns[id] > 0) return false;
    this.cooldowns[id] = TUNING.destroyedRespawn;
    this.destroyed[id] = true;
    return true;
  }
}
