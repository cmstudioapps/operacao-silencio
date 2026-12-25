import * as THREE from "three";

export interface CameraKeyframe {
  pos: THREE.Vector3;
  lookAt: THREE.Vector3;
  duration: number;
  fov?: number;
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

/** Drives a THREE.PerspectiveCamera through a scripted series of shots. */
export class CameraSequence {
  finished = false;
  onComplete: (() => void) | null = null;

  private camera: THREE.PerspectiveCamera;
  private keyframes: CameraKeyframe[];
  private index = 0;
  private t = 0;
  private fromPos: THREE.Vector3;
  private fromLookAt: THREE.Vector3;
  private fromFov: number;
  private lookAtNow: THREE.Vector3;

  constructor(
    camera: THREE.PerspectiveCamera,
    keyframes: CameraKeyframe[],
    startPos: THREE.Vector3,
    startLookAt: THREE.Vector3
  ) {
    this.camera = camera;
    this.keyframes = keyframes;
    this.fromPos = startPos.clone();
    this.fromLookAt = startLookAt.clone();
    this.fromFov = camera.fov;
    this.lookAtNow = startLookAt.clone();
    this.camera.position.copy(startPos);
    this.camera.lookAt(startLookAt);
  }

  update(dt: number): void {
    if (this.finished || this.index >= this.keyframes.length) return;
    const kf = this.keyframes[this.index];
    this.t += dt;
    const p = Math.min(1, this.t / kf.duration);
    const e = easeInOutCubic(p);

    this.camera.position.lerpVectors(this.fromPos, kf.pos, e);
    this.lookAtNow.lerpVectors(this.fromLookAt, kf.lookAt, e);
    this.camera.lookAt(this.lookAtNow);
    if (kf.fov !== undefined) {
      this.camera.fov = THREE.MathUtils.lerp(this.fromFov, kf.fov, e);
      this.camera.updateProjectionMatrix();
    }

    if (p >= 1) {
      this.fromPos.copy(kf.pos);
      this.fromLookAt.copy(kf.lookAt);
      if (kf.fov !== undefined) this.fromFov = kf.fov;
      this.index++;
      this.t = 0;
      if (this.index >= this.keyframes.length) {
        this.finished = true;
        this.onComplete?.();
      }
    }
  }
}
