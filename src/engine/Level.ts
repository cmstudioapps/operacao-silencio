import * as THREE from "three";
import type { WallBox, DoorDef, EnemySpawn } from "./types";

const WALL_H = 3.4;
const WALL_T = 0.3;

type TexSet = {
  map: THREE.Texture;
  normalMap: THREE.Texture;
  roughnessMap: THREE.Texture;
  aoMap: THREE.Texture;
};

function loadTexSet(
  loader: THREE.TextureLoader,
  name: string,
  repeatX: number,
  repeatY: number
): TexSet {
  const base = `/textures/${name}/`;
  const mk = (file: string, srgb: boolean) => {
    const t = loader.load(base + file);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeatX, repeatY);
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  return {
    map: mk("diff.jpg", true),
    normalMap: mk("nor_gl.jpg", false),
    roughnessMap: mk("rough.jpg", false),
    aoMap: mk("ao.jpg", false),
  };
}

function materialFrom(tex: TexSet, roughnessScale = 1): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    map: tex.map,
    normalMap: tex.normalMap,
    roughnessMap: tex.roughnessMap,
    aoMap: tex.aoMap,
    roughness: roughnessScale,
    metalness: 0.05,
  });
}

export interface BuiltLevel {
  group: THREE.Group;
  walls: WallBox[];
  doors: DoorDef[];
  doorMeshes: Map<string, THREE.Object3D>;
  doorColliders: Map<string, WallBox>;
  enemySpawns: { house: EnemySpawn[]; lab: EnemySpawn[] };
  monsterSpawn: EnemySpawn;
  lights: THREE.Light[];
}

export function buildLevel(): BuiltLevel {
  const loader = new THREE.TextureLoader();
  const group = new THREE.Group();
  const lights: THREE.Light[] = [];

  const woodFloor = loadTexSet(loader, "wood_floor", 6, 10);
  const woodWall = loadTexSet(loader, "weathered_brown_planks", 4, 2);
  const concreteWall = loadTexSet(loader, "cracked_concrete_wall", 3, 2);
  const concreteFloor = loadTexSet(loader, "concrete_floor_worn_001", 6, 10);
  const metal = loadTexSet(loader, "rusty_metal_04", 3, 3);

  const matWoodWall = materialFrom(woodWall, 0.95);
  const matConcreteWall = materialFrom(concreteWall, 1);
  const matMetal = materialFrom(metal, 0.6);
  matMetal.metalness = 0.6;

  const walls: WallBox[] = [];
  const doorMeshes = new Map<string, THREE.Object3D>();

  function addWall(cx: number, cz: number, sx: number, sz: number, mat: THREE.Material) {
    walls.push({ cx, cz, sx, sz });
    const geo = new THREE.BoxGeometry(sx, WALL_H, sz);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(cx, WALL_H / 2, cz);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  }

  function addFloor(
    cx: number,
    cz: number,
    sx: number,
    sz: number,
    texSet: TexSet,
    repeatX: number,
    repeatZ: number
  ) {
    const map = texSet.map.clone();
    map.repeat.set(repeatX, repeatZ);
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.needsUpdate = true;
    const nmap = texSet.normalMap.clone();
    nmap.repeat.set(repeatX, repeatZ);
    nmap.wrapS = nmap.wrapT = THREE.RepeatWrapping;
    nmap.needsUpdate = true;
    const rmap = texSet.roughnessMap.clone();
    rmap.repeat.set(repeatX, repeatZ);
    rmap.wrapS = rmap.wrapT = THREE.RepeatWrapping;
    rmap.needsUpdate = true;

    const mat = new THREE.MeshStandardMaterial({ map, normalMap: nmap, roughnessMap: rmap, roughness: 1 });
    const geo = new THREE.PlaneGeometry(sx, sz);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(cx, 0, cz);
    mesh.receiveShadow = true;
    group.add(mesh);

    const ceil = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0x0b0b0b, roughness: 1 }));
    ceil.rotation.x = Math.PI / 2;
    ceil.position.set(cx, WALL_H, cz);
    group.add(ceil);
  }

  // ---------- Exterior porch (outdoor approach to the front door) ----------
  {
    const groundMat = new THREE.MeshStandardMaterial({ color: 0x15170f, roughness: 1 });
    const groundGeo = new THREE.PlaneGeometry(22, 14);
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(0, 0, -1);
    ground.receiveShadow = true;
    group.add(ground);
  }

  // ---------- Living room ----------
  addFloor(0, 12, 16, 12, woodFloor, 8, 6);
  addWall(-4.65, 6, 6.7, WALL_T, matWoodWall); // front wall left of door
  addWall(4.65, 6, 6.7, WALL_T, matWoodWall); // front wall right of door
  addWall(-8, 9, WALL_T, 6, matWoodWall); // west wall, z 6..12
  addWall(-8, 16.5, WALL_T, 3, matWoodWall); // west wall, z 15..18 (gap 12..15 = kitchen door)
  addWall(8, 9, WALL_T, 6, matWoodWall); // east wall, z 6..12
  addWall(8, 16.5, WALL_T, 3, matWoodWall); // east wall, z 15..18 (gap 12..15 = bedroom door)
  addWall(-5, 18, 6, WALL_T, matWoodWall); // north wall left of hallway
  addWall(5, 18, 6, WALL_T, matWoodWall); // north wall right of hallway

  // ---------- Kitchen (west side room) ----------
  addFloor(-11, 14, 6, 8, woodFloor, 3, 4);
  addWall(-14, 14, WALL_T, 8, matWoodWall);
  addWall(-11, 10, 6, WALL_T, matWoodWall);
  addWall(-11, 18, 6, WALL_T, matWoodWall);

  // ---------- Bedroom (east side room) ----------
  addFloor(11, 14, 6, 8, woodFloor, 3, 4);
  addWall(14, 14, WALL_T, 8, matWoodWall);
  addWall(11, 10, 6, WALL_T, matWoodWall);
  addWall(11, 18, 6, WALL_T, matWoodWall);

  // ---------- Hallway ----------
  addFloor(0, 21, 4, 6, woodFloor, 2, 3);
  addWall(-2, 21, WALL_T, 6, matWoodWall);
  addWall(2, 21, WALL_T, 6, matWoodWall);

  // ---------- Stairs transition corridor ----------
  addFloor(0, 29, 4, 10, woodFloor, 2, 5);
  addWall(-2, 29, WALL_T, 10, matWoodWall);
  addWall(2, 29, WALL_T, 10, matWoodWall);

  // ---------- Basement corridor ----------
  addFloor(0, 38, 4, 8, concreteFloor, 2, 4);
  addWall(-2, 38, WALL_T, 8, matConcreteWall);
  addWall(2, 38, WALL_T, 8, matConcreteWall);
  addWall(-6.75, 42, 10.5, WALL_T, matConcreteWall); // lab front wall, left of blast door
  addWall(6.75, 42, 10.5, WALL_T, matConcreteWall); // right of blast door

  // ---------- Lab room ----------
  addFloor(0, 53, 24, 22, concreteFloor, 10, 10);
  addWall(-12, 53, WALL_T, 22, matConcreteWall);
  addWall(12, 53, WALL_T, 22, matConcreteWall);
  addWall(0, 64, 24, WALL_T, matConcreteWall);

  // Lab props: crates/tables made of metal material for visual break-up.
  const propGeo = new THREE.BoxGeometry(1.4, 1, 1.4);
  const propPositions: [number, number][] = [
    [-7, 47], [7, 47], [-9, 55], [9, 58], [-4, 60], [4, 50],
  ];
  for (const [x, z] of propPositions) {
    const prop = new THREE.Mesh(propGeo, matMetal);
    prop.position.set(x, 0.5, z);
    prop.castShadow = true;
    prop.receiveShadow = true;
    group.add(prop);
  }

  // ---------- Doors ----------
  const doors: DoorDef[] = [
    { id: "front", cx: 0, cz: 6, axis: "x", width: 2.6, locked: false, label: "Arrombar porta" },
    { id: "kitchen", cx: -8, cz: 12.5, axis: "z", width: 5, locked: false, label: "Arrombar porta" },
    { id: "bedroom", cx: 8, cz: 12.5, axis: "z", width: 5, locked: false, label: "Arrombar porta" },
    { id: "lab", cx: 0, cz: 42, axis: "x", width: 3, locked: true, label: "Arrombar porta blindada" },
  ];

  const doorColliders = new Map<string, WallBox>();
  for (const d of doors) {
    const sx = d.axis === "x" ? d.width : WALL_T + 0.05;
    const sz = d.axis === "z" ? d.width : WALL_T + 0.05;
    const mat = d.id === "lab" ? matMetal : matWoodWall;
    const geo = new THREE.BoxGeometry(sx, WALL_H * 0.82, sz);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(d.cx, (WALL_H * 0.82) / 2, d.cz);
    mesh.castShadow = true;
    group.add(mesh);
    doorMeshes.set(d.id, mesh);
    const collider: WallBox = { cx: d.cx, cz: d.cz, sx, sz };
    walls.push(collider);
    doorColliders.set(d.id, collider);
  }

  // ---------- Lighting ----------
  const hemi = new THREE.HemisphereLight(0x2a2f3a, 0x0c0c0c, 0.35);
  group.add(hemi);
  lights.push(hemi);

  const moon = new THREE.DirectionalLight(0x8fa0c0, 0.5);
  moon.position.set(-6, 10, -4);
  moon.target.position.set(0, 0, 2);
  group.add(moon);
  group.add(moon.target);
  lights.push(moon);

  const lampSpots: [number, number, number, number][] = [
    [0, 12, 0xffb87a, 0.9],
    [-11, 14, 0xffb87a, 0.6],
    [11, 14, 0xffb87a, 0.6],
    [0, 21, 0xffb87a, 0.5],
    [0, 38, 0x6fa0ff, 0.5],
    [0, 48, 0x66ffcc, 0.8],
    [0, 58, 0x66ffcc, 0.8],
  ];
  for (const [x, z, color, intensity] of lampSpots) {
    const p = new THREE.PointLight(color, intensity * 6, 14, 2);
    p.position.set(x, 2.8, z);
    p.castShadow = false;
    group.add(p);
    lights.push(p);
  }

  const enemySpawns = {
    house: [
      { x: 2.5, z: 11, ry: Math.PI },
      { x: -11, z: 12.5, ry: Math.PI / 2 },
      { x: -11, z: 16, ry: -Math.PI / 2 },
      { x: 11, z: 12.5, ry: -Math.PI / 2 },
      { x: 11, z: 16, ry: Math.PI / 2 },
    ],
    lab: [
      { x: -7, z: 46, ry: Math.PI },
      { x: 7, z: 46, ry: Math.PI },
    ],
  };
  const monsterSpawn: EnemySpawn = { x: 0, z: 59, ry: Math.PI };

  return { group, walls, doors, doorMeshes, doorColliders, enemySpawns, monsterSpawn, lights };
}
