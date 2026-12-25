import * as THREE from "three";
import type { WallBox } from "./types";
import { resolveCollisions } from "./collision";
import { playGrowl } from "./audio";

const SPEED = 2.6;
const ATTACK_RANGE = 2.2;
const ATTACK_COOLDOWN = 1.6;
const AGGRO_RANGE = 26;
const RADIUS = 0.6;

export class Monster {
  root: THREE.Group;
  health = 320;
  maxHealth = 320;
  alive = true;
  hittable = true;
  aggro = false;

  private attackTimer = 0;
  private growlTimer = 2;
  private bobTime = 0;
  private dying = false;
  private deathTimer = 0;

  private model: THREE.Object3D;
  private breatheTime = 0;

  constructor(model: THREE.Object3D, x: number, z: number, ry: number) {
    this.root = new THREE.Group();
    this.root.position.set(x, 0, z);
    this.root.rotation.y = ry;
    model.scale.setScalar(1.35);
    this.model = model;
    model.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.castShadow = true;
        o.receiveShadow = true;
        o.userData.monster = this;
      }
    });
    this.root.add(model);
  }

  takeDamage(amount: number): void {
    if (!this.alive) return;
    this.health -= amount;
    this.aggro = true;
    if (this.health <= 0) {
      this.alive = false;
      this.hittable = false;
      this.dying = true;
    }
  }

  update(
    dt: number,
    playerPos: THREE.Vector3,
    walls: WallBox[],
    onAttackPlayer: (amount: number) => void
  ): void {
    if (this.dying) {
      this.deathTimer += dt;
      this.root.rotation.z = Math.min(Math.PI / 2, this.deathTimer * 2.2);
      this.root.position.y = Math.max(-1, this.root.position.y - dt * 0.5);
      return;
    }
    if (!this.alive) return;

    this.breatheTime += dt;
    const breathe = 1.35 + Math.sin(this.breatheTime * 1.1) * 0.015;
    this.model.scale.set(breathe, breathe, breathe);

    const flatPlayer = new THREE.Vector3(playerPos.x, 0, playerPos.z);
    const dist = this.root.position.distanceTo(flatPlayer);

    if (!this.aggro && dist < AGGRO_RANGE) this.aggro = true;
    if (!this.aggro) return;

    this.growlTimer -= dt;
    if (this.growlTimer <= 0) {
      this.growlTimer = 3 + Math.random() * 3;
      playGrowl();
    }

    const toPlayer = new THREE.Vector3().subVectors(flatPlayer, this.root.position);
    const targetYaw = Math.atan2(toPlayer.x, toPlayer.z);
    const current = this.root.rotation.y;
    let diff = targetYaw - current;
    diff = Math.atan2(Math.sin(diff), Math.cos(diff));
    this.root.rotation.y = current + diff * Math.min(1, dt * 4);

    this.attackTimer -= dt;
    if (dist > ATTACK_RANGE) {
      const dir = toPlayer.normalize();
      this.root.position.x += dir.x * SPEED * dt;
      this.root.position.z += dir.z * SPEED * dt;
      resolveCollisions(this.root.position, RADIUS, walls);
      this.bobTime += dt * 8;
      this.root.position.y = Math.abs(Math.sin(this.bobTime)) * 0.08;
    } else if (this.attackTimer <= 0) {
      this.attackTimer = ATTACK_COOLDOWN;
      onAttackPlayer(14 + Math.random() * 10);
    }
  }
}
