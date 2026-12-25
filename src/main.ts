import * as THREE from "three";
import { clone as cloneSkeleton } from "three/examples/jsm/utils/SkeletonUtils.js";
import "./style.css";

import { buildLevel } from "./engine/Level";
import { PlayerController } from "./engine/PlayerController";
import { Weapon } from "./engine/Weapon";
import { Doors } from "./engine/Doors";
import { Enemy } from "./engine/Enemy";
import { Monster } from "./engine/Monster";
import { HUD } from "./engine/HUD";
import { createGLTFLoader } from "./engine/gltfExtensions";
import { resumeAudio, playHitMarker, playPlayerHurt } from "./engine/audio";
import { TouchControls, isTouchDevice } from "./engine/TouchControls";
import { GamepadInput } from "./engine/GamepadInput";
import { CameraSequence } from "./engine/Cutscene";

function tintModel(model: THREE.Object3D, color: THREE.ColorRepresentation): void {
  model.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats) {
        if (m instanceof THREE.MeshStandardMaterial) m.color.multiply(new THREE.Color(color));
      }
    }
  });
}

const canvas = document.getElementById("scene") as HTMLCanvasElement;

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x05060a);
scene.fog = new THREE.FogExp2(0x05060a, 0.032);

const level = buildLevel();
scene.add(level.group);

const player = new PlayerController(canvas, level.walls, 0, 1, Math.PI);
scene.add(player.holder);

const weapon = new Weapon();
const doors = new Doors(level.doors, level.doorMeshes, level.doorColliders, level.walls);

const hud = new HUD();
const onTouchDevice = isTouchDevice();
const touchControls = onTouchDevice ? new TouchControls(player) : null;
const gamepadInput = new GamepadInput(player);
document.body.classList.toggle("touch-device", onTouchDevice);

const enemies: Enemy[] = [];
const enemiesRoot = new THREE.Group();
scene.add(enemiesRoot);

let monster: Monster | null = null;
const monsterRoot = new THREE.Group();
scene.add(monsterRoot);

let gameOver = false;
let victory = false;
let started = false;
let pendingDefeat = false;

// A camera used in place of the gameplay camera for cutscenes and dev
// inspection; whichever CameraSequence is active drives it each frame.
let overrideCamera: THREE.PerspectiveCamera | null = null;
let activeSequence: CameraSequence | null = null;

async function loadActors() {
  const loader = createGLTFLoader();
  const [operatorGltf, monsterGltf] = await Promise.all([
    loader.loadAsync("/models/swat_operator.glb"),
    loader.loadAsync("/models/wendigo.glb"),
  ]);

  const playerBody = cloneSkeleton(operatorGltf.scene) as THREE.Object3D;
  playerBody.rotation.y = Math.PI;
  tintModel(playerBody, 0x4a5a6a);
  player.setBody(playerBody);

  const handBone = player.getRightHandBone();
  if (handBone) await weapon.load(handBone);

  const allSpawns = [...level.enemySpawns.house, ...level.enemySpawns.lab];
  for (const spawn of allSpawns) {
    const instance = cloneSkeleton(operatorGltf.scene) as THREE.Object3D;
    tintModel(instance, 0x8a5a3a);
    const enemy = new Enemy(instance, spawn.x, spawn.z, spawn.ry);
    enemies.push(enemy);
    enemiesRoot.add(enemy.root);
  }

  const monsterInstance = cloneSkeleton(monsterGltf.scene) as THREE.Object3D;
  monster = new Monster(monsterInstance, level.monsterSpawn.x, level.monsterSpawn.z, level.monsterSpawn.ry);
  monsterRoot.add(monster.root);
}

player.onShoot = () => {
  if (!started || gameOver) return;
  if (!weapon.tryShoot()) return;

  const raycaster = new THREE.Raycaster();
  const origin = new THREE.Vector3();
  player.camera.getWorldPosition(origin);
  const dir = player.getForward();
  raycaster.set(origin, dir);
  raycaster.far = 60;

  const hits = raycaster.intersectObjects([level.group, enemiesRoot, monsterRoot], true);
  if (hits.length === 0) return;
  const hit = hits[0].object;
  if (hit.userData.enemy instanceof Enemy && hit.userData.enemy.hittable) {
    hit.userData.enemy.takeDamage(18);
    hud.flashHit();
    playHitMarker();
  } else if (hit.userData.monster instanceof Monster && hit.userData.monster.hittable) {
    hit.userData.monster.takeDamage(18);
    hud.flashHit();
    playHitMarker();
  }
};

player.onReload = () => {
  if (started && !gameOver) weapon.reload();
};

player.onInteract = () => {
  if (started && !gameOver) doors.breach(player.getPosition());
};

touchControls?.setVisible(false);
if (onTouchDevice) {
  document.getElementById("controls-hint")!.textContent =
    "Joystick esquerdo move · Arraste à direita mira · FOGO atira · AÇÃO interage/arromba";
}
window.addEventListener("gamepadconnected", () => {
  if (!onTouchDevice) {
    document.getElementById("controls-hint")!.textContent =
      "Analógico esquerdo move · Analógico direito mira · RT/R1 atira · A interage · X recarrega";
  }
});

function playIntroCutscene() {
  overrideCamera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.1, 200);
  hud.setCinematicBars(true);
  hud.showCaption("23:47 — PERÍMETRO DA CASA ABANDONADA", 3400);

  const seq = new CameraSequence(
    overrideCamera,
    [
      { pos: new THREE.Vector3(7, 5.5, -7), lookAt: new THREE.Vector3(0, 1.2, 6), duration: 3.2 },
      { pos: new THREE.Vector3(2.2, 2.2, 1.5), lookAt: new THREE.Vector3(0, 1.4, 5.5), duration: 2.6, fov: 42 },
    ],
    new THREE.Vector3(10, 9, -10),
    new THREE.Vector3(0, 1, 6)
  );
  activeSequence = seq;

  window.setTimeout(() => hud.showCaption("EQUIPE PERDEU CONTATO. VOCÊ SEGUE SOZINHO.", 3000), 3300);

  seq.onComplete = () => {
    activeSequence = null;
    overrideCamera = null;
    hud.setCinematicBars(false);
    if (onTouchDevice) touchControls?.setVisible(true);
    else player.requestLock();
    started = true;
  };
}

function playVictoryCutscene(monsterPos: THREE.Vector3) {
  overrideCamera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.1, 200);
  const startPos = new THREE.Vector3();
  player.camera.getWorldPosition(startPos);
  const lookAtTarget = monsterPos.clone().add(new THREE.Vector3(0, 1.2, 0));

  const orbitPos = monsterPos.clone().add(new THREE.Vector3(4.5, 2.6, 4.5));
  const seq = new CameraSequence(
    overrideCamera,
    [{ pos: orbitPos, lookAt: lookAtTarget, duration: 2.2, fov: 38 }],
    startPos,
    lookAtTarget
  );
  activeSequence = seq;
  hud.showCaption("AMEAÇA NEUTRALIZADA", 2600);

  seq.onComplete = () => {
    window.setTimeout(() => {
      activeSequence = null;
      overrideCamera = null;
      gameOver = true;
      hud.showEnd(true, "A criatura foi eliminada e o laboratório clandestino foi neutralizado.");
    }, 1400);
  };
}

hud.onStart(() => {
  resumeAudio();
  hud.hideStartScreen();
  playIntroCutscene();
});

hud.onRestart(() => {
  window.location.reload();
});

canvas.addEventListener("click", () => {
  if (started && !gameOver && !onTouchDevice) player.requestLock();
});

window.addEventListener("resize", () => {
  player.camera.aspect = window.innerWidth / window.innerHeight;
  player.camera.updateProjectionMatrix();
  if (overrideCamera) {
    overrideCamera.aspect = window.innerWidth / window.innerHeight;
    overrideCamera.updateProjectionMatrix();
  }
  renderer.setSize(window.innerWidth, window.innerHeight);
});

function updateObjective() {
  const houseEnemyCount = level.enemySpawns.house.length;
  const houseAlive = enemies.slice(0, houseEnemyCount).filter((e) => e.alive).length;
  if (monster && !monster.alive) {
    hud.setObjective("Ameaça eliminada.");
  } else if (monster && monster.aggro) {
    hud.setObjective("Elimine a criatura no laboratório.");
  } else if (player.getPosition().z > 40) {
    hud.setObjective("Avance pelo laboratório clandestino.");
  } else if (houseAlive > 0) {
    hud.setObjective("Elimine os suspeitos e avance pela casa.");
  } else {
    hud.setObjective("Localize a entrada do laboratório subterrâneo.");
  }
}

const clock = new THREE.Clock();

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, clock.getDelta());

  if (activeSequence) {
    activeSequence.update(dt);
  }

  if (started && !gameOver) {
    gamepadInput.update();
    player.update(dt);
    weapon.update(dt);
    doors.update(dt);

    const playerPos = player.getPosition();
    const eyeHeight = player.getEyeHeight();

    for (const enemy of enemies) {
      enemy.update(dt, playerPos, eyeHeight, level.walls, (dmg) => {
        player.takeDamage(dmg);
        hud.flashHurt();
        playPlayerHurt();
      });
    }

    if (monster) {
      monster.update(dt, playerPos, level.walls, (dmg) => {
        player.takeDamage(dmg);
        hud.flashHurt();
        playPlayerHurt();
      });
      if (!monster.alive && !victory) {
        victory = true;
        document.exitPointerLock();
        playVictoryCutscene(monster.root.position.clone());
      }
    }

    if (player.isDead && !pendingDefeat) {
      pendingDefeat = true;
      document.exitPointerLock();
      hud.setDeathFilter(true);
      window.setTimeout(() => {
        gameOver = true;
        hud.showEnd(false, "Sua equipe perdeu contato. A missão falhou.");
      }, 2200);
    }

    const nearbyDoor = doors.findNearby(playerPos);
    hud.showInteract(nearbyDoor?.label ?? null);

    hud.setHealth(player.health);
    hud.setAmmo(weapon.ammo, weapon.reserve);
    updateObjective();
  }

  renderer.render(scene, overrideCamera ?? player.camera);
}

loadActors().then(() => {
  animate();
});

// Dev-only free orbit camera, driven from the console, for inspecting the
// scene/characters from angles the gameplay camera can't reach. Shares
// overrideCamera with the real cutscenes above; don't call this mid-cutscene.
function orbitDebugCam(targetX: number, targetY: number, targetZ: number, yaw: number, pitch: number, dist: number) {
  if (!overrideCamera) {
    overrideCamera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.05, 200);
  }
  const target = new THREE.Vector3(targetX, targetY, targetZ);
  const offset = new THREE.Vector3(
    Math.sin(yaw) * Math.cos(pitch),
    Math.sin(pitch),
    Math.cos(yaw) * Math.cos(pitch)
  ).multiplyScalar(dist);
  overrideCamera.position.copy(target).add(offset);
  overrideCamera.lookAt(target);
  return "debug camera active";
}
function stopDebugCam() {
  overrideCamera = null;
  return "debug camera off";
}

(window as unknown as Record<string, unknown>).__debug = {
  scene,
  player,
  weapon,
  THREE,
  orbitDebugCam,
  stopDebugCam,
  getMonster: () => monster,
  forceStart: () => {
    activeSequence = null;
    overrideCamera = null;
    hud.setCinematicBars(false);
    started = true;
  },
};
