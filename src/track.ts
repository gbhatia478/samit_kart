import { CatmullRomCurve3, Vector3 } from "three";
export type TrackPoint = { x: number; z: number; distance: number };
const controls = [
  [0, -120],
  [95, -110],
  [145, -40],
  [115, 70],
  [20, 115],
  [-95, 95],
  [-140, 15],
  [-100, -90],
];
export const curve = new CatmullRomCurve3(
  controls.map(([x, z]) => new Vector3(x, 0, z)),
  true,
  "centripetal",
);
export const track: TrackPoint[] = [];
const count = 400;
let length = 0;
for (let i = 0; i <= count; i++) {
  const p = curve.getPoint(i / count);
  if (i) length += Math.hypot(p.x - track[i - 1].x, p.z - track[i - 1].z);
  track.push({ x: p.x, z: p.z, distance: length });
}
export const trackLength = length;
export function nearestTrack(x: number, z: number) {
  let best = {
    x: 0,
    z: 0,
    distance: Infinity,
    progress: 0,
    tx: 1,
    tz: 0,
    nx: 0,
    nz: -1,
  };
  let bestSquared = Infinity;
  for (let i = 0; i < count; i++) {
    const a = track[i],
      b = track[i + 1],
      dx = b.x - a.x,
      dz = b.z - a.z;
    const t = Math.max(
      0,
      Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz)),
    );
    const px = a.x + dx * t,
      pz = a.z + dz * t,
      d2 = (x - px) ** 2 + (z - pz) ** 2;
    if (d2 < bestSquared) {
      bestSquared = d2;
      const segment = Math.hypot(dx, dz);
      best = {
        x: px,
        z: pz,
        distance: Math.sqrt(d2),
        progress: (a.distance + t * segment) / length,
        tx: dx / segment,
        tz: dz / segment,
        nx: dz / segment,
        nz: -dx / segment,
      };
    }
  }
  return best;
}
export function pointAt(progress: number, offset = 0) {
  const t = ((progress % 1) + 1) % 1;
  const p = curve.getPoint(t),
    v = curve.getTangent(t);
  return {
    x: p.x + v.z * offset,
    z: p.z - v.x * offset,
    yaw: Math.atan2(v.x, v.z),
  };
}
export const start = pointAt(0);

// Follow the racing line from the start, then offer trails on either side.
export const DONUT_SPOTS = [
  [0.021, -1.9], [0.028, 1.9], [0.035, -1.9],
  [0.122, -3], [0.129, -4], [0.136, -5],
  [0.258, 4], [0.265, 4], [0.272, 4],
  [0.393, -4], [0.4, -3], [0.407, -2],
  [0.535, 3], [0.542, 4], [0.549, 5],
  [0.682, -3], [0.689, -4], [0.696, -5],
  [0.82, 2], [0.827, 3], [0.834, 4],
  [0.954, -2], [0.961, -1], [0.968, 0],
].map(([progress, offset]) => pointAt(progress, offset));
