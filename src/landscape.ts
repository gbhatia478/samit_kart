import * as THREE from "three";
import { pointAt, nearestTrack } from "./track";
import { softTexture } from "./tireEffects";

type Random = () => number;

function seeded(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

// Paint a whole conifer once. Crossing two cutouts gives it volume from
// every corner of the circuit without modelling thousands of individual needles.
function pineTexture(random: Random, slender: boolean) {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext("2d")!;
  const trunk = ctx.createLinearGradient(117, 0, 139, 0);
  trunk.addColorStop(0, "#40312b");
  trunk.addColorStop(0.48, "#795039");
  trunk.addColorStop(1, "#ac7952");
  ctx.fillStyle = trunk;
  ctx.beginPath();
  ctx.moveTo(116, 512);
  ctx.lineTo(126, 9);
  ctx.lineTo(130, 9);
  ctx.lineTo(140, 512);
  ctx.fill();

  const tiers = slender ? 32 : 23;
  for (let i = tiers; i >= 0; i--) {
    const t = i / tiers;
    const width = (10 + 106 * t ** 0.76) * (0.79 + random() * 0.21);
    const y = 6 + t * (slender ? 405 : 374);
    for (const side of [-1, 1]) {
      const length = width * (0.68 + random() * 0.32);
      const droop = length * (0.2 + 0.3 * random());
      const branches = Math.ceil(length / 3);
      for (let j = 0; j < branches; j++) {
        const u = j / branches;
        const x = 128 + side * u * length;
        const base = y + droop * u ** 1.5;
        const spread = 8 + (1 - u) * 24;
        const tip = base + spread * (0.65 + random() * 0.95);
        const green = 65 + (1 - t) * 42 + random() * 24 + side * 7;
        ctx.fillStyle = `rgb(${green * 0.32}, ${green}, ${green * 0.68})`;
        ctx.beginPath();
        ctx.moveTo(x - 6, base - spread * 0.55);
        ctx.lineTo(x + 6, base - spread * 0.5);
        ctx.lineTo(x + side * (3 + random() * 11), tip);
        ctx.fill();
        ctx.strokeStyle = random() < 0.45 ? "#95b766" : "#194a3d";
        ctx.globalAlpha = 0.54;
        ctx.beginPath();
        ctx.moveTo(x, base - spread * 0.5);
        ctx.lineTo(x + side * (5 + random() * 12), tip - random() * 8);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
    }
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

function forest(scene: THREE.Scene) {
  const random = seeded(111);
  const groups = 76;
  const trees = groups * 5;
  const branches = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
  const pines = [false, true].map(slender => new THREE.InstancedMesh(
    branches,
    new THREE.MeshBasicMaterial({
      map: pineTexture(random, slender), alphaTest: 0.38, side: THREE.DoubleSide,
      toneMapped: false,
    }),
    trees * 2,
  ));
  for (const pine of pines) pine.count = 0;
  const shade = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({
      map: softTexture(), color: 0x193d39, transparent: true, opacity: 0.48, depthWrite: false,
    }),
    trees,
  );
  const matrix = new THREE.Matrix4();
  const tint = new THREE.Color();
  let planted = 0;
  // Clusters leave breaks in the tree line where the mountains are visible.
  for (let group = 0; group < groups; group++) {
    const center = (group + random()) / groups;
    const side = group % 2 === 0 ? -1 : 1;
    const distance = 26 + random() * 46;
    for (let j = 0; j < 5; j++) {
      const v = pointAt(center + (random() - 0.5) * 0.036, side * (distance + random() * 18 - 9));
      if (nearestTrack(v.x, v.z).distance < 21) continue;
      const type = random() < 0.5 ? 0 : 1;
      const pine = pines[type];
      const height = 6 + random() * 16;
      const width = height * (type ? 0.39 : 0.56) * (0.85 + random() * 0.3);
      const angle = random() * Math.PI;
      tint.setHSL(0.26 + random() * 0.12, 0.27, 0.61 + random() * 0.25);
      for (const rotation of [angle, angle + Math.PI / 2]) {
        matrix.makeRotationY(rotation).scale(new THREE.Vector3(width, height, 1));
        matrix.setPosition(v.x, -0.08, v.z);
        const index = pine.count++;
        pine.setMatrixAt(index, matrix);
        pine.setColorAt(index, tint);
      }
      matrix.makeScale(width * 1.35, 1, width * 1.45);
      matrix.setPosition(v.x + height * 0.13, -0.05, v.z + height * 0.16);
      shade.setMatrixAt(planted++, matrix);
    }
  }
  shade.count = planted;
  scene.add(...pines, shade);
}

// Repeating noise keeps the ridgeline continuous around the entire track.
function noise(random: Random, period: number) {
  const values = Array.from({ length: period }, () => random() * 2 - 1);
  return (u: number) => {
    const x = u * period;
    const i = Math.floor(x);
    const t = x - i;
    return THREE.MathUtils.lerp(values[i % period], values[(i + 1) % period], t);
  };
}

function ridge(scene: THREE.Scene, foothills: boolean, lightweight: boolean) {
  const random = seeded(foothills ? 654 : 497);
  const broad = noise(random, 9);
  const peaks = noise(random, 24);
  const spurs = noise(random, 64);
  const crags = noise(random, 145);
  const columns = lightweight ? 360 : 680;
  const rows = foothills ? 8 : 29;
  const positions: number[] = [];
  const treetops: number[] = [];
  const treeColors: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const stone = new THREE.Color(0x53677f);
  const snow = new THREE.Color(0xf6faff);
  const forest = new THREE.Color(0x24563e);
  const mist = new THREE.Color(0xb3d3e4);
  for (let i = 0; i < columns; i++) {
    const u = i / columns;
    const a = u * Math.PI * 2;
    const height = foothills
      ? 24 + 10 * broad(u) + 6 * peaks(u) + 4 * spurs(u)
      : 113 + 38 * broad(u) + 30 * peaks(u) + 15 * spurs(u) + 7 * crags(u);
    const distance = foothills ? 313 + 12 * broad(u) : 455 + 32 * peaks(u);
    for (let j = 0; j <= rows; j++) {
      const slope = j / rows;
      const detail = spurs(u + slope * 0.018) + crags(u + slope * 0.009);
      const rock = foothills ? 0 : 5 * crags(u + slope * 0.032) + random() * 3;
      const radius = distance - (foothills ? 47 : 118) * slope + rock;
      const ledge = foothills ? 0 : Math.abs(spurs(u + slope * 0.013)) * 9;
      const y = height * (1 - slope) + detail * (foothills ? 1 : 6) * (1 - slope) + rock * 0.6 + ledge * (1 - slope) - 5;
      positions.push(Math.cos(a) * radius, y, Math.sin(a) * radius);
      const color = foothills ? forest.clone() : stone.clone();
      const variation = random() * 0.18 + 0.86;
      color.multiplyScalar(variation);
      if (!foothills) {
        const snowline = 77 + 12 * peaks(u) + 10 * detail + 8 * random();
        color.lerp(snow, THREE.MathUtils.smoothstep(y - snowline, -2, 3));
      }
      color.lerp(mist, foothills ? 0.15 : 0.14);
      // Haze collects in the valleys while exposed rock stays crisp.
      color.lerp(mist, foothills ? 0.1 * slope : 0.32 * slope);
      colors.push(color.r, color.g, color.b);
      if (foothills && j < rows - 1) {
        // Small silhouettes fill in the distant forest at a fraction of the
        // cost of placing full trees across the entire mountain range.
        const x = Math.cos(a) * radius;
        const z = Math.sin(a) * radius;
        const width = 1.4 + random() * 1.5;
        const height = 3 + random() * 5;
        color.multiplyScalar(0.55 + random() * 0.44);
        for (const tier of [0, 1]) {
          const spread = width * (1 - tier * 0.35);
          const base = y - 1 + tier * height * 0.43;
          const top = y + height * (0.64 + tier * 0.36);
          treetops.push(
            x - Math.sin(a) * spread, base, z + Math.cos(a) * spread,
            x + Math.sin(a) * spread, base, z - Math.cos(a) * spread,
            x, top, z,
          );
          for (let k = 0; k < 3; k++) treeColors.push(color.r, color.g, color.b);
        }
      }
      if (j < rows) {
        const first = i * (rows + 1) + j;
        const next = ((i + 1) % columns) * (rows + 1) + j;
        indices.push(first, first + 1, next, next, first + 1, next + 1);
      }
    }
  }
  const material = new THREE.MeshBasicMaterial({
    vertexColors: true, side: THREE.DoubleSide, toneMapped: false, fog: false,
  });
  if (foothills) {
    const distantTrees = new THREE.BufferGeometry();
    distantTrees.setAttribute("position", new THREE.Float32BufferAttribute(treetops, 3));
    distantTrees.setAttribute("color", new THREE.Float32BufferAttribute(treeColors, 3));
    scene.add(new THREE.Mesh(distantTrees, material));
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const normals = geometry.attributes.normal;
  const light = new THREE.Vector3(-0.6, 0.75, -0.5).normalize();
  const normal = new THREE.Vector3();
  const shade = geometry.attributes.color;
  for (let i = 0; i < shade.count; i++) {
    normal.fromBufferAttribute(normals, i);
    const brightness = foothills
      ? 0.7 + 0.45 * Math.max(0, normal.dot(light))
      : 0.48 + 0.74 * Math.max(0, normal.dot(light));
    shade.setXYZ(i, shade.getX(i) * brightness, shade.getY(i) * brightness, shade.getZ(i) * brightness);
  }
  scene.add(new THREE.Mesh(geometry, material));
}

function sky(scene: THREE.Scene) {
  const canvas = document.createElement("canvas");
  canvas.width = 2048;
  canvas.height = 512;
  const ctx = canvas.getContext("2d")!;
  const gradient = ctx.createLinearGradient(0, 0, 0, 512);
  gradient.addColorStop(0, "#327ac5");
  gradient.addColorStop(0.5, "#71beef");
  gradient.addColorStop(0.94, "#d2ebf5");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 2048, 512);
  const random = seeded(37);
  for (let i = 0; i < 17; i++) {
    const x = random() * canvas.width;
    const y = 165 + random() * 154;
    for (let j = 0; j < 23; j++) {
      const cx = (x + random() * 118) % canvas.width;
      const cy = y + random() * 12;
      const r = 7 + random() * 18;
      const cloud = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
      cloud.addColorStop(0, "#ffffffbc");
      cloud.addColorStop(0.48, "#ffffff6e");
      cloud.addColorStop(1, "#ffffff00");
      ctx.fillStyle = cloud;
      ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
    }
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const dome = new THREE.Mesh(
    new THREE.CylinderGeometry(660, 660, 590, 80, 1, true),
    new THREE.MeshBasicMaterial({ map, side: THREE.BackSide, fog: false, toneMapped: false }),
  );
  dome.position.y = 280;
  scene.add(dome);
}

export function makeLandscape(scene: THREE.Scene, lightweight: boolean) {
  forest(scene);
  ridge(scene, true, lightweight);
  ridge(scene, false, lightweight);
  sky(scene);
}
