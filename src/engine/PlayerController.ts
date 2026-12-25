import * as THREE from "three";
import type { WallBox } from "./types";
import { resolveCollisions } from "./collision";
import { CharacterRig } from "./CharacterRig";

const HEAD_HEIGHT = 1.55;
const RADIUS = 0.35;
const WALK_SPEED = 3.6;
const RUN_SPEED = 6.2;
const LOOK_SENSITIVITY = 0.0022;

// Over-the-shoulder offset: right, up, back (relative to the look pivot).
const CAM_OFFSET = new THREE.Vector3(0.52, 0.12, 1.9);

/**
 * Player movement, camera and combat-input state. Input can come from
 * keyboard+mouse, touch (TouchControls), or a gamepad (GamepadInput) —
 * all of them just call the public set-/trigger-prefixed methods below, so
 * the update loop itself doesn't care which device is driving it.
 */
export class PlayerController {
  camera: THREE.PerspectiveCamera;
  holder: THREE.Group;
  bodySlot: THREE.Group;
  flashlight: THREE.SpotLight;
  health = 100;
  isDead = false;
  fireHeld = false;

  private pitchRig: THREE.Group;
  private keys = new Set<string>();
  private yaw = 0;
  private pitch = 0;
  private bobTime = 0;
  private deathTiltTime = 0;
  private walls: WallBox[];
  private domElement: HTMLElement;
  private locked = false;
  private flashlightOn = true;
  private bodyModel: THREE.Object3D | null = null;
  private rig: CharacterRig | null = null;

  /** Analog move vector from touch/gamepad, in [-1,1] local x (strafe) / y (forward). */
  private analogMove = new THREE.Vector2();
  private analogRunHeld = false;

  onShoot: (() => void) | null = null;
  onReload: (() => void) | null = null;
  onInteract: (() => void) | null = null;

  constructor(
    domElement: HTMLElement,
    walls: WallBox[],
    startX: number,
    startZ: number,
    initialYaw = 0
  ) {
    this.domElement = domElement;
    this.walls = walls;
    this.yaw = initialYaw;

    this.camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.05, 200);

    this.holder = new THREE.Group();
    this.holder.position.set(startX, 0, startZ);
    this.holder.rotation.y = initialYaw;

    this.bodySlot = new THREE.Group();
    this.holder.add(this.bodySlot);

    this.pitchRig = new THREE.Group();
    this.pitchRig.position.set(0, HEAD_HEIGHT, 0);
    this.holder.add(this.pitchRig);

    this.camera.position.copy(CAM_OFFSET);
    this.pitchRig.add(this.camera);

    this.flashlight = new THREE.SpotLight(0xfff2d9, 6, 20, Math.PI / 7, 0.45, 1.4);
    this.flashlight.castShadow = true;
    this.flashlight.shadow.mapSize.set(1024, 1024);
    this.camera.add(this.flashlight);
    this.flashlight.position.set(0, 0, 0);
    this.flashlight.target.position.set(0, 0, -1);
    this.camera.add(this.flashlight.target);

    document.addEventListener("keydown", (e) => this.onKeyDown(e));
    document.addEventListener("keyup", (e) => this.keys.delete(e.code));
    document.addEventListener("mousemove", (e) => this.onMouseMove(e));
    document.addEventListener("mousedown", (e) => this.onMouseDown(e));
    document.addEventListener("mouseup", (e) => this.onMouseUp(e));

    document.addEventListener("pointerlockchange", () => {
      this.locked = document.pointerLockElement === this.domElement;
    });
  }

  requestLock() {
    this.domElement.requestPointerLock();
  }

  setBody(model: THREE.Object3D): void {
    this.bodyModel = model;
    this.bodySlot.add(model);
    this.rig = new CharacterRig(model, true);
  }

  getRightHandBone(): THREE.Object3D | null {
    if (!this.bodyModel) return null;
    let found: THREE.Object3D | null = null;
    this.bodyModel.traverse((o) => {
      if (!found && /^mixamorig:?RightHand_\d/.test(o.name)) found = o;
    });
    return found;
  }

  private onKeyDown(e: KeyboardEvent) {
    this.keys.add(e.code);
    if (e.code === "KeyF") this.toggleFlashlight();
    if (e.code === "KeyR") this.onReload?.();
    if (e.code === "KeyE") this.onInteract?.();
  }

  private onMouseMove(e: MouseEvent) {
    if (!this.locked) return;
    this.addLookDelta(e.movementX * LOOK_SENSITIVITY, e.movementY * LOOK_SENSITIVITY);
  }

  private onMouseDown(e: MouseEvent) {
    if (!this.locked) return;
    if (e.button === 0) this.fireHeld = true;
  }

  private onMouseUp(e: MouseEvent) {
    if (e.button === 0) this.fireHeld = false;
  }

  /** Called by mouse/touch/gamepad input alike. Positive dx/dy = look right/down. */
  addLookDelta(dx: number, dy: number): void {
    this.yaw -= dx;
    this.pitch -= dy;
    this.pitch = Math.max(-0.9, Math.min(0.85, this.pitch));
  }

  /** Called by touch/gamepad each frame with a [-1,1] stick vector (x = strafe, y = forward). */
  setAnalogMove(x: number, y: number): void {
    this.analogMove.set(x, y);
  }

  setAnalogRunHeld(held: boolean): void {
    this.analogRunHeld = held;
  }

  toggleFlashlight(): void {
    this.flashlightOn = !this.flashlightOn;
    this.flashlight.intensity = this.flashlightOn ? 6 : 0;
  }

  takeDamage(amount: number) {
    if (this.isDead) return;
    this.health = Math.max(0, this.health - amount);
    if (this.health <= 0) this.isDead = true;
  }

  getPosition(): THREE.Vector3 {
    return this.holder.position;
  }

  getForward(): THREE.Vector3 {
    const f = new THREE.Vector3();
    this.camera.getWorldDirection(f);
    return f;
  }

  getEyeHeight(): number {
    return HEAD_HEIGHT;
  }

  update(dt: number): void {
    this.holder.rotation.y = this.yaw;

    if (this.isDead) {
      // Let the camera slump forward/down as the operator collapses.
      this.deathTiltTime += dt;
      this.pitchRig.rotation.x = THREE.MathUtils.lerp(
        this.pitch,
        -1.1,
        Math.min(1, this.deathTiltTime * 0.6)
      );
      this.pitchRig.rotation.z = Math.sin(this.deathTiltTime * 2) * 0.03 * Math.max(0, 1 - this.deathTiltTime);
      return;
    }
    this.pitchRig.rotation.x = this.pitch;

    if (this.fireHeld) this.onShoot?.();

    const forward = new THREE.Vector3(Math.sin(this.yaw) * -1, 0, Math.cos(this.yaw) * -1);
    const right = new THREE.Vector3(forward.z, 0, -forward.x);

    const move = new THREE.Vector3();
    if (this.keys.has("KeyW")) move.add(forward);
    if (this.keys.has("KeyS")) move.sub(forward);
    if (this.keys.has("KeyD")) move.add(right);
    if (this.keys.has("KeyA")) move.sub(right);

    move.addScaledVector(forward, this.analogMove.y);
    move.addScaledVector(right, this.analogMove.x);

    const moveMag = Math.min(1, move.length());
    const moving = moveMag > 0.05;
    if (moving) move.normalize();

    const running =
      this.keys.has("ShiftLeft") || this.keys.has("ShiftRight") || this.analogRunHeld;
    const speed = (running ? RUN_SPEED : WALK_SPEED) * moveMag;

    this.holder.position.x += move.x * speed * dt;
    this.holder.position.z += move.z * speed * dt;

    resolveCollisions(this.holder.position, RADIUS, this.walls);

    if (moving) {
      this.bobTime += dt * (running ? 12 : 8);
      this.pitchRig.position.y = HEAD_HEIGHT + Math.sin(this.bobTime) * 0.025;
    } else {
      this.pitchRig.position.y += (HEAD_HEIGHT - this.pitchRig.position.y) * 0.2;
    }

    this.rig?.update(dt, moving ? moveMag : 0, running);
  }
}
