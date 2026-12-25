import * as THREE from "three";
import type { WallBox } from "./types";
import { hasLineOfSight } from "./collision";
import { playEnemyShot } from "./audio";
import { CharacterRig } from "./CharacterRig";

const SIGHT_RANGE = 17;
const FIRE_INTERVAL_MIN = 1.1;
const FIRE_INTERVAL_MAX = 2.0;

export class Enemy {
  root: THREE.Group;
  health = 45;
  alive = true;
  hittable = true;

  private fireTimer = Math.random() * FIRE_INTERVAL_MIN;
  private dying = false;
  private deathRot = 0;
  private muzzle: THREE.PointLight;
  private rig: CharacterRig;

  constructor(model: THREE.Object3D, x: number, z: number, ry: number) {
    this.root = new THREE.Group();
    this.root.position.set(x, 0, z);
    this.root.rotation.y = ry;
    model.position.set(0, 0, 0);
    model.rotation.y = Math.PI;
    model.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.castShadow = true;
        o.receiveShadow = true;
        o.userData.enemy = this;
      }
    });
    this.root.add(model);
    this.rig = new CharacterRig(model, true);

    this.muzzle = new THREE.PointLight(0xffaa44, 0, 5, 2);
    this.muzzle.position.set(0, 1.5, -0.4);
    this.root.add(this.muzzle);
  }

  takeDamage(amount: number): void {
    if (!this.alive) return;
    this.health -= amount;
    if (this.health <= 0) this.die();
  }

  private die(): void {
    this.alive = false;
    this.hittable = false;
    this.dying = true;
  }

  update(
    dt: number,
    playerPos: THREE.Vector3,
    playerEyeHeight: number,
    walls: WallBox[],
    onDamagePlayer: (amount: number) => void
  ): void {
    this.muzzle.intensity *= 0.8;
    this.rig.update(dt, 0, false);

    if (this.dying) {
      this.deathRot = Math.min(Math.PI / 2, this.deathRot + dt * 4);
      this.root.rotation.x = this.deathRot;
      this.root.position.y = Math.max(-0.3, this.root.position.y - dt * 0.6);
      return;
    }
    if (!this.alive) return;

    const myPos = new THREE.Vector3();
    this.root.getWorldPosition(myPos);
    myPos.y = 1.4;
    const eyePos = playerPos.clone();
    eyePos.y = playerEyeHeight;

    const dist = myPos.distanceTo(eyePos);
    if (dist > SIGHT_RANGE) return;
    if (!hasLineOfSight(myPos, eyePos, walls)) return;

    const toPlayer = new THREE.Vector3().subVectors(playerPos, this.root.position);
    const targetYaw = Math.atan2(toPlayer.x, toPlayer.z);
    const current = this.root.rotation.y;
    let diff = targetYaw - current;
    diff = Math.atan2(Math.sin(diff), Math.cos(diff));
    this.root.rotation.y = current + diff * Math.min(1, dt * 5);

    this.fireTimer -= dt;
    if (this.fireTimer <= 0) {
      this.fireTimer = FIRE_INTERVAL_MIN + Math.random() * (FIRE_INTERVAL_MAX - FIRE_INTERVAL_MIN);
      this.muzzle.intensity = 6;
      playEnemyShot();
      const hitChance = THREE.MathUtils.clamp(1 - dist / SIGHT_RANGE + 0.25, 0.15, 0.85);
      if (Math.random() < hitChance) onDamagePlayer(6 + Math.random() * 10);
    }
  }
}
