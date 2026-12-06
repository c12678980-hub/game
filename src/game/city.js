/**
 * World renderer: districts, road grid, landmark architecture, coastline,
 * mountains, vegetation, street furniture and a full dynamic sky with
 * day/night and weather. Everything is generated from the shared world
 * definition so the client matches the server exactly.
 */
import * as THREE from 'three';
import {
  WORLD,
  DISTRICTS,
  ROADS,
  BUILDINGS,
  PARKS,
  AIRPORT,
  DOCKS,
  GRID_X,
  GRID_Z,
} from '../../shared/world.js';
import {
  asphaltTexture,
  concreteTexture,
  grassTexture,
  sandTexture,
  rockTexture,
  facadeTexture,
  waterNormalTexture,
  cloudTexture,
} from './textures.js';

const COLOR = {
  day: new THREE.Color('#87b7e8'),
  dusk: new THREE.Color('#e8a06a'),
  night: new THREE.Color('#0a1220'),
};

function roadLineTexture() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 64, 256);
  ctx.fillStyle = 'rgba(240,236,220,0.85)';
  ctx.fillRect(4, 0, 4, 256);
  ctx.fillRect(56, 0, 4, 256);
  for (let y = 0; y < 256; y += 64) ctx.fillRect(30, y, 4, 34);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function runwayTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#1e2126';
  ctx.fillRect(0, 0, 128, 512);
  ctx.fillStyle = '#d8d5cc';
  for (let y = 20; y < 512; y += 90) ctx.fillRect(60, y, 8, 48);
  ctx.fillRect(10, 0, 5, 512);
  ctx.fillRect(113, 0, 5, 512);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Yield one animation frame so the browser can paint and stay responsive. */
const yieldFrame = () =>
  new Promise((resolve) => {
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => resolve());
    else setTimeout(resolve, 0);
  });

const PHASE_T0 = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
let phaseStart = PHASE_T0();
const phaseMark = (name) => {
  const now = PHASE_T0();
  if (typeof console !== 'undefined') console.log('BUILD_PHASE', name, Math.round(now - phaseStart));
  phaseStart = now;
};

export async function buildCity() {
  phaseStart = PHASE_T0();
  const group = new THREE.Group();
  const windowMaterials = [];
  const lampMaterials = [];
  const animated = [];
  const facadeCache = new Map();

  /* ------------------------------- sky ------------------------------- */
  const skyGeo = new THREE.SphereGeometry(2600, 32, 20);
  const skyMat = new THREE.ShaderMaterial({
    uniforms: {
      topColor: { value: new THREE.Color('#2b5d9e') },
      bottomColor: { value: new THREE.Color('#cfe3f5') },
      sunPos: { value: new THREE.Vector3(0, 1, 0) },
      sunColor: { value: new THREE.Color('#ffe6b8') },
      haze: { value: 0.55 },
    },
    vertexShader: `
      varying vec3 vWorld;
      void main() {
        vWorld = normalize((modelMatrix * vec4(position, 1.0)).xyz);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 topColor; uniform vec3 bottomColor; uniform vec3 sunColor;
      uniform vec3 sunPos; uniform float haze;
      varying vec3 vWorld;
      void main() {
        float h = clamp(vWorld.y * 1.35 + 0.15, 0.0, 1.0);
        vec3 col = mix(bottomColor, topColor, pow(h, 0.75));
        float sun = pow(max(dot(normalize(vWorld), normalize(sunPos)), 0.0), 220.0);
        float glow = pow(max(dot(normalize(vWorld), normalize(sunPos)), 0.0), 8.0);
        col += sunColor * (sun * 2.4 + glow * 0.35);
        col = mix(col, bottomColor, haze * 0.18 * (1.0 - h));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
    side: THREE.BackSide,
    depthWrite: false,
  });
  const sky = new THREE.Mesh(skyGeo, skyMat);
  group.add(sky);

  const starGeo = new THREE.BufferGeometry();
  const starPos = new Float32Array(1600 * 3);
  for (let i = 0; i < 1600; i += 1) {
    const v = new THREE.Vector3().randomDirection().multiplyScalar(2300);
    starPos[i * 3] = v.x;
    starPos[i * 3 + 1] = Math.abs(v.y) + 80;
    starPos[i * 3 + 2] = v.z;
  }
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  const starMat = new THREE.PointsMaterial({ color: '#ffffff', size: 3.2, transparent: true, opacity: 0, depthWrite: false });
  const stars = new THREE.Points(starGeo, starMat);
  group.add(stars);

  const sunMesh = new THREE.Mesh(
    new THREE.SphereGeometry(34, 20, 16),
    new THREE.MeshBasicMaterial({ color: '#fff2cf', fog: false }),
  );
  group.add(sunMesh);
  const moonMesh = new THREE.Mesh(
    new THREE.SphereGeometry(20, 18, 14),
    new THREE.MeshBasicMaterial({ color: '#dfe8ff', fog: false }),
  );
  group.add(moonMesh);

  // clouds
  const cloudTex = cloudTexture();
  const clouds = new THREE.Group();
  for (let i = 0; i < 22; i += 1) {
    const mat = new THREE.MeshBasicMaterial({ map: cloudTex, transparent: true, opacity: 0.42, depthWrite: false, fog: false });
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(700 + Math.random() * 500, 300 + Math.random() * 200), mat);
    plane.position.set((Math.random() - 0.5) * 3600, 300 + Math.random() * 180, (Math.random() - 0.5) * 3600);
    plane.rotation.x = -Math.PI / 2;
    plane.rotation.z = Math.random() * Math.PI;
    clouds.add(plane);
  }
  group.add(clouds);

  /* ------------------------------ ground ----------------------------- */
  const grass = new THREE.Mesh(
    new THREE.PlaneGeometry(WORLD.groundSize, 3000),
    new THREE.MeshStandardMaterial({ map: grassTexture(), color: '#4a5c3a', roughness: 1 }),
  );
  grass.rotation.x = -Math.PI / 2;
  grass.position.set(0, 0, -900);
  grass.receiveShadow = true;
  group.add(grass);

  const sand = new THREE.Mesh(
    new THREE.PlaneGeometry(WORLD.groundSize, WORLD.oceanZ - WORLD.beachZ),
    new THREE.MeshStandardMaterial({ map: sandTexture(), color: '#c8b48d', roughness: 1 }),
  );
  sand.rotation.x = -Math.PI / 2;
  sand.position.set(0, 0.04, (WORLD.beachZ + WORLD.oceanZ) / 2);
  sand.receiveShadow = true;
  group.add(sand);

  const waterNormal = waterNormalTexture();
  const water = new THREE.Mesh(
    new THREE.PlaneGeometry(9000, 9000),
    new THREE.MeshStandardMaterial({
      color: '#123c50',
      metalness: 0.72,
      roughness: 0.16,
      normalMap: waterNormal,
      normalScale: new THREE.Vector2(0.5, 0.5),
    }),
  );
  water.rotation.x = -Math.PI / 2;
  water.position.set(0, -0.85, 400);
  group.add(water);
  animated.push((dt) => {
    waterNormal.offset.x += dt * 0.012;
    waterNormal.offset.y += dt * 0.008;
  });

  // district ground tints
  phaseMark('sky+terrain');
  await yieldFrame();
  for (const d of DISTRICTS) {
    const isUrban = !['countryside', 'hills'].includes(d.id);
    const tex = isUrban ? concreteTexture(d.ground) : grassTexture();
    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      color: d.ground,
      roughness: isUrban ? 0.9 : 1,
      transparent: true,
      opacity: isUrban ? 0.85 : 0.55,
    });
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(d.x1 - d.x0, d.z1 - d.z0), mat);
    plane.rotation.x = -Math.PI / 2;
    plane.position.set((d.x0 + d.x1) / 2, 0.02, (d.z0 + d.z1) / 2);
    plane.receiveShadow = true;
    group.add(plane);
  }

  /* ------------------------------- roads ----------------------------- */
  const asphalt = asphaltTexture();
  const lineTex = roadLineTexture();
  const sidewalkMat = new THREE.MeshStandardMaterial({ map: concreteTexture('#5c6068'), color: '#6a6f78', roughness: 0.92 });

  for (const road of ROADS) {
    const map = asphalt.clone();
    map.needsUpdate = true;
    map.repeat.set(Math.max(1, road.w / 14), Math.max(1, road.d / 14));
    const roadMat = new THREE.MeshStandardMaterial({ map, color: '#454b54', roughness: 0.86, metalness: 0.05 });
    const surface = new THREE.Mesh(new THREE.PlaneGeometry(road.w, road.d), roadMat);
    surface.rotation.x = -Math.PI / 2;
    surface.position.set(road.x, 0.05, road.z);
    surface.receiveShadow = true;
    group.add(surface);

    const lmap = lineTex.clone();
    lmap.needsUpdate = true;
    const horizontal = road.axis === 'x';
    if (horizontal) lmap.rotation = Math.PI / 2;
    lmap.center.set(0.5, 0.5);
    lmap.repeat.set(1, Math.max(1, Math.max(road.w, road.d) / 18));
    const lines = new THREE.Mesh(
      new THREE.PlaneGeometry(road.w, road.d),
      new THREE.MeshBasicMaterial({ map: lmap, transparent: true, opacity: 0.55, depthWrite: false }),
    );
    lines.rotation.x = -Math.PI / 2;
    lines.position.set(road.x, 0.09, road.z);
    group.add(lines);

    const walk = new THREE.Mesh(new THREE.BoxGeometry(road.w + 13, 0.22, road.d + 13), sidewalkMat);
    walk.position.set(road.x, 0.06, road.z);
    walk.receiveShadow = true;
    group.add(walk);
  }

  /* ----------------------------- buildings --------------------------- */
  const roofMat = new THREE.MeshStandardMaterial({ color: '#2a2f36', roughness: 0.9, metalness: 0.15 });
  const antennaMat = new THREE.MeshStandardMaterial({ color: '#8d949c', metalness: 0.9, roughness: 0.3 });

  phaseMark('districts+roads');
  let builtCount = 0;
  for (const b of BUILDINGS) {
    // Chunk the heaviest stage so a big city never freezes the tab.
    if (++builtCount % 12 === 0) await yieldFrame();
    const floors = Math.max(2, Math.min(26, Math.round(b.h / 3.4)));
    const bays = Math.max(3, Math.min(9, Math.round(b.w / 5)));
    const key = `${b.kind}|${b.color}|${floors}|${bays}`;
    let fac = facadeCache.get(key);
    if (!fac) {
      fac = facadeTexture(b.kind, b.color, floors, bays);
      facadeCache.set(key, fac);
    }
    const material = new THREE.MeshStandardMaterial({
      map: fac.map,
      emissiveMap: fac.emissiveMap,
      emissive: new THREE.Color('#ffdca8'),
      emissiveIntensity: 0,
      color: '#ffffff',
      roughness: b.kind === 'tower' || b.kind === 'airport' ? 0.42 : 0.72,
      metalness: b.kind === 'tower' ? 0.34 : 0.1,
    });
    windowMaterials.push(material);

    const mesh = new THREE.Mesh(new THREE.BoxGeometry(b.w, b.h, b.d), material);
    mesh.position.set(b.x, b.h / 2, b.z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);

    // roof
    const roof = new THREE.Mesh(new THREE.BoxGeometry(b.w + 1.2, 1.4, b.d + 1.2), roofMat);
    roof.position.set(b.x, b.h + 0.6, b.z);
    roof.castShadow = true;
    group.add(roof);

    if (b.h > 70) {
      const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 1.4, Math.min(30, b.h * 0.16), 8), antennaMat);
      spire.position.set(b.x, b.h + Math.min(15, b.h * 0.08), b.z);
      group.add(spire);
      const beacon = new THREE.Mesh(
        new THREE.SphereGeometry(1.1, 10, 8),
        new THREE.MeshStandardMaterial({ color: '#ff2b3a', emissive: new THREE.Color('#ff2b3a'), emissiveIntensity: 2.4 }),
      );
      beacon.position.set(b.x, b.h + Math.min(30, b.h * 0.16) + 1, b.z);
      group.add(beacon);
      animated.push((dt, t) => {
        beacon.material.emissiveIntensity = 1.2 + Math.sin(t * 2.4) * 1.1;
      });
    }

    // ground-floor colonnade / entrance for landmark buildings
    if (b.landmark) {
      const accent = new THREE.MeshStandardMaterial({ color: '#c8a24a', metalness: 0.75, roughness: 0.3 });
      const canopy = new THREE.Mesh(new THREE.BoxGeometry(b.w * 0.42, 0.5, 5), accent);
      canopy.position.set(b.x, 5.4, b.z + b.d / 2 + 2.2);
      group.add(canopy);
      for (const sx of [-1, 1]) {
        const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 5.4, 10), accent);
        pillar.position.set(b.x + sx * (b.w * 0.2), 2.7, b.z + b.d / 2 + 2.2);
        group.add(pillar);
      }
    }

    // special landmark details
    addLandmarkDetail(group, b, animated, lampMaterials);
  }

  /* ------------------------- airport + marina ------------------------ */
  const rw = AIRPORT.runway;
  const rwMap = runwayTexture();
  rwMap.repeat.set(1, rw.d / 40);
  const runway = new THREE.Mesh(
    new THREE.PlaneGeometry(rw.w, rw.d),
    new THREE.MeshStandardMaterial({ map: rwMap, color: '#33373d', roughness: 0.9 }),
  );
  runway.rotation.x = -Math.PI / 2;
  runway.position.set(rw.x, 0.07, rw.z);
  runway.receiveShadow = true;
  group.add(runway);

  const apron = new THREE.Mesh(
    new THREE.PlaneGeometry(AIRPORT.apron.w, AIRPORT.apron.d),
    new THREE.MeshStandardMaterial({ map: concreteTexture('#4c5158'), color: '#585d65', roughness: 0.9 }),
  );
  apron.rotation.x = -Math.PI / 2;
  apron.position.set(AIRPORT.apron.x, 0.06, AIRPORT.apron.z);
  apron.receiveShadow = true;
  group.add(apron);

  const towerBase = new THREE.Mesh(new THREE.CylinderGeometry(6, 8, AIRPORT.tower.h, 12), concreteTexture('#d5dae0'));
  towerBase.position.set(AIRPORT.tower.x, AIRPORT.tower.h / 2, AIRPORT.tower.z);
  towerBase.castShadow = true;
  group.add(towerBase);
  const cab = new THREE.Mesh(
    new THREE.CylinderGeometry(11, 9, 7, 12),
    new THREE.MeshStandardMaterial({ color: '#1d3348', metalness: 0.4, roughness: 0.18, transparent: true, opacity: 0.85 }),
  );
  cab.position.set(AIRPORT.tower.x, AIRPORT.tower.h + 3, AIRPORT.tower.z);
  group.add(cab);
  const beacon = new THREE.Mesh(
    new THREE.SphereGeometry(1.4, 12, 8),
    new THREE.MeshStandardMaterial({ color: '#39d0a0', emissive: new THREE.Color('#39d0a0'), emissiveIntensity: 2 }),
  );
  beacon.position.set(AIRPORT.tower.x, AIRPORT.tower.h + 8, AIRPORT.tower.z);
  group.add(beacon);
  animated.push((dt, t) => {
    beacon.material.emissiveIntensity = 1 + Math.sin(t * 1.6) * 0.9;
  });

  phaseMark('buildings');
  await yieldFrame();
  const dockMat = new THREE.MeshStandardMaterial({ color: '#6b5439', roughness: 0.85 });
  for (const d of DOCKS) {
    const dock = new THREE.Mesh(new THREE.BoxGeometry(d.w, 1.1, d.d), dockMat);
    dock.position.set(d.x, 0.35, d.z);
    dock.receiveShadow = true;
    group.add(dock);
    for (let i = 0; i < 4; i += 1) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 3.4, 8), dockMat);
      post.position.set(d.x + (i % 2 ? 1 : -1) * (d.w / 2 - 1), 0.9, d.z + (i < 2 ? -1 : 1) * (d.d / 2 - 2));
      group.add(post);
    }
  }

  /* --------------------------- mountains ----------------------------- */
  const rock = rockTexture();
  for (let i = 0; i < 26; i += 1) {
    const radius = 120 + Math.random() * 180;
    const height = 180 + Math.random() * 340;
    const cone = new THREE.Mesh(
      new THREE.ConeGeometry(radius, height, 7 + Math.floor(Math.random() * 4)),
      new THREE.MeshStandardMaterial({ map: rock, color: '#4a5248', roughness: 1, flatShading: true }),
    );
    cone.position.set(-1800 + i * 145 + Math.random() * 60, height / 2 - 8, WORLD.mountainZ - Math.random() * 380);
    cone.rotation.y = Math.random() * Math.PI;
    cone.receiveShadow = true;
    group.add(cone);
  }

  /* -------------------------- vegetation ----------------------------- */
  const treeCount = 420;
  const trunkGeo = new THREE.CylinderGeometry(0.5, 0.8, 6, 6);
  const trunkMat = new THREE.MeshStandardMaterial({ color: '#3d2c1d', roughness: 0.95 });
  const leafGeo = new THREE.SphereGeometry(3.6, 8, 6);
  const leafMat = new THREE.MeshStandardMaterial({ color: '#2c4a2a', roughness: 0.95, flatShading: true });
  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
  const leaves = new THREE.InstancedMesh(leafGeo, leafMat, treeCount);
  leaves.castShadow = true;
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const scl = new THREE.Vector3();
  const pos = new THREE.Vector3();
  let ti = 0;

  const plantTree = (x, z, scale = 1) => {
    if (ti >= treeCount) return;
    const s = scale * (0.8 + Math.random() * 0.8);
    pos.set(x, 3 * s, z);
    scl.set(s, s, s);
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.random() * Math.PI);
    m4.compose(pos, q, scl);
    trunks.setMatrixAt(ti, m4);
    pos.set(x, 7.6 * s, z);
    scl.set(s * (0.8 + Math.random() * 0.5), s * (0.9 + Math.random() * 0.6), s * (0.8 + Math.random() * 0.5));
    m4.compose(pos, q, scl);
    leaves.setMatrixAt(ti, m4);
    ti += 1;
  };

  for (const p of PARKS) {
    for (let i = 0; i < 26; i += 1) {
      plantTree(p.x + (Math.random() - 0.5) * p.w * 0.9, p.z + (Math.random() - 0.5) * p.d * 0.9, 1.1);
    }
  }
  for (let i = 0; i < 200; i += 1) {
    plantTree(-700 + Math.random() * 1220, -1500 + Math.random() * 280, 1.2);
  }
  for (let i = 0; i < 80; i += 1) {
    plantTree(780 + Math.random() * 620, -1000 + Math.random() * 840, 0.9);
  }
  for (let i = 0; i < 60; i += 1) {
    const x = GRID_X[Math.floor(Math.random() * GRID_X.length)] + (Math.random() > 0.5 ? 22 : -22);
    const z = -1200 + Math.random() * 1900;
    plantTree(x, z, 0.8);
  }
  trunks.count = ti;
  leaves.count = ti;
  trunks.instanceMatrix.needsUpdate = true;
  leaves.instanceMatrix.needsUpdate = true;
  group.add(trunks, leaves);

  // beach palms
  for (let i = 0; i < 26; i += 1) {
    const x = -1800 + Math.random() * 3600;
    const z = WORLD.beachZ + 20 + Math.random() * 90;
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.9, 12, 7), trunkMat);
    trunk.position.set(x, 6, z);
    trunk.rotation.z = (Math.random() - 0.5) * 0.3;
    group.add(trunk);
    const crown = new THREE.Mesh(new THREE.SphereGeometry(3.4, 7, 5), leafMat);
    crown.position.set(x, 12.4, z);
    crown.scale.set(1.3, 0.6, 1.3);
    group.add(crown);
  }

  /* ------------------------ street furniture ------------------------- */
  phaseMark('docks+parks');
  await yieldFrame();
  const lampPositions = [];
  for (const x of GRID_X) {
    for (let z = -1240; z <= 640; z += 130) {
      lampPositions.push([x + 18, z], [x - 18, z]);
    }
  }
  const poleGeo = new THREE.CylinderGeometry(0.22, 0.3, 9, 6);
  const poleMat = new THREE.MeshStandardMaterial({ color: '#2b3038', metalness: 0.7, roughness: 0.4 });
  const poles = new THREE.InstancedMesh(poleGeo, poleMat, lampPositions.length);
  const bulbGeo = new THREE.SphereGeometry(0.55, 8, 6);
  const bulbMat = new THREE.MeshStandardMaterial({
    color: '#ffe9c2',
    emissive: new THREE.Color('#ffd79a'),
    emissiveIntensity: 0.2,
    roughness: 0.4,
  });
  lampMaterials.push(bulbMat);
  const bulbs = new THREE.InstancedMesh(bulbGeo, bulbMat, lampPositions.length);
  lampPositions.forEach(([x, z], i) => {
    pos.set(x, 4.5, z);
    scl.set(1, 1, 1);
    q.identity();
    m4.compose(pos, q, scl);
    poles.setMatrixAt(i, m4);
    pos.set(x, 9.2, z);
    m4.compose(pos, q, scl);
    bulbs.setMatrixAt(i, m4);
  });
  group.add(poles, bulbs);

  /* ---------------------------- lighting ----------------------------- */
  const hemi = new THREE.HemisphereLight('#bcd6f2', '#2a2a24', 0.75);
  const sun = new THREE.DirectionalLight('#fff0d0', 2.6);
  sun.position.set(400, 700, 300);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const cam = sun.shadow.camera;
  cam.left = -260;
  cam.right = 260;
  cam.top = 260;
  cam.bottom = -260;
  cam.near = 10;
  cam.far = 2400;
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.6;
  group.add(sun, sun.target, hemi);
  const ambient = new THREE.AmbientLight('#8fa4c0', 0.35);
  group.add(ambient);

  /* --------------------------- environment --------------------------- */
  let nightFactor = 0;
  const state = { night: 0 };

  function setEnvironment({ hour = 12, weather = 'clear' } = {}) {
    const t = ((hour % 24) + 24) % 24;
    const dayAngle = ((t - 6) / 24) * Math.PI * 2;
    const elev = Math.sin(dayAngle);
    const sunDir = new THREE.Vector3(Math.cos(dayAngle) * 0.6, elev, Math.sin(dayAngle * 0.6) * 0.5).normalize();

    nightFactor = THREE.MathUtils.clamp(-elev * 2.4 + 0.15, 0, 1);
    state.night = nightFactor;

    const dawn = THREE.MathUtils.clamp(1 - Math.abs(elev) * 3.2, 0, 1);
    const topColor = COLOR.night.clone().lerp(COLOR.day, THREE.MathUtils.clamp(elev * 2.6 + 0.25, 0, 1));
    topColor.lerp(COLOR.dusk, dawn * 0.55);
    const bottomColor = topColor.clone().lerp(new THREE.Color('#f6e3c8'), 0.35 + dawn * 0.35);

    skyMat.uniforms.topColor.value.copy(topColor);
    skyMat.uniforms.bottomColor.value.copy(bottomColor);
    skyMat.uniforms.sunPos.value.copy(sunDir);
    skyMat.uniforms.sunColor.value.set(elev > 0 ? '#ffe6b8' : '#9fb6d8');

    sun.position.copy(sunDir).multiplyScalar(900);
    sun.intensity = THREE.MathUtils.clamp(elev * 3.2, 0.02, 3.0);
    sun.color.set(elev > 0.15 ? '#fff3d8' : '#ffb27a');
    hemi.intensity = 0.25 + THREE.MathUtils.clamp(elev, 0, 1) * 0.7;
    hemi.color.set(nightFactor > 0.5 ? '#2a3a5a' : '#bcd6f2');
    ambient.intensity = 0.18 + nightFactor * 0.16;

    sunMesh.position.copy(sunDir).multiplyScalar(2100);
    sunMesh.visible = elev > -0.12;
    moonMesh.position.copy(sunDir).multiplyScalar(-2100);
    moonMesh.visible = elev < 0.12;
    starMat.opacity = nightFactor * 0.95;

    const wet = weather === 'rain' || weather === 'storm';
    const fogColor = nightFactor > 0.55 ? new THREE.Color('#0c1522') : wet ? new THREE.Color('#7f8d99') : bottomColor.clone().lerp(new THREE.Color('#b9cde0'), 0.5);
    if (group.parent?.fog) {
      group.parent.fog.color.copy(fogColor);
      const base = weather === 'fog' ? 0.006 : weather === 'storm' ? 0.0035 : wet ? 0.0022 : 0.0009;
      group.parent.fog.density = base + nightFactor * 0.0004;
    }
    water.material.color.set(nightFactor > 0.5 ? '#081c28' : wet ? '#123a4a' : '#155066');

    for (const m of windowMaterials) m.emissiveIntensity = nightFactor * 1.35;
    for (const m of lampMaterials) m.emissiveIntensity = 0.15 + nightFactor * 2.4;

    cloudTex.needsUpdate = false;
    for (const c of clouds.children) {
      c.material.opacity = weather === 'clear' ? 0.34 : weather === 'fog' ? 0.5 : 0.72;
      c.material.color.set(nightFactor > 0.5 ? '#2b3a4c' : wet ? '#9aa7b4' : '#ffffff');
    }
  }

  function update(dt, elapsed) {
    for (const fn of animated) fn(dt, elapsed);
    clouds.rotation.y += dt * 0.0016;
  }

  setEnvironment({ hour: 12, weather: 'clear' });

  return {
    group,
    sun,
    hemi,
    setEnvironment,
    update,
    getNight: () => nightFactor,
    water,
    windowMaterials,
    lampMaterials,
  };
}

/* -------------------- landmark-specific architecture ------------------- */

function addLandmarkDetail(group, b, animated, lampMaterials) {
  const gold = new THREE.MeshStandardMaterial({ color: '#c8a24a', metalness: 0.85, roughness: 0.24 });
  const white = new THREE.MeshStandardMaterial({ color: '#efeade', roughness: 0.55 });
  const glass = new THREE.MeshStandardMaterial({ color: '#9fd0e8', metalness: 0.4, roughness: 0.08, transparent: true, opacity: 0.35 });

  switch (b.id) {
    case 'palace': {
      const dome = new THREE.Mesh(new THREE.SphereGeometry(22, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2), gold);
      dome.position.set(b.x, b.h + 1, b.z);
      dome.castShadow = true;
      group.add(dome);
      const drum = new THREE.Mesh(new THREE.CylinderGeometry(22, 22, 8, 20), white);
      drum.position.set(b.x, b.h - 3, b.z);
      group.add(drum);
      const spire = new THREE.Mesh(new THREE.ConeGeometry(2.2, 14, 10), gold);
      spire.position.set(b.x, b.h + 26, b.z);
      group.add(spire);
      // colonnade
      for (let i = -4; i <= 4; i += 1) {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.4, 18, 12), white);
        col.position.set(b.x + i * 11, 9, b.z + b.d / 2 + 5);
        col.castShadow = true;
        group.add(col);
      }
      const pediment = new THREE.Mesh(new THREE.BoxGeometry(b.w * 0.8, 5, 10), white);
      pediment.position.set(b.x, 20, b.z + b.d / 2 + 5);
      group.add(pediment);
      // plaza fountain
      const fountain = new THREE.Mesh(new THREE.CylinderGeometry(16, 18, 1.6, 24), white);
      fountain.position.set(b.x, 0.8, b.z + b.d / 2 + 62);
      group.add(fountain);
      const fwater = new THREE.Mesh(
        new THREE.CylinderGeometry(14.6, 14.6, 0.4, 24),
        new THREE.MeshStandardMaterial({ color: '#3fa8d8', metalness: 0.6, roughness: 0.1 }),
      );
      fwater.position.set(b.x, 1.6, b.z + b.d / 2 + 62);
      group.add(fwater);
      // gate posts
      for (const sx of [-1, 1]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(3, 9, 3), gold);
        post.position.set(b.x + sx * 34, 4.5, b.z + b.d / 2 + 78);
        group.add(post);
      }
      break;
    }
    case 'parliament': {
      for (let i = -4; i <= 4; i += 1) {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.9, 22, 12), white);
        col.position.set(b.x + i * 10, 11, b.z + b.d / 2 + 4);
        col.castShadow = true;
        group.add(col);
      }
      const roof = new THREE.Mesh(new THREE.BoxGeometry(b.w * 0.9, 3, b.d * 0.9), white);
      roof.position.set(b.x, b.h + 1.5, b.z);
      group.add(roof);
      break;
    }
    case 'bank': {
      for (let i = -3; i <= 3; i += 1) {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 2.1, 20, 12), white);
        col.position.set(b.x + i * 9, 10, b.z + b.d / 2 + 3);
        col.castShadow = true;
        group.add(col);
      }
      const sign = new THREE.Mesh(
        new THREE.PlaneGeometry(40, 6),
        new THREE.MeshStandardMaterial({ color: '#c8a24a', emissive: new THREE.Color('#c8a24a'), emissiveIntensity: 0.7 }),
      );
      sign.position.set(b.x, 24, b.z + b.d / 2 + 0.8);
      group.add(sign);
      break;
    }
    case 'hotel': {
      const strip = new THREE.Mesh(
        new THREE.BoxGeometry(3, 46, 1.2),
        new THREE.MeshStandardMaterial({ color: '#ffd9a0', emissive: new THREE.Color('#ffd9a0'), emissiveIntensity: 1.2 }),
      );
      strip.position.set(b.x + b.w / 2 - 6, b.h * 0.62, b.z + b.d / 2 + 1);
      group.add(strip);
      lampMaterials.push(strip.material);
      break;
    }
    case 'mall': {
      const atrium = new THREE.Mesh(new THREE.CylinderGeometry(26, 26, 12, 16, 1, true), glass);
      atrium.position.set(b.x, b.h + 5, b.z);
      group.add(atrium);
      const roof = new THREE.Mesh(new THREE.SphereGeometry(27, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), glass);
      roof.position.set(b.x, b.h + 11, b.z);
      group.add(roof);
      break;
    }
    case 'club': {
      const neon = new THREE.Mesh(
        new THREE.BoxGeometry(b.w * 0.8, 1.2, 0.6),
        new THREE.MeshStandardMaterial({ color: '#ff2d95', emissive: new THREE.Color('#ff2d95'), emissiveIntensity: 2.4 }),
      );
      neon.position.set(b.x, 16, b.z + b.d / 2 + 0.6);
      group.add(neon);
      lampMaterials.push(neon.material);
      break;
    }
    case 'hospital': {
      const crossMat = new THREE.MeshStandardMaterial({ color: '#ff3b4a', emissive: new THREE.Color('#ff3b4a'), emissiveIntensity: 1.6 });
      const v = new THREE.Mesh(new THREE.BoxGeometry(3, 12, 1), crossMat);
      v.position.set(b.x, b.h * 0.75, b.z + b.d / 2 + 1);
      group.add(v);
      const hbar = new THREE.Mesh(new THREE.BoxGeometry(12, 3, 1), crossMat);
      hbar.position.set(b.x, b.h * 0.75, b.z + b.d / 2 + 1);
      group.add(hbar);
      lampMaterials.push(crossMat);
      break;
    }
    case 'police': {
      const light = new THREE.Mesh(
        new THREE.BoxGeometry(b.w * 0.6, 1, 1),
        new THREE.MeshStandardMaterial({ color: '#2f7bff', emissive: new THREE.Color('#2f7bff'), emissiveIntensity: 2 }),
      );
      light.position.set(b.x, 14, b.z + b.d / 2 + 1);
      group.add(light);
      lampMaterials.push(light.material);
      break;
    }
    case 'security-hq': {
      const fenceMat = new THREE.MeshStandardMaterial({ color: '#3a434c', metalness: 0.8, roughness: 0.4 });
      for (let i = -3; i <= 3; i += 1) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.4, 7, 0.4), fenceMat);
        post.position.set(b.x + i * 12, 3.5, b.z + b.d / 2 + 14);
        group.add(post);
      }
      const beam = new THREE.Mesh(new THREE.BoxGeometry(78, 0.3, 0.3), fenceMat);
      beam.position.set(b.x, 6.6, b.z + b.d / 2 + 14);
      group.add(beam);
      break;
    }
    case 'mansion': {
      const pool = new THREE.Mesh(
        new THREE.BoxGeometry(34, 0.8, 20),
        new THREE.MeshStandardMaterial({ color: '#2f8fb8', metalness: 0.5, roughness: 0.1 }),
      );
      pool.position.set(b.x, 0.4, b.z + b.d / 2 + 26);
      group.add(pool);
      const deck = new THREE.Mesh(new THREE.BoxGeometry(44, 0.3, 30), new THREE.MeshStandardMaterial({ color: '#e6dfd0', roughness: 0.8 }));
      deck.position.set(b.x, 0.16, b.z + b.d / 2 + 26);
      group.add(deck);
      for (const sx of [-1, 1]) {
        const wing = new THREE.Mesh(new THREE.BoxGeometry(b.w * 0.34, b.h * 0.7, b.d * 0.6), white);
        wing.position.set(b.x + sx * b.w * 0.5, b.h * 0.35, b.z - b.d * 0.1);
        wing.castShadow = true;
        group.add(wing);
      }
      break;
    }
    case 'sky-tower': {
      for (let i = 0; i < 3; i += 1) {
        const setback = new THREE.Mesh(
          new THREE.BoxGeometry(b.w * (0.8 - i * 0.16), 6, b.d * (0.8 - i * 0.16)),
          new THREE.MeshStandardMaterial({ color: '#c8a24a', metalness: 0.7, roughness: 0.3 }),
        );
        setback.position.set(b.x, b.h * (0.55 + i * 0.16), b.z);
        group.add(setback);
      }
      const helipad = new THREE.Mesh(new THREE.CylinderGeometry(13, 13, 0.6, 20), new THREE.MeshStandardMaterial({ color: '#20262e', roughness: 0.8 }));
      helipad.position.set(b.x, b.h + 2, b.z);
      group.add(helipad);
      const hMark = new THREE.Mesh(
        new THREE.PlaneGeometry(9, 9),
        new THREE.MeshStandardMaterial({ color: '#c8a24a', emissive: new THREE.Color('#c8a24a'), emissiveIntensity: 0.5 }),
      );
      hMark.rotation.x = -Math.PI / 2;
      hMark.position.set(b.x, b.h + 2.4, b.z);
      group.add(hMark);
      break;
    }
    case 'dealership': {
      const front = new THREE.Mesh(new THREE.BoxGeometry(b.w * 0.92, 9, 1), glass);
      front.position.set(b.x, 5.5, b.z + b.d / 2 + 0.4);
      group.add(front);
      break;
    }
    case 'yacht-club': {
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.5, 22, 8), gold);
      mast.position.set(b.x, 11, b.z + b.d / 2 + 6);
      group.add(mast);
      break;
    }
    case 'terminal': {
      const canopy = new THREE.Mesh(new THREE.BoxGeometry(b.w * 1.1, 0.8, 22), white);
      canopy.position.set(b.x, 12, b.z + b.d / 2 + 10);
      group.add(canopy);
      break;
    }
    default:
      break;
  }
}
