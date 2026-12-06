/**
 * Interior scenes. Each accessible building has a walkable, lit interior built
 * from its shared world definition: themed floors, walls, columns, furniture
 * and functional set pieces (bank vault, presidential podium, mall shops...).
 */
import * as THREE from 'three';
import { INTERIORS } from '../../shared/world.js';
import {
  marbleTexture,
  woodTexture,
  carpetTexture,
  screenTexture,
  flagTexture,
  concreteTexture,
  glowTexture,
} from './textures.js';

const cached = new Map();

function std(color, opts = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.7, metalness: 0.08, ...opts });
}

function box(w, h, d, material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

function cyl(rTop, rBot, h, material, x = 0, y = 0, z = 0, seg = 16) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, h, seg), material);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

function addProp(group, prop, theme) {
  const { kind, x, z, w, d, h, color } = prop;
  const y = 0;
  switch (kind) {
    case 'desk':
    case 'table': {
      const topMat = std(color || '#3b2f26', { roughness: 0.42 });
      group.add(box(w, 0.16, d, topMat, x, h - 0.08, z));
      const legMat = std('#1c1f24', { metalness: 0.5, roughness: 0.4 });
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          group.add(box(0.18, h - 0.16, 0.18, legMat, x + sx * (w / 2 - 0.3), (h - 0.16) / 2, z + sz * (d / 2 - 0.3)));
        }
      }
      break;
    }
    case 'chair':
      group.add(box(w, 0.12, d, std(color || '#1f2933', { roughness: 0.5 }), x, h * 0.55, z));
      group.add(box(w, h * 0.55, 0.14, std(color || '#1f2933'), x, h * 0.8, z - d / 2));
      break;
    case 'sofa':
      group.add(box(w, 0.5, d, std(color || '#2c3a4a', { roughness: 0.9 }), x, 0.35, z));
      group.add(box(w, 0.6, 0.28, std(color || '#2c3a4a', { roughness: 0.9 }), x, 0.72, z - d / 2 + 0.14));
      break;
    case 'podium':
      group.add(box(w, h, d, std(color || theme.accent, { metalness: 0.5, roughness: 0.35 }), x, h / 2, z));
      group.add(box(w * 1.1, 0.12, d * 1.2, std('#0c1016', { metalness: 0.4 }), x, h + 0.06, z));
      break;
    case 'throne': {
      const m = std(color || '#8d1f27', { roughness: 0.55, metalness: 0.2 });
      group.add(box(w, h * 0.5, d, m, x, h * 0.25, z));
      group.add(box(w, h * 0.9, 0.4, m, x, h * 0.5, z - d / 2));
      group.add(box(0.4, h * 0.35, d, std(theme.accent, { metalness: 0.8, roughness: 0.25 }), x - w / 2, h * 0.62, z));
      group.add(box(0.4, h * 0.35, d, std(theme.accent, { metalness: 0.8, roughness: 0.25 }), x + w / 2, h * 0.62, z));
      break;
    }
    case 'flag': {
      group.add(cyl(0.06, 0.06, h, std(theme.accent, { metalness: 0.85, roughness: 0.25 }), x, h / 2, z, 8));
      const flagMat = new THREE.MeshStandardMaterial({ map: flagTexture(), side: THREE.DoubleSide, roughness: 0.8 });
      const flag = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 2.1), flagMat);
      flag.position.set(x + 1.75, h - 1.2, z);
      flag.castShadow = true;
      group.add(flag);
      break;
    }
    case 'screen': {
      const mat = new THREE.MeshStandardMaterial({
        map: screenTexture(theme.accent),
        emissive: new THREE.Color(theme.accent),
        emissiveMap: screenTexture(theme.accent),
        emissiveIntensity: 1.1,
        roughness: 0.35,
      });
      const panel = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
      panel.position.set(x, h / 2 + 2.4, z);
      group.add(panel);
      group.add(box(w + 0.4, h + 0.4, 0.16, std('#0a0d12', { metalness: 0.6 }), x, h / 2 + 2.4, z - 0.1));
      break;
    }
    case 'plant': {
      group.add(cyl(w * 0.35, w * 0.28, h * 0.3, std('#2a2a2a', { roughness: 0.9 }), x, h * 0.15, z, 12));
      const leaf = std(color || '#2f6b3a', { roughness: 0.95 });
      for (let i = 0; i < 5; i += 1) {
        const s = new THREE.Mesh(new THREE.SphereGeometry(w * 0.3, 10, 8), leaf);
        s.position.set(x + Math.cos(i) * w * 0.2, h * 0.45 + i * 0.18, z + Math.sin(i) * w * 0.2);
        s.castShadow = true;
        group.add(s);
      }
      break;
    }
    case 'light': {
      const mat = new THREE.MeshStandardMaterial({
        color: '#fff4d8',
        emissive: new THREE.Color(color || '#ffe9c2'),
        emissiveIntensity: 1.6,
        roughness: 0.4,
      });
      group.add(box(w, h, d, mat, x, theme.ceil - 0.4, z));
      break;
    }
    case 'teller': {
      group.add(box(w, h, d, std(color || '#3a3630', { roughness: 0.5 }), x, h / 2, z));
      group.add(box(w, 1.3, 0.08, new THREE.MeshStandardMaterial({ color: '#a8c8e0', transparent: true, opacity: 0.28, roughness: 0.1, metalness: 0.2 }), x, h + 0.65, z + d / 2));
      group.add(box(w, 0.1, 0.3, std(theme.accent, { metalness: 0.8 }), x, h + 1.35, z + d / 2));
      break;
    }
    case 'vault': {
      const steel = std(color || '#6b6f74', { metalness: 0.85, roughness: 0.3 });
      group.add(box(w, h, d, steel, x, h / 2, z));
      const door = cyl(h * 0.4, h * 0.4, 0.6, std('#8d949c', { metalness: 0.95, roughness: 0.2 }), x, h * 0.5, z + d / 2 + 0.2, 24);
      door.rotation.x = Math.PI / 2;
      group.add(door);
      group.add(cyl(0.2, 0.2, 0.9, std(theme.accent, { metalness: 0.9 }), x + 0.8, h * 0.5, z + d / 2 + 0.45, 12).rotateX(Math.PI / 2));
      break;
    }
    case 'bar': {
      group.add(box(w, h, d, std(color || '#6b4a2f', { roughness: 0.35 }), x, h / 2, z));
      group.add(box(w + 0.6, 0.14, d + 0.6, std('#d9c9a8', { roughness: 0.3 }), x, h + 0.07, z));
      for (let i = 0; i < 6; i += 1) {
        group.add(cyl(0.08, 0.08, 0.42, std(i % 2 ? '#7fbf9a' : '#c98b3a', { metalness: 0.3, roughness: 0.2 }), x - w / 2 + 1.4 + i * 1.5, h + 0.34, z - d / 4, 8));
      }
      break;
    }
    case 'shopfront': {
      group.add(box(w, h, d * 0.5, std(color || '#3f5d72', { roughness: 0.5 }), x, h / 2, z - d * 0.25));
      group.add(box(w * 0.92, h * 0.8, 0.14, new THREE.MeshStandardMaterial({ color: '#9fd0e8', transparent: true, opacity: 0.24, roughness: 0.05, metalness: 0.3 }), x, h * 0.45, z + d * 0.22));
      const sign = new THREE.Mesh(
        new THREE.PlaneGeometry(w * 0.7, 1.3),
        new THREE.MeshStandardMaterial({ color: theme.accent, emissive: new THREE.Color(theme.accent), emissiveIntensity: 1.5 }),
      );
      sign.position.set(x, h + 0.9, z + d * 0.24);
      group.add(sign);
      break;
    }
    case 'bed':
      group.add(box(w, 0.5, d, std('#20262e', { roughness: 0.8 }), x, 0.3, z));
      group.add(box(w, 0.22, d * 0.92, std(color || '#e8e4dc', { roughness: 0.95 }), x, 0.62, z));
      group.add(box(w, 0.7, 0.24, std('#2a3038'), x, 0.55, z - d / 2));
      break;
    case 'fountain': {
      group.add(cyl(w / 2, w / 2.2, 0.9, std('#8b8f95', { roughness: 0.6 }), x, 0.45, z, 20));
      const water = new THREE.Mesh(
        new THREE.CylinderGeometry(w / 2 - 0.3, w / 2 - 0.3, 0.12, 20),
        new THREE.MeshStandardMaterial({ color: '#3fa8d8', metalness: 0.4, roughness: 0.1, transparent: true, opacity: 0.8 }),
      );
      water.position.set(x, 0.92, z);
      group.add(water);
      group.add(cyl(0.3, 0.5, 2.2, std('#9aa0a6', { roughness: 0.5 }), x, 1.6, z, 12));
      break;
    }
    case 'dj': {
      group.add(box(w, h, d, std('#12151b', { metalness: 0.5, roughness: 0.4 }), x, h / 2, z));
      const leds = new THREE.MeshStandardMaterial({ color: '#ff2d95', emissive: new THREE.Color('#ff2d95'), emissiveIntensity: 2.2 });
      group.add(box(w * 0.9, 0.16, 0.1, leds, x, h * 0.9, z + d / 2));
      break;
    }
    case 'dancefloor': {
      const tiles = 4;
      for (let i = 0; i < tiles; i += 1) {
        for (let j = 0; j < tiles; j += 1) {
          const c = (i + j) % 2 ? '#39d0a0' : '#ff2d95';
          const m = new THREE.MeshStandardMaterial({ color: c, emissive: new THREE.Color(c), emissiveIntensity: 0.7, roughness: 0.3, metalness: 0.2 });
          group.add(box(w / tiles - 0.2, 0.12, d / tiles - 0.2, m, x - w / 2 + (i + 0.5) * (w / tiles), 0.08, z - d / 2 + (j + 0.5) * (d / tiles)));
        }
      }
      break;
    }
    case 'art': {
      const frame = std('#1a1a1a', { metalness: 0.5, roughness: 0.4 });
      group.add(box(w, h, 0.14, frame, x, h / 2 + 2, z));
      const canvas = new THREE.Mesh(
        new THREE.PlaneGeometry(w * 0.86, h * 0.86),
        new THREE.MeshStandardMaterial({ color: color || '#c9a24d', roughness: 0.8 }),
      );
      canvas.position.set(x, h / 2 + 2, z + 0.08);
      group.add(canvas);
      break;
    }
    case 'elevator': {
      const steel = std('#8d949c', { metalness: 0.9, roughness: 0.25 });
      group.add(box(w, h, d, steel, x, h / 2, z));
      group.add(box(w * 0.8, h * 0.9, 0.12, std('#c9d2da', { metalness: 0.8, roughness: 0.2 }), x, h / 2, z + d / 2 + 0.05));
      const ind = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.5), new THREE.MeshStandardMaterial({ color: '#ffb347', emissive: new THREE.Color('#ffb347'), emissiveIntensity: 2 }));
      ind.position.set(x, h + 0.6, z + d / 2 + 0.1);
      group.add(ind);
      break;
    }
    case 'escalator': {
      const m = std('#5a636d', { metalness: 0.7, roughness: 0.35 });
      const ramp = box(w, 0.2, d, m, x, 0.4, z);
      ramp.rotation.x = -0.24;
      group.add(ramp);
      break;
    }
    case 'cells': {
      const bars = std('#6d737a', { metalness: 0.85, roughness: 0.3 });
      group.add(box(w, h, 0.14, bars, x, h / 2, z));
      for (let i = 0; i < Math.floor(w / 0.7); i += 1) {
        group.add(box(0.08, h, 0.08, bars, x - w / 2 + 0.35 + i * 0.7, h / 2, z + 0.12));
      }
      break;
    }
    default: {
      group.add(box(w, h, d, std(color || '#3a4250', { roughness: 0.7 }), x, h / 2, z));
    }
  }
}

export function buildInterior(id) {
  if (cached.has(id)) return cached.get(id);
  const def = INTERIORS[id];
  if (!def) return null;

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(def.wall, 0.012);
  const group = new THREE.Group();
  scene.add(group);

  const hw = def.w / 2;
  const hd = def.d / 2;
  const theme = { accent: def.accent, ceil: def.h, wall: def.wall, floor: def.floor };

  const floorMap = def.floor.startsWith('#2') || def.floor.startsWith('#1') ? concreteTexture(def.floor) : marbleTexture(def.floor);
  const floorMat = new THREE.MeshStandardMaterial({ map: floorMap, color: def.floor, roughness: 0.32, metalness: 0.12 });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(def.w, def.d), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  group.add(floor);

  const carpet = new THREE.Mesh(
    new THREE.PlaneGeometry(def.w * 0.66, def.d * 0.6),
    new THREE.MeshStandardMaterial({ map: carpetTexture(def.carpet || '#4a1f22'), color: def.carpet || '#4a1f22', roughness: 0.95 }),
  );
  carpet.rotation.x = -Math.PI / 2;
  carpet.position.y = 0.02;
  carpet.receiveShadow = true;
  group.add(carpet);

  const ceilMat = new THREE.MeshStandardMaterial({ color: '#e8e6e1', roughness: 0.95 });
  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(def.w, def.d), ceilMat);
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.y = def.h;
  group.add(ceiling);

  const wallMat = new THREE.MeshStandardMaterial({ color: def.wall, roughness: 0.85 });
  const accentMat = new THREE.MeshStandardMaterial({ color: def.accent, metalness: 0.6, roughness: 0.3 });
  const wallH = def.h;
  group.add(box(def.w, wallH, 1.2, wallMat, 0, wallH / 2, -hd));
  group.add(box(def.w, wallH, 1.2, wallMat, 0, wallH / 2, hd));
  group.add(box(1.2, wallH, def.d, wallMat, -hw, wallH / 2, 0));
  group.add(box(1.2, wallH, def.d, wallMat, hw, wallH / 2, 0));
  // wainscot trim
  group.add(box(def.w - 2, 0.5, 0.14, accentMat, 0, 1.4, -hd + 0.7));
  group.add(box(0.14, 0.5, def.d - 2, accentMat, -hw + 0.7, 1.4, 0));

  if (def.columns) {
    const colMat = new THREE.MeshStandardMaterial({ map: marbleTexture('#e6e0d2'), color: '#efe9dc', roughness: 0.35 });
    for (let i = -2; i <= 2; i += 1) {
      for (const sz of [-1, 1]) {
        group.add(cyl(0.9, 1.0, def.h, colMat, i * (def.w / 5.4), def.h / 2, sz * (hd - 6), 18));
      }
    }
  }

  for (const prop of def.props || []) addProp(group, prop, theme);

  // Doorway + exit marker
  const exitZ = def.exit?.z ?? hd - 1;
  const exitX = def.exit?.x ?? 0;
  const doorMat = new THREE.MeshStandardMaterial({ color: '#0a0f14', emissive: new THREE.Color(def.accent), emissiveIntensity: 0.35, roughness: 0.4 });
  group.add(box(7, 6.4, 0.4, doorMat, exitX, 3.2, exitZ));
  const glow = new THREE.Mesh(
    new THREE.PlaneGeometry(5, 2),
    new THREE.MeshBasicMaterial({ map: glowTexture(), color: def.accent, transparent: true, opacity: 0.7, depthWrite: false }),
  );
  glow.rotation.x = -Math.PI / 2;
  glow.position.set(exitX, 0.05, exitZ);
  group.add(glow);

  // Lighting
  const hemi = new THREE.HemisphereLight('#dfe8f2', '#3a3226', 0.9);
  scene.add(hemi);
  const key = new THREE.DirectionalLight('#fff2dc', 1.5);
  key.position.set(def.w * 0.2, def.h * 1.2, def.d * 0.2);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.camera.left = -hw;
  key.shadow.camera.right = hw;
  key.shadow.camera.top = hd;
  key.shadow.camera.bottom = -hd;
  scene.add(key);
  const fill = new THREE.PointLight(def.accent, 22, def.w, 2);
  fill.position.set(0, def.h * 0.7, 0);
  scene.add(fill);

  const result = {
    scene,
    group,
    id,
    name: def.name,
    spawn: { x: def.spawn?.x ?? 0, z: def.spawn?.z ?? hd - 8 },
    exit: { x: exitX, z: exitZ },
    update(dt) {
      fill.intensity = 18 + Math.sin(performance.now() * 0.001) * 2;
    },
  };
  cached.set(id, result);
  return result;
}
