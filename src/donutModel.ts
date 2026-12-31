import * as THREE from "three";
import { TUNING as C } from "./config";
import type { KartPhysics } from "./physics";
import type { DonutField } from "./donuts";
import { softTexture } from "./tireEffects";

// Shape one pastry for the whole circuit. The front is dipped in chocolate,
// with an uneven edge and a pale band around the middle of the fried dough.
function pastry() {
  const geometry = new THREE.TorusGeometry(0.64, 0.36, 28, 56);
  const { position, uv } = geometry.attributes;
  const colors = new Float32Array(position.count * 3);
  const color = new THREE.Color();
  for (let i = 0; i < position.count; i++) {
    const around = uv.getX(i) * Math.PI * 2;
    const cross = uv.getY(i) * Math.PI * 2;
    const swell = 1 + 0.025 * Math.sin(3 * around) + 0.014 * Math.cos(7 * around);
    const glazeEdge = 0.34 + 0.09 * Math.sin(5 * around) + 0.04 * Math.cos(11 * around);
    const glazed = Math.sin(cross) > glazeEdge;
    const ripple = 0.006 * Math.sin(17 * around + 5 * cross) * Math.cos(8 * cross);
    const radius = 0.64 + (0.36 + (glazed ? 0.012 + ripple : 0)) * Math.cos(cross);
    const depth = (0.32 + (glazed ? 0.022 + ripple : 0)) * Math.sin(cross);
    position.setXYZ(i, radius * Math.cos(around) * swell, radius * Math.sin(around), depth);
    color.setHex(glazed ? 0x492318 : depth > -0.09 ? 0xf5ae64 : 0xb55c26);
    color.multiplyScalar(1 + 0.08 * Math.sin(11 * around + 3 * cross));
    color.toArray(colors, i * 3);
  }
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42 });
  return new THREE.Mesh(geometry, material);
}

export class DonutModels {
  private readonly models: THREE.Group[];
  private readonly scattered: THREE.Mesh[];
  private readonly origin = new THREE.Vector3();
  private readonly drift = new THREE.Vector3();
  private heading = 0;
  private burstTime = 0;

  constructor(scene: THREE.Scene, field: DonutField) {
    const donut = pastry();
    this.scattered = Array.from({ length: C.donutLimit }, () => {
      const model = donut.clone();
      model.visible = false;
      scene.add(model);
      return model;
    });
    const shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(4.6, 2.8).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({
        map: softTexture(), color: 0x3c2314, opacity: 0.54, transparent: true, depthWrite: false,
      }),
    );
    this.models = field.pickups.map(({ x, z, yaw }) => {
      const group = new THREE.Group();
      group.position.set(x, 0.065, z);
      group.rotation.y = yaw + Math.PI;
      const model = donut.clone();
      model.scale.setScalar(C.donutRadius);
      group.add(model, shadow.clone());
      scene.add(group);
      return group;
    });
  }

  scatter(kart: KartPhysics, count: number, time: number) {
    this.origin.set(kart.x, 1.5, kart.z);
    this.heading = kart.yaw;
    // Capture the impact once. The scattered donuts are visual effects only.
    this.drift.set(kart.vx, 0, kart.vz).multiplyScalar(0.22);
    this.burstTime = time;
    this.scattered.forEach((model, i) => {
      model.visible = i < count;
    });
  }

  private updateScatter(time: number) {
    const age = time - this.burstTime;
    const sin = Math.sin(this.heading);
    const cos = Math.cos(this.heading);
    this.scattered.forEach((model, i) => {
      if (!model.visible) return;
      if (age >= 0.95 || age < 0) {
        model.visible = false;
        return;
      }
      const side = i % 2 === 0 ? 1 : -1;
      const lane = Math.floor(i / 2);
      const outward = side * (7 + lane * 2.3) * age;
      const forward = (1 + lane * 2.8) * age;
      const height = (7 + (lane % 3) * 2.5) * age - 14 * age * age;
      model.position.copy(this.origin).addScaledVector(this.drift, age);
      model.position.x += cos * outward + sin * forward;
      model.position.z += cos * forward - sin * outward;
      model.position.y = Math.max(0.65, model.position.y + height);
      model.rotation.set(-0.55 + age * 6, this.heading + Math.PI, side * age * 9);
      model.scale.setScalar(0.78 * Math.min(1, (0.95 - age) * 5));
    });
  }

  update(field: DonutField, time: number, cameraSubject?: KartPhysics) {
    this.updateScatter(time);
    this.models.forEach((group, i) => {
      group.visible = field.pickups[i].cooldown === 0 &&
        (!cameraSubject || Math.hypot(group.position.x - cameraSubject.x, group.position.z - cameraSubject.z) > 16);
      if (!group.visible) return;
      const model = group.children[0];
      const phase = time * 2.4 + i;
      model.position.y = 2.26 + 0.15 * Math.sin(phase);
      model.rotation.set(-0.79, 0.24 * Math.sin(phase), time * 0.8 + i);
    });
  }
}
