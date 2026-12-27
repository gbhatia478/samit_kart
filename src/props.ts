import * as THREE from "three";

const mat = (
  color: number,
  extras: THREE.MeshStandardMaterialParameters = {},
) => new THREE.MeshStandardMaterial({ color, roughness: 0.8, ...extras });
const paper = mat(0xb98a55, { roughness: 1 }),
  crease = mat(0x94693b, { roughness: 1 }),
  shirt = mat(0x17191f),
  trousers = mat(0x2d3442),
  skin = mat(0xd9a07a),
  black = mat(0x0b0c0f, { roughness: 0.3 }),
  glass = mat(0xd8f3ff, { transparent: true, opacity: 0.75, roughness: 0.15 }),
  labelBlue = mat(0x2f7fd6),
  bread = mat(0xe0a75e),
  crust = mat(0xa86a2f),
  lettuce = mat(0x6fc143),
  ham = mat(0xf28b9b),
  cheese = mat(0xffc93c);

type Position = [number, number, number];
function add(
  parent: THREE.Object3D,
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  [x, y, z]: Position,
) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  parent.add(mesh);
  return mesh;
}
const cylinder = (top: number, bottom: number, height: number, sides = 10) =>
  new THREE.CylinderGeometry(top, bottom, height, sides);

/** Suspiciously bottle-shaped. The drink stays hidden until it is hit. */
export function makeBrownBag() {
  const bag = new THREE.Group();
  add(bag, cylinder(0.56, 0.5, 1.15, 7), paper, [0, 0.6, 0]);
  add(bag, cylinder(0.24, 0.56, 0.42, 7), paper, [0, 1.38, 0]);
  add(bag, cylinder(0.27, 0.22, 0.5, 7), crease, [0, 1.82, 0]);
  add(bag, cylinder(0.38, 0.25, 0.16, 7), paper, [0, 2.12, 0]).rotation.z =
    0.12;
  for (const [x, y, tilt] of [
    [-0.2, 0.75, 0.25],
    [0.22, 0.55, -0.3],
  ])
    add(bag, new THREE.BoxGeometry(0.05, 0.7, 0.05), crease, [
      x,
      y,
      -0.47,
    ]).rotation.z = tilt;
  return bag;
}

/** A generic bottle: origin at the lip, pointing up, so it can be tipped. */
export function makeIceBottle(label: THREE.Texture) {
  const bottle = new THREE.Group();
  add(bottle, cylinder(0.09, 0.09, 0.4), glass, [0, 0.2, 0]);
  add(bottle, cylinder(0.24, 0.09, 0.22), glass, [0, 0.5, 0]);
  add(bottle, cylinder(0.24, 0.24, 0.75), glass, [0, 0.97, 0]);
  add(bottle, cylinder(0.25, 0.25, 0.06), labelBlue, [0, 1.36, 0]);
  add(
    bottle,
    new THREE.CylinderGeometry(0.255, 0.255, 0.5, 16, 1, true),
    new THREE.MeshBasicMaterial({ map: label }),
    [0, 0.97, 0],
  ).castShadow = false;
  return bottle;
}

export type Bouncer = {
  group: THREE.Group;
  arms: THREE.Group[];
  legs: THREE.Group[];
};
export function makeBouncer(badge: THREE.Texture): Bouncer {
  const group = new THREE.Group();
  const legs = [-1, 1].map((side) => {
    const leg = new THREE.Group();
    leg.position.set(side * 0.36, 1.05, 0);
    add(leg, cylinder(0.32, 0.25, 1), trousers, [0, -0.5, 0]);
    add(leg, new THREE.BoxGeometry(0.42, 0.2, 0.7), black, [0, -0.97, 0.12]);
    group.add(leg);
    return leg;
  });
  // Mostly shoulders.
  const chest = add(group, cylinder(1.02, 0.6, 1.25, 14), shirt, [0, 1.65, 0]);
  chest.scale.z = 0.62;
  add(group, new THREE.SphereGeometry(0.42, 12, 8), shirt, [0, 2.28, 0]);
  add(group, new THREE.SphereGeometry(0.4, 16, 12), skin, [0, 2.68, 0.02]);
  add(group, new THREE.BoxGeometry(0.62, 0.15, 0.12), black, [0, 2.74, 0.37]);
  add(group, new THREE.BoxGeometry(0.3, 0.05, 0.08), crust, [0, 2.5, 0.38]);
  for (const side of [-1, 1]) {
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(1.15, 0.36),
      new THREE.MeshBasicMaterial({ map: badge }),
    );
    sign.position.set(0, 1.9, side * 0.6);
    sign.rotation.y = side < 0 ? Math.PI : 0;
    group.add(sign);
  }
  const arms = [-1, 1].map((side) => {
    const arm = new THREE.Group();
    arm.position.set(side * 1, 2.1, 0);
    add(arm, new THREE.SphereGeometry(0.38, 12, 8), shirt, [0, 0, 0]);
    add(arm, cylinder(0.32, 0.28, 0.6), skin, [0, -0.4, 0]);
    add(arm, cylinder(0.27, 0.2, 0.55), skin, [0, -0.88, 0]);
    add(arm, new THREE.SphereGeometry(0.24, 10, 8), skin, [0, -1.2, 0]);
    group.add(arm);
    return arm;
  });
  return { group, arms, legs };
}
export function poseBouncer(
  { arms, legs }: Bouncer,
  carrying: boolean,
  walking: boolean,
  time: number,
) {
  arms.forEach((arm, i) => {
    const side = i ? 1 : -1;
    // Overhead to carry a kart; otherwise folded, unimpressed.
    arm.rotation.set(
      carrying ? Math.PI : -1.15,
      0,
      carrying ? 0 : side * -0.75,
    );
  });
  legs.forEach((leg, i) => {
    leg.rotation.x = walking ? Math.sin(time * 9 + i * Math.PI) * 0.55 : 0;
  });
}

const square = (size: number, height: number) =>
  new THREE.BoxGeometry(size, height, size);
const layers: [THREE.BufferGeometry, THREE.Material, number][] = [
  [square(1, 0.18), bread, -0.27],
  [square(1.14, 0.07), lettuce, -0.13],
  [square(1.02, 0.09), ham, -0.05],
  [square(1.08, 0.06), cheese, 0.03],
  [square(1, 0.18), bread, 0.16],
  [square(0.9, 0.04), crust, 0.27],
];
export function makeSandwich() {
  const sandwich = new THREE.Group();
  for (const [geometry, material, y] of layers)
    add(sandwich, geometry, material, [0, y, 0]);
  return sandwich;
}
const crumb = square(0.3, 0.12);
export function makeCrumb(index: number) {
  return new THREE.Mesh(crumb, [bread, lettuce, ham, cheese, crust][index % 5]);
}
