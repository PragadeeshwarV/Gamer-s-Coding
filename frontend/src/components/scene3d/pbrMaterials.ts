import * as THREE from 'three';

const textureCache = new Map<string, THREE.Texture>();
let sharedLoader: THREE.TextureLoader | null = null;

function getTextureLoader(): THREE.TextureLoader {
  if (!sharedLoader) {
    sharedLoader = new THREE.TextureLoader();
  }
  return sharedLoader;
}

function loadCachedTexture(url: string, isColorMap: boolean, repeatX: number, repeatY: number): THREE.Texture {
  const key = `${url}:${isColorMap ? 'srgb' : 'lin'}:${repeatX}:${repeatY}`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  const tex = getTextureLoader().load(url);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = isColorMap ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  textureCache.set(key, tex);
  return tex;
}

export interface PbrMaterialBundle {
  walnutDesk: THREE.MeshStandardMaterial;
  plasterWall: THREE.MeshStandardMaterial;
  brushedSteel: THREE.MeshStandardMaterial;
}

/**
 * Creates Three.js physically-based materials backed by local CC0 1.0 Poly Haven
 * 1K scanned maps (`american_walnut_veneer`, `painted_plaster_wall`, `blue_metal_plate`).
 * Textures fail softly to clean base colors when offline or headless without static files.
 */
export function createStudioPbrMaterials(): PbrMaterialBundle {
  const woodDiff = loadCachedTexture('/assets/materials/wood_diff.jpg', true, 2, 1);
  const woodNor = loadCachedTexture('/assets/materials/wood_nor.jpg', false, 2, 1);
  const woodRough = loadCachedTexture('/assets/materials/wood_rough.jpg', false, 2, 1);

  const plasterDiff = loadCachedTexture('/assets/materials/plaster_diff.jpg', true, 3, 2);
  const plasterNor = loadCachedTexture('/assets/materials/plaster_nor.jpg', false, 3, 2);
  const plasterRough = loadCachedTexture('/assets/materials/plaster_rough.jpg', false, 3, 2);

  const metalDiff = loadCachedTexture('/assets/materials/metal_diff.jpg', true, 2, 2);
  const metalNor = loadCachedTexture('/assets/materials/metal_nor.jpg', false, 2, 2);
  const metalRough = loadCachedTexture('/assets/materials/metal_rough.jpg', false, 2, 2);

  return {
    walnutDesk: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: woodDiff,
      normalMap: woodNor,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughnessMap: woodRough,
      roughness: 0.72,
      metalness: 0.04,
    }),
    plasterWall: new THREE.MeshStandardMaterial({
      color: 0xf6f4ee,
      map: plasterDiff,
      normalMap: plasterNor,
      normalScale: new THREE.Vector2(0.35, 0.35),
      roughnessMap: plasterRough,
      roughness: 0.92,
      metalness: 0.02,
    }),
    brushedSteel: new THREE.MeshStandardMaterial({
      color: 0xd4d6dc,
      map: metalDiff,
      normalMap: metalNor,
      normalScale: new THREE.Vector2(0.3, 0.3),
      roughnessMap: metalRough,
      roughness: 0.38,
      metalness: 0.82,
    }),
  };
}
