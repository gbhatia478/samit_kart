import * as THREE from "three";
import type { Outfit } from "./outfits";

// A stylized geometric likeness using the user's photos as reference.
// No source photos are uploaded or embedded in the public game.
function plaidMaterial() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#c12b32";
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = "#501e26";
    ctx.fillRect(i * 64, 0, 30, 256);
    ctx.fillRect(0, i * 64, 256, 30);
    ctx.fillStyle = "#1e2028";
    ctx.fillRect(i * 64, 0, 13, 256);
    ctx.fillRect(0, i * 64, 256, 13);
    ctx.fillStyle = "#ed6658";
    ctx.fillRect(i * 64 + 44, 0, 3, 256);
    ctx.fillRect(0, i * 64 + 44, 256, 3);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({ map: texture, roughness: 1 });
}
function tigerMaterial() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#f58a1f";
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = "#1d1a1c";
  // Staggered, tapered stripes that wrap cleanly around the costume.
  for (let row = 0; row < 7; row++)
    for (let column = -1; column < 4; column++) {
      const x = column * 64 + (row % 2) * 32,
        y = row * 38 + 8;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + 28, y + 24, x + 56, y);
      ctx.quadraticCurveTo(x + 28, y + 2, x, y);
      ctx.fill();
    }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({
    map: texture,
    roughness: 1,
    side: THREE.DoubleSide,
  });
}
export class Driver extends THREE.Group {
  readonly arms: THREE.Group[] = [];
  readonly legs = new THREE.Group();

  // Keep the chassis planted. Only the driver springs up from the seat.
  celebrate(time: number) {
    const lift = THREE.MathUtils.smoothstep(time, 0.25, 1.1);
    const beat = time * Math.PI * 2.15;
    const jump = Math.max(0, Math.sin(beat));
    this.position.y = lift * (0.05 + 0.86 * jump);
    this.legs.visible = lift > 0;
    this.legs.scale.y = 0.3 + 0.7 * jump;
    this.rotation.z = lift * 0.08 * Math.sin(beat * 0.5);
    this.arms.forEach((arm, i) => {
      const side = i === 0 ? -1 : 1;
      const pump = 0.5 + 0.5 * Math.sin(beat + side * 0.65);
      arm.rotation.set(0, side * lift * 1.48, side * lift * (0.36 + 0.68 * pump), "ZYX");
      arm.scale.z = 1 + 0.52 * lift;
    });
  }
}

export function makeDriver(outfit: Outfit) {
  const driver = new Driver();
  driver.name = `Samit · ${outfit.name}`;
  driver.legs.position.y = 1.38;
  driver.legs.visible = false;
  driver.add(driver.legs);
  const skin = new THREE.MeshStandardMaterial({
    color: 0xa96740,
    roughness: 0.9,
  });
  const hair = new THREE.MeshStandardMaterial({
    color: 0x15191c,
    roughness: 0.95,
  });
  const metal = new THREE.MeshStandardMaterial({
    color: 0x8aabb0,
    metalness: 0.5,
    roughness: 0.4,
  });
  const shirt =
    outfit.costume === "plaid"
      ? plaidMaterial()
      : outfit.costume === "tiger"
        ? tigerMaterial()
        : metal;
  const white = new THREE.MeshStandardMaterial({ color: 0xfff2d8 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x30211f });
  function sphere(
    x: number,
    y: number,
    z: number,
    sx: number,
    sy: number,
    sz: number,
    material: THREE.Material,
  ) {
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), material);
    mesh.position.set(x, y, z);
    mesh.scale.set(sx, sy, sz);
    mesh.castShadow = true;
    driver.add(mesh);
    return mesh;
  }
  function block(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    material: THREE.Material,
  ) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    driver.add(mesh);
    return mesh;
  }
  function addPart(
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    y: number,
  ) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.y = y;
    mesh.castShadow = true;
    driver.add(mesh);
    return mesh;
  }
  // A onesie hood with its own, much more alarmed, tiger face on top.
  function addTigerCostume() {
    const pink = new THREE.MeshStandardMaterial({ color: 0xff8fa3 });
    addPart(
      new THREE.SphereGeometry(0.76, 24, 12, 0, Math.PI * 2, 0, 1.15),
      shirt,
      2.88,
    );
    addPart(
      new THREE.SphereGeometry(
        0.76,
        24,
        10,
        Math.PI * 0.88,
        Math.PI * 1.24,
        1.15,
        1.05,
      ),
      shirt,
      2.88,
    );
    for (const side of [-1, 1]) {
      sphere(side * 0.56, 3.5, -0.05, 0.25, 0.25, 0.11, shirt);
      sphere(side * 0.56, 3.5, 0.05, 0.15, 0.15, 0.05, pink);
      // Googly eyes that look in different directions.
      sphere(side * 0.23, 3.47, 0.47, 0.18, 0.2, 0.12, white);
      sphere(
        side * 0.23 + 0.05,
        3.44 + side * 0.05,
        0.58,
        0.07,
        0.08,
        0.04,
        dark,
      );
      const fang = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.2, 8), white);
      fang.position.set(side * 0.24, 3.07, 0.72);
      fang.rotation.x = Math.PI;
      driver.add(fang);
      for (const row of [-1, 0, 1]) {
        const whisker = block(
          side * 0.44,
          2.58 + row * 0.07,
          0.5,
          0.34,
          0.02,
          0.02,
          dark,
        );
        whisker.rotation.z = side * row * 0.2;
        whisker.rotation.y = side * 0.45;
      }
    }
    sphere(0, 3.27, 0.69, 0.13, 0.09, 0.08, pink);
    sphere(0, 1.78, 0.34, 0.34, 0.42, 0.18, white);
    // The tail rises behind the seat, where the chase camera can see it.
    const tail = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.45, 1.2, -1),
      new THREE.Vector3(0.95, 1.7, -1.15),
      new THREE.Vector3(1.0, 2.35, -1.1),
      new THREE.Vector3(1.3, 2.8, -1),
      new THREE.Vector3(1.05, 3.15, -0.95),
    ]);
    const orange = new THREE.MeshStandardMaterial({ color: 0xf58a1f });
    for (let i = 0; i <= 18; i++) {
      const p = tail.getPoint(i / 18);
      const size = i === 18 ? 0.19 : 0.13;
      sphere(p.x, p.y, p.z, size, size, size, i % 4 > 1 ? dark : orange);
    }
  }
  // Matches the Samit Punch Club cans on the track. If you can't dodge them...
  function addTrashCanCostume() {
    const green = new THREE.MeshStandardMaterial({
      color: 0x327968,
      roughness: 0.8,
    });
    const banana = new THREE.MeshStandardMaterial({ color: 0xffd43b });
    addPart(new THREE.CylinderGeometry(0.76, 0.64, 1.05, 18), metal, 1.62);
    addPart(
      new THREE.TorusGeometry(0.76, 0.05, 6, 24),
      green,
      2.14,
    ).rotation.x = Math.PI / 2;
    for (let i = 0; i < 12; i++) {
      const angle = (i / 12) * Math.PI * 2;
      const rib = block(
        Math.sin(angle) * 0.72,
        1.62,
        Math.cos(angle) * 0.72,
        0.06,
        0.9,
        0.06,
        green,
      );
      rib.rotation.y = angle;
    }
    // The lid is a hat, worn at an angle, with somebody's lunch still on it.
    const lid = new THREE.Group();
    lid.position.set(0, 3.33, 0);
    lid.rotation.z = -0.16;
    const rim = new THREE.Mesh(
      new THREE.CylinderGeometry(0.86, 0.9, 0.14, 24),
      green,
    );
    const crown = new THREE.Mesh(
      new THREE.CylinderGeometry(0.5, 0.8, 0.16, 24),
      green,
    );
    crown.position.y = 0.14;
    const handle = new THREE.Mesh(
      new THREE.TorusGeometry(0.17, 0.045, 6, 12, Math.PI),
      dark,
    );
    handle.position.y = 0.2;
    lid.add(rim, crown, handle);
    for (let i = 0; i < 4; i++) {
      const peel = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), banana);
      const angle = (i / 4) * Math.PI * 2 + 0.5;
      peel.scale.set(0.07, 0.035, 0.23);
      peel.position.set(
        0.5 + Math.sin(angle) * 0.17,
        0.24,
        Math.cos(angle) * 0.17,
      );
      peel.rotation.set(0.35, angle, 0, "YXZ");
      lid.add(peel);
    }
    const stem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.04, 0.07, 0.2, 8),
      banana,
    );
    stem.position.set(0.5, 0.35, 0);
    lid.add(stem);
    lid.traverse((part) => (part.castShadow = true));
    driver.add(lid);
  }
  const torso = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.48, 0.48, 4, 12),
    shirt,
  );
  torso.position.set(0, 1.7, 0);
  torso.castShadow = true;
  driver.add(torso);
  sphere(0, 2.23, 0.04, 0.22, 0.22, 0.22, skin);
  sphere(0, 2.75, 0.02, 0.59, 0.66, 0.53, skin);
  sphere(-0.59, 2.73, 0.03, 0.12, 0.19, 0.12, skin);
  sphere(0.59, 2.73, 0.03, 0.12, 0.19, 0.12, skin);
  // A short-sided haircut with a swept-up quiff, rather than a helmet.
  const cap = new THREE.Mesh(
    new THREE.SphereGeometry(0.605, 16, 12, 0, Math.PI * 2, 0, 1.34),
    hair,
  );
  cap.position.set(0, 2.86, 0.015);
  cap.scale.set(1, 1, 0.93);
  driver.add(cap);
  sphere(-0.51, 2.99, -0.05, 0.11, 0.27, 0.4, hair);
  sphere(0.51, 2.99, -0.05, 0.11, 0.27, 0.4, hair);
  if (outfit.costume === "plaid") {
    const quiff = sphere(-0.12, 3.37, 0.16, 0.43, 0.22, 0.33, hair);
    quiff.rotation.z = -0.24;
    sphere(0.27, 3.32, 0.09, 0.26, 0.18, 0.3, hair);
  } else if (outfit.costume === "tiger") addTigerCostume();
  else addTrashCanCostume();
  for (const side of [-1, 1]) {
    sphere(side * 0.23, 2.81, 0.505, 0.145, 0.085, 0.048, white);
    sphere(side * 0.22, 2.81, 0.55, 0.062, 0.065, 0.025, dark);
    sphere(side * 0.207, 2.83, 0.57, 0.018, 0.02, 0.008, white);
    const brow = block(side * 0.23, 2.96, 0.52, 0.29, 0.055, 0.055, hair);
    brow.rotation.z = side * 0.08;
    if (outfit.costume === "plaid") {
      const collar = block(side * 0.19, 2.14, 0.29, 0.24, 0.26, 0.16, shirt);
      collar.rotation.z = side * -0.4;
    }
    const pants = outfit.costume === "tiger" ? shirt : hair;
    const leg = block(side * 0.23, 1.1, 0.04, 0.31, 0.62, 0.36, pants);
    const shoe = block(side * 0.23, 0.78, 0.15, 0.38, 0.22, 0.52, dark);
    driver.legs.attach(leg);
    driver.legs.attach(shoe);
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.49, 1.63, 0);
    driver.add(shoulder);
    driver.arms.push(shoulder);
    const arm = block(side * 0.49, 1.63, 0.38, 0.3, 0.36, 0.82, shirt);
    arm.rotation.y = side * 0.28;
    shoulder.attach(arm);
    shoulder.attach(sphere(side * 0.4, 1.55, 0.81, 0.18, 0.17, 0.2, skin));
    if (outfit.costume === "tiger") {
      shoulder.attach(sphere(side * 0.42, 1.58, 0.86, 0.29, 0.25, 0.27, shirt));
    }
  }
  sphere(0, 2.64, 0.57, 0.115, 0.17, 0.13, skin);
  sphere(0, 2.42, 0.493, 0.25, 0.115, 0.065, dark);
  // Broad smile, with a warm lower lip and one clean row of teeth.
  sphere(0, 2.445, 0.55, 0.207, 0.048, 0.022, white);
  sphere(0, 2.34, 0.47, 0.2, 0.035, 0.03, skin);
  if (outfit.costume === "plaid") {
    for (const y of [1.37, 1.59, 1.82, 2.02])
      sphere(0, y, 0.47, 0.025, 0.025, 0.013, dark);
    const pocket = block(0.27, 1.85, 0.43, 0.25, 0.25, 0.04, shirt);
    pocket.rotation.z = -0.03;
  }
  // Black watch band, matching the reference outfit.
  driver.arms[0].attach(block(-0.43, 1.57, 0.66, 0.34, 0.1, 0.17, dark));
  return driver;
}
export function disposeDriver(driver: THREE.Object3D) {
  driver.traverse((object) => {
    if (object instanceof THREE.Mesh) {
      object.geometry.dispose();
      const materials = Array.isArray(object.material)
        ? object.material
        : [object.material];
      for (const material of materials) {
        if ("map" in material)
          (material as THREE.MeshStandardMaterial).map?.dispose();
        material.dispose();
      }
    }
  });
}
// Renders every outfit with one short-lived WebGL context.
export function driverPortraits(outfits: readonly Outfit[]) {
  const renderer = new THREE.WebGLRenderer({
    alpha: true,
    antialias: true,
    preserveDrawingBuffer: true,
  });
  renderer.setSize(192, 192);
  renderer.setPixelRatio(1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8b6558, 2.8));
  const light = new THREE.DirectionalLight(0xffebcf, 2.4);
  light.position.set(-2, 5, 4);
  scene.add(light);
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 20);
  camera.position.set(0.55, 2.95, 4.3);
  camera.lookAt(0, 2.55, 0);
  const portraits = new Map<Outfit["id"], string>();
  for (const outfit of outfits) {
    const driver = makeDriver(outfit);
    scene.add(driver);
    renderer.render(scene, camera);
    portraits.set(outfit.id, renderer.domElement.toDataURL("image/png"));
    scene.remove(driver);
    disposeDriver(driver);
  }
  renderer.dispose();
  renderer.forceContextLoss();
  return portraits;
}
