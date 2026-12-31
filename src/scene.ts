import * as THREE from "three";
import { disposeDriver, makeDriver } from "./driver";
import type { Outfit } from "./outfits";
import { track, pointAt, start, curve } from "./track";
import { TUNING as C } from "./config";
import {
  BOUNCERS,
  ICE_BAGS,
  OBSTACLES,
  TRASH_CANS,
  type ObstacleField,
} from "./obstacles";
import {
  makeBouncer,
  makeBrownBag,
  makeCrumb,
  makeIceBottle,
  makeSandwich,
  poseBouncer,
  type Bouncer,
} from "./props";
import type { Sandwich } from "./sandwiches";
import { softTexture, TireEffects, TIRE_DIAMETER } from "./tireEffects";
import type { KartPhysics } from "./physics";
const mat = (
  color: number,
  extras: THREE.MeshStandardMaterialParameters = {},
) => new THREE.MeshStandardMaterial({ color, roughness: 0.8, ...extras });
const orange = mat(0xff8b3e, { roughness: 0.34, metalness: 0.12 }),
  dark = mat(0x243448),
  cream = mat(0xffe7bc),
  rubber = mat(0x202b38, { roughness: 0.96 }),
  silver = mat(0xbac8c6, { roughness: 0.38, metalness: 0.48 }),
  teal = mat(0x398d93);
// A seamless low-frequency pattern breaks up the grass beyond the fine grain.
function surfaceTexture(grass = false) {
  const pixels = new Uint8Array(128 * 128 * 4);
  for (let i = 0; i < pixels.length; i += 4) {
    const x = ((i / 4) % 128) * Math.PI / 64;
    const y = Math.floor(i / 512) * Math.PI / 64;
    const value = grass
      ? 194 + 32 * Math.random() + 9 * Math.sin(2 * x + Math.cos(y)) + 8 * Math.cos(3 * y - x)
      : 204 + 51 * Math.random();
    pixels[i] = pixels[i + 1] = pixels[i + 2] = value;
    pixels[i + 3] = 255;
  }
  const map = new THREE.DataTexture(pixels, 128, 128);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.generateMipmaps = true;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return map;
}

function box(w: number, h: number, d: number, material: THREE.Material) {
  return new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
}
function textTexture(
  lines: string[],
  background: string,
  color: string,
  width = 1024,
  height = 256,
) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, width, height);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = color;
  lines.forEach((line, i) => {
    ctx.font = `900 ${lines.length === 1 ? height * 0.48 : height * 0.28}px Arial`;
    ctx.fillText(
      line,
      width / 2,
      (height * (i + 0.5)) / lines.length,
      width * 0.92,
    );
  });
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
export class World {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(62, 1, 0.1, 950);
  kart = new THREE.Group();
  body = new THREE.Group();
  frontWheels: THREE.Group[] = [];
  wheelMeshes: THREE.Mesh[] = [];
  cameraPosition = new THREE.Vector3();
  cameraTarget = new THREE.Vector3();
  sun: THREE.DirectionalLight;
  /** One group per obstacle, indexed by obstacle id. */
  obstacleGroups: THREE.Group[] = [];
  private bouncers = new Map<number, Bouncer>();
  private bottle = makeIceBottle(
    textTexture(["ICE", "ICE"], "#f4fbff", "#1f5fae", 512, 256),
  );
  private readonly tireEffects: TireEffects;
  private kartShadow?: THREE.Mesh;
  private sandwiches = new Map<number, THREE.Group>();
  private crumbs: {
    mesh: THREE.Mesh;
    velocity: THREE.Vector3;
    life: number;
  }[] = [];
  private time = 0;
  private driver?: THREE.Group;
  constructor(host: HTMLElement, outfit: Outfit) {
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: "high-performance",
    });
    const gl = this.renderer.getContext(),
      debug = gl.getExtension("WEBGL_debug_renderer_info");
    const software = debug
      ? /swiftshader|llvmpipe|software/i.test(
          String(gl.getParameter(debug.UNMASKED_RENDERER_WEBGL)),
        )
      : false;
    const touchDevice =
      matchMedia("(pointer: coarse)").matches || navigator.maxTouchPoints > 0;
    this.renderer.setPixelRatio(
      Math.min(devicePixelRatio, software ? 0.7 : touchDevice ? 1.25 : 1.5),
    );
    this.renderer.setClearColor(0x9dd8f3);
    // The kart's contact shadow keeps depth cues without a costly shadow map on phones.
    this.renderer.shadowMap.enabled = !software && !touchDevice;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.3;
    host.appendChild(this.renderer.domElement);
    this.scene.background = new THREE.Color(0x9dd8f3);
    this.scene.fog = new THREE.Fog(0xaddde9, 65, 570);
    this.scene.add(new THREE.HemisphereLight(0xebfaff, 0x83945a, 2.5));
    this.sun = new THREE.DirectionalLight(0xfff0d1, 3);
    this.sun.position.set(-80, 160, -90);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.camera.left = -180;
    this.sun.shadow.camera.right = 180;
    this.sun.shadow.camera.top = 180;
    this.sun.shadow.camera.bottom = -180;
    this.sun.shadow.camera.far = 450;
    this.sun.shadow.normalBias = 0.04;
    this.scene.add(this.sun);
    const grass = surfaceTexture(true);
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(2000, 2000),
      mat(0x72af60, { map: grass }),
    );
    const uv = ground.geometry.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 100, uv.getY(i) * 100);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.08;
    ground.receiveShadow = true;
    this.scene.add(ground);
    this.tireEffects = new TireEffects(this.scene, software || touchDevice);
    this.makeTrack(grass);
    this.makeScenery();
    this.makeKart(outfit);
    this.makeObstacles();
    this.scene.add(this.kart);
    const p = new THREE.Vector3(start.x, 0, start.z),
      f = new THREE.Vector3(Math.sin(start.yaw), 0, Math.cos(start.yaw));
    this.cameraPosition.copy(p).addScaledVector(f, -9);
    this.cameraPosition.y = 5;
    this.cameraTarget.copy(p).addScaledVector(f, 10);
    this.cameraTarget.y = 1.2;
    new ResizeObserver(() => {
      const w = host.clientWidth,
        h = host.clientHeight;
      this.renderer.setSize(w, h, false);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
    }).observe(host);
  }
  makeTrack(verge: THREE.Texture) {
    const asphalt = surfaceTexture();
    const strip = (inner: number, outer: number, color: number, y: number, map?: THREE.Texture) => {
      const uv: number[] = [];
      const colors: number[] = [];
      const offsets = map === asphalt ? [inner, inner + 1.5, outer - 1.5, outer] : [inner, outer];
      const stride = offsets.length;
      const vertices: number[] = [],
        indices: number[] = [];
      for (let i = 0; i < track.length; i++) {
        const p = track[i],
          v = curve.getTangent(i / (track.length - 1));
        for (const offset of offsets) {
          const shade = offset === inner || offset === outer ? 0.76 : 1;
          if (map === asphalt) colors.push(shade, shade, shade);
          vertices.push(p.x + v.z * offset, y, p.z - v.x * offset);
          uv.push(offset / 6, p.distance / 6);
        }
        if (i < track.length - 1) {
          for (let j = 0; j < stride - 1; j++) {
            const a = i * stride + j, b = a + stride;
            indices.push(a, b, a + 1, a + 1, b, b + 1);
          }
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute(
        "position",
        new THREE.Float32BufferAttribute(vertices, 3),
      );
      geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
      if (colors.length) geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
      geo.setIndex(indices);
      geo.computeVertexNormals();
      const mesh = new THREE.Mesh(geo, mat(color, { side: THREE.DoubleSide, map, vertexColors: colors.length > 0 }));
      mesh.receiveShadow = true;
      this.scene.add(mesh);
    };
    strip(-12.4, 12.4, 0xf7e9c4, 0.012);
    strip(-11, 11, 0x607286, 0.025, asphalt);
    strip(-16, -12.4, 0x94bd63, 0.005, verge);
    strip(12.4, 16, 0x94bd63, 0.005, verge);
    const n = 400,
      matrix = new THREE.Matrix4(),
      pos = new THREE.Vector3(),
      quat = new THREE.Quaternion(),
      scale = new THREE.Vector3(1, 1, 1);
    const red = mat(0xee7960),
      white = mat(0xfff1d0);
    const curbs = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1.4, 0.1, 1),
      red,
      n,
    );
    let index = 0;
    for (let i = 0; i < n; i += 2)
      for (const side of [-1, 1]) {
        const a = pointAt(i / n, side * 11.7),
          b = pointAt((i + 1) / n, side * 11.7);
        pos.set((a.x + b.x) / 2, 0.045, (a.z + b.z) / 2);
        quat.setFromAxisAngle(
          new THREE.Vector3(0, 1, 0),
          Math.atan2(b.x - a.x, b.z - a.z),
        );
        scale.set(1, 1, Math.hypot(b.x - a.x, b.z - a.z) * 1.01);
        matrix.compose(pos, quat, scale);
        curbs.setMatrixAt(index++, matrix);
      }
    this.scene.add(curbs);
    const rails = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.55, 0.8, 1),
      mat(0xddd9bc),
      n * 2,
    );
    index = 0;
    for (let i = 0; i < n; i++)
      for (const side of [-1, 1]) {
        const a = pointAt(i / n, side * C.barrierHalfWidth),
          b = pointAt((i + 1) / n, side * C.barrierHalfWidth);
        pos.set((a.x + b.x) / 2, 0.4, (a.z + b.z) / 2);
        quat.setFromAxisAngle(
          new THREE.Vector3(0, 1, 0),
          Math.atan2(b.x - a.x, b.z - a.z),
        );
        scale.set(1, 1, Math.hypot(b.x - a.x, b.z - a.z) * 1.04);
        matrix.compose(pos, quat, scale);
        rails.setMatrixAt(index++, matrix);
        if (i % 8 === 0) {
          const post = box(0.7, 1.3, 0.7, teal);
          post.position.set(a.x, 0.65, a.z);
          this.scene.add(post);
        }
      }
    this.scene.add(rails);
    for (let i = 0; i < 60; i++) {
      const p = pointAt(i / 60);
      const dash = box(0.22, 0.025, 2.5, white);
      dash.position.set(p.x, 0.055, p.z);
      dash.rotation.y = p.yaw;
      this.scene.add(dash);
    }
    const gate = new THREE.Group();
    gate.position.set(start.x, 0, start.z);
    gate.rotation.y = start.yaw;
    for (const x of [-13, 13]) {
      const post = box(0.65, 8, 0.65, teal);
      post.position.set(x, 4, 0);
      gate.add(post);
    }
    const sign = box(27, 2.25, 0.65, teal);
    sign.position.y = 7.7;
    gate.add(sign);
    const banner = new THREE.Mesh(
      new THREE.PlaneGeometry(25, 1.85),
      new THREE.MeshBasicMaterial({
        map: textTexture(
          ["SAMIT KART  /  EXCUSE EXPRESSWAY"],
          "#265563",
          "#fff5d3",
        ),
        side: THREE.DoubleSide,
      }),
    );
    banner.position.set(0, 7.7, -0.34);
    banner.rotation.y = Math.PI;
    gate.add(banner);
    const back = banner.clone();
    back.position.z = 0.34;
    back.rotation.y = 0;
    gate.add(back);
    for (let row = 0; row < 2; row++)
      for (let j = 0; j < 22; j++) {
        const tile = box(1, 0.028, 1, (row + j) % 2 ? dark : white);
        tile.position.set(j - 10.5, 0.05, row - 0.5);
        gate.add(tile);
      }
    this.scene.add(gate);
  }
  makeScenery() {
    let seed = 111;
    const random = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    const trunkGeo = new THREE.CylinderGeometry(0.32, 0.55, 4, 5),
      trunkMat = mat(0x98734f),
      treeGeo = new THREE.ConeGeometry(3.7, 10, 7),
      treeMat = mat(0xffffff, { flatShading: true });
    // One instanced batch also works with shadow maps disabled.
    const shade = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({
        map: softTexture(), color: 0x193d39, transparent: true, opacity: 0.42, depthWrite: false,
      }),
      240,
    );
    const greens = [0x388667, 0x328078, 0x519653].map(c => new THREE.Color(c));
    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, 240),
      leaves = new THREE.InstancedMesh(treeGeo, treeMat, 240);
    const matrix = new THREE.Matrix4(),
      q = new THREE.Quaternion(),
      p = new THREE.Vector3(),
      s = new THREE.Vector3();
    for (let i = 0; i < 240; i++) {
      const t = random(),
        side = random() > 0.5 ? 1 : -1,
        offset = side * (22 + random() * 70),
        v = pointAt(t, offset),
        size = 0.6 + random() * 1.25;
      p.set(v.x, 2 * size, v.z);
      s.setScalar(size);
      matrix.compose(p, q, s);
      trunks.setMatrixAt(i, matrix);
      p.y = 7 * size;
      matrix.compose(p, q, s);
      leaves.setMatrixAt(i, matrix);
      leaves.setColorAt(i, greens[i % greens.length]);
      p.set(v.x + size, -0.05, v.z + size);
      s.set(10 * size, 1, 11 * size);
      shade.setMatrixAt(i, matrix.compose(p, q, s));
    }
    this.scene.add(trunks, leaves, shade);
    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * Math.PI * 2,
        r = 370 + random() * 100,
        h = 60 + random() * 120,
        radius = 55 + random() * 80;
      const mountain = new THREE.Mesh(
        new THREE.ConeGeometry(radius, h, 5),
        mat([0x95b7a4, 0x89b7b3, 0xa1bfac][i % 3]),
      );
      mountain.position.set(Math.cos(a) * r, h / 2 - 10, Math.sin(a) * r);
      mountain.rotation.y = random() * 6;
      this.scene.add(mountain);
      const snow = new THREE.Mesh(
        new THREE.ConeGeometry(radius * 0.265, h * 0.26, 5),
        cream,
      );
      snow.position.copy(mountain.position);
      snow.position.y = h * 0.87 - 9.8;
      snow.rotation.y = mountain.rotation.y;
      this.scene.add(snow);
    }
    const cloudMat = new THREE.MeshBasicMaterial({ color: 0xf8ffef });
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      for (let j = 0; j < 3; j++) {
        const puff = new THREE.Mesh(
          new THREE.SphereGeometry(12 + j * 2, 8, 6),
          cloudMat,
        );
        puff.scale.set(1.7, 0.55, 1);
        puff.position.set(
          Math.cos(a) * 320 + j * 17,
          80 + (i % 3) * 16,
          Math.sin(a) * 320,
        );
        this.scene.add(puff);
      }
    }
    const signs = [
      ["WRONG TURN?", "CALL IT A SHORTCUT."],
      ["BRAKE EARLY.", "BLAME LATER."],
      ["100% CONFIDENCE", "0% ACCOUNTABILITY"],
    ];
    signs.forEach((lines, i) => {
      const p = pointAt(0.13 + i * 0.29, -24),
        group = new THREE.Group();
      group.position.set(p.x, 0, p.z);
      group.rotation.y = p.yaw - 0.4;
      const front = new THREE.Mesh(
        new THREE.PlaneGeometry(11, 4),
        new THREE.MeshBasicMaterial({
          map: textTexture(lines, "#fff0c9", "#ab5636"),
          side: THREE.DoubleSide,
        }),
      );
      front.position.y = 4.4;
      group.add(front);
      for (const x of [-4, 4]) {
        const post = box(0.3, 4, 0.3, trunkMat);
        post.position.set(x, 2, 0);
        group.add(post);
      }
      this.scene.add(group);
    });
  }
  setOutfit(outfit: Outfit) {
    if (this.driver) {
      this.body.remove(this.driver);
      disposeDriver(this.driver);
    }
    this.driver = makeDriver(outfit);
    this.body.add(this.driver);
  }
  makeKart(outfit: Outfit) {
    const addBox = (
      w: number,
      h: number,
      d: number,
      m: THREE.Material,
      x: number,
      y: number,
      z: number,
      parent = this.body,
    ) => {
      const mesh = box(w, h, d, m);
      mesh.position.set(x, y, z);
      mesh.castShadow = true;
      parent.add(mesh);
      return mesh;
    };
    addBox(2.2, 0.45, 3.5, orange, 0, 0.7, 0);
    addBox(1.8, 0.25, 1.1, cream, 0, 0.94, 1.25);
    addBox(2.7, 0.16, 0.28, silver, 0, 0.48, -1.85);
    addBox(2.5, 0.18, 0.3, silver, 0, 0.48, 1.85);
    addBox(1.2, 1.15, 0.32, dark, 0, 1.4, -0.65);
    addBox(1.3, 0.2, 1.1, dark, 0, 1.05, -0.12);
    this.setOutfit(outfit);
    for (const side of [-1, 1]) {
      addBox(
        0.35,
        0.16,
        0.12,
        mat(0xff4b36, { emissive: 0x922211, emissiveIntensity: 0.3 }),
        side * 0.8,
        0.8,
        -1.78,
      );
      for (const z of [-1.08, 1.08]) {
        const wheel = new THREE.Group();
        wheel.position.set(side * 1.23, 0.48, z);
        const tire = new THREE.Mesh(
          new THREE.CylinderGeometry(TIRE_DIAMETER / 2, TIRE_DIAMETER / 2, 0.48, 24),
          rubber,
        );
        tire.rotation.z = Math.PI / 2;
        tire.castShadow = true;
        wheel.add(tire);
        this.wheelMeshes.push(tire);
        const hub = new THREE.Mesh(
          new THREE.CylinderGeometry(0.24, 0.24, 0.5, 16),
          silver,
        );
        hub.rotation.z = Math.PI / 2;
        wheel.add(hub);
        if (z > 0) this.frontWheels.push(wheel);
        else this.tireEffects.addWheel(wheel);
        this.kart.add(wheel);
      }
    }
    const plate = new THREE.Mesh(
      new THREE.PlaneGeometry(1.12, 0.36),
      new THREE.MeshBasicMaterial({
        map: textTexture(["SAMIT"], "#fff0c9", "#344859", 512, 160),
      }),
    );
    plate.rotation.y = Math.PI;
    plate.position.set(0, 0.76, -1.765);
    this.body.add(plate);
    const exhaust = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.14, 0.55, 8),
      silver,
    );
    exhaust.rotation.x = Math.PI / 2;
    exhaust.position.set(0.67, 0.48, -1.8);
    this.body.add(exhaust);
    this.kart.add(this.body);
    const shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(5.2, 6.6),
      new THREE.MeshBasicMaterial({
        map: softTexture(),
        color: 0x172334,
        transparent: true,
        opacity: 0.58,
        depthWrite: false,
      }),
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.07;

    this.kart.add(shadow);
    this.kartShadow = shadow;
    this.bottle.visible = false;
    // Oversized, so it reads from behind the kart.
    this.bottle.scale.setScalar(1.5);
    this.bottle.position.set(0.75, 1.7, 0.5);
    this.body.add(this.bottle);
  }
  private addObstacle(
    { id, x, z, yaw }: (typeof OBSTACLES)[number],
    group: THREE.Group,
    markerRadius: number,
  ) {
    group.position.set(x, 0.08, z);
    group.rotation.y = yaw;
    const marker = new THREE.Mesh(
      new THREE.RingGeometry(markerRadius, markerRadius + 0.3, 24),
      new THREE.MeshBasicMaterial({ color: 0xffbb58, side: THREE.DoubleSide }),
    );
    marker.rotation.x = -Math.PI / 2;
    marker.position.y = 0.01;
    group.add(marker);
    this.obstacleGroups[id] = group;
    this.scene.add(group);
  }
  makeObstacles() {
    for (const bag of ICE_BAGS) this.addObstacle(bag, makeBrownBag(), 0.85);
    const badge = textTexture(["SECURITY"], "#17191f", "#ffffff", 512, 160);
    for (const spot of BOUNCERS) {
      const bouncer = makeBouncer(badge);
      this.bouncers.set(spot.id, bouncer);
      this.addObstacle(spot, bouncer.group, 1.3);
    }
    const metal = mat(0x8aabb0, { metalness: 0.5, roughness: 0.4 });
    const lidMaterial = mat(0x327968);
    const labelMaterial = new THREE.MeshBasicMaterial({
      map: textTexture(["SAMIT", "PUNCH CLUB"], "#ffe6ae", "#5b392b", 512, 256),
      side: THREE.DoubleSide,
    });
    for (const can of TRASH_CANS) {
      const group = new THREE.Group();
      group.position.set(can.x, 0.08, can.z);
      group.rotation.y = can.yaw;
      const body = new THREE.Mesh(
        new THREE.CylinderGeometry(0.9, 0.76, 1.9, 16),
        metal,
      );
      body.position.y = 1.05;
      body.castShadow = true;
      group.add(body);
      const lid = new THREE.Mesh(
        new THREE.CylinderGeometry(1.02, 1.02, 0.18, 16),
        lidMaterial,
      );
      lid.position.y = 2.1;
      lid.castShadow = true;
      group.add(lid);
      const handle = box(0.5, 0.22, 0.2, dark);
      handle.position.y = 2.3;
      group.add(handle);
      for (let i = 0; i < 12; i++) {
        const angle = (i / 12) * Math.PI * 2;
        const rib = box(0.07, 1.55, 0.07, silver);
        rib.position.set(Math.sin(angle) * 0.88, 1.05, Math.cos(angle) * 0.88);
        group.add(rib);
      }
      for (const side of [-1, 1]) {
        const label = new THREE.Mesh(
          new THREE.PlaneGeometry(1.15, 0.6),
          labelMaterial,
        );
        label.position.set(0, 1.15, side * 0.91);
        label.rotation.y = side < 0 ? Math.PI : 0;
        group.add(label);
      }
      const marker = new THREE.Mesh(
        new THREE.RingGeometry(1.05, 1.35, 24),
        new THREE.MeshBasicMaterial({
          color: 0xffbb58,
          side: THREE.DoubleSide,
        }),
      );
      marker.rotation.x = -Math.PI / 2;
      marker.position.y = 0.01;
      group.add(marker);
      this.obstacleGroups[can.id] = group;
      this.scene.add(group);
    }
  }
  updateObstacles(field: ObstacleField, kart: KartPhysics, dt: number) {
    this.time += dt;
    for (const { id, kind } of OBSTACLES) {
      const group = this.obstacleGroups[id],
        remaining = field.cooldowns[id],
        { x, z, yaw } = field.positions[id];
      if (kind === "bouncer") {
        const carrying = field.carrier === id && kart.carry !== null;
        group.visible = !field.destroyed[id];
        group.position.set(x, 0.08, z);
        const facing = carrying
          ? Math.atan2(
              kart.carry!.toX - kart.carry!.fromX,
              kart.carry!.toZ - kart.carry!.fromZ,
            )
          : yaw;
        // Turn the short way round instead of snapping to a new direction.
        const turn = facing - group.rotation.y;
        group.rotation.y +=
          Math.atan2(Math.sin(turn), Math.cos(turn)) * (1 - Math.exp(-8 * dt));
        poseBouncer(this.bouncers.get(id)!, carrying, true, this.time);
        continue;
      }
      group.position.set(x, 0.08, z);
      group.rotation.y = yaw;
      if (kind === "ice" || field.destroyed[id]) {
        group.visible = remaining === 0;
        group.rotation.z = 0;
        continue;
      }
      group.visible = remaining === 0 || remaining > C.trashCanRespawn - 0.65;
      group.rotation.z =
        remaining > 0
          ? Math.min(Math.PI / 2, (C.trashCanRespawn - remaining) * 5)
          : 0;
    }
  }
  updateSandwiches(sandwiches: Sandwich[], dt: number) {
    const live = new Set(sandwiches.map(({ id }) => id));
    for (const [id, mesh] of this.sandwiches)
      if (!live.has(id)) {
        // Geometry and materials are shared between sandwiches.
        this.scene.remove(mesh);
        this.sandwiches.delete(id);
      }
    for (const { id, x, z, life } of sandwiches) {
      let mesh = this.sandwiches.get(id);
      if (!mesh) {
        mesh = makeSandwich();
        this.sandwiches.set(id, mesh);
        this.scene.add(mesh);
      }
      const flown = 1 - life / C.sandwichLife;
      mesh.position.set(x, 2 + flown * 1.2 - flown * flown * 2.6, z);
      mesh.rotation.set(flown * 9, flown * 14, 0.4);
    }
    this.crumbs = this.crumbs.filter((piece) => {
      piece.life -= dt;
      piece.velocity.y -= 22 * dt;
      piece.mesh.position.addScaledVector(piece.velocity, dt);
      piece.mesh.rotation.x += 9 * dt;
      piece.mesh.rotation.z += 7 * dt;
      if (piece.life > 0) return true;
      this.scene.remove(piece.mesh);
      return false;
    });
  }
  /** Lunch goes everywhere. */
  splat({ x, z }: { x: number; z: number }) {
    for (let i = 0; i < 16; i++) {
      const mesh = makeCrumb(i),
        angle = (i / 16) * Math.PI * 2;
      mesh.position.set(x, 1.4, z);
      this.scene.add(mesh);
      this.crumbs.push({
        mesh,
        velocity: new THREE.Vector3(
          Math.sin(angle) * (4 + (i % 3) * 2),
          6 + (i % 4) * 2,
          Math.cos(angle) * (4 + (i % 3) * 2),
        ),
        life: 0.9,
      });
    }
  }
  draw(kart: KartPhysics, dt: number, snap = false, effectsTime = 0, braking = false) {
    this.kart.position.set(kart.x, 0.06 + kart.lift, kart.z);
    if (this.kartShadow) this.kartShadow.position.y = 0.07 - kart.lift;
    this.bottle.visible = kart.iceSpinning;
    this.kart.rotation.y = kart.yaw + kart.spinAngle;
    this.tireEffects.update(kart, effectsTime, snap, braking);
    this.body.rotation.z =
      -kart.steering * Math.min(Math.abs(kart.speed) / 38, 1) * 0.065 -
      kart.sway * 0.12;
    this.frontWheels.forEach((w) => (w.rotation.y = kart.steering * 0.4));
    const forward = new THREE.Vector3(
      Math.sin(kart.yaw),
      0,
      Math.cos(kart.yaw),
    );
    // Maintain road visibility when the horizontal field of view narrows in portrait.
    const framing = Math.max(1, Math.min(1.65, 1 / this.camera.aspect));
    const position = new THREE.Vector3(kart.x, 0, kart.z),
      desired = position
        .clone()
        .addScaledVector(
          forward,
          (-8.5 - Math.abs(kart.speed) * 0.035) * framing,
        );
    desired.y = 4.7 + (framing - 1) * 2;
    const look = position.clone().addScaledVector(forward, 8);
    look.y = 1.3;
    const follow = snap ? 1 : 1 - Math.exp(-7 * dt);
    this.cameraPosition.lerp(desired, follow);
    this.cameraTarget.lerp(look, follow);
    this.camera.position.copy(this.cameraPosition);
    this.camera.lookAt(this.cameraTarget);
    const fov = 62 + (Math.abs(kart.speed) / 38) * 5;
    this.camera.fov += (fov - this.camera.fov) * follow;
    this.camera.updateProjectionMatrix();
    this.renderer.render(this.scene, this.camera);
  }
}
