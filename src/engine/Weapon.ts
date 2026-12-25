import * as THREE from "three";
import { createGLTFLoader } from "./gltfExtensions";
import { playGunshot, playReload } from "./audio";

const MAG_SIZE = 30;

// Meshes from the FPS-rig export that represent the animator's own hand/glove,
// which we don't want: our third-person player body supplies its own arm.
// (The glTF export names these nodes "Object_7"/"Object_8" at runtime even
// though the underlying mesh resources are "Hand_Mesh_Hand_D_0"/"Glove_D_0".)
const HIDDEN_MESH_NAMES = new Set(["Hand_Mesh_Hand_D_0", "Hand_Mesh_Glove_D_0", "Object_7", "Object_8"]);

export class Weapon {
  root: THREE.Group = new THREE.Group();
  ammo = MAG_SIZE;
  reserve = 90;

  private mixer: THREE.AnimationMixer | null = null;
  private actions = new Map<string, THREE.AnimationAction>();
  private reloading = false;
  private fireCooldown = 0;
  private muzzleLight: THREE.PointLight;

  constructor() {
    this.muzzleLight = new THREE.PointLight(0xffaa55, 0, 6, 2);
    this.muzzleLight.position.set(0, 0.05, -0.3);
    this.root.add(this.muzzleLight);
  }

  async load(handBone: THREE.Object3D): Promise<void> {
    const loader = createGLTFLoader();
    const gltf = await loader.loadAsync("/models/m4_weapon.glb");
    const scene = gltf.scene;
    scene.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.castShadow = true;
        if (HIDDEN_MESH_NAMES.has(o.name)) o.visible = false;
      }
    });

    // Empirically tuned so the grip lines up with the hand bone's socket.
    scene.position.set(0, -0.02, 0.06);
    scene.rotation.set(0, Math.PI / 2, 0);
    scene.scale.setScalar(1);

    this.root.add(scene);
    handBone.add(this.root);

    this.mixer = new THREE.AnimationMixer(scene);
    for (const clip of gltf.animations) {
      const action = this.mixer.clipAction(clip);
      action.clampWhenFinished = true;
      this.actions.set(clip.name, action);
    }
    this.playOnce("Draw");
  }

  private playOnce(name: string, onDone?: () => void) {
    const action = this.actions.get(name);
    if (!action || !this.mixer) return;
    for (const a of this.actions.values()) a.stop();
    action.reset();
    action.setLoop(THREE.LoopOnce, 1);
    action.play();
    if (onDone) {
      const mixer = this.mixer;
      const handler = (e: { action: THREE.AnimationAction }) => {
        if (e.action === action) {
          mixer.removeEventListener("finished", handler);
          onDone();
        }
      };
      mixer.addEventListener("finished", handler);
    }
  }

  update(dt: number): void {
    this.mixer?.update(dt);
    if (this.fireCooldown > 0) this.fireCooldown -= dt;
    this.muzzleLight.intensity *= 0.78;
  }

  tryShoot(): boolean {
    if (this.reloading || this.fireCooldown > 0 || this.ammo <= 0) return false;
    this.ammo--;
    this.fireCooldown = 0.11;
    this.muzzleLight.intensity = 10;
    this.playOnce("Fire");
    playGunshot();
    return true;
  }

  reload() {
    if (this.reloading || this.ammo === MAG_SIZE || this.reserve <= 0) return;
    this.reloading = true;
    playReload();
    const clip = this.ammo === 0 ? "Reload_Empty" : "Reload";
    this.playOnce(clip, () => {
      const needed = MAG_SIZE - this.ammo;
      const take = Math.min(needed, this.reserve);
      this.ammo += take;
      this.reserve -= take;
      this.reloading = false;
    });
  }
}
