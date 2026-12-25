export interface WallBox {
  cx: number;
  cz: number;
  sx: number;
  sz: number;
}

export interface DoorDef {
  id: string;
  cx: number;
  cz: number;
  /** 'x' = door slides/swings spanning along X (wall runs along X, door faces +/-Z), 'z' = spans along Z */
  axis: "x" | "z";
  width: number;
  locked: boolean;
  label: string;
}

export interface EnemySpawn {
  x: number;
  z: number;
  ry: number;
}
