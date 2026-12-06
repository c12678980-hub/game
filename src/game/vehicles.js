/**
 * Vehicle meshes. Every class is assembled from primitives with PBR materials,
 * working wheels, spinning rotors, emissive lights and a windscreen so the
 * fleet reads as luxury cars, jets, helicopters and yachts rather than boxes.
 */
import * as THREE from 'three';

const paint = (color, metalness = 0.65, roughness = 0.28) =>
  new THREE.MeshStandardMaterial({ color, metalness, roughness });

const glassMat = () =>
  new THREE.MeshStandardMaterial({
    color: '#0a1622',
    metalness: 0.35,
    roughness: 0.08,
    transparent: true,
    opacity: 0.62,
  });

const darkMat = new THREE.MeshStandardMaterial({ color: '#0b0d10', metalness: 0.4, roughness: 0.6 });
const chromeMat = new THREE.MeshStandardMaterial({ color: '#cfd6dd', metalness: 0.95, roughness: 0.16 });
const rubberMat = new THREE.MeshStandardMaterial({ color: '#0a0a0c', roughness: 0.95 });

function mesh(geo, material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

function box(w, h, d, material, x, y, z) {
  return mesh(new THREE.BoxGeometry(w, h, d), material, x, y, z);
}

function wheel(radius, width) {
  const g = new THREE.Group();
  const tyre = mesh(new THREE.CylinderGeometry(radius, radius, width, 18), rubberMat);
  tyre.rotation.z = Math.PI / 2;
  g.add(tyre);
  const rim = mesh(new THREE.CylinderGeometry(radius * 0.62, radius * 0.62, width * 1.04, 12), chromeMat);
  rim.rotation.z = Math.PI / 2;
  g.add(rim);
  return g;
}

function lightBar(w, h, color, x, y, z) {
  const m = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, 0.08),
    new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 2.2, roughness: 0.2 }),
  );
  m.position.set(x, y, z);
  return m;
}

/* --------------------------------- car -------------------------------- */

function buildCar(spec) {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const w = spec.w || 2.0;
  const l = spec.l || 4.8;
  const h = spec.h || 1.3;
  const isLimo = spec.class === 'Limousine' || spec.class === 'Presidential';
  const isSuv = spec.class === 'SUV' || spec.class === 'Security';
  const isBus = spec.class === 'Bus';
  const isTruck = spec.class === 'Truck';
  const bodyColor = spec.color || '#1b1f26';
  const paintMat = paint(bodyColor, spec.metalness ?? 0.72, spec.roughness ?? 0.24);
  const trim = spec.presidential ? paint('#c8a24a', 0.9, 0.18) : chromeMat;

  const lowerH = h * (isBus || isTruck ? 0.72 : 0.52);
  const lower = box(w, lowerH, l, paintMat, 0, h * 0.42, 0);
  body.add(lower);

  if (isBus) {
    body.add(box(w * 0.98, h * 0.62, l * 0.92, paintMat, 0, h * 0.78, 0));
    body.add(box(w * 0.9, h * 0.3, l * 0.9, glassMat(), 0, h * 0.92, 0));
  } else if (isTruck) {
    body.add(box(w, h * 0.55, l * 0.32, paintMat, 0, h * 0.85, l * 0.28));
    body.add(box(w * 0.94, h * 0.2, l * 0.2, glassMat(), 0, h * 0.95, l * 0.4));
    body.add(box(w * 1.02, h * 0.8, l * 0.62, darkMat, 0, h * 0.72, -l * 0.16));
  } else {
    const cabinL = isLimo ? l * 0.62 : l * 0.5;
    const cabinH = isSuv ? h * 0.52 : h * 0.44;
    const cabinZ = isLimo ? -l * 0.04 : -l * 0.06;
    const cabin = box(w * 0.88, cabinH, cabinL, paintMat, 0, h * 0.72, cabinZ);
    body.add(cabin);
    // greenhouse / glass belt
    body.add(box(w * 0.86, cabinH * 0.6, cabinL * 0.96, glassMat(), 0, h * 0.76, cabinZ));
    // roof
    body.add(box(w * 0.8, 0.05, cabinL * 0.86, paintMat, 0, h * 0.72 + cabinH * 0.5, cabinZ));
    // bonnet + boot accents
    body.add(box(w * 0.9, 0.06, l * 0.22, paintMat, 0, h * 0.68, l * 0.33));
    if (!isSuv) body.add(box(w * 0.88, 0.05, l * 0.16, paintMat, 0, h * 0.68, -l * 0.4));
  }

  // grille + lights
  body.add(lightBar(w * 0.34, 0.12, '#fff4d8', -w * 0.28, h * 0.5, l * 0.5 + 0.01));
  body.add(lightBar(w * 0.34, 0.12, '#fff4d8', w * 0.28, h * 0.5, l * 0.5 + 0.01));
  body.add(lightBar(w * 0.3, 0.1, '#ff2b3a', -w * 0.3, h * 0.5, -l * 0.5 - 0.01));
  body.add(lightBar(w * 0.3, 0.1, '#ff2b3a', w * 0.3, h * 0.5, -l * 0.5 - 0.01));
  body.add(box(w * 0.5, h * 0.16, 0.06, chromeMat, 0, h * 0.44, l * 0.5 + 0.02));

  // wheels
  const wheels = [];
  const radius = isBus || isTruck ? w * 0.22 : w * 0.19;
  const axleZ = isBus || isLimo ? [l * 0.34, -l * 0.32] : [l * 0.3, -l * 0.3];
  for (const z of axleZ) {
    for (const sx of [-1, 1]) {
      const wl = wheel(radius, isTruck ? 0.34 : 0.22);
      wl.position.set(sx * (w * 0.5 - 0.02), radius, z);
      body.add(wl);
      wheels.push(wl);
    }
  }

  // presidential details: flags, gold trim, escort lights
  if (spec.presidential) {
    body.add(box(w * 0.99, 0.05, l * 0.9, trim, 0, h * 0.2, 0));
    for (const sx of [-1, 1]) {
      const pole = box(0.05, 1.5, 0.05, chromeMat, sx * (w * 0.44), h * 0.85, l * 0.22);
      body.add(pole);
      const flag = mesh(
        new THREE.PlaneGeometry(0.9, 0.55),
        new THREE.MeshStandardMaterial({ map: null, color: '#0b1a2e', side: THREE.DoubleSide }),
        sx * (w * 0.44 + 0.45),
        h * 1.45,
        l * 0.22,
      );
      flag.material.emissive = new THREE.Color('#c8a24a');
      flag.material.emissiveIntensity = 0.25;
      body.add(flag);
    }
    body.add(lightBar(w * 0.2, 0.08, '#2f7bff', 0, h * 1.05, -l * 0.1));
  }
  if (spec.class === 'Police' || spec.class === 'Security') {
    body.add(lightBar(w * 0.28, 0.09, '#2f7bff', -w * 0.16, h * 1.02, 0));
    body.add(lightBar(w * 0.28, 0.09, '#ff2b3a', w * 0.16, h * 1.02, 0));
  }

  return { root, body, wheels, rotors: [], headlights: true };
}

/* -------------------------------- bike -------------------------------- */

function buildBike(spec) {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const color = spec.color || '#111318';
  const paintMat = paint(color, 0.7, 0.3);
  body.add(box(0.28, 0.3, 1.2, paintMat, 0, 0.72, 0));
  body.add(box(0.5, 0.12, 0.4, darkMat, 0, 0.86, -0.25));
  body.add(box(0.34, 0.06, 0.5, paintMat, 0, 0.9, 0.42));
  body.add(lightBar(0.18, 0.14, '#fff4d8', 0, 0.88, 0.72));
  const wheels = [];
  for (const z of [0.72, -0.68]) {
    const wl = wheel(0.34, 0.12);
    wl.position.set(0, 0.34, z);
    body.add(wl);
    wheels.push(wl);
  }
  body.add(box(0.62, 0.05, 0.06, chromeMat, 0, 1.02, 0.55));
  return { root, body, wheels, rotors: [], headlights: true };
}

/* ------------------------------ aircraft ------------------------------ */

function buildHeli(spec) {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const paintMat = paint(spec.color || '#1b1f26', 0.6, 0.3);
  const cabin = mesh(new THREE.SphereGeometry(1.25, 18, 14), paintMat, 0, 1.9, 0.2);
  cabin.scale.set(1.0, 0.92, 1.45);
  body.add(cabin);
  body.add(box(1.5, 0.9, 1.2, glassMat(), 0, 2.05, 1.25));
  body.add(mesh(new THREE.CylinderGeometry(0.22, 0.42, 4.2, 10), paintMat, 0, 1.95, -3.0).rotateX(Math.PI / 2));
  // tail fin
  const fin = box(0.12, 1.1, 0.8, paintMat, 0, 2.5, -4.8);
  body.add(fin);
  const tailRotor = new THREE.Group();
  tailRotor.position.set(0.14, 2.5, -4.9);
  const blade = box(0.06, 1.5, 0.12, darkMat, 0, 0, 0);
  tailRotor.add(blade);
  body.add(tailRotor);
  // main rotor
  const rotor = new THREE.Group();
  rotor.position.set(0, 3.05, 0);
  for (let i = 0; i < 4; i += 1) {
    const b = box(0.18, 0.04, 5.6, darkMat, 0, 0, 0);
    b.rotation.y = (i * Math.PI) / 2;
    rotor.add(b);
  }
  body.add(rotor);
  body.add(box(0.4, 0.3, 0.4, chromeMat, 0, 3.0, 0));
  // skids
  for (const sx of [-1, 1]) {
    body.add(box(0.12, 0.1, 2.6, chromeMat, sx * 1.0, 0.55, 0.2));
    body.add(box(0.1, 0.55, 0.1, chromeMat, sx * 1.0, 0.85, 1.0));
    body.add(box(0.1, 0.55, 0.1, chromeMat, sx * 1.0, 0.85, -0.7));
  }
  body.add(lightBar(0.3, 0.14, '#fff4d8', 0, 1.6, 1.9));
  if (spec.presidential) body.add(box(2.0, 0.06, 2.6, paint('#c8a24a', 0.9, 0.2), 0, 2.6, 0.2));
  return { root, body, wheels: [], rotors: [rotor, tailRotor], headlights: true, lift: 1.9 };
}

function buildJet(spec) {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const paintMat = paint(spec.color || '#e8ecf1', 0.55, 0.25);
  const fuselage = mesh(new THREE.CylinderGeometry(1.5, 1.5, 16, 20), paintMat, 0, 2.4, 0);
  fuselage.rotation.x = Math.PI / 2;
  body.add(fuselage);
  const nose = mesh(new THREE.SphereGeometry(1.5, 18, 12), paintMat, 0, 2.4, 8);
  nose.scale.set(1, 1, 1.4);
  body.add(nose);
  const tailCone = mesh(new THREE.ConeGeometry(1.5, 3.4, 18), paintMat, 0, 2.4, -9.6);
  tailCone.rotation.x = -Math.PI / 2;
  body.add(tailCone);
  body.add(box(2.0, 0.5, 10.0, glassMat(), 0, 3.2, 1.5));
  // wings
  const wing = box(22, 0.4, 4.6, paintMat, 0, 2.2, -1.2);
  body.add(wing);
  for (const sx of [-1, 1]) {
    body.add(box(0.4, 0.9, 3.0, paintMat, sx * 10.5, 2.6, -1.4));
    body.add(mesh(new THREE.CylinderGeometry(0.75, 0.75, 3.4, 14), chromeMat, sx * 4.2, 1.6, -2.2).rotateX(Math.PI / 2));
  }
  // tail plane
  body.add(box(7.4, 0.3, 2.0, paintMat, 0, 3.6, -9.2));
  body.add(box(0.35, 3.0, 2.4, paintMat, 0, 4.6, -9.6));
  // engines
  body.add(mesh(new THREE.CylinderGeometry(0.9, 0.9, 1.6, 14), darkMat, -3.0, 2.2, -1.0).rotateX(Math.PI / 2));
  body.add(mesh(new THREE.CylinderGeometry(0.9, 0.9, 1.6, 14), darkMat, 3.0, 2.2, -1.0).rotateX(Math.PI / 2));
  body.add(lightBar(1.0, 0.2, '#fff4d8', 0, 2.4, 9.2));
  if (spec.presidential) body.add(box(3.2, 0.06, 12, paint('#c8a24a', 0.9, 0.2), 0, 3.15, 0));
  return { root, body, wheels: [], rotors: [], headlights: true, lift: 2.4 };
}

/* -------------------------------- boat -------------------------------- */

function buildBoat(spec) {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const paintMat = paint(spec.color || '#f2f4f7', 0.4, 0.3);
  const hull = box(4.4, 1.8, 15, paintMat, 0, 0.9, 0);
  body.add(hull);
  const bow = mesh(new THREE.ConeGeometry(2.4, 4.0, 4), paintMat, 0, 1.0, 8.2);
  bow.rotation.x = Math.PI / 2;
  bow.rotation.y = Math.PI / 4;
  bow.scale.set(1.25, 1, 0.55);
  body.add(bow);
  body.add(box(4.6, 0.2, 15.4, darkMat, 0, 0.15, 0));
  // decks
  body.add(box(4.2, 0.2, 12, paint('#d9c9a8', 0.1, 0.8), 0, 1.9, -1));
  body.add(box(3.4, 1.7, 7.0, paintMat, 0, 2.8, -2.0));
  body.add(box(3.3, 1.0, 6.6, glassMat(), 0, 3.0, -2.0));
  body.add(box(3.6, 0.16, 7.4, paint('#20242b', 0.3, 0.5), 0, 3.75, -2.0));
  body.add(box(2.4, 1.2, 3.0, paintMat, 0, 4.3, -4.0));
  body.add(box(2.3, 0.7, 2.8, glassMat(), 0, 4.4, -4.0));
  // radar mast
  body.add(box(0.14, 2.0, 0.14, chromeMat, 0, 5.4, -4.2));
  const radar = box(1.2, 0.1, 0.3, chromeMat, 0, 6.3, -4.2);
  body.add(radar);
  // rails
  for (const sx of [-1, 1]) {
    body.add(box(0.06, 0.7, 9, chromeMat, sx * 2.0, 2.3, 1.0));
  }
  body.add(lightBar(0.6, 0.16, '#fff4d8', 0, 2.2, 6.4));
  body.add(lightBar(0.5, 0.14, '#ff2b3a', -1.4, 2.0, -7.4));
  body.add(lightBar(0.5, 0.14, '#2f7bff', 1.4, 2.0, -7.4));
  return { root, body, wheels: [], rotors: [], headlights: true, water: true };
}

/** Build any vehicle from a VEHICLES spec. */
export function createVehicle(spec) {
  const kind = spec.kind || 'car';
  let built;
  if (kind === 'bike') built = buildBike(spec);
  else if (kind === 'air') built = spec.class === 'Jet' ? buildJet(spec) : buildHeli(spec);
  else if (kind === 'boat') built = buildBoat(spec);
  else built = buildCar(spec);

  const { root, body, wheels, rotors } = built;
  let spin = 0;
  let rotorSpin = 0;

  function update(dt, { speed = 0, steer = 0, lift = 0 } = {}) {
    spin += (speed / Math.max(0.4, (spec.w || 2) * 0.19)) * dt;
    for (const wl of wheels) wl.rotation.x = spin;
    if (wheels.length) {
      wheels[0].rotation.y = steer * 0.42;
      wheels[1].rotation.y = steer * 0.42;
    }
    rotorSpin += dt * (14 + Math.abs(speed) * 0.6);
    for (const r of rotors) r.rotation.y = rotorSpin;
    if (built.lift) body.position.y = lift;
    body.rotation.z = -steer * 0.06 * Math.min(1, Math.abs(speed) / 20);
    body.rotation.x = built.water ? Math.sin(performance.now() * 0.0009) * 0.01 : 0;
  }

  root.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });

  return { root, body, wheels, rotors, update, spec };
}
