import * as THREE from "three";
import type { WallBox } from "./types";

/** Pushes (x,z) out of any overlapping wall box, treating the mover as a circle of given radius. */
export function resolveCollisions(
  pos: THREE.Vector3,
  radius: number,
  walls: WallBox[]
): void {
  for (const w of walls) {
    const minX = w.cx - w.sx / 2 - radius;
    const maxX = w.cx + w.sx / 2 + radius;
    const minZ = w.cz - w.sz / 2 - radius;
    const maxZ = w.cz + w.sz / 2 + radius;

    if (pos.x <= minX || pos.x >= maxX || pos.z <= minZ || pos.z >= maxZ) continue;

    // Inside the expanded box: push out along the axis of least penetration.
    const penLeft = pos.x - minX;
    const penRight = maxX - pos.x;
    const penTop = pos.z - minZ;
    const penBottom = maxZ - pos.z;
    const minPen = Math.min(penLeft, penRight, penTop, penBottom);

    if (minPen === penLeft) pos.x = minX;
    else if (minPen === penRight) pos.x = maxX;
    else if (minPen === penTop) pos.z = minZ;
    else pos.z = maxZ;
  }
}

/** Simple line-of-sight test: does the segment a->b cross any wall box (ignoring the box with id === exceptDoorGap)? */
export function hasLineOfSight(
  a: THREE.Vector3,
  b: THREE.Vector3,
  walls: WallBox[]
): boolean {
  const dir = new THREE.Vector3().subVectors(b, a);
  const dist = dir.length();
  if (dist < 0.0001) return true;
  dir.normalize();
  for (const w of walls) {
    if (segmentIntersectsBox(a, dir, dist, w)) return false;
  }
  return true;
}

function segmentIntersectsBox(
  origin: THREE.Vector3,
  dir: THREE.Vector3,
  maxDist: number,
  w: WallBox
): boolean {
  const minX = w.cx - w.sx / 2;
  const maxX = w.cx + w.sx / 2;
  const minZ = w.cz - w.sz / 2;
  const maxZ = w.cz + w.sz / 2;

  let tmin = 0;
  let tmax = maxDist;

  for (const [o, d, lo, hi] of [
    [origin.x, dir.x, minX, maxX],
    [origin.z, dir.z, minZ, maxZ],
  ] as const) {
    if (Math.abs(d) < 1e-8) {
      if (o < lo || o > hi) return false;
    } else {
      let t1 = (lo - o) / d;
      let t2 = (hi - o) / d;
      if (t1 > t2) [t1, t2] = [t2, t1];
      tmin = Math.max(tmin, t1);
      tmax = Math.min(tmax, t2);
      if (tmin > tmax) return false;
    }
  }
  return true;
}
