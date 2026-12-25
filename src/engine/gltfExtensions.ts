import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

const EXTENSION_NAME = "KHR_materials_pbrSpecularGlossiness";

interface GLTFParser {
  json: {
    materials?: Array<{ extensions?: Record<string, unknown> }>;
  };
  assignTexture(
    materialParams: Record<string, unknown>,
    mapName: string,
    textureDef: unknown,
    colorSpace?: THREE.ColorSpace
  ): Promise<void>;
}

interface SpecGlossExtensionDef {
  diffuseFactor?: [number, number, number, number];
  diffuseTexture?: unknown;
  glossinessFactor?: number;
}

/**
 * Minimal reimplementation of the legacy KHR_materials_pbrSpecularGlossiness
 * extension (removed from three.js core years ago). Several Sketchfab
 * FBX->glTF conversions still emit it, and without this plugin those models
 * load with blank white materials since the loader has no idea what to do
 * with the extension's texture/factor data.
 */
class LegacySpecGlossExtension {
  name = EXTENSION_NAME;
  private parser: GLTFParser;

  constructor(parser: GLTFParser) {
    this.parser = parser;
  }

  private getExtension(materialIndex: number): SpecGlossExtensionDef | null {
    const def = this.parser.json.materials?.[materialIndex];
    const ext = def?.extensions?.[EXTENSION_NAME] as SpecGlossExtensionDef | undefined;
    return ext ?? null;
  }

  getMaterialType(materialIndex: number): typeof THREE.MeshStandardMaterial | null {
    return this.getExtension(materialIndex) ? THREE.MeshStandardMaterial : null;
  }

  extendMaterialParams(materialIndex: number, materialParams: Record<string, unknown>): Promise<unknown> {
    const ext = this.getExtension(materialIndex);
    if (!ext) return Promise.resolve();

    const pending: Promise<unknown>[] = [];
    const diffuse = ext.diffuseFactor ?? [1, 1, 1, 1];
    materialParams.color = new THREE.Color(diffuse[0], diffuse[1], diffuse[2]);
    materialParams.opacity = diffuse[3] ?? 1;
    materialParams.metalness = 0;
    materialParams.roughness = 1 - (ext.glossinessFactor ?? 1);

    if (ext.diffuseTexture) {
      pending.push(this.parser.assignTexture(materialParams, "map", ext.diffuseTexture, THREE.SRGBColorSpace));
    }
    return Promise.all(pending);
  }
}

export function createGLTFLoader(): GLTFLoader {
  const loader = new GLTFLoader();
  loader.register((parser) => new LegacySpecGlossExtension(parser as unknown as GLTFParser) as never);
  return loader;
}
