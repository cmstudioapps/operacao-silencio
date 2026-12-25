import * as THREE from "three";
import type { DoorDef, WallBox } from "./types";
import { playDoorBreach } from "./audio";

const INTERACT_RANGE = 2.6;

interface DoorState {
  def: DoorDef;
  mesh: THREE.Object3D;
  collider: WallBox;
  opened: boolean;
  breaching: boolean;
  progress: number;
  hingeSign: number;
}

export class Doors {
  private states: DoorState[] = [];
  private walls: WallBox[];

  constructor(
    doors: DoorDef[],
    doorMeshes: Map<string, THREE.Object3D>,
    doorColliders: Map<string, WallBox>,
    walls: WallBox[]
  ) {
    this.walls = walls;
    for (const def of doors) {
      const mesh = doorMeshes.get(def.id)!;
      const collider = doorColliders.get(def.id)!;
      this.states.push({ def, mesh, collider, opened: false, breaching: false, progress: 0, hingeSign: 1 });
    }
  }

  /** Returns the nearest closed door within interact range, if any, for prompt display. */
  findNearby(playerPos: THREE.Vector3): DoorDef | null {
    let best: DoorState | null = null;
    let bestDist = Infinity;
    for (const s of this.states) {
      if (s.opened || s.breaching) continue;
      const d = Math.hypot(playerPos.x - s.def.cx, playerPos.z - s.def.cz);
      if (d < INTERACT_RANGE && d < bestDist) {
        best = s;
        bestDist = d;
      }
    }
    return best?.def ?? null;
  }

  breach(playerPos: THREE.Vector3): boolean {
    const target = this.states.find(
      (s) =>
        !s.opened &&
        !s.breaching &&
        Math.hypot(playerPos.x - s.def.cx, playerPos.z - s.def.cz) < INTERACT_RANGE
    );
    if (!target) return false;
    target.breaching = true;
    target.hingeSign = Math.random() < 0.5 ? -1 : 1;
    playDoorBreach();
    const idx = this.walls.indexOf(target.collider);
    if (idx >= 0) this.walls.splice(idx, 1);
    return true;
  }

  update(dt: number): void {
    for (const s of this.states) {
      if (!s.breaching || s.opened) continue;
      s.progress = Math.min(1, s.progress + dt * 2.2);
      const angle = s.hingeSign * (Math.PI / 2) * easeOutBack(s.progress);
      s.mesh.rotation.y = angle;
      if (s.progress >= 1) s.opened = true;
    }
  }
}

function easeOutBack(t: number): number {
  const c1 = 1.4;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}
