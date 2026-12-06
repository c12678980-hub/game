/**
 * Game engine: renders the world, drives the third-person player, vehicle
 * physics, NPC traffic/pedestrians, bodyguard escorts, interiors, weather and
 * the multiplayer avatar layer. The server remains authoritative for money,
 * ownership, government and security; this engine is the interactive client.
 */
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import {
  WORLD,
  COLLIDERS,
  BUILDINGS,
  PARKS,
  ROADS,
  GRID_X,
  GRID_Z,
  WORLD_VEHICLES,
  vehicleById,
  districtAt,
  INTERIORS,
  DOCKS,
  AIRPORT,
} from '../../shared/world.js';
import { buildCity } from './city.js';
import { buildInterior } from './interiors.js';
import { createCharacter, createPedestrian, createDeer } from './character.js';
import { createVehicle } from './vehicles.js';
import { nameplateTexture, glowTexture } from './textures.js';

const EYE = 1.62;
const FOOT_SPEED = 4.6;
const RUN_SPEED = 8.4;
const VEHICLE_RADIUS = 1.5;

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerpAngle = (a, b, t) => {
  let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
};

function characterFromProfile(profile) {
  const c = profile?.character || {};
  return {
    character: { skin: c.skin || '#c98e63', hair: c.hairColor || '#1b1410', style: c.hair === 'Long Wave' || c.hair === 'Ponytail' ? 'long' : 'short', height: c.height || 1 },
    outfit: { shirt: c.shirt || '#1b2a44', pants: c.pants || '#232a35', shoes: '#0b0d10', accent: c.accent || '#c8a24a', jacket: c.shirt === '#1c1f24' ? '#1c1f24' : null },
    female: c.gender === 'female',
  };
}

export class GameEngine {
  constructor(canvas, { onEvent = () => {}, quality = 'high' } = {}) {
    this.canvas = canvas;
    this.onEvent = onEvent;
    this.quality = quality;
    this.keys = new Set();
    this.inputEnabled = true;
    this.remotes = new Map();
    this.ownedVehicles = new Map();
    this.npcs = [];
    this.guards = [];
    this.escorts = [];
    this.traffic = [];
    this.pedestrians = [];
    this.wildlife = [];
    this.weatherOverride = null;
    this.hourOffset = 0;
    this.yaw = Math.PI;
    this.pitch = -0.12;
    this.pointerLocked = false;
    this.running = false;
    this.lastPrompt = '';
    this.vehicle = null;
    this.interior = null;
    this.jumpVelocity = 0;
    this.airborne = false;
    this.playerSpeed = 0;
    this.touch = { x: 0, y: 0 };
    this.disposed = false;
  }

  /* ------------------------------ setup ------------------------------ */

  async init(profile) {
    this.profile = profile;
    // Yield one frame so the HUD and loading veil paint before the (heavy)
    // world build blocks the main thread. Without this the player stares at a
    // frozen black canvas for several seconds after entering the country.
    await new Promise((resolve) => {
      if (typeof requestAnimationFrame !== 'function') return resolve();
      requestAnimationFrame(() => setTimeout(resolve, 0));
    });
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: this.quality !== 'low',
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, this.quality === 'high' ? 2 : 1.25));
    this.renderer.shadowMap.enabled = this.quality !== 'low';
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.02;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2('#a8bdd0', 0.0009);

    this.camera = new THREE.PerspectiveCamera(62, 1, 0.4, 3400);

    this.city = await buildCity();
    const _t = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
    let _m = _t();
    const _mark = (n) => { const now = _t(); console.log('BUILD_PHASE', n, Math.round(now - _m)); _m = now; };
    _mark('city');
    this.scene.add(this.city.group);
    this.sunDir = this.city.sun.position.clone().normalize();

    this.buildAtmosphere();
    _mark('atmosphere');
    this.buildPlayer(profile);
    this.buildWorldVehicles();
    _mark('player+vehicles');
    this.buildTraffic();
    this.buildPedestrians();
    this.buildWildlife();
    _mark('traffic+pedestrians+wildlife');

    this.composer = null;
    if (this.quality === 'high') {
      this.composer = new EffectComposer(this.renderer);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.42, 0.72, 0.86);
      this.composer.addPass(this.bloom);
      this.composer.addPass(new OutputPass());
    }

    this.resize();
    this.bindEvents();
    this.clock = new THREE.Clock();
    this.running = true;
    _mark('composer');
    this.renderLoop();
    _mark('first-render');
    this.onEvent({ type: 'ready' });
    return this;
  }

  setProfile(profile) {
    const previous = this.profile;
    this.profile = profile;
    if (!this.player || !profile) return;
    // Rebuild the avatar when the player changes outfit/appearance.
    if (previous && JSON.stringify(previous.character) === JSON.stringify(profile.character)) return;
    const parent = this.player.root.parent;
    if (parent) parent.remove(this.player.root);
    const rebuilt = this.buildPlayer(profile, this.player.position.clone());
    if (this.vehicle) this.player.root.visible = false;
    return rebuilt;
  }

  buildPlayer(profile, at) {
    const cfg = characterFromProfile(profile);
    const char = createCharacter(cfg);
    const start = at || new THREE.Vector3(
      profile?.lastPosition?.x ?? WORLD.spawn.x,
      0,
      profile?.lastPosition?.z ?? WORLD.spawn.z,
    );
    this.yaw = profile?.lastPosition?.yaw ?? WORLD.spawn.yaw;
    char.root.position.copy(start);
    char.root.rotation.y = this.yaw;
    this.scene.add(char.root);
    this.player = char;
    this.player.position = start;
    this.playerY = 0;
    this.jumpVelocity = 0;

    const glow = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: glowTexture(), color: '#c8a24a', transparent: true, opacity: 0.5, depthWrite: false }),
    );
    glow.scale.set(3.4, 3.4, 1);
    glow.position.y = 0.08;
    char.root.add(glow);
    this.playerGlow = glow;
    return char;
  }

  buildAtmosphere() {
    // Rain
    const count = this.quality === 'low' ? 1200 : 4200;
    const positions = new Float32Array(count * 3);
    const speeds = new Float32Array(count);
    for (let i = 0; i < count; i += 1) {
      positions[i * 3] = (Math.random() - 0.5) * 120;
      positions[i * 3 + 1] = Math.random() * 60;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 120;
      speeds[i] = 24 + Math.random() * 26;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.rainSpeeds = speeds;
    this.rain = new THREE.Points(
      geo,
      new THREE.PointsMaterial({ color: '#9fb8cc', size: 0.24, transparent: true, opacity: 0.55, depthWrite: false }),
    );
    this.rain.visible = false;
    this.scene.add(this.rain);
  }

  buildWorldVehicles() {
    this.worldVehicles = [];
    for (const wv of WORLD_VEHICLES) {
      const spec = vehicleById(wv.model);
      if (!spec) continue;
      this.spawnVehicle(spec, { x: wv.x, z: wv.z, yaw: wv.yaw, id: wv.id, world: true });
    }
  }

  spawnVehicle(spec, { x, z, yaw = 0, id = null, world = false } = {}) {
    const mesh = createVehicle(spec);
    mesh.root.position.set(x, 0, z);
    mesh.root.rotation.y = yaw;
    this.scene.add(mesh.root);
    const rec = {
      id: id || `veh-${Math.random().toString(36).slice(2, 9)}`,
      spec,
      mesh,
      position: new THREE.Vector3(x, 0, z),
      yaw,
      speed: 0,
      steer: 0,
      altitude: 0,
      world,
      occupied: false,
    };
    this.ownedVehicles.set(rec.id, rec);
    if (world) this.worldVehicles.push(rec);
    return rec;
  }

  summonVehicle(spec, { distance = 14 } = {}) {
    const forward = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    const x = clamp(this.player.position.x + forward.x * distance, -1900, 1900);
    const z = clamp(this.player.position.z + forward.z * distance, -1900, 1900);
    const rec = this.spawnVehicle(spec, { x, z, yaw: this.yaw });
    this.onEvent({ type: 'notice', text: `${spec.name} delivered to your location.` });
    return rec;
  }

  buildTraffic() {
    const models = ['zenith-gt', 'regent-suv', 'eclipse-spyder', 'city-bus', 'hauler-truck', 'aegis-interceptor'];
    const count = this.quality === 'low' ? 10 : 22;
    for (let i = 0; i < count; i += 1) {
      const spec = vehicleById(models[i % models.length]);
      if (!spec) continue;
      const vertical = i % 2 === 0;
      const lane = vertical ? GRID_X[2 + (i % 7)] : GRID_Z[1 + (i % 6)];
      const mesh = createVehicle(spec);
      const obj = {
        spec,
        mesh,
        vertical,
        lane,
        t: Math.random() * 1800 - 1200,
        dir: i % 3 === 0 ? -1 : 1,
        speed: 12 + Math.random() * 8,
        offset: (i % 2 === 0 ? 1 : -1) * 5.2,
      };
      this.scene.add(mesh.root);
      this.traffic.push(obj);
    }
  }

  buildPedestrians() {
    const count = this.quality === 'low' ? 12 : 26;
    for (let i = 0; i < count; i += 1) {
      const char = createPedestrian(i);
      const onX = i % 2 === 0;
      const x = onX ? GRID_X[1 + (i % 9)] + 16 : -700 + Math.random() * 1800;
      const z = onX ? -1100 + Math.random() * 1700 : GRID_Z[1 + (i % 6)] + 16;
      char.root.position.set(x, 0, z);
      this.scene.add(char.root);
      this.pedestrians.push({
        char,
        axis: onX ? 'z' : 'x',
        dir: Math.random() > 0.5 ? 1 : -1,
        speed: 1.1 + Math.random() * 0.9,
        phase: Math.random() * 10,
      });
    }
  }

  buildWildlife() {
    const spots = [
      ...PARKS.map((p) => ({ x: p.x, z: p.z })),
      { x: -300, z: -1350 },
      { x: 120, z: -1300 },
      { x: 1000, z: -800 },
      { x: 1150, z: -650 },
    ];
    for (let i = 0; i < spots.length; i += 1) {
      const deer = createDeer();
      const s = spots[i];
      deer.position.set(s.x + (Math.random() - 0.5) * 40, 0, s.z + (Math.random() - 0.5) * 40);
      deer.rotation.y = Math.random() * Math.PI * 2;
      this.scene.add(deer);
      this.wildlife.push({ obj: deer, base: deer.position.clone(), phase: Math.random() * 6 });
    }
  }

  /* ----------------------------- avatars ----------------------------- */

  setRemotePlayers(list) {
    const seen = new Set();
    for (const p of list || []) {
      if (!p || p.id === this.profile?.id) continue;
      seen.add(p.id);
      if (!this.remotes.has(p.id)) this.addRemote(p);
      else this.updateRemote(p);
    }
    for (const id of [...this.remotes.keys()]) {
      if (!seen.has(id)) this.removeRemote(id);
    }
  }

  addRemote(p) {
    const cfg = characterFromProfile(p.profile || p);
    const char = createCharacter(cfg);
    char.root.position.set(p.x || 0, 0, p.z || 0);
    char.root.rotation.y = p.yaw || 0;
    this.scene.add(char.root);

    const tex = nameplateTexture(p.name || 'Citizen', p.title || '', p.role === 'president' ? '#ffd76a' : '#c8a24a');
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
    sprite.scale.set(4.4, 1.1, 1);
    sprite.position.y = 2.15;
    char.root.add(sprite);

    this.remotes.set(p.id, {
      id: p.id,
      char,
      sprite,
      target: new THREE.Vector3(p.x || 0, 0, p.z || 0),
      yaw: p.yaw || 0,
      targetYaw: p.yaw || 0,
      speed: 0,
      last: performance.now(),
      data: p,
    });
  }

  updateRemote(p) {
    const r = this.remotes.get(p.id);
    if (!r) return this.addRemote(p);
    if (p.x !== undefined) r.target.set(p.x, 0, p.z || 0);
    if (p.yaw !== undefined) r.targetYaw = p.yaw;
    r.data = { ...r.data, ...p };
    r.last = performance.now();
    if (p.name) {
      const tex = nameplateTexture(p.name, p.title || '', p.role === 'president' ? '#ffd76a' : '#c8a24a');
      r.sprite.material.map.dispose();
      r.sprite.material.map = tex;
      r.sprite.material.needsUpdate = true;
    }
  }

  removeRemote(id) {
    const r = this.remotes.get(id);
    if (!r) return;
    this.scene.remove(r.char.root);
    r.char.root.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
    });
    this.remotes.delete(id);
  }

  setBodyguards(list = [], motorcade = false) {
    for (const g of this.guards) {
      this.scene.remove(g.char.root);
    }
    this.guards = [];
    for (const g of this.escorts) {
      this.scene.remove(g.mesh.root);
    }
    this.escorts = [];
    if (!Array.isArray(list)) return;

    const formation = [
      { x: -1.6, z: -1.4 },
      { x: 1.6, z: -1.4 },
      { x: -2.6, z: 0.6 },
      { x: 2.6, z: 0.6 },
      { x: 0, z: -2.6 },
      { x: -4.0, z: -0.4 },
      { x: 4.0, z: -0.4 },
      { x: 0, z: 2.8 },
    ];
    list.slice(0, 8).forEach((g, i) => {
      const char = createCharacter({ character: { skin: '#a4693f', hair: '#141110', height: 1.02 }, guard: true });
      char.root.position.copy(this.player.position);
      this.scene.add(char.root);
      this.guards.push({
        id: g.id,
        char,
        offset: formation[i],
        name: g.name,
        role: g.role,
        target: new THREE.Vector3(),
      });
    });

    if (motorcade) {
      for (let i = 0; i < 2; i += 1) {
        const spec = vehicleById('aegis-interceptor');
        const mesh = createVehicle(spec);
        this.scene.add(mesh.root);
        this.escorts.push({ mesh, offset: i === 0 ? { x: -6, z: -16 } : { x: 6, z: -26 }, speed: 0 });
      }
    }
  }

  /* --------------------------- interactions -------------------------- */

  nearestBuilding() {
    if (this.interior) return null;
    const p = this.player.position;
    let best = null;
    let bestDist = Infinity;
    for (const b of BUILDINGS) {
      if (!b.interior) continue;
      const dx = Math.max(Math.abs(p.x - b.x) - b.w / 2, 0);
      const dz = Math.max(Math.abs(p.z - b.z) - b.d / 2, 0);
      const d = Math.hypot(dx, dz);
      if (d < bestDist) {
        bestDist = d;
        best = b;
      }
    }
    return bestDist < 16 ? best : null;
  }

  nearestVehicle() {
    if (this.interior) return null;
    let best = null;
    let bestDist = 7.5;
    for (const rec of this.ownedVehicles.values()) {
      const d = Math.hypot(rec.position.x - this.player.position.x, rec.position.z - this.player.position.z);
      if (d < bestDist) {
        bestDist = d;
        best = rec;
      }
    }
    return best;
  }

  enterInterior(id) {
    if (this.vehicle) this.exitVehicle(true);
    const interior = buildInterior(id);
    if (!interior) return;
    this.interior = interior;
    this.worldReturn = this.player.position.clone();
    this.player.position.set(interior.spawn.x, 0, interior.spawn.z);
    this.player.root.position.copy(this.player.position);
    this.scene.remove(this.player.root);
    interior.scene.add(this.player.root);
    interior.scene.add(this.camera);
    this.pitch = -0.1;
    this.yaw = Math.PI;
    this.onEvent({ type: 'entered', id, name: interior.name });
  }

  exitInterior() {
    if (!this.interior) return;
    const back = this.worldReturn || new THREE.Vector3(WORLD.spawn.x, 0, WORLD.spawn.z);
    this.interior.scene.remove(this.player.root);
    this.interior.scene.remove(this.camera);
    this.scene.add(this.player.root);
    this.scene.add(this.camera);
    this.player.position.copy(back);
    this.player.root.position.copy(back);
    this.player.root.rotation.y = this.yaw;
    this.interior = null;
    this.onEvent({ type: 'exited' });
  }

  enterVehicle(rec) {
    if (!rec || this.vehicle) return;
    this.vehicle = rec;
    rec.occupied = true;
    this.player.root.visible = false;
    rec.speed = 0;
    this.onEvent({ type: 'vehicle', action: 'enter', name: rec.spec.name, class: rec.spec.class, id: rec.id });
  }

  exitVehicle(silent = false) {
    if (!this.vehicle) return;
    const rec = this.vehicle;
    const side = new THREE.Vector3(Math.cos(rec.yaw), 0, -Math.sin(rec.yaw)).multiplyScalar(2.4);
    this.player.position.set(rec.position.x + side.x, 0, rec.position.z + side.z);
    this.player.root.position.copy(this.player.position);
    this.player.root.rotation.y = rec.yaw;
    this.player.root.visible = true;
    this.yaw = rec.yaw;
    rec.occupied = false;
    rec.speed = 0;
    this.vehicle = null;
    if (!silent) this.onEvent({ type: 'vehicle', action: 'exit' });
  }

  teleport(x, z, yaw = this.yaw) {
    if (this.vehicle) {
      this.vehicle.position.set(x, 0, z);
      this.vehicle.mesh.root.position.set(x, 0, z);
      this.vehicle.yaw = yaw;
    }
    this.player.position.set(x, 0, z);
    this.player.root.position.set(x, 0, z);
    this.yaw = yaw;
    if (this.interior) this.exitInterior();
  }

  /* ------------------------------ input ------------------------------ */

  bindEvents() {
    this.onKeyDown = (e) => {
      if (!this.inputEnabled) return;
      if (['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName)) return;
      this.keys.add(e.code);
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
      if (e.code === 'KeyE') this.interact('enter');
      if (e.code === 'KeyF') this.interact('vehicle');
      if (e.code === 'KeyG') this.interact('horn');
      if (e.code === 'Escape') {
        if (this.interior) this.exitInterior();
        this.onEvent({ type: 'escape' });
      }
      if (e.code === 'KeyM') this.onEvent({ type: 'hotkey', panel: 'map' });
      if (e.code === 'KeyB') this.onEvent({ type: 'hotkey', panel: 'bank' });
    };
    this.onKeyUp = (e) => this.keys.delete(e.code);

    this.onMouseMove = (e) => {
      if (!this.pointerLocked) return;
      this.look(e.movementX * 0.0024 * (this.sensitivity || 1), e.movementY * 0.0021 * (this.sensitivity || 1) * (this.invertY ? -1 : 1));
    };
    this.onCanvasClick = () => {
      if (!this.inputEnabled) return;
      if (!this.pointerLocked && this.canvas.requestPointerLock) this.canvas.requestPointerLock();
    };
    this.onPointerLockChange = () => {
      this.pointerLocked = document.pointerLockElement === this.canvas;
      this.onEvent({ type: 'pointerlock', locked: this.pointerLocked });
    };
    this.onResize = () => this.resize();
    this.onDragLook = null;

    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    document.addEventListener('mousemove', this.onMouseMove);
    this.canvas.addEventListener('click', this.onCanvasClick);
    document.addEventListener('pointerlockchange', this.onPointerLockChange);
    window.addEventListener('resize', this.onResize);
  }

  look(dx, dy) {
    this.yaw -= dx;
    this.pitch = clamp(this.pitch - dy, -0.9, 0.62);
  }

  setTouchMove(x, y) {
    this.touch.x = x;
    this.touch.y = y;
  }

  setInputEnabled(enabled) {
    this.inputEnabled = enabled;
    if (!enabled) {
      this.keys.clear();
      if (this.pointerLocked) document.exitPointerLock?.();
    }
  }

  interact(kind) {
    if (kind === 'enter') {
      if (this.interior) {
        this.exitInterior();
        return;
      }
      const b = this.nearestBuilding();
      if (b) this.enterInterior(b.interior);
      return;
    }
    if (kind === 'vehicle') {
      if (this.interior) return;
      if (this.vehicle) {
        this.exitVehicle();
        return;
      }
      const rec = this.nearestVehicle();
      if (rec) this.enterVehicle(rec);
      return;
    }
    if (kind === 'horn' && this.vehicle) this.onEvent({ type: 'horn' });
  }

  /* ----------------------------- movement ---------------------------- */

  collides(x, z, radius = 0.5) {
    if (this.interior) {
      const def = INTERIORS[this.interior.id];
      const hw = def.w / 2 - 1.6;
      const hd = def.d / 2 - 1.6;
      return Math.abs(x) > hw || Math.abs(z) > hd;
    }
    for (const c of COLLIDERS) {
      if (
        x > c.x - c.w / 2 - radius &&
        x < c.x + c.w / 2 + radius &&
        z > c.z - c.d / 2 - radius &&
        z < c.z + c.d / 2 + radius
      ) {
        return true;
      }
    }
    return false;
  }

  updatePlayer(dt) {
    if (!this.player) return;
    const forward = new THREE.Vector3();
    let moving = false;

    if (this.inputEnabled) {
      const k = this.keys;
      if (k.has('KeyW') || k.has('ArrowUp')) forward.z += 1;
      if (k.has('KeyS') || k.has('ArrowDown')) forward.z -= 1;
      if (k.has('KeyA') || k.has('ArrowLeft')) forward.x -= 1;
      if (k.has('KeyD') || k.has('ArrowRight')) forward.x += 1;
      forward.x += this.touch.x;
      forward.z += this.touch.y;
    }
    moving = forward.lengthSq() > 0.01;
    if (moving) forward.normalize();

    const run = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
    const speed = moving ? (run ? RUN_SPEED : FOOT_SPEED) : 0;

    if (this.vehicle) {
      this.updateVehicle(dt);
      return;
    }

    if (moving) {
      const sin = Math.sin(this.yaw);
      const cos = Math.cos(this.yaw);
      const dx = (forward.x * cos - forward.z * sin) * speed * dt;
      const dz = (forward.x * sin + forward.z * cos) * speed * dt;
      const nx = this.player.position.x + dx;
      const nz = this.player.position.z + dz;
      if (!this.collides(nx, this.player.position.z)) this.player.position.x = nx;
      if (!this.collides(this.player.position.x, nz)) this.player.position.z = nz;
      const targetYaw = Math.atan2(dx, dz);
      this.player.root.rotation.y = lerpAngle(this.player.root.rotation.y, targetYaw, Math.min(1, dt * 12));
    }

    // jump / gravity
    if (this.inputEnabled && this.keys.has('Space') && !this.airborne && !this.interior) {
      this.jumpVelocity = 5.2;
      this.airborne = true;
    }
    this.jumpVelocity -= 15 * dt;
    this.playerY = Math.max(0, this.playerY + this.jumpVelocity * dt);
    if (this.playerY <= 0) {
      this.playerY = 0;
      this.jumpVelocity = 0;
      this.airborne = false;
    }

    if (this.interior) {
      this.player.position.x = clamp(this.player.position.x, -INTERIORS[this.interior.id].w / 2 + 2, INTERIORS[this.interior.id].w / 2 - 2);
      this.player.position.z = clamp(this.player.position.z, -INTERIORS[this.interior.id].d / 2 + 2, INTERIORS[this.interior.id].d / 2 - 2);
    } else {
      this.player.position.x = clamp(this.player.position.x, -1950, 1950);
      this.player.position.z = clamp(this.player.position.z, -1950, 1950);
    }
    this.player.root.position.set(this.player.position.x, this.playerY, this.player.position.z);
    this.playerSpeed = moving ? speed : 0;
    this.player.update(dt, { speed, running: run, inAir: this.airborne });
  }

  updateVehicle(dt) {
    const v = this.vehicle;
    const k = this.keys;
    const spec = v.spec;
    const isAir = spec.kind === 'air';
    const isBoat = spec.kind === 'boat';
    let throttle = 0;
    if (this.inputEnabled) {
      if (k.has('KeyW') || k.has('ArrowUp')) throttle += 1;
      if (k.has('KeyS') || k.has('ArrowDown')) throttle -= 1;
    }
    const maxSpeed = (spec.speed || 120) / 3.6;
    const accel = (spec.accel || 9) * (isAir ? 0.7 : 1);
    if (throttle > 0) v.speed += accel * dt;
    else if (throttle < 0) v.speed -= accel * 1.4 * dt;
    else v.speed *= 1 - 0.6 * dt;

    const braking = this.inputEnabled && k.has('Space');
    if (braking) v.speed *= 1 - 2.6 * dt;

    v.speed = clamp(v.speed, -maxSpeed * 0.35, maxSpeed);

    let steerInput = 0;
    if (this.inputEnabled) {
      if (k.has('KeyA') || k.has('ArrowLeft')) steerInput -= 1;
      if (k.has('KeyD') || k.has('ArrowRight')) steerInput += 1;
    }
    steerInput += this.touch.x * 0.8;
    v.steer = steerInput;
    const turnRate = isAir ? 0.9 : isBoat ? 0.8 : 1.5;
    if (Math.abs(v.speed) > 0.2) {
      v.yaw -= steerInput * turnRate * dt * Math.min(1, Math.abs(v.speed) / 8 + 0.25) * Math.sign(v.speed);
    }

    const dx = Math.sin(v.yaw) * v.speed * dt;
    const dz = Math.cos(v.yaw) * v.speed * dt;
    const nx = v.position.x + dx;
    const nz = v.position.z + dz;

    if (isAir) {
      if (this.inputEnabled && (k.has('KeyQ') || k.has('ControlLeft'))) v.altitude = Math.max(0, v.altitude - 9 * dt);
      if (this.inputEnabled && (k.has('KeyR') || k.has('ShiftLeft'))) v.altitude = Math.min(320, v.altitude + 9 * dt);
      if (v.altitude > 0.5) {
        v.position.x = clamp(nx, -2400, 2400);
        v.position.z = clamp(nz, -2400, 2400);
      } else if (!this.collides(nx, v.position.z, 2)) {
        v.position.x = nx;
      }
      if (v.altitude <= 0.5 && !this.collides(v.position.x, nz, 2)) v.position.z = nz;
      v.mesh.root.position.set(v.position.x, v.altitude, v.position.z);
    } else if (isBoat) {
      if (!this.collides(nx, v.position.z, 2)) v.position.x = nx;
      if (!this.collides(v.position.x, nz, 2)) v.position.z = nz;
      v.mesh.root.position.set(v.position.x, 0.35, v.position.z);
    } else {
      const hit = this.collides(nx, nz, VEHICLE_RADIUS);
      if (!hit) {
        v.position.x = nx;
        v.position.z = nz;
      } else {
        v.speed *= -0.24;
      }
      v.mesh.root.position.set(v.position.x, 0, v.position.z);
    }

    v.mesh.root.rotation.y = v.yaw;
    v.mesh.update(dt, { speed: v.speed, steer: v.steer, lift: v.altitude });
    this.player.position.copy(v.position);
    this.player.root.position.set(v.position.x, v.altitude, v.position.z);
    this.playerSpeed = Math.abs(v.speed);
  }

  /* ------------------------------- NPCs ------------------------------ */

  updateTraffic(dt) {
    for (const car of this.traffic) {
      const span = 2000;
      car.t += car.dir * car.speed * dt;
      if (car.t > 1000) car.t = -1000;
      if (car.t < -1000) car.t = 1000;
      let x;
      let z;
      let yaw;
      if (car.vertical) {
        x = car.lane + car.offset * 0.4 * car.dir;
        z = car.t;
        yaw = car.dir > 0 ? 0 : Math.PI;
      } else {
        x = car.t;
        z = car.lane + car.offset * 0.4 * car.dir;
        yaw = car.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
      }
      car.mesh.root.position.set(x, 0, z);
      car.mesh.root.rotation.y = yaw;
      car.mesh.update(dt, { speed: car.speed, steer: 0 });
    }
  }

  updatePedestrians(dt, t) {
    for (const ped of this.pedestrians) {
      const speed = ped.speed;
      if (ped.axis === 'z') {
        ped.char.root.position.z += ped.dir * speed * dt;
        if (ped.char.root.position.z > 900 || ped.char.root.position.z < -1300) ped.dir *= -1;
        ped.char.root.rotation.y = ped.dir > 0 ? 0 : Math.PI;
      } else {
        ped.char.root.position.x += ped.dir * speed * dt;
        if (ped.char.root.position.x > 1300 || ped.char.root.position.x < -1300) ped.dir *= -1;
        ped.char.root.rotation.y = ped.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
      }
      ped.char.update(dt, { speed });
    }
    for (const w of this.wildlife) {
      w.obj.position.x = w.base.x + Math.sin(t * 0.12 + w.phase) * 12;
      w.obj.position.z = w.base.z + Math.cos(t * 0.09 + w.phase) * 10;
      w.obj.rotation.y = Math.sin(t * 0.12 + w.phase) * 1.4;
    }
  }

  updateGuards(dt) {
    if (!this.guards.length) return;
    const p = this.player.position;
    const sin = Math.sin(this.yaw);
    const cos = Math.cos(this.yaw);
    for (const g of this.guards) {
      const ox = g.offset.x * cos - g.offset.z * sin;
      const oz = g.offset.x * sin + g.offset.z * cos;
      g.target.set(p.x + ox, 0, p.z + oz);
      const dist = g.char.root.position.distanceTo(g.target);
      if (dist > 1.2) {
        const dir = g.target.clone().sub(g.char.root.position).normalize();
        const speed = Math.min(9.5, dist * 2.2);
        g.char.root.position.addScaledVector(dir, speed * dt);
        g.char.root.rotation.y = lerpAngle(g.char.root.rotation.y, Math.atan2(dir.x, dir.z), Math.min(1, dt * 8));
        g.char.update(dt, { speed: speed * 0.8 });
      } else {
        g.char.update(dt, { speed: 0 });
        g.char.root.rotation.y = lerpAngle(g.char.root.rotation.y, this.yaw, Math.min(1, dt * 3));
      }
    }
    for (const e of this.escorts) {
      const behind = this.vehicle ? this.vehicle.yaw : this.yaw;
      const bx = p.x - Math.sin(behind) * -e.offset.z - Math.cos(behind) * e.offset.x;
      const bz = p.z - Math.cos(behind) * -e.offset.z + Math.sin(behind) * e.offset.x;
      const target = new THREE.Vector3(bx, 0, bz);
      const dist = e.mesh.root.position.distanceTo(target);
      if (dist > 2) {
        const dir = target.clone().sub(e.mesh.root.position).normalize();
        e.mesh.root.position.addScaledVector(dir, Math.min(26, dist * 2.4) * dt);
        e.mesh.root.rotation.y = lerpAngle(e.mesh.root.rotation.y, Math.atan2(dir.x, dir.z), Math.min(1, dt * 4));
      }
      e.mesh.update(dt, { speed: 14, steer: 0 });
    }
  }

  /* ---------------------------- environment -------------------------- */

  updateEnvironment(dt, t) {
    const now = new Date(Date.now() + this.hourOffset * 3600 * 1000);
    const hour = now.getUTCHours() + now.getUTCMinutes() / 60;
    const weather = this.weatherOverride || this.weatherFor(hour);
    if (!this.lastHour || Math.abs(this.lastHour - hour) > 0.01 || weather !== this.lastWeather) {
      this.city.setEnvironment({ hour, weather });
      this.lastHour = hour;
      this.lastWeather = weather;
      this.sunDir = this.city.sun.position.clone().normalize();
      this.hour = hour;
      this.weather = weather;
    }

    // keep shadow volume centred on the player
    const focus = this.interior ? new THREE.Vector3(0, 0, 0) : this.player.position;
    this.city.sun.target.position.copy(focus);
    this.city.sun.position.copy(focus).addScaledVector(this.sunDir, 900);

    const wet = weather === 'rain' || weather === 'storm';
    this.rain.visible = wet && !this.interior;
    if (this.rain.visible) {
      const pos = this.rain.geometry.attributes.position;
      const arr = pos.array;
      const cx = this.player.position.x;
      const cz = this.player.position.z;
      for (let i = 0; i < arr.length / 3; i += 1) {
        arr[i * 3 + 1] -= this.rainSpeeds[i] * dt;
        arr[i * 3] += dt * 4;
        if (arr[i * 3 + 1] < 0) {
          arr[i * 3] = cx + (Math.random() - 0.5) * 120;
          arr[i * 3 + 1] = 55 + Math.random() * 15;
          arr[i * 3 + 2] = cz + (Math.random() - 0.5) * 120;
        }
      }
      pos.needsUpdate = true;
    }
    if (weather === 'storm') {
      if (!this.lightningAt || t > this.lightningAt) {
        this.lightningAt = t + 4 + Math.random() * 9;
        this.lightningFlash = 0.28;
      }
    }
    if (this.lightningFlash > 0) {
      this.lightningFlash -= dt;
      this.city.hemi.intensity += 2.6 * Math.max(0, this.lightningFlash);
    }

    if (this.playerGlow) {
      this.playerGlow.material.opacity = 0.12 + this.city.getNight() * 0.45;
    }
    this.city.update(dt, t);
    if (this.interior) this.interior.update(dt);
  }

  weatherFor(hour) {
    const cycle = Math.floor(Date.now() / 600000) % 7;
    if (cycle === 2 || cycle === 5) return 'rain';
    if (cycle === 3) return 'storm';
    if (cycle === 6) return 'fog';
    return hour > 6 && hour < 18 ? 'clear' : 'clear';
  }

  /* ------------------------------ camera ----------------------------- */

  updateCamera(dt) {
    const p = this.interior ? this.player.position : this.player.position;
    const night = this.city.getNight();
    if (this.vehicle) {
      const v = this.vehicle;
      const dist = v.spec.kind === 'air' ? 26 : v.spec.kind === 'boat' ? 20 : 11;
      const height = v.spec.kind === 'air' ? 9 : v.spec.kind === 'boat' ? 7 : 4.2;
      const camYaw = this.yaw;
      const desired = new THREE.Vector3(
        v.position.x - Math.sin(camYaw) * dist,
        height + v.altitude * 0.9,
        v.position.z - Math.cos(camYaw) * dist,
      );
      this.camera.position.lerp(desired, Math.min(1, dt * 6));
      const look = new THREE.Vector3(
        v.position.x + Math.sin(v.yaw) * 6,
        1.4 + v.altitude * 0.9,
        v.position.z + Math.cos(v.yaw) * 6,
      );
      this.camera.lookAt(look);
      this.camera.fov = 62 + Math.min(14, Math.abs(v.speed) * 0.35);
    } else {
      const dist = this.interior ? 3.6 : 5.4;
      const targetY = EYE + this.playerY;
      const offset = new THREE.Vector3(
        Math.sin(this.yaw) * Math.cos(this.pitch),
        Math.sin(this.pitch),
        Math.cos(this.yaw) * Math.cos(this.pitch),
      ).multiplyScalar(-dist);
      const desired = new THREE.Vector3(p.x + offset.x, targetY + 0.55 + offset.y * 1.1, p.z + offset.z);
      if (this.interior) {
        const def = INTERIORS[this.interior.id];
        desired.x = clamp(desired.x, -def.w / 2 + 1, def.w / 2 - 1);
        desired.z = clamp(desired.z, -def.d / 2 + 1, def.d / 2 - 1);
        desired.y = clamp(desired.y, 0.9, def.h - 0.6);
      }
      this.camera.position.lerp(desired, Math.min(1, dt * 10));
      this.camera.lookAt(p.x, targetY + 0.4, p.z);
      this.camera.fov = 62 + (this.playerSpeed > 6 ? 3 : 0);
    }
    this.camera.updateProjectionMatrix();

    // headlights of the driven vehicle
    if (this.vehicle) {
      if (!this.headlight) {
        this.headlight = new THREE.SpotLight('#fff2d0', 0, 90, 0.5, 0.4, 1.4);
        this.scene.add(this.headlight);
        this.scene.add(this.headlight.target);
      }
      this.headlight.intensity = night * 90 + (this.weather === 'fog' || this.weather === 'storm' ? 30 : 0);
      const v = this.vehicle;
      this.headlight.position.set(v.position.x, 1.1 + v.altitude, v.position.z);
      this.headlight.target.position.set(
        v.position.x + Math.sin(v.yaw) * 30,
        0.6 + v.altitude,
        v.position.z + Math.cos(v.yaw) * 30,
      );
    } else if (this.headlight) {
      this.headlight.intensity = 0;
    }
  }

  /* ------------------------------ status ----------------------------- */

  status() {
    // The HUD polls this the moment it mounts, before the world build creates
    // the player. Return a complete status so callers never see undefined.
    if (!this.player) {
      return {
        mode: 'foot',
        district: 'Neon Bay',
        position: { x: 0, z: 0 },
        speed: 0,
        vehicle: null,
        vehicleClass: null,
        interior: null,
        prompt: 'Streaming Neon Bay…',
        hour: 12,
        weather: 'clear',
        night: 0,
        yaw: 0,
      };
    }
    const p = this.player.position;
    const d = districtAt(p.x, p.z);
    let prompt = '';
    if (this.interior) {
      const distExit = Math.hypot(p.x - this.interior.exit.x, p.z - this.interior.exit.z);
      prompt = distExit < 9 ? `E — Leave ${this.interior.name}` : 'E — Leave interior';
    } else if (this.vehicle) {
      prompt = 'F — Exit vehicle   ·   Space — Brake   ·   Shift — Accelerate';
      if (this.vehicle.spec.kind === 'air') prompt = 'F — Exit aircraft   ·   R/Shift — Climb   ·   Q/Ctrl — Descend';
    } else {
      const b = this.nearestBuilding();
      if (b) prompt = `E — Enter ${b.name}`;
      const v = this.nearestVehicle();
      if (v) prompt = `${prompt ? `${prompt}   ·   ` : ''}F — Drive ${v.spec.name}`;
    }
    return {
      mode: this.interior ? 'interior' : this.vehicle ? 'vehicle' : 'foot',
      district: this.interior ? this.interior.name : d.name,
      position: { x: Math.round(p.x), z: Math.round(p.z) },
      speed: Math.round((this.vehicle ? Math.abs(this.vehicle.speed) : this.playerSpeed) * 3.6),
      vehicle: this.vehicle ? this.vehicle.spec.name : null,
      vehicleClass: this.vehicle ? this.vehicle.spec.class : null,
      interior: this.interior ? this.interior.name : null,
      prompt,
      hour: Math.round((this.hour || 12) * 10) / 10,
      weather: this.weather || 'clear',
      night: Math.round((this.city?.getNight() || 0) * 100) / 100,
      yaw: this.yaw,
    };
  }

  minimapData() {
    const players = [...this.remotes.values()].map((r) => ({
      id: r.id,
      name: r.data.name,
      x: r.char.root.position.x,
      z: r.char.root.position.z,
      friend: !!r.data.friend,
    }));
    const vehicles = [...this.ownedVehicles.values()]
      .filter((v) => !v.world)
      .map((v) => ({ id: v.id, x: v.position.x, z: v.position.z, name: v.spec.name }));
    return { players, vehicles };
  }

  /* ------------------------------- loop ------------------------------ */

  resize() {
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
    if (this.composer) this.composer.setSize(w, h);
  }

  renderLoop() {
    if (this.disposed) return;
    requestAnimationFrame(() => this.renderLoop());
    const dt = Math.min(0.05, this.clock.getDelta());
    const t = this.clock.elapsedTime;

    if (this.inputEnabled) {
      if (!this.vehicle) this.updatePlayer(dt);
      else this.updateVehicle(dt);
    }
    if (this.vehicle && !this.interior) {
      // keep player avatar glued to the vehicle
      this.player.root.position.set(this.vehicle.position.x, this.vehicle.altitude, this.vehicle.position.z);
    }
    if (!this.interior) {
      this.updateTraffic(dt);
      this.updatePedestrians(dt, t);
      this.updateGuards(dt);
    }

    for (const r of this.remotes.values()) {
      const k = Math.min(1, dt * 8);
      r.char.root.position.lerp(r.target, k);
      r.char.root.rotation.y = lerpAngle(r.char.root.rotation.y, r.targetYaw, Math.min(1, dt * 7));
      const dist = r.char.root.position.distanceTo(r.target);
      r.char.update(dt, { speed: dist > 0.4 ? Math.min(6, dist * 8) : 0 });
      r.sprite.visible = this.camera.position.distanceTo(r.char.root.position) < 90;
    }

    this.updateEnvironment(dt, t);
    this.updateCamera(dt);

    const scene = this.interior ? this.interior.scene : this.scene;
    if (this.composer) {
      if (this.interior) {
        this.renderer.render(scene, this.camera);
      } else {
        this.composer.render();
      }
    } else {
      this.renderer.render(scene, this.camera);
    }

    if (this.onStatusTick) this.onStatusTick(this.status());
  }

  dispose() {
    this.disposed = true;
    this.running = false;
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    document.removeEventListener('mousemove', this.onMouseMove);
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);
    window.removeEventListener('resize', this.onResize);
    this.canvas.removeEventListener('click', this.onCanvasClick);
    this.renderer?.dispose();
  }
}
