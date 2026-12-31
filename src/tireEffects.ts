import * as THREE from "three";
import type { KartPhysics } from "./physics";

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
  dab(64, 64, 64);
  if (smoke) {
    dab(39, 69, 34);
    dab(78, 39, 31);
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
      return { sprite, age: 0, duration: 0, opacity: 0, velocity: new THREE.Vector3() };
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
      sprite.scale.setScalar(0.28 + 1.04 * Math.sqrt(t));
      sprite.material.opacity = puff.opacity * (1 - t) ** 2;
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

    this.emission += dt * Math.min(1, intensity) * (this.pool.length / 2);
    while (this.emission >= 1) {
      this.emission--;
      for (const wheel of this.wheels) {
        const puff = this.pool[this.next];
        this.next = (this.next + 1) % this.pool.length;
        const { sprite } = puff;
        wheel.getWorldPosition(sprite.position);
        sprite.position.y -= 0.34;
        sprite.material.color.setHex(kart.offRoad ? 0xb98a56 : 0xe4e7ed);
        sprite.material.rotation = Math.random() * Math.PI * 2;
        puff.opacity = kart.offRoad ? 0.65 : 0.42;
        sprite.material.opacity = puff.opacity;
        sprite.scale.setScalar(0.28);
        sprite.visible = true;
        puff.age = 0;
        puff.duration = 0.42 + Math.random() * 0.18;
        puff.velocity.set(
          kart.vx * 0.09 + Math.random() - 0.5,
          0.45 + Math.random() * 0.5,
          kart.vz * 0.09 + Math.random() - 0.5,
        );
      }
    }
  }
}
