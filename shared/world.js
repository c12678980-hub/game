/**
 * NATION LIFE RP — shared world definition.
 *
 * This module is imported by BOTH the browser client (rendering) and the Node
 * game server (spawning, validation, economy). It must stay free of DOM and
 * Node-specific APIs, and generation must be deterministic so every client and
 * the server agree on where every building, road and interior is.
 */

export const COUNTRY = {
  name: 'Republic of Aventia',
  capital: 'Neon Bay',
  currency: 'AVC',
  motto: 'Wealth. Power. Legacy.',
  foundingYear: 1912,
};

/** World is centred on (0,0); the ocean occupies everything south of OCEAN_Z. */
export const WORLD = {
  half: 2000,
  groundSize: 4400,
  oceanZ: 900,
  beachZ: 780,
  mountainZ: -1500,
  spawn: { x: -130, z: 150, yaw: Math.PI },
};

const SEED = 20260214;

function mulberry32(a) {
  return function rng() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const rng = mulberry32(SEED);
const pick = (arr) => arr[Math.floor(rng() * arr.length)];
const rand = (min, max) => min + rng() * (max - min);

/* ------------------------------------------------------------------ *
 * Districts
 * ------------------------------------------------------------------ */

export const DISTRICTS = [
  { id: 'capitol', name: 'Capitol District', x0: -1300, x1: -780, z0: -1200, z1: -420, style: 'government', ground: '#1c2430' },
  { id: 'downtown', name: 'Neon Bay Downtown', x0: -780, x1: 260, z0: -680, z1: 100, style: 'tower', ground: '#1a2029' },
  { id: 'entertainment', name: 'Velvet Strip', x0: 260, x1: 780, z0: -420, z1: 360, style: 'leisure', ground: '#241d29' },
  { id: 'hills', name: 'Emerald Hills', x0: 780, x1: 1400, z0: -1000, z1: -160, style: 'villa', ground: '#1b2a20' },
  { id: 'marina', name: 'Marina Bay', x0: 500, x1: 1400, z0: 360, z1: 800, style: 'port', ground: '#17242c' },
  { id: 'airport', name: 'Liberty International', x0: -1950, x1: -1330, z0: 60, z1: 800, style: 'airport', ground: '#20242a' },
  { id: 'countryside', name: 'Riverton Countryside', x0: -700, x1: 520, z0: -1500, z1: -1220, style: 'village', ground: '#1e2a1c' },
  { id: 'westend', name: 'West End', x0: -1330, x1: -780, z0: -420, z1: 700, style: 'midrise', ground: '#1d232b' },
  { id: 'eastend', name: 'East End', x0: 780, x1: 1400, z0: -160, z1: 360, style: 'midrise', ground: '#1f2530' },
  { id: 'coast', name: 'Coastal Highway', x0: -700, x1: 520, z0: 360, z1: 800, style: 'leisure', ground: '#212a2c' },
];

export function districtAt(x, z) {
  for (const d of DISTRICTS) {
    if (x >= d.x0 && x <= d.x1 && z >= d.z0 && z <= d.z1) return d;
  }
  return { id: 'outskirts', name: 'Aventia Outskirts', style: 'village', ground: '#1c2419' };
}

/* ------------------------------------------------------------------ *
 * Road grid
 * ------------------------------------------------------------------ */

const ROAD_HALF = 11;
const SIDEWALK = 6;
export const GRID_X = [-1300, -1040, -780, -520, -260, 0, 260, 520, 780, 1040, 1300];
export const GRID_Z = [-1200, -940, -680, -420, -160, 100, 360, 620];

export const ROADS = [];
for (const x of GRID_X) {
  ROADS.push({ id: `v${x}`, axis: 'z', x, z: -1260, w: ROAD_HALF * 2, d: 2020, name: `Avenue ${GRID_X.indexOf(x) + 1}` });
}
for (const z of GRID_Z) {
  ROADS.push({ id: `h${z}`, axis: 'x', x: -1360, z, w: 2740, d: ROAD_HALF * 2, name: `Street ${GRID_Z.indexOf(z) + 1}` });
}
// Coastal highway + airport access road (outside the urban grid).
ROADS.push({ id: 'coastal', axis: 'x', x: -1330, z: 700, w: 2800, d: 30, name: 'Coastal Highway' });
ROADS.push({ id: 'airport-link', axis: 'x', x: -1640, z: 300, w: 620, d: 24, name: 'Airport Link' });

export const ROAD_HALF_WIDTH = ROAD_HALF;

export function isOnRoad(x, z) {
  for (const r of ROADS) {
    const hw = r.w / 2;
    const hd = r.d / 2;
    if (Math.abs(x - r.x) <= hw && Math.abs(z - r.z) <= hd) return true;
  }
  return false;
}

/* ------------------------------------------------------------------ *
 * Landmarks — hand-authored buildings that anchor the map
 * ------------------------------------------------------------------ */

const LANDMARK_SPECS = [
  { id: 'palace', name: 'Presidential Palace', kind: 'government', x: -910, z: -810, w: 170, d: 120, h: 48, color: '#e8e2d2', interior: 'palace', icon: 'crown', landmark: true },
  { id: 'parliament', name: 'Parliament House', kind: 'government', x: -1170, z: -810, w: 110, d: 90, h: 34, color: '#d9d3c4', interior: null, icon: 'gov', landmark: true },
  { id: 'government-hq', name: 'Government Headquarters', kind: 'government', x: -910, z: -550, w: 130, d: 96, h: 62, color: '#cfd6dd', interior: 'government', icon: 'gov', landmark: true },
  { id: 'bank', name: 'Liberty National Bank', kind: 'civic', x: -130, z: -30, w: 84, d: 72, h: 46, color: '#c8b98f', interior: 'bank', icon: 'bank', landmark: true },
  { id: 'hotel', name: 'Grand Meridian Hotel', kind: 'hotel', x: 130, z: -290, w: 92, d: 84, h: 104, color: '#2b3a4a', interior: 'hotel', icon: 'hotel', landmark: true },
  { id: 'mall', name: 'Aurora Shopping Mall', kind: 'mall', x: 390, z: -30, w: 146, d: 124, h: 36, color: '#3a3348', interior: 'mall', icon: 'shop', landmark: true },
  { id: 'club', name: 'Velvet Nightclub', kind: 'leisure', x: 390, z: 230, w: 76, d: 64, h: 26, color: '#2a1636', interior: 'club', icon: 'club', landmark: true },
  { id: 'police', name: 'Metro Police Headquarters', kind: 'civic', x: -390, z: -30, w: 84, d: 72, h: 52, color: '#1f2c40', interior: 'police', icon: 'police', landmark: true },
  { id: 'hospital', name: 'St. Aurora Hospital', kind: 'civic', x: -390, z: 230, w: 104, d: 92, h: 64, color: '#dfe7ea', interior: 'hospital', icon: 'hospital', landmark: true },
  { id: 'security-hq', name: 'Aegis Security Headquarters', kind: 'civic', x: -650, z: -550, w: 74, d: 64, h: 42, color: '#20262e', interior: 'security', icon: 'shield', landmark: true },
  { id: 'mansion', name: 'Skyline Mansion', kind: 'villa', x: 910, z: -550, w: 96, d: 76, h: 28, color: '#efe9dd', interior: 'mansion', icon: 'home', landmark: true },
  { id: 'yacht-club', name: 'Marina Bay Yacht Club', kind: 'leisure', x: 910, z: 490, w: 86, d: 70, h: 24, color: '#e6ecf0', interior: 'yachtclub', icon: 'yacht', landmark: true },
  { id: 'terminal', name: 'Liberty International Terminal', kind: 'airport', x: -1520, z: 220, w: 150, d: 70, h: 28, color: '#dfe6ee', interior: 'terminal', icon: 'plane', landmark: true },
  { id: 'dealership', name: 'Aventia Motors Dealership', kind: 'shop', x: 130, z: 230, w: 96, d: 78, h: 22, color: '#161c26', interior: 'garage', icon: 'car', landmark: true },
  { id: 'sky-tower', name: 'Aurora Sky Tower', kind: 'tower', x: 390, z: -290, w: 74, d: 74, h: 232, color: '#26313d', interior: 'penthouse', icon: 'tower', landmark: true },
];

/* ------------------------------------------------------------------ *
 * Generic building generation (fills every block not used by a landmark)
 * ------------------------------------------------------------------ */

const TOWER_COLORS = ['#232e3b', '#2b3646', '#1d2734', '#33404f', '#28323f', '#39434f', '#1a2430', '#2f3a48'];
const VILLA_COLORS = ['#e7dfd0', '#ded6c6', '#f0eadc', '#d8cfbe', '#e2d9c9'];
const HOUSE_COLORS = ['#c9b79c', '#b7a184', '#d8c6a8', '#a8977c', '#cbbfa9', '#9c8d78'];
const WAREHOUSE_COLORS = ['#3d464e', '#333b42', '#454e57', '#2b3238'];
const LEISURE_COLORS = ['#3a2c44', '#2c3440', '#463048', '#33384a', '#2a2334'];

const RESERVED = [];
function reserve(b, pad = 12) {
  RESERVED.push({ x0: b.x - b.w / 2 - pad, x1: b.x + b.w / 2 + pad, z0: b.z - b.d / 2 - pad, z1: b.z + b.d / 2 + pad });
}
function overlapsReserved(x, z, w, d) {
  const x0 = x - w / 2, x1 = x + w / 2, z0 = z - d / 2, z1 = z + d / 2;
  for (const r of RESERVED) {
    if (x0 < r.x1 && x1 > r.x0 && z0 < r.z1 && z1 > r.z0) return true;
  }
  return false;
}

export const BUILDINGS = [];
let buildingSeq = 0;

function addBuilding(spec) {
  const b = {
    id: spec.id || `b${buildingSeq++}`,
    name: spec.name || null,
    kind: spec.kind || 'tower',
    x: Math.round(spec.x),
    z: Math.round(spec.z),
    w: Math.round(spec.w),
    d: Math.round(spec.d),
    h: Math.round(spec.h),
    rot: spec.rot || 0,
    color: spec.color,
    interior: spec.interior || null,
    icon: spec.icon || null,
    landmark: !!spec.landmark,
    enterable: !!spec.interior,
  };
  BUILDINGS.push(b);
  return b;
}

for (const lm of LANDMARK_SPECS) {
  addBuilding(lm);
  reserve(lm, lm.landmark ? 20 : 12);
}

// Airport fixtures (runway + hangars live west of the city grid).
export const AIRPORT = {
  runway: { x: -1810, z: 470, w: 90, d: 640, name: 'Runway 09/27' },
  apron: { x: -1690, z: 470, w: 150, d: 320 },
  hangars: [
    { x: -1690, z: 240, w: 70, d: 50, h: 22 },
    { x: -1690, z: 360, w: 70, d: 50, h: 22 },
  ],
  tower: { x: -1600, z: 170, w: 22, d: 22, h: 58 },
};
for (const h of AIRPORT.hangars) {
  addBuilding({ name: 'Private Aviation Hangar', kind: 'hangar', x: h.x, z: h.z, w: h.w, d: h.d, h: h.h, color: '#3a434c' });
  reserve({ x: h.x, z: h.z, w: h.w, d: h.d }, 10);
}
reserve({ x: AIRPORT.runway.x, z: AIRPORT.runway.z, w: AIRPORT.runway.w + 40, d: AIRPORT.runway.d }, 10);
reserve({ x: AIRPORT.tower.x, z: AIRPORT.tower.z, w: 40, d: 40 }, 6);

// Marina docks
export const DOCKS = [
  { x: 1120, z: 800, w: 26, d: 130 },
  { x: 1200, z: 800, w: 26, d: 130 },
  { x: 1280, z: 800, w: 26, d: 130 },
  { x: 760, z: 800, w: 26, d: 110 },
];
for (const d of DOCKS) reserve({ x: d.x, z: d.z + 30, w: d.w + 20, d: 40 }, 4);

const CELL_INSET = ROAD_HALF + SIDEWALK;

function fillBlock(x0, x1, z0, z1) {
  const cx = (x0 + x1) / 2;
  const cz = (z0 + z1) / 2;
  const district = districtAt(cx, cz);
  const style = district.style;

  if (style === 'airport') return;

  const maxW = x1 - x0;
  const maxD = z1 - z0;

  if (style === 'village') {
    const count = 2 + Math.floor(rng() * 2);
    for (let i = 0; i < count; i += 1) {
      const w = rand(14, 22);
      const d = rand(14, 22);
      const x = rand(x0 + w / 2 + 2, x1 - w / 2 - 2);
      const z = rand(z0 + d / 2 + 2, z1 - d / 2 - 2);
      if (overlapsReserved(x, z, w, d)) continue;
      addBuilding({ name: null, kind: 'house', x, z, w, d, h: rand(9, 15), color: pick(HOUSE_COLORS) });
    }
    return;
  }

  if (style === 'villa') {
    const w = Math.min(maxW - 20, rand(30, 46));
    const d = Math.min(maxD - 20, rand(28, 42));
    const x = cx + rand(-8, 8);
    const z = cz + rand(-8, 8);
    if (!overlapsReserved(x, z, w, d)) {
      addBuilding({ name: null, kind: 'villa', x, z, w, d, h: rand(14, 24), color: pick(VILLA_COLORS) });
    }
    return;
  }

  if (style === 'port') {
    const w = Math.min(maxW - 24, rand(50, 90));
    const d = Math.min(maxD - 24, rand(40, 70));
    const x = cx + rand(-14, 14);
    const z = cz + rand(-14, 14);
    if (!overlapsReserved(x, z, w, d)) {
      addBuilding({ name: null, kind: 'warehouse', x, z, w, d, h: rand(10, 22), color: pick(WAREHOUSE_COLORS) });
    }
    return;
  }

  // Urban blocks: 1 large or up to 4 smaller footprints.
  const layout = rng();
  const spots =
    layout > 0.62
      ? [[cx, cz, Math.min(maxW - 26, rand(70, 120)), Math.min(maxD - 26, rand(60, 110))]]
      : [
          [x0 + maxW * 0.28, z0 + maxD * 0.28, maxW * 0.4, maxD * 0.4],
          [x1 - maxW * 0.28, z0 + maxD * 0.28, maxW * 0.4, maxD * 0.4],
          [x0 + maxW * 0.28, z1 - maxD * 0.28, maxW * 0.4, maxD * 0.4],
          [x1 - maxW * 0.28, z1 - maxD * 0.28, maxW * 0.4, maxD * 0.4],
        ];

  for (const [sx, sz, sw, sd] of spots) {
    const w = Math.max(18, sw - rand(2, 10));
    const d = Math.max(18, sd - rand(2, 10));
    if (overlapsReserved(sx, sz, w, d)) continue;

    let h;
    let color;
    let kind;
    if (style === 'tower') {
      h = rand(52, 214);
      color = pick(TOWER_COLORS);
      kind = h > 130 ? 'tower' : 'office';
    } else if (style === 'government') {
      h = rand(22, 46);
      color = pick(['#d6d0c1', '#c8c2b3', '#e3ddce']);
      kind = 'government';
    } else if (style === 'leisure') {
      h = rand(18, 54);
      color = pick(LEISURE_COLORS);
      kind = rng() > 0.5 ? 'shop' : 'leisure';
    } else {
      h = rand(22, 68);
      color = pick(TOWER_COLORS);
      kind = 'office';
    }
    addBuilding({ name: null, kind, x: sx, z: sz, w, d, h, color });
  }
}

for (let i = 0; i < GRID_X.length - 1; i += 1) {
  for (let j = 0; j < GRID_Z.length - 1; j += 1) {
    const x0 = GRID_X[i] + CELL_INSET;
    const x1 = GRID_X[i + 1] - CELL_INSET;
    const z0 = GRID_Z[j] + CELL_INSET;
    const z1 = GRID_Z[j + 1] - CELL_INSET;
    if (x1 - x0 < 40 || z1 - z0 < 40) continue;
    // Leave a handful of blocks as public parks for breathing room.
    if ((i * 7 + j * 3) % 11 === 0) {
      BUILDINGS.push;
      continue;
    }
    fillBlock(x0, x1, z0, z1);
  }
}

export const PARKS = [
  { x: -130, z: 100, w: 180, d: 100, name: 'Liberty Park' },
  { x: 650, z: -550, w: 120, d: 120, name: 'Aurora Gardens' },
  { x: -650, z: 230, w: 140, d: 110, name: 'Capitol Green' },
];

/** Axis-aligned colliders used by client physics and server sanity checks. */
export const COLLIDERS = BUILDINGS.map((b) => ({
  id: b.id,
  x: b.x,
  z: b.z,
  w: b.w,
  d: b.d,
  h: b.h,
}));

export function buildingById(id) {
  return BUILDINGS.find((b) => b.id === id);
}

/** Nearest enterable building to a point (used by the interaction prompt). */
export function nearestEnterable(x, z, maxDist = 26) {
  let best = null;
  let bestD = maxDist;
  for (const b of BUILDINGS) {
    if (!b.interior) continue;
    const dx = Math.max(Math.abs(x - b.x) - b.w / 2, 0);
    const dz = Math.max(Math.abs(z - b.z) - b.d / 2, 0);
    const d = Math.hypot(dx, dz);
    if (d < bestD) {
      bestD = d;
      best = b;
    }
  }
  return best;
}

/* ------------------------------------------------------------------ *
 * Interiors — parametric luxury rooms. Every enterable landmark has one.
 * ------------------------------------------------------------------ */

const INTERIOR_THEMES = {
  palace: { floor: '#3b3128', wall: '#efe7d6', accent: '#c8a24a', ceil: 12, columns: true, carpet: '#7c1c22' },
  government: { floor: '#2c3238', wall: '#d8dde2', accent: '#3f6fa8', ceil: 9, columns: true, carpet: null },
  bank: { floor: '#2a2b2e', wall: '#d9d2c0', accent: '#b9962f', ceil: 10, columns: true, carpet: '#1c1d21' },
  hotel: { floor: '#33291f', wall: '#e6dccb', accent: '#c39b52', ceil: 11, columns: true, carpet: '#4a2c2f' },
  mall: { floor: '#3a3d44', wall: '#e3e6ea', accent: '#6f8cff', ceil: 14, columns: true, carpet: null },
  club: { floor: '#161018', wall: '#2a1c33', accent: '#ff2fa8', ceil: 9, columns: false, carpet: null },
  police: { floor: '#232a33', wall: '#b9c3cc', accent: '#2f6fd0', ceil: 8, columns: false, carpet: null },
  hospital: { floor: '#dfe6e9', wall: '#f4f8f9', accent: '#2fb1a4', ceil: 8, columns: false, carpet: null },
  security: { floor: '#161a20', wall: '#2b333d', accent: '#39d0a0', ceil: 8, columns: false, carpet: null },
  mansion: { floor: '#4a3527', wall: '#f2e9da', accent: '#c9a24d', ceil: 10, columns: true, carpet: '#5c3b30' },
  yachtclub: { floor: '#25323a', wall: '#e8eef1', accent: '#3fa9c9', ceil: 9, columns: false, carpet: null },
  terminal: { floor: '#2c3238', wall: '#dfe7ef', accent: '#4f8fd0', ceil: 13, columns: true, carpet: null },
  garage: { floor: '#15181d', wall: '#232a33', accent: '#ff9a2f', ceil: 10, columns: false, carpet: null },
  penthouse: { floor: '#2a2420', wall: '#1d2229', accent: '#e0b25c', ceil: 11, columns: false, carpet: '#3a2a2a' },
};

const INTERIOR_META = {
  palace: { name: 'Presidential Palace — Grand Hall', w: 120, d: 90, spawn: { x: 0, z: 34 }, exit: { x: 0, z: 42 } },
  government: { name: 'Government Headquarters — Cabinet Floor', w: 100, d: 80, spawn: { x: 0, z: 30 }, exit: { x: 0, z: 37 } },
  bank: { name: 'Liberty National Bank — Main Hall', w: 90, d: 70, spawn: { x: 0, z: 26 }, exit: { x: 0, z: 33 } },
  hotel: { name: 'Grand Meridian — Lobby', w: 100, d: 80, spawn: { x: 0, z: 30 }, exit: { x: 0, z: 37 } },
  mall: { name: 'Aurora Mall — Atrium', w: 130, d: 100, spawn: { x: 0, z: 40 }, exit: { x: 0, z: 47 } },
  club: { name: 'Velvet Nightclub — Main Floor', w: 80, d: 64, spawn: { x: 0, z: 24 }, exit: { x: 0, z: 30 } },
  police: { name: 'Metro Police HQ — Operations', w: 90, d: 70, spawn: { x: 0, z: 26 }, exit: { x: 0, z: 33 } },
  hospital: { name: 'St. Aurora Hospital — Reception', w: 96, d: 76, spawn: { x: 0, z: 28 }, exit: { x: 0, z: 35 } },
  security: { name: 'Aegis Security HQ — Control Room', w: 84, d: 66, spawn: { x: 0, z: 24 }, exit: { x: 0, z: 31 } },
  mansion: { name: 'Skyline Mansion — Great Room', w: 100, d: 76, spawn: { x: 0, z: 28 }, exit: { x: 0, z: 35 } },
  yachtclub: { name: 'Marina Bay Yacht Club — Lounge', w: 88, d: 68, spawn: { x: 0, z: 24 }, exit: { x: 0, z: 31 } },
  terminal: { name: 'Liberty International — Departures', w: 140, d: 90, spawn: { x: 0, z: 36 }, exit: { x: 0, z: 43 } },
  garage: { name: 'Aventia Motors — Showroom', w: 100, d: 80, spawn: { x: 0, z: 30 }, exit: { x: 0, z: 37 } },
  penthouse: { name: 'Aurora Sky Tower — Penthouse', w: 96, d: 78, spawn: { x: 0, z: 28 }, exit: { x: 0, z: 35 } },
};

function prop(kind, x, z, w, d, h, color, extra = {}) {
  return { kind, x, z, w, d, h, color, ...extra };
}

function themeProps(id, meta, theme) {
  const { w, d } = meta;
  const hw = w / 2;
  const hd = d / 2;
  const props = [];
  const wall = theme.wall;

  // Carpet runner down the centre of grand rooms.
  if (theme.carpet) props.push(prop('carpet', 0, 0, Math.min(26, w * 0.28), d * 0.8, 0.04, theme.carpet));
  // Perimeter columns
  if (theme.columns) {
    for (let i = -1; i <= 1; i += 1) {
      props.push(prop('column', i * (hw - 12), -hd + 12, 3.2, 3.2, theme.ceil, wall));
      props.push(prop('column', i * (hw - 12), hd - 12, 3.2, 3.2, theme.ceil, wall));
    }
  }
  // Reception counter near the entrance
  props.push(prop('counter', 0, hd - 16, 16, 3.4, 2.6, theme.accent));
  // Lounge cluster
  props.push(prop('sofa', -hw * 0.45, 2, 9, 3.4, 2.2, '#2d3540'));
  props.push(prop('sofa', hw * 0.45, 2, 9, 3.4, 2.2, '#2d3540'));
  props.push(prop('table', 0, 2, 5, 5, 1.1, '#4a3a2c'));
  // Plants
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      props.push(prop('plant', sx * (hw - 7), sz * (hd - 7), 2.4, 2.4, 4.4, '#2f6b3a'));
    }
  }
  // Ceiling light panels
  for (let i = -1; i <= 1; i += 1) {
    props.push(prop('light', i * (hw * 0.45), 0, 14, 5, 0.4, '#ffe9c2'));
  }

  switch (id) {
    case 'palace':
      props.push(prop('podium', 0, -hd * 0.55, 12, 6, 3.2, theme.accent));
      props.push(prop('throne', 0, -hd * 0.55, 5, 4, 5.2, '#8d1f27'));
      props.push(prop('flag', -14, -hd * 0.6, 0.6, 0.6, 12, '#c8a24a'));
      props.push(prop('flag', 14, -hd * 0.6, 0.6, 0.6, 12, '#c8a24a'));
      props.push(prop('screen', -hw * 0.7, -hd * 0.75, 12, 0.5, 6, '#39d0a0'));
      break;
    case 'government':
      props.push(prop('table', 0, -hd * 0.45, 34, 10, 2.4, '#3b2f26'));
      for (let i = -2; i <= 2; i += 1) props.push(prop('chair', i * 7, -hd * 0.45 + 7, 2, 2, 2.6, '#1f2933'));
      props.push(prop('screen', 0, -hd + 3, 26, 0.6, 9, '#3f6fa8'));
      break;
    case 'bank':
      for (let i = -2; i <= 2; i += 1) props.push(prop('teller', i * 14, hd - 16, 11, 2.6, 2.4, '#3a3630'));
      props.push(prop('vault', 0, -hd * 0.6, 20, 6, 12, '#6b6f74'));
      props.push(prop('screen', 0, -hd + 2, 18, 0.5, 6, '#b9962f'));
      break;
    case 'hotel':
      props.push(prop('bar', -hw * 0.6, -hd * 0.5, 22, 6, 3.4, '#6b4a2f'));
      props.push(prop('table', hw * 0.5, -hd * 0.4, 7, 7, 1.1, '#3c2c22'));
      props.push(prop('podium', 0, 0, 6, 4, 3, '#c39b52'));
      break;
    case 'mall':
      for (let i = -2; i <= 2; i += 1) {
        props.push(prop('shopfront', i * 24, -hd * 0.55, 18, 8, 9, i % 2 ? '#5d4a72' : '#3f5d72'));
      }
      props.push(prop('fountain', 0, 6, 16, 16, 1.6, '#5f8fb8'));
      props.push(prop('escalator', hw * 0.55, 0, 10, 24, 6, '#8a949e'));
      break;
    case 'club':
      props.push(prop('bar', -hw * 0.55, -hd * 0.55, 22, 6, 3.2, '#4a2a5c'));
      props.push(prop('dj', hw * 0.45, -hd * 0.6, 12, 6, 3.6, '#ff2fa8'));
      props.push(prop('dancefloor', 0, 4, 34, 26, 0.08, '#241832'));
      props.push(prop('screen', 0, -hd + 2, 30, 0.5, 8, '#ff2fa8'));
      break;
    case 'police':
      for (let i = -1; i <= 1; i += 1) props.push(prop('desk', i * 20, -4, 14, 6, 2.4, '#33404d'));
      props.push(prop('screen', 0, -hd + 2, 24, 0.5, 7, '#2f6fd0'));
      props.push(prop('cells', -hw * 0.65, -hd * 0.55, 16, 10, 5, '#4a545e'));
      break;
    case 'hospital':
      props.push(prop('desk', 0, hd - 20, 22, 5, 2.4, '#cfd8dc'));
      for (let i = -1; i <= 1; i += 1) props.push(prop('bed', i * 22, -hd * 0.5, 8, 16, 2, '#e8f1f2'));
      props.push(prop('screen', 0, -hd + 2, 20, 0.5, 6, '#2fb1a4'));
      break;
    case 'security':
      props.push(prop('console', 0, -hd * 0.55, 40, 8, 3, '#1c242c'));
      for (let i = -1; i <= 1; i += 1) props.push(prop('screen', i * 14, -hd + 3, 12, 0.6, 8, '#39d0a0'));
      props.push(prop('lockers', hw * 0.7, -hd * 0.4, 12, 6, 7, '#2b333d'));
      break;
    case 'mansion':
      props.push(prop('bar', hw * 0.6, -hd * 0.45, 20, 6, 3.2, '#6b4a2f'));
      props.push(prop('piano', -hw * 0.5, -hd * 0.4, 8, 6, 3, '#111417'));
      props.push(prop('fireplace', 0, -hd + 3, 14, 3, 8, '#3a2a22'));
      props.push(prop('table', 0, 8, 9, 5, 1.1, '#5a3f2c'));
      break;
    case 'yachtclub':
      props.push(prop('bar', -hw * 0.5, -hd * 0.5, 24, 6, 3.2, '#2f4a57'));
      props.push(prop('sofa', hw * 0.5, 0, 10, 4, 2.2, '#2d4250'));
      props.push(prop('screen', 0, -hd + 2, 22, 0.5, 6, '#3fa9c9'));
      break;
    case 'terminal':
      for (let i = -2; i <= 2; i += 1) props.push(prop('desk', i * 24, hd - 22, 16, 5, 2.4, '#3a4653'));
      props.push(prop('screen', 0, -hd + 3, 60, 0.8, 10, '#4f8fd0'));
      props.push(prop('gate', 0, -hd + 8, 18, 4, 6, '#dfe7ef'));
      break;
    case 'garage':
      props.push(prop('display', -24, -6, 22, 34, 0.3, '#1d2229'));
      props.push(prop('display', 24, -6, 22, 34, 0.3, '#1d2229'));
      props.push(prop('car', -24, -6, 2.2, 5.2, 1.4, '#ff2d55', { rot: Math.PI / 2 }));
      props.push(prop('car', 24, -6, 2.2, 5.2, 1.4, '#3fa9c9', { rot: Math.PI / 2 }));
      props.push(prop('screen', 0, -hd + 2, 26, 0.5, 8, '#ff9a2f'));
      break;
    case 'penthouse':
      props.push(prop('sofa', -hw * 0.4, 0, 12, 4, 2.4, '#20262e'));
      props.push(prop('bar', hw * 0.6, -hd * 0.4, 18, 6, 3.2, '#4a3527'));
      props.push(prop('pool', 0, -hd * 0.5, 30, 14, 0.5, '#2f7f9e'));
      props.push(prop('table', 0, 10, 8, 5, 1.1, '#3a2a22'));
      break;
    default:
      break;
  }
  return props;
}

export const INTERIORS = {};
for (const [id, meta] of Object.entries(INTERIOR_META)) {
  const theme = INTERIOR_THEMES[id] || INTERIOR_THEMES.government;
  INTERIORS[id] = {
    id,
    name: meta.name,
    w: meta.w,
    d: meta.d,
    h: theme.ceil,
    floor: theme.floor,
    wall: theme.wall,
    accent: theme.accent,
    spawn: meta.spawn,
    exit: meta.exit,
    props: themeProps(id, meta, theme),
  };
}

/* ------------------------------------------------------------------ *
 * Vehicles
 * ------------------------------------------------------------------ */

export const VEHICLES = [
  { id: 'zenith-gt', name: 'Zenith GT', class: 'Supercar', kind: 'car', price: 1450000, speed: 92, accel: 26, seats: 2, w: 2.1, h: 1.15, l: 4.6, color: '#ff2d55', income: 0 },
  { id: 'vortex-x', name: 'Vortex X Hyper', class: 'Hypercar', kind: 'car', price: 3200000, speed: 108, accel: 32, seats: 2, w: 2.15, h: 1.05, l: 4.7, color: '#ffd23f', income: 0 },
  { id: 'regent-suv', name: 'Regent Luxury SUV', class: 'SUV', kind: 'car', price: 780000, speed: 72, accel: 18, seats: 5, w: 2.3, h: 1.85, l: 5.2, color: '#0f1a24', income: 0 },
  { id: 'sovereign-limo', name: 'Sovereign Limousine', class: 'Limousine', kind: 'car', price: 1250000, speed: 66, accel: 14, seats: 7, w: 2.4, h: 1.7, l: 8.2, color: '#0b0d10', income: 0 },
  { id: 'aegis-interceptor', name: 'Aegis Interceptor', class: 'Police', kind: 'car', price: 320000, speed: 88, accel: 24, seats: 4, w: 2.15, h: 1.5, l: 5.0, color: '#1b2c4a', income: 0, emergency: true },
  { id: 'medic-van', name: 'Aurora Medic Van', class: 'Ambulance', kind: 'car', price: 260000, speed: 62, accel: 15, seats: 4, w: 2.3, h: 2.3, l: 5.6, color: '#e8f1f2', income: 0, emergency: true },
  { id: 'city-bus', name: 'Neon Bay City Bus', class: 'Bus', kind: 'car', price: 380000, speed: 52, accel: 10, seats: 24, w: 2.6, h: 3.0, l: 11.5, color: '#2f6fd0', income: 0 },
  { id: 'hauler-truck', name: 'Hauler Heavy Truck', class: 'Truck', kind: 'car', price: 240000, speed: 58, accel: 12, seats: 3, w: 2.5, h: 2.9, l: 8.4, color: '#8a5a2b', income: 0 },
  { id: 'nightblade', name: 'Nightblade Motorcycle', class: 'Motorcycle', kind: 'bike', price: 180000, speed: 96, accel: 28, seats: 2, w: 0.9, h: 1.2, l: 2.2, color: '#c0263a', income: 0 },
  { id: 'eclipse-spyder', name: 'Eclipse Spyder', class: 'Convertible', kind: 'car', price: 980000, speed: 86, accel: 24, seats: 2, w: 2.05, h: 1.05, l: 4.4, color: '#e8e8e8', income: 0 },
  { id: 'falcon-heli', name: 'Falcon Executive Helicopter', class: 'Helicopter', kind: 'air', price: 4800000, speed: 78, accel: 16, seats: 6, w: 3.2, h: 2.6, l: 9.0, color: '#12161c', income: 0, rotor: true },
  { id: 'skyline-jet', name: 'Skyline Private Jet', class: 'Private Jet', kind: 'air', price: 24500000, speed: 190, accel: 22, seats: 12, w: 4.2, h: 3.4, l: 19.0, color: '#f2f4f7', income: 0 },
  { id: 'aurora-yacht', name: 'Aurora Superyacht', class: 'Yacht', kind: 'boat', price: 42000000, speed: 34, accel: 6, seats: 14, w: 7.0, h: 6.0, l: 32.0, color: '#f7f9fb', income: 0 },
  { id: 'marina-runabout', name: 'Marina Runabout', class: 'Speedboat', kind: 'boat', price: 420000, speed: 52, accel: 12, seats: 6, w: 2.6, h: 2.0, l: 7.0, color: '#2fb1a4', income: 0 },
  // Granted by election / office, never purchasable.
  { id: 'presidential-limo', name: 'Presidential Limousine "Aventia One"', class: 'Limousine', kind: 'car', price: 0, speed: 70, accel: 16, seats: 7, w: 2.5, h: 1.8, l: 8.8, color: '#0a0c10', presidential: true, income: 0 },
  { id: 'presidential-heli', name: 'Presidential Helicopter', class: 'Helicopter', kind: 'air', price: 0, speed: 84, accel: 18, seats: 8, w: 3.4, h: 2.8, l: 10.0, color: '#0f1419', presidential: true, rotor: true, income: 0 },
  { id: 'presidential-jet', name: 'Presidential Aircraft "Aventia Force One"', class: 'Private Jet', kind: 'air', price: 0, speed: 210, accel: 24, seats: 16, w: 4.6, h: 3.8, l: 22.0, color: '#f8fafc', presidential: true, income: 0 },
  { id: 'security-escort', name: 'Aegis Security Escort SUV', class: 'SUV', kind: 'car', price: 0, speed: 78, accel: 20, seats: 5, w: 2.35, h: 1.9, l: 5.4, color: '#14181e', presidential: true, income: 0 },
];

export function vehicleById(id) {
  return VEHICLES.find((v) => v.id === id) || null;
}

/** Vehicles that spawn free in the world for anyone to drive. */
export const WORLD_VEHICLES = [
  { id: 'wv-1', model: 'zenith-gt', x: -60, z: 132, yaw: Math.PI / 2 },
  { id: 'wv-2', model: 'regent-suv', x: 40, z: 132, yaw: Math.PI / 2 },
  { id: 'wv-3', model: 'eclipse-spyder', x: -160, z: 132, yaw: Math.PI / 2 },
  { id: 'wv-4', model: 'sovereign-limo', x: 120, z: -232, yaw: 0 },
  { id: 'wv-5', model: 'nightblade', x: -320, z: 68, yaw: Math.PI / 2 },
  { id: 'wv-6', model: 'city-bus', x: -60, z: 500, yaw: Math.PI },
  { id: 'wv-7', model: 'aegis-interceptor', x: -420, z: 68, yaw: 0 },
  { id: 'wv-8', model: 'medic-van', x: -420, z: 300, yaw: 0 },
  { id: 'wv-9', model: 'hauler-truck', x: 620, z: 500, yaw: Math.PI / 2 },
  { id: 'wv-10', model: 'vortex-x', x: 320, z: 132, yaw: Math.PI / 2 },
  { id: 'wv-heli', model: 'falcon-heli', x: -1600, z: 380, yaw: 0, y: 0 },
  { id: 'wv-jet', model: 'skyline-jet', x: -1810, z: 620, yaw: 0, y: 0 },
  { id: 'wv-yacht', model: 'aurora-yacht', x: 1120, z: 960, yaw: Math.PI, y: 0 },
  { id: 'wv-boat', model: 'marina-runabout', x: 760, z: 940, yaw: Math.PI, y: 0 },
];

/* ------------------------------------------------------------------ *
 * Properties, businesses, clothing
 * ------------------------------------------------------------------ */

export const PROPERTIES = [
  { id: 'apt-downtown', name: 'Neon Bay Downtown Apartment', price: 450000, income: 4200, tier: 'Starter', x: -260, z: 60, icon: 'home', desc: 'A modern 2-bedroom apartment with skyline views.' },
  { id: 'penthouse-sky', name: 'Aurora Sky Penthouse', price: 18500000, income: 78000, tier: 'Elite', x: 390, z: -290, icon: 'tower', interior: 'penthouse', desc: 'Full-floor penthouse with infinity pool and private lift.' },
  { id: 'mansion-skyline', name: 'Skyline Mansion', price: 24000000, income: 96000, tier: 'Elite', x: 910, z: -550, icon: 'home', interior: 'mansion', desc: '12-bedroom estate in Emerald Hills with staff quarters.' },
  { id: 'villa-marina', name: 'Marina Bay Villa', price: 7200000, income: 31000, tier: 'Luxury', x: 1180, z: 520, icon: 'yacht', desc: 'Waterfront villa with private dock and yacht berth.' },
  { id: 'villa-hills', name: 'Emerald Hills Villa', price: 5400000, income: 24000, tier: 'Luxury', x: 1170, z: -290, icon: 'home', desc: 'Gated hillside villa with panoramic ocean views.' },
  { id: 'island-paradise', name: 'Paradise Private Island', price: 95000000, income: 420000, tier: 'Sovereign', x: 1500, z: 1250, icon: 'island', desc: 'A private island with airstrip, helipad and beach estate.' },
  { id: 'hq-floor', name: 'Liberty Tower Corporate Floor', price: 32000000, income: 210000, tier: 'Elite', x: -390, z: -290, icon: 'office', desc: 'Whole corporate floor with executive boardroom.' },
  { id: 'hangar-bay', name: 'Private Aviation Hangar', price: 12500000, income: 52000, tier: 'Luxury', x: -1690, z: 240, icon: 'plane', desc: 'Hangar with crew lounge and direct apron access.' },
];

export const BUSINESSES = [
  { id: 'club-velvet', name: 'Velvet Nightclub', price: 4200000, income: 96000, x: 390, z: 230, icon: 'club', desc: 'The capital’s most exclusive nightlife venue.' },
  { id: 'mall-aurora', name: 'Aurora Shopping Mall', price: 38000000, income: 540000, x: 390, z: -30, icon: 'shop', desc: '140 retail units across four floors.' },
  { id: 'bank-liberty', name: 'Liberty National Bank', price: 120000000, income: 2400000, x: -130, z: -30, icon: 'bank', desc: 'The country’s central private bank.' },
  { id: 'dealership-aventia', name: 'Aventia Motors Dealership', price: 18500000, income: 320000, x: 130, z: 230, icon: 'car', desc: 'Exclusive supercar franchise.' },
  { id: 'hotel-meridian', name: 'Grand Meridian Hotel', price: 46000000, income: 680000, x: 130, z: -290, icon: 'hotel', desc: 'Five-star, 320-room flagship hotel.' },
  { id: 'yachtclub-marina', name: 'Marina Bay Yacht Club', price: 15000000, income: 190000, x: 910, z: 490, icon: 'yacht', desc: 'Members-only marina with 80 berths.' },
  { id: 'security-aegis', name: 'Aegis Security Group', price: 26000000, income: 410000, x: -650, z: -550, icon: 'shield', desc: 'The nation’s largest private protection firm.' },
  { id: 'airline-skyline', name: 'Skyline Private Air', price: 64000000, income: 900000, x: -1690, z: 360, icon: 'plane', desc: 'Private jet charter operation.' },
];

export const OUTFITS = [
  { id: 'casual', name: 'Street Casual', price: 0, shirt: '#2f6fd0', pants: '#22262c', accent: '#e8e8e8' },
  { id: 'suit', name: 'Executive Suit', price: 45000, shirt: '#1c1f24', pants: '#1c1f24', accent: '#c8a24a' },
  { id: 'designer', name: 'Designer Fit', price: 120000, shirt: '#ff2d55', pants: '#12141a', accent: '#ffffff' },
  { id: 'evening', name: 'Evening Gown', price: 210000, shirt: '#7a1f4a', pants: '#3a0f24', accent: '#e0b25c' },
  { id: 'street', name: 'Streetwear Drop', price: 68000, shirt: '#39d0a0', pants: '#1a1f26', accent: '#ffd23f' },
  { id: 'presidential', name: 'Presidential Attire', price: 0, shirt: '#0b0d10', pants: '#0b0d10', accent: '#c8a24a', presidential: true },
  { id: 'security', name: 'Aegis Field Uniform', price: 25000, shirt: '#14181e', pants: '#1b2028', accent: '#39d0a0' },
  { id: 'pilot', name: 'Private Pilot Uniform', price: 55000, shirt: '#1b2c4a', pants: '#0f1622', accent: '#d8dde2' },
];

export const HAIR_STYLES = ['Crew Cut', 'Slick Back', 'Long Wave', 'Buzz', 'Braids', 'Undercut', 'Ponytail', 'Bald'];
export const SKIN_TONES = ['#f2d3b3', '#e5b98d', '#c98e63', '#a4693f', '#7b4a2a', '#54301c', '#3a1f12'];
export const BODY_TYPES = ['Athletic', 'Slim', 'Muscular', 'Broad'];

/* ------------------------------------------------------------------ *
 * Government
 * ------------------------------------------------------------------ */

export const GOVERNMENT_ROLES = [
  { id: 'president', title: 'President', salary: 1200000, authority: ['appoint', 'policy', 'project', 'announce', 'pardon', 'security'] },
  { id: 'vice-president', title: 'Vice President', salary: 850000, authority: ['policy', 'announce'] },
  { id: 'prime-minister', title: 'Prime Minister', salary: 800000, authority: ['policy', 'project'] },
  { id: 'finance', title: 'Finance Minister', salary: 620000, authority: ['budget'] },
  { id: 'transport', title: 'Transport Minister', salary: 580000, authority: ['project'] },
  { id: 'education', title: 'Education Minister', salary: 560000, authority: ['policy'] },
  { id: 'healthcare', title: 'Healthcare Minister', salary: 560000, authority: ['policy'] },
  { id: 'police', title: 'Police Commissioner', salary: 600000, authority: ['security'] },
  { id: 'administration', title: 'Public Administration Director', salary: 480000, authority: ['policy'] },
];

export const POLICIES = [
  { id: 'tax', name: 'Corporate Tax Rate', min: 0, max: 60, step: 1, unit: '%', default: 24, effect: 'Treasury income vs. business approval' },
  { id: 'healthcare', name: 'Healthcare Budget', min: 0, max: 100, step: 5, unit: 'B', default: 45, effect: 'Public health index' },
  { id: 'education', name: 'Education Budget', min: 0, max: 100, step: 5, unit: 'B', default: 40, effect: 'Literacy and long-term growth' },
  { id: 'security', name: 'Security & Defense', min: 0, max: 100, step: 5, unit: 'B', default: 35, effect: 'Crime rate and VIP safety' },
  { id: 'transport', name: 'Transport Infrastructure', min: 0, max: 100, step: 5, unit: 'B', default: 30, effect: 'Traffic flow and trade' },
  { id: 'welfare', name: 'Social Welfare', min: 0, max: 100, step: 5, unit: 'B', default: 25, effect: 'Public approval' },
];

export const PROJECTS = [
  { id: 'metro-line', name: 'Neon Bay Metro Line', cost: 42000000, approval: 6, effect: 'Reduces traffic congestion in downtown.' },
  { id: 'port-expansion', name: 'Marina Bay Port Expansion', cost: 68000000, approval: 4, effect: 'Increases trade revenue by 8%.' },
  { id: 'airport-terminal', name: 'Airport Terminal Upgrade', cost: 55000000, approval: 5, effect: 'Boosts tourism and aviation income.' },
  { id: 'hospital-wing', name: 'St. Aurora Hospital Wing', cost: 31000000, approval: 8, effect: 'Raises healthcare index.' },
  { id: 'university', name: 'National University Campus', cost: 47000000, approval: 7, effect: 'Improves education index and growth.' },
  { id: 'highway-widening', name: 'Coastal Highway Widening', cost: 26000000, approval: 3, effect: 'Faster travel along the coast.' },
  { id: 'palace-security', name: 'Presidential Security Upgrade', cost: 18000000, approval: 2, effect: 'Stronger motorcade and palace detail.' },
];

export const SECURITY_ROLES = [
  { id: 'bodyguard', title: 'Personal Bodyguard', cost: 85000, upkeep: 12000, skill: 62 },
  { id: 'driver', title: 'VIP Driver', cost: 120000, upkeep: 16000, skill: 70 },
  { id: 'agent', title: 'Close Protection Agent', cost: 240000, upkeep: 28000, skill: 84 },
  { id: 'lead', title: 'Security Detail Lead', cost: 380000, upkeep: 42000, skill: 93 },
];

export const BODYGUARD_NAMES = [
  'Marcus Kane', 'Elena Vasquez', 'Dmitri Volkov', 'Aisha Rahman', 'Tobias Reed', 'Nadia Sokolov',
  'Kenji Tanaka', 'Lucia Moretti', 'Andre Duval', 'Sofia Lindqvist', 'Rashid Al-Farsi', 'Victor Hale',
  'Camille Roux', 'Omar Haddad', 'Ingrid Bauer', 'Diego Castillo', 'Maya Chen', 'Jonas Berg',
];

export const SERVER_REGIONS = ['Aventia East', 'Aventia West', 'Neon Bay Central', 'Emerald Hills', 'Marina Bay'];

/* ------------------------------------------------------------------ *
 * Map markers used by the minimap / world map
 * ------------------------------------------------------------------ */

export const LOCATIONS = [
  { id: 'palace', name: 'Presidential Palace', kind: 'government', x: -910, z: -810, icon: 'crown' },
  { id: 'bank', name: 'Liberty National Bank', kind: 'bank', x: -130, z: -30, icon: 'bank' },
  { id: 'security-hq', name: 'Aegis Security HQ', kind: 'security', x: -650, z: -550, icon: 'shield' },
  { id: 'police', name: 'Metro Police HQ', kind: 'police', x: -390, z: -30, icon: 'police' },
  { id: 'hospital', name: 'St. Aurora Hospital', kind: 'hospital', x: -390, z: 230, icon: 'hospital' },
  { id: 'hotel', name: 'Grand Meridian Hotel', kind: 'hotel', x: 130, z: -290, icon: 'hotel' },
  { id: 'mall', name: 'Aurora Mall', kind: 'shop', x: 390, z: -30, icon: 'shop' },
  { id: 'club', name: 'Velvet Nightclub', kind: 'club', x: 390, z: 230, icon: 'club' },
  { id: 'dealership', name: 'Aventia Motors', kind: 'shop', x: 130, z: 230, icon: 'car' },
  { id: 'mansion', name: 'Skyline Mansion', kind: 'property', x: 910, z: -550, icon: 'home' },
  { id: 'yacht-club', name: 'Marina Bay Yacht Club', kind: 'marina', x: 910, z: 490, icon: 'yacht' },
  { id: 'airport', name: 'Liberty International Airport', kind: 'airport', x: -1690, z: 300, icon: 'plane' },
  { id: 'village', name: 'Riverton Village', kind: 'village', x: -100, z: -1360, icon: 'home' },
  { id: 'beach', name: 'Aurora Beach', kind: 'beach', x: 200, z: 840, icon: 'beach' },
  { id: 'island', name: 'Paradise Island', kind: 'island', x: 1500, z: 1250, icon: 'island' },
];

export const DEMO_ACCOUNTS = [
  { username: 'president', password: 'aventia2026', role: 'president', note: 'Sitting President of Aventia' },
  { username: 'magnate', password: 'wealth2026', role: 'player', note: 'Billionaire industrialist' },
  { username: 'chief', password: 'security2026', role: 'player', note: 'Head of Aegis Security' },
];
