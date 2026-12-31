import * as THREE from "three";

// One batch of paper strips. The two sprays frame Samit and leave his face clear.
export class Confetti extends THREE.InstancedMesh {
  private readonly transform = new THREE.Object3D();

  constructor() {
    super(
      new THREE.PlaneGeometry(0.11, 0.23),
      new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, toneMapped: false }),
      120,
    );
    const colors = [0xffcf4d, 0x88f756, 0xff596e, 0x46e3ff, 0xfff7dc];
    for (let i = 0; i < this.count; i++)
      this.setColorAt(i, new THREE.Color(colors[i % colors.length]));
    this.visible = false;
    this.frustumCulled = false;
  }

  update(time: number) {
    this.visible = time > 0.35;
    if (!this.visible) return;
    const { transform } = this;
    for (let i = 0; i < this.count; i++) {
      const side = i % 2 ? 1 : -1;
      const age = (time - 0.35 + i * 0.13) % 2.6;
      const rise = 6.2 + 2.1 * Math.cos(i * 7.3);
      const y = 1.4 + rise * age - 3.8 * age * age;
      const x = 1.65 + age * (1.2 + 0.95 * Math.sin(i * 2.3));
      transform.position.set(side * x, y, 1.7 * Math.sin(i * 4.1));
      transform.rotation.set(age * 8 + i, age * 3, i + age * 5);
      transform.scale.setScalar(THREE.MathUtils.smoothstep(y, 0, 0.7));
      transform.updateMatrix();
      this.setMatrixAt(i, transform.matrix);
    }
    this.instanceMatrix.needsUpdate = true;
  }
}
