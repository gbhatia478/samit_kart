import { TUNING as C } from "./config";
import { DONUT_SPOTS } from "./track";
import { sweptDistance } from "./obstacles";
import type { KartPhysics } from "./physics";

export class DonutField {
  readonly pickups = DONUT_SPOTS.map((spot) => ({
    ...spot,
    cooldown: 0,
  }));

  reset() {
    for (const donut of this.pickups) donut.cooldown = 0;
  }

  update(dt: number, kart: KartPhysics, fromX: number, fromZ: number) {
    const canCollect = !kart.spinning && !kart.carry && !kart.hitWall &&
      Math.hypot(kart.vx, kart.vz) > 0;
    for (const donut of this.pickups) {
      if (donut.cooldown > 0) {
        donut.cooldown = donut.cooldown <= dt + 1e-9 ? 0 : donut.cooldown - dt;
        continue;
      }
      if (!canCollect) continue;
      if (sweptDistance(donut, fromX, fromZ, kart.x, kart.z) > C.kartRadius + C.donutRadius)
        continue;
      kart.donuts = Math.min(kart.donuts + 1, C.donutLimit);
      donut.cooldown = C.donutRespawn;
    }
  }
}
