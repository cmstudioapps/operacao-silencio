import * as THREE from "three";

type BoneName =
  | "Hips"
  | "Spine"
  | "Spine1"
  | "Neck"
  | "Head"
  | "LeftShoulder"
  | "LeftArm"
  | "LeftForeArm"
  | "RightShoulder"
  | "RightArm"
  | "RightForeArm"
  | "LeftUpLeg"
  | "LeftLeg"
  | "RightUpLeg"
  | "RightLeg";

// The source rig's bind pose has both arms raised straight up (not a relaxed
// T-pose), and the left/right shoulder joints don't bend symmetrically on the
// same local axis. These values were found by visual trial and error in the
// running scene: the right arm (which the rifle is bolted to) bends down into
// a one-handed low grip on local Z; the left arm swings forward to a relaxed
// support position on local X.
const REST_POSE: Partial<Record<BoneName, THREE.Euler>> = {
  RightArm: new THREE.Euler(0, 0, -1.9),
  LeftArm: new THREE.Euler(2.0, 0, 0),
};

/**
 * Drives a mixamo-rigged (but un-animated) character skeleton with simple
 * procedural motion: a walk cycle while moving, idle breathing while still,
 * and a fixed "holding a rifle" arm pose. This stands in for baked animation
 * clips, which the source model doesn't ship with.
 */
export class CharacterRig {
  private bones = new Map<BoneName, THREE.Object3D>();
  private cycleTime = 0;
  private breatheTime = Math.random() * 10;
  private holdsWeapon: boolean;

  constructor(root: THREE.Object3D, holdsWeapon = true) {
    this.holdsWeapon = holdsWeapon;
    const wanted = new Set<string>([
      "Hips",
      "Spine",
      "Spine1",
      "Neck",
      "Head",
      "LeftShoulder",
      "LeftArm",
      "LeftForeArm",
      "RightShoulder",
      "RightArm",
      "RightForeArm",
      "LeftUpLeg",
      "LeftLeg",
      "RightUpLeg",
      "RightLeg",
    ]);
    root.traverse((o) => {
      for (const name of wanted) {
        if (this.bones.has(name as BoneName)) continue;
        const re = new RegExp(`^mixamorig:?${name}_\\d`);
        if (re.test(o.name)) this.bones.set(name as BoneName, o);
      }
    });

    if (this.holdsWeapon) {
      for (const [name, euler] of Object.entries(REST_POSE) as [BoneName, THREE.Euler][]) {
        const bone = this.bones.get(name);
        if (bone) bone.rotation.copy(euler);
      }
    }
  }

  private bone(name: BoneName): THREE.Object3D | undefined {
    return this.bones.get(name);
  }

  update(dt: number, moveAmount01: number, running: boolean): void {
    const speed = running ? 1.7 : 1.0;
    const walking = moveAmount01 > 0.05;

    if (walking) {
      this.cycleTime += dt * 6.5 * speed;
    } else {
      this.cycleTime += dt * 1.2;
    }
    this.breatheTime += dt;

    const walkBlend = THREE.MathUtils.clamp(moveAmount01 * 2, 0, 1);
    const swing = Math.sin(this.cycleTime);
    const swingOpp = Math.sin(this.cycleTime + Math.PI);

    const hips = this.bone("Hips");
    const spine = this.bone("Spine");
    const spine1 = this.bone("Spine1");
    const leftUpLeg = this.bone("LeftUpLeg");
    const rightUpLeg = this.bone("RightUpLeg");
    const leftLeg = this.bone("LeftLeg");
    const rightLeg = this.bone("RightLeg");
    const head = this.bone("Head");

    if (leftUpLeg) leftUpLeg.rotation.x = swing * 0.55 * walkBlend;
    if (rightUpLeg) rightUpLeg.rotation.x = swingOpp * 0.55 * walkBlend;
    if (leftLeg) leftLeg.rotation.x = Math.max(0, -swingOpp * 0.9) * walkBlend;
    if (rightLeg) rightLeg.rotation.x = Math.max(0, -swing * 0.9) * walkBlend;

    const breathe = Math.sin(this.breatheTime * 1.6) * 0.012 * (1 - walkBlend);
    if (hips) {
      hips.position.y = Math.abs(swing) * 0.03 * walkBlend;
      hips.rotation.z = swing * 0.05 * walkBlend;
    }
    if (spine) spine.rotation.y = swing * 0.04 * walkBlend + breathe;
    if (spine1) spine1.rotation.x = breathe * 0.5;
    if (head) head.rotation.y = swing * 0.02 * walkBlend;

    if (!this.holdsWeapon) return;
    // Keep a subtle counter-sway on the rifle-holding arms so they don't look
    // perfectly rigid while walking, without breaking the grip pose.
    const rightArm = this.bone("RightArm");
    const leftArm = this.bone("LeftArm");
    if (rightArm) rightArm.rotation.z = REST_POSE.RightArm!.z + swing * 0.04 * walkBlend;
    if (leftArm) leftArm.rotation.x = REST_POSE.LeftArm!.x + swingOpp * 0.04 * walkBlend;
  }
}
