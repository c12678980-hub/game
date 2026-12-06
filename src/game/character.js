/**
 * Character rig: a proportioned humanoid built from primitives with a
 * procedural walk / run / idle animation system. Used for the player, remote
 * citizens, bodyguards, pedestrians and (with variations) wildlife.
 */
import * as THREE from 'three';

const mat = (color, opts = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness: 0.72, metalness: 0.05, ...opts });

function box(w, h, d, material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

function limb(radiusTop, radiusBottom, len, material) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(radiusTop, radiusBottom, len, 10), material);
  m.position.y = -len / 2;
  m.castShadow = true;
  return m;
}

/**
 * @param {object} opts
 * @param {object} opts.character  { skin, hair, style, height }
 * @param {object} opts.outfit     { shirt, pants, shoes, jacket, accent, hat }
 * @param {boolean} opts.guard     suit + earpiece + shades
 * @param {boolean} opts.pedestrian civilian look
 */
export function createCharacter({ character = {}, outfit = {}, guard = false, pedestrian = false, female = false } = {}) {
  const skin = character.skin || '#c68b62';
  const hairColor = character.hair || '#1b1512';
  const height = Math.max(0.85, Math.min(1.15, character.height || 1));

  const shirtColor = guard ? '#111820' : outfit.shirt || '#1b2a44';
  const pantsColor = guard ? '#0d1319' : outfit.pants || '#232a35';
  const shoesColor = guard ? '#05070a' : outfit.shoes || '#0b0d10';
  const jacketColor = guard ? '#0f151c' : outfit.jacket || null;
  const accent = guard ? '#c8a24a' : outfit.accent || '#c8a24a';

  const skinMat = mat(skin, { roughness: 0.62 });
  const shirtMat = mat(shirtColor, { roughness: 0.85 });
  const pantsMat = mat(pantsColor, { roughness: 0.88 });
  const shoeMat = mat(shoesColor, { roughness: 0.42, metalness: 0.15 });
  const hairMat = mat(hairColor, { roughness: 0.9 });
  const accentMat = mat(accent, { roughness: 0.35, metalness: 0.55 });

  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const hips = new THREE.Group();
  hips.position.y = 0.92;
  body.add(hips);

  // pelvis + torso
  hips.add(box(0.34, 0.2, 0.22, pantsMat, 0, 0.02, 0));
  const torso = box(0.44, 0.56, 0.25, shirtMat, 0, 0.34, 0);
  hips.add(torso);

  if (jacketColor) {
    const jacketMat = mat(jacketColor, { roughness: 0.78 });
    hips.add(box(0.47, 0.58, 0.27, jacketMat, 0, 0.34, 0));
    // open jacket front
    hips.add(box(0.16, 0.56, 0.02, shirtMat, 0, 0.34, 0.135));
    // lapels
    hips.add(box(0.05, 0.34, 0.03, jacketMat, -0.1, 0.44, 0.145));
    hips.add(box(0.05, 0.34, 0.03, jacketMat, 0.1, 0.44, 0.145));
    // tie
    const tie = box(0.05, 0.3, 0.02, guard ? mat('#0a0f14') : accentMat, 0, 0.38, 0.15);
    hips.add(tie);
  } else {
    // collar + zip detail
    hips.add(box(0.3, 0.05, 0.26, mat(shirtColor, { roughness: 0.7 }), 0, 0.62, 0));
  }

  // neck + head
  hips.add(limb(0.06, 0.07, 0.09, skinMat).translateY(0.66));
  const head = new THREE.Group();
  head.position.y = 0.74;
  hips.add(head);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.125, 18, 16), skinMat);
  skull.scale.set(0.94, 1.08, 0.98);
  skull.castShadow = true;
  head.add(skull);
  // jaw
  head.add(box(0.13, 0.07, 0.12, skinMat, 0, -0.09, 0.02));
  // hair
  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.132, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.62), hairMat);
  hair.position.y = 0.012;
  hair.castShadow = true;
  head.add(hair);
  if (character.style === 'long' || female) {
    const back = box(0.2, 0.24, 0.09, hairMat, 0, -0.12, -0.08);
    head.add(back);
  }
  // eyes
  const eyeMat = mat('#101418', { roughness: 0.2 });
  head.add(box(0.032, 0.022, 0.01, eyeMat, -0.045, 0.0, 0.118));
  head.add(box(0.032, 0.022, 0.01, eyeMat, 0.045, 0.0, 0.118));
  if (guard || pedestrian === false) {
    // sunglasses / earpiece for security
    if (guard) {
      head.add(box(0.22, 0.05, 0.03, mat('#05070a', { metalness: 0.6, roughness: 0.2 }), 0, 0.005, 0.115));
      head.add(box(0.02, 0.09, 0.02, mat('#1a1d21', { metalness: 0.7 }), 0.13, -0.01, 0.05));
    }
  }

  // arms
  const makeArm = (side) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.26, 0.55, 0);
    hips.add(shoulder);
    shoulder.add(limb(0.055, 0.048, 0.3, shirtMat).translateY(-0.15));
    const elbow = new THREE.Group();
    elbow.position.y = -0.3;
    shoulder.add(elbow);
    elbow.add(limb(0.046, 0.04, 0.28, jacketColor ? mat(jacketColor, { roughness: 0.78 }) : skinMat).translateY(-0.14));
    const hand = box(0.07, 0.1, 0.06, skinMat, 0, -0.31, 0);
    elbow.add(hand);
    return { shoulder, elbow };
  };
  const armL = makeArm(-1);
  const armR = makeArm(1);

  // legs
  const makeLeg = (side) => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.115, -0.04, 0);
    hips.add(hip);
    hip.add(limb(0.075, 0.062, 0.44, pantsMat).translateY(-0.22));
    const knee = new THREE.Group();
    knee.position.y = -0.44;
    hip.add(knee);
    knee.add(limb(0.058, 0.05, 0.42, pantsMat).translateY(-0.21));
    const foot = box(0.1, 0.07, 0.24, shoeMat, 0, -0.44, 0.04);
    knee.add(foot);
    return { hip, knee };
  };
  const legL = makeLeg(-1);
  const legR = makeLeg(1);

  root.scale.setScalar(height);

  let phase = 0;
  const state = { walk: 0 };

  function update(dt, { speed = 0, running = false, crouch = 0, aim = 0 } = {}) {
    const moving = speed > 0.15;
    const stride = running ? 11 : 8;
    if (moving) phase += dt * stride * Math.min(1.6, speed / 3.2 + 0.55);
    const target = moving ? Math.min(1, speed / (running ? 6.4 : 3.2)) : 0;
    state.walk += (target - state.walk) * Math.min(1, dt * 9);
    const amp = state.walk * (running ? 0.95 : 0.62);
    const s = Math.sin(phase);
    const s2 = Math.sin(phase * 2);

    legL.hip.rotation.x = s * amp;
    legR.hip.rotation.x = -s * amp;
    legL.knee.rotation.x = Math.max(0, -s * amp * 1.5) + (moving ? 0.12 : 0);
    legR.knee.rotation.x = Math.max(0, s * amp * 1.5) + (moving ? 0.12 : 0);

    armL.shoulder.rotation.x = -s * amp * 0.85;
    armR.shoulder.rotation.x = s * amp * 0.85;
    armL.shoulder.rotation.z = 0.06 + (1 - state.walk) * 0.02;
    armR.shoulder.rotation.z = -0.06 - (1 - state.walk) * 0.02;
    armL.elbow.rotation.x = -0.18 - Math.max(0, -s) * amp * 0.7 - aim * 0.5;
    armR.elbow.rotation.x = -0.18 - Math.max(0, s) * amp * 0.7 - aim * 0.5;

    // idle breathing + run lean
    body.position.y = moving ? Math.abs(s2) * 0.035 * state.walk : Math.sin(performance.now() * 0.0016) * 0.008;
    body.rotation.x = state.walk * (running ? 0.14 : 0.05) + crouch * 0.2;
    head.rotation.y = Math.sin(performance.now() * 0.0007) * 0.12 * (1 - state.walk);
  }

  update(0, {});

  return { root, head, hips, armL, armR, legL, legR, update, materials: { shirtMat, pantsMat, skinMat } };
}

/** Low-poly wildlife (deer) for the countryside and parks. */
export function createDeer() {
  const root = new THREE.Group();
  const fur = mat('#6b4a30', { roughness: 0.95 });
  const body = box(0.5, 0.5, 1.1, fur, 0, 0.95, 0);
  root.add(body);
  const neck = new THREE.Group();
  neck.position.set(0, 1.15, 0.5);
  root.add(neck);
  neck.add(box(0.22, 0.55, 0.24, fur, 0, 0.22, 0));
  const head = box(0.24, 0.22, 0.42, fur, 0, 0.52, 0.1);
  neck.add(head);
  neck.add(box(0.05, 0.3, 0.05, mat('#3a2a1c'), -0.08, 0.72, 0.05));
  neck.add(box(0.05, 0.3, 0.05, mat('#3a2a1c'), 0.08, 0.72, 0.05));
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const leg = box(0.1, 0.95, 0.1, fur, sx * 0.17, 0.47, sz * 0.36);
      root.add(leg);
    }
  }
  return root;
}

/** Pedestrian variant with varied clothing so the city feels alive. */
export function createPedestrian(seed = 0) {
  const palettes = [
    { shirt: '#3b4a5a', pants: '#22262c', shoes: '#101214' },
    { shirt: '#8a4a3a', pants: '#2c3038', shoes: '#0d0f11' },
    { shirt: '#5a6b4a', pants: '#33383f', shoes: '#141618' },
    { shirt: '#7a6a8a', pants: '#23262b', shoes: '#0f1113' },
    { shirt: '#c9c2b4', pants: '#3a4048', shoes: '#121417' },
  ];
  const p = palettes[seed % palettes.length];
  const skins = ['#c68b62', '#8d5a3b', '#e0b48c', '#6b4327', '#f0c9a4'];
  return createCharacter({
    character: { skin: skins[seed % skins.length], hair: seed % 3 === 0 ? '#3a2a1c' : '#151110', height: 0.94 + (seed % 5) * 0.02 },
    outfit: p,
    pedestrian: true,
  });
}
