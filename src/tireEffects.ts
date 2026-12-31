import * as THREE from "three";
import type { KartPhysics } from "./physics";

export const TIRE_DIAMETER = 1;

// A shared, soft-edged texture keeps the shadow and puffs inexpensive on phones.
export function softTexture(smoke = false) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext("2d")!;
  function dab(x: number, y: number, radius: number) {
    const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
    gradient.addColorStop(0, "#fff");
    gradient.addColorStop(0.45, "#ffffffbb");
    gradient.addColorStop(1, "#ffffff00");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 128, 128);
  }
  dab(64, 64, smoke ? 53 : 64);
  if (smoke) {
    dab(35, 69, 35);
    dab(73, 36, 34);
    dab(87, 76, 36);
  }
  return new THREE.CanvasTexture(canvas);
}

export class TireEffects {
  private readonly wheels: THREE.Group[] = [];
  private readonly pool;
  private next = 0;
  private emission = 0;

  constructor(scene: THREE.Scene, lightweight: boolean) {
    const map = softTexture(true);
    this.pool = Array.from({ length: lightweight ? 24 : 48 }, () => {
      const sprite = new THREE.Sprite(
        new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false }),
      );
      sprite.visible = false;
      scene.add(sprite);
      return { sprite, age: 0, size: 0, duration: 0, opacity: 0, velocity: new THREE.Vector3() };
    });
  }

  addWheel(wheel: THREE.Group) {
    this.wheels.push(wheel);
  }

  update(kart: KartPhysics, dt: number, reset: boolean, braking: boolean) {
    if (reset) {
      for (const { sprite } of this.pool) sprite.visible = false;
      this.emission = 0;
    }
    if (dt === 0) return;

    for (const puff of this.pool) {
      const { sprite } = puff;
      if (!sprite.visible) continue;
      puff.age += dt;
      const t = Math.min(1, puff.age / puff.duration);
      sprite.visible = t < 1;
      sprite.position.addScaledVector(puff.velocity, dt);
      sprite.scale.setScalar(puff.size * (0.35 + 1.25 * Math.sqrt(t)));
      sprite.material.opacity = puff.opacity * (1 - t) ** 1.6;
    }

    // Sideways velocity measures actual slip, even when the kart is coasting.
    const slip = Math.abs(kart.vx * Math.cos(kart.yaw) - kart.vz * Math.sin(kart.yaw));
    const intensity = kart.offRoad
      ? Math.abs(kart.speed) / 15
      : Math.max((slip - 0.65) / 2, braking && kart.speed > 0 ? kart.speed / 32 : 0);
    if (kart.carry || kart.spinning || Math.abs(kart.speed) < 4 || intensity <= 0) {
      this.emission = 0;
      return;
    }

    // Alternate tires and reconstruct the contact point between rendered frames.
    const rate = Math.min(1, intensity) * this.pool.length;
    this.emission += dt * rate;
    while (this.emission >= 1) {
      const wheel = this.wheels[this.next % this.wheels.length];
      const puff = this.pool[this.next];
      this.next = (this.next + 1) % this.pool.length;
      const lag = (this.emission - 1) / rate;
      this.emission -= 0.7 + Math.random() * 0.6;
      const { sprite } = puff;
      wheel.getWorldPosition(sprite.position);
      sprite.position.x += (Math.random() - 0.5) * 0.36 - kart.vx * lag;
      sprite.position.z += (Math.random() - 0.5) * 0.36 - kart.vz * lag;
      sprite.position.y -= TIRE_DIAMETER * 0.32;
      sprite.material.color.setHex(kart.offRoad ? 0xbe8950 : 0xe4e7ed);
      sprite.material.rotation = Math.random() * Math.PI * 2;
      puff.opacity = (kart.offRoad ? 0.68 : 0.52) * (0.7 + Math.random() * 0.5);
      sprite.material.opacity = puff.opacity;
      puff.size = TIRE_DIAMETER * (0.8 + Math.random() * 0.6);
      sprite.scale.setScalar(puff.size * 0.35);
      sprite.visible = true;
      puff.age = 0;
      puff.duration = 0.42 + Math.random() * 0.18;
      const spread = Math.sign(wheel.position.x) * Math.random() * 1.6;
      puff.velocity.set(
        kart.vx * 0.09 + spread * Math.cos(kart.yaw),
        0.6 + Math.random() * 0.85,
        kart.vz * 0.09 - spread * Math.sin(kart.yaw),
      );
    }
  }
}
