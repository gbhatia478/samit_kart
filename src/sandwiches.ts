import { TUNING as C } from "./config";
import {
  OBSTACLES,
  OBSTACLE_RADIUS,
  sweptDistance,
  type ObstacleField,
} from "./obstacles";
import type { KartPhysics } from "./physics";

export type Sandwich = {
  id: number;
  x: number;
  z: number;
  vx: number;
  vz: number;
  life: number;
};
export type ThrowInput = { pressed: boolean; held: boolean };

export class SandwichLauncher {
  sandwiches: Sandwich[] = [];
  private cooldown = 0;
  private nextId = 0;
  private degenerateLap: number | null = null;
  reset() {
    this.sandwiches = [];
    this.cooldown = 0;
    this.degenerateLap = null;
  }
  /** DEGENERATE MODE lasts until the lap it started on is over. */
  activate(lap: number) {
    this.degenerateLap = lap;
  }
  isDegenerate(lap: number) {
    return this.degenerateLap === lap;
  }
  update(
    dt: number,
    kart: KartPhysics,
    field: ObstacleField,
    input: ThrowInput,
    lap: number,
  ) {
    const destroyed: number[] = [];
    this.sandwiches = this.sandwiches.filter((sandwich) => {
      const fromX = sandwich.x,
        fromZ = sandwich.z;
      sandwich.x += sandwich.vx * dt;
      sandwich.z += sandwich.vz * dt;
      sandwich.life -= dt;
      for (const obstacle of OBSTACLES) {
        if (
          field.cooldowns[obstacle.id] === 0 &&
          sweptDistance(
            field.positions[obstacle.id],
            fromX,
            fromZ,
            sandwich.x,
            sandwich.z,
          ) <
            C.sandwichRadius + OBSTACLE_RADIUS[obstacle.kind] &&
          field.destroy(obstacle.id)
        ) {
          destroyed.push(obstacle.id);
          return false;
        }
      }
      return sandwich.life > 0;
    });
    this.cooldown = Math.max(0, this.cooldown - dt);
    const degenerate = this.isDegenerate(lap);
    const wantsThrow = input.pressed || (degenerate && input.held);
    const thrown = wantsThrow && this.cooldown < 1e-6 && !kart.busy;
    if (thrown) {
      this.cooldown = degenerate ? C.degenerateInterval : C.throwInterval;
      const dirX = Math.sin(kart.yaw),
        dirZ = Math.cos(kart.yaw);
      const speed = C.sandwichSpeed + Math.max(0, kart.speed);
      this.sandwiches.push({
        id: this.nextId++,
        x: kart.x + dirX * 1.5,
        z: kart.z + dirZ * 1.5,
        vx: dirX * speed,
        vz: dirZ * speed,
        life: C.sandwichLife,
      });
    }
    return { thrown, destroyed };
  }
}
