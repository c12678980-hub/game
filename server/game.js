/**
 * NATION LIFE RP — authoritative game logic.
 *
 * Everything that touches money, ownership, government or security is decided
 * here on the server. The browser only renders what this module returns.
 */
import {
  db,
  newId,
  saveStore,
  userById,
  userByName,
  userByFriendCode,
  createUser,
  walletOf,
  totalLiquid,
  recordTransaction,
  transactionsFor,
  assetsFor,
  grantAsset,
  removeAsset,
  friendshipsOf,
  areFriends,
  publicUser,
} from './store.js';
import { hashPassword } from './auth.js';
import {
  VEHICLES,
  PROPERTIES,
  BUSINESSES,
  OUTFITS,
  GOVERNMENT_ROLES,
  POLICIES,
  PROJECTS,
  SECURITY_ROLES,
  BODYGUARD_NAMES,
  WORLD_VEHICLES,
  vehicleById,
  DEMO_ACCOUNTS,
  WORLD,
} from '../shared/world.js';

/** userId -> Set<socketId> */
export const ONLINE = new Map();
/** userId -> socketId currently driving voice */
export const VOICE = new Map();

export function markOnline(userId, socketId) {
  if (!ONLINE.has(userId)) ONLINE.set(userId, new Set());
  ONLINE.get(userId).add(socketId);
  const user = userById(userId);
  if (user) {
    user.online = true;
    user.lastLogin = Date.now();
  }
}

export function markOffline(userId, socketId) {
  const set = ONLINE.get(userId);
  if (set) {
    set.delete(socketId);
    if (set.size === 0) ONLINE.delete(userId);
  }
  if (!ONLINE.has(userId)) {
    const user = userById(userId);
    if (user) user.online = false;
  }
}

export function isOnline(userId) {
  return ONLINE.has(userId);
}

export function onlineCount() {
  return ONLINE.size;
}

/* ------------------------------------------------------------------ *
 * Helpers
 * ------------------------------------------------------------------ */

const num = (v, min, max, fallback = 0) => {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
};

const money = (n) => Math.round(n);

function addFunds(user, amount, description, type = 'credit') {
  const w = walletOf(user);
  if (amount >= 0) w.bank += amount;
  else {
    // Spend from bank first, then cash.
    let owed = -amount;
    const fromBank = Math.min(w.bank, owed);
    w.bank -= fromBank;
    owed -= fromBank;
    if (owed > 0) w.cash = Math.max(0, w.cash - owed);
  }
  return recordTransaction(user, { type, amount, description });
}

function canAfford(user, amount) {
  return totalLiquid(user) >= amount;
}

function charge(user, amount, description, type = 'purchase') {
  if (!canAfford(user, amount)) return false;
  addFunds(user, -amount, description, type);
  return true;
}

function netWorth(user) {
  const assets = assetsFor(user.id).reduce((sum, a) => sum + (a.price || 0), 0);
  return totalLiquid(user) + assets;
}

export function roleOf(user) {
  const gov = db.government;
  if (!gov) return null;
  if (gov.presidentId === user.id) return 'president';
  for (const [roleId, holder] of Object.entries(gov.ministers || {})) {
    if (holder && holder.userId === user.id) return roleId;
  }
  return null;
}

export function isPresident(user) {
  return db.government && db.government.presidentId === user.id;
}

export function canGovern(user) {
  const role = roleOf(user);
  if (role === 'president') return true;
  if (role) return true;
  return user.role === 'admin';
}

function activeElection() {
  const open = db.elections.filter((e) => e.status === 'open');
  return open.length ? open[open.length - 1] : db.elections[db.elections.length - 1] || null;
}

/* ------------------------------------------------------------------ *
 * Seeding: public servers, demo accounts, government, election
 * ------------------------------------------------------------------ */

const PUBLIC_SERVERS = [
  { id: 'neon-bay-01', name: 'Neon Bay Central #1', region: 'Neon Bay Central', maxPlayers: 48 },
  { id: 'neon-bay-02', name: 'Neon Bay Central #2', region: 'Neon Bay Central', maxPlayers: 48 },
  { id: 'capitol-rp', name: 'Capitol Roleplay', region: 'Aventia East', maxPlayers: 32 },
  { id: 'marina-life', name: 'Marina Bay Life', region: 'Marina Bay', maxPlayers: 32 },
  { id: 'hills-luxury', name: 'Emerald Hills Luxury', region: 'Emerald Hills', maxPlayers: 24 },
];

function ensureServers() {
  for (const s of PUBLIC_SERVERS) {
    if (!db.servers[s.id]) {
      db.servers[s.id] = {
        ...s,
        visibility: 'public',
        hostId: null,
        members: [],
        invites: [],
        createdAt: Date.now(),
      };
    }
  }
}

function makeCharacter(name, { shirt, pants, skin, hair, body }) {
  return {
    name,
    gender: 'unspecified',
    skin,
    hair,
    hairColor: '#1b1410',
    shirt,
    pants,
    accent: '#e8e8e8',
    body,
    height: 1.0,
  };
}

function seedDemoAccounts() {
  const specs = [
    {
      username: 'president',
      password: DEMO_ACCOUNTS[0].password,
      role: 'admin',
      bank: 4_850_000_000,
      cash: 25_000_000,
      character: makeCharacter('Alexander Voss', { shirt: '#0b0d10', pants: '#0b0d10', skin: '#e5b98d', hair: 'Slick Back', body: 'Athletic' }),
      outfitId: 'presidential',
      vehicles: ['sovereign-limo', 'regent-suv', 'skyline-jet', 'falcon-heli', 'aurora-yacht'],
      properties: ['penthouse-sky', 'mansion-skyline', 'island-paradise'],
      businesses: ['bank-liberty'],
      president: true,
    },
    {
      username: 'magnate',
      password: DEMO_ACCOUNTS[1].password,
      role: 'player',
      bank: 12_400_000_000,
      cash: 75_000_000,
      character: makeCharacter('Isabella Cross', { shirt: '#7a1f4a', pants: '#3a0f24', skin: '#c98e63', hair: 'Long Wave', body: 'Slim' }),
      outfitId: 'evening',
      vehicles: ['vortex-x', 'zenith-gt', 'eclipse-spyder', 'aurora-yacht', 'skyline-jet'],
      properties: ['villa-marina', 'hq-floor', 'hangar-bay'],
      businesses: ['mall-aurora', 'hotel-meridian'],
      minister: 'finance',
    },
    {
      username: 'chief',
      password: DEMO_ACCOUNTS[2].password,
      role: 'player',
      bank: 1_250_000_000,
      cash: 12_000_000,
      character: makeCharacter('Victor Hale', { shirt: '#14181e', pants: '#1b2028', skin: '#a4693f', hair: 'Buzz', body: 'Muscular' }),
      outfitId: 'security',
      vehicles: ['aegis-interceptor', 'regent-suv', 'falcon-heli'],
      properties: ['apt-downtown'],
      businesses: ['security-aegis'],
      minister: 'police',
      security: true,
    },
  ];

  const created = {};
  for (const spec of specs) {
    const { salt, hash } = hashPassword(spec.password);
    const user = createUser({
      username: spec.username,
      passwordHash: hash,
      salt,
      character: spec.character,
      role: spec.role,
    });
    user.wallet = { cash: spec.cash, bank: spec.bank };
    user.outfitId = spec.outfitId;
    user.position = { x: WORLD.spawn.x, y: 0, z: WORLD.spawn.z, yaw: WORLD.spawn.yaw };
    for (const model of spec.vehicles) {
      const v = vehicleById(model);
      if (!v) continue;
      grantAsset(user.id, { kind: 'vehicle', itemId: v.id, name: v.name, price: v.price, color: v.color });
    }
    for (const pid of spec.properties) {
      const p = PROPERTIES.find((x) => x.id === pid);
      if (!p) continue;
      grantAsset(user.id, { kind: 'property', itemId: p.id, name: p.name, price: p.price });
    }
    for (const bid of spec.businesses) {
      const b = BUSINESSES.find((x) => x.id === bid);
      if (!b) continue;
      grantAsset(user.id, { kind: 'business', itemId: b.id, name: b.name, price: b.price });
      db.businesses[b.id] = { id: b.id, ownerId: user.id, acquiredAt: Date.now() };
    }
    created[spec.username] = user;
  }

  // Government
  const president = created.president;
  const government = {
    presidentId: president.id,
    presidentName: president.character.name,
    electedAt: Date.now() - 1000 * 60 * 60 * 24 * 12,
    termEnd: Date.now() + 1000 * 60 * 60 * 24 * 25,
    approval: 64,
    treasury: 486_000_000_000,
    ministers: {
      'vice-president': { userId: null, name: 'Vacant' },
      'prime-minister': { userId: null, name: 'Vacant' },
      finance: { userId: created.magnate.id, name: created.magnate.character.name },
      transport: { userId: null, name: 'Vacant' },
      education: { userId: null, name: 'Vacant' },
      healthcare: { userId: null, name: 'Vacant' },
      police: { userId: created.chief.id, name: created.chief.character.name },
      administration: { userId: null, name: 'Vacant' },
    },
    policies: Object.fromEntries(POLICIES.map((p) => [p.id, p.default])),
    projects: [],
    taxRate: 24,
    announcements: [],
  };
  db.government = government;

  // Election with the sitting president seeking re-election.
  db.elections.push({
    id: newId('el'),
    status: 'open',
    openedAt: Date.now(),
    closesAt: Date.now() + 1000 * 60 * 60 * 24 * 7,
    candidates: [
      { userId: president.id, name: president.character.name, party: 'Aventia Unity Party', slogan: 'Strength, wealth and order.', votes: 0, seeded: true },
      { userId: created.magnate.id, name: created.magnate.character.name, party: 'Liberty Business Front', slogan: 'A richer nation for everyone.', votes: 0, seeded: true },
    ],
    votes: {},
    winnerId: null,
  });

  // Security detail for the chief
  const team = {
    id: newId('team'),
    ownerId: created.chief.id,
    name: 'Aegis Executive Detail',
    guards: [
      { id: newId('gd'), name: 'Marcus Kane', role: 'lead', skill: 93, vehicleId: null },
      { id: newId('gd'), name: 'Elena Vasquez', role: 'agent', skill: 84, vehicleId: null },
      { id: newId('gd'), name: 'Dmitri Volkov', role: 'bodyguard', skill: 62, vehicleId: null },
      { id: newId('gd'), name: 'Aisha Rahman', role: 'driver', skill: 70, vehicleId: null },
    ],
    uniform: true,
    motorcade: true,
    hq: 'security-hq',
    createdAt: Date.now(),
  };
  db.securityTeams[created.chief.id] = team;

  // Presidential protection detail
  db.securityTeams[president.id] = {
    id: newId('team'),
    ownerId: president.id,
    name: 'Presidential Protection Detail',
    guards: [
      { id: newId('gd'), name: 'Tobias Reed', role: 'lead', skill: 95, vehicleId: null },
      { id: newId('gd'), name: 'Nadia Sokolov', role: 'agent', skill: 88, vehicleId: null },
      { id: newId('gd'), name: 'Kenji Tanaka', role: 'agent', skill: 86, vehicleId: null },
      { id: newId('gd'), name: 'Lucia Moretti', role: 'driver', skill: 78, vehicleId: null },
      { id: newId('gd'), name: 'Rashid Al-Farsi', role: 'bodyguard', skill: 74, vehicleId: null },
    ],
    uniform: true,
    motorcade: true,
    hq: 'security-hq',
    createdAt: Date.now(),
  };

  db.announcements.push({
    id: newId('ann'),
    byId: president.id,
    byName: president.character.name,
    text: 'Welcome to the Republic of Aventia. The election is open — every citizen may run for office.',
    ts: Date.now(),
  });

  saveStore(true);
  console.log('[seed] demo accounts, government and election created');
}

export function ensureSeed() {
  ensureServers();
  if (Object.keys(db.users).length === 0) {
    seedDemoAccounts();
  }
  if (!db.government) {
    const anyUser = Object.values(db.users)[0];
    db.government = {
      presidentId: null,
      presidentName: 'Vacant',
      electedAt: null,
      termEnd: null,
      approval: 52,
      treasury: 486_000_000_000,
      ministers: Object.fromEntries(GOVERNMENT_ROLES.filter((r) => r.id !== 'president').map((r) => [r.id, { userId: null, name: 'Vacant' }])),
      policies: Object.fromEntries(POLICIES.map((p) => [p.id, p.default])),
      projects: [],
      announcements: [],
      ...(anyUser ? {} : {}),
    };
  }
  if (db.elections.length === 0) {
    db.elections.push({
      id: newId('el'),
      status: 'open',
      openedAt: Date.now(),
      closesAt: Date.now() + 1000 * 60 * 60 * 24 * 7,
      candidates: [],
      votes: {},
      winnerId: null,
    });
  }
  saveStore();
}

/* ------------------------------------------------------------------ *
 * Presidential kit
 * ------------------------------------------------------------------ */

function grantPresidentialKit(userId) {
  const owned = new Set(assetsFor(userId, 'vehicle').map((a) => a.itemId));
  for (const id of ['presidential-limo', 'presidential-heli', 'presidential-jet', 'security-escort']) {
    if (owned.has(id)) continue;
    const v = vehicleById(id);
    grantAsset(userId, { kind: 'vehicle', itemId: v.id, name: v.name, price: 0, color: v.color, granted: true });
  }
  if (!db.securityTeams[userId]) {
    db.securityTeams[userId] = {
      id: newId('team'),
      ownerId: userId,
      name: 'Presidential Protection Detail',
      guards: ['Tobias Reed', 'Nadia Sokolov', 'Kenji Tanaka', 'Lucia Moretti', 'Rashid Al-Farsi', 'Maya Chen'].map((name, i) => ({
        id: newId('gd'),
        name,
        role: i === 0 ? 'lead' : i === 3 ? 'driver' : 'agent',
        skill: 86 + i,
        vehicleId: null,
      })),
      uniform: true,
      motorcade: true,
      hq: 'security-hq',
      createdAt: Date.now(),
    };
  }
}

function installPresident(userId) {
  const user = userById(userId);
  if (!user) return null;
  const gov = db.government;
  gov.presidentId = user.id;
  gov.presidentName = user.character?.name || user.username;
  gov.electedAt = Date.now();
  gov.termEnd = Date.now() + 1000 * 60 * 60 * 24 * 30;
  gov.approval = Math.max(gov.approval, 55);
  grantPresidentialKit(user.id);
  const asset = assetsFor(user.id, 'property');
  if (!asset.length) {
    // The palace residence is granted with the office (not an owned property).
    user.flags = { ...(user.flags || {}), palaceResidence: true };
  }
  saveStore(true);
  return user;
}

/* ------------------------------------------------------------------ *
 * Country statistics
 * ------------------------------------------------------------------ */

function countryStats() {
  const gov = db.government;
  const p = gov.policies || {};
  const users = Object.values(db.users);
  const businessesOwned = Object.values(db.businesses).length;
  const propertiesOwned = assetsFor.length ? Object.values(db.assets).filter((a) => a.kind === 'property').length : 0;
  const treasury = gov.treasury || 0;
  const gdp = 486_000_000_000 + businessesOwned * 12_500_000_000 + users.length * 240_000_000;
  const happiness = Math.max(
    5,
    Math.min(99, Math.round(30 + (p.welfare || 0) * 0.4 + (p.healthcare || 0) * 0.25 + (p.education || 0) * 0.2 - (p.tax || 0) * 0.45 + gov.approval * 0.35)),
  );
  return {
    population: 12_480_000 + users.length * 1200,
    citizensOnline: onlineCount(),
    gdp,
    treasury,
    approval: Math.round(gov.approval),
    happiness,
    employment: Math.max(60, Math.min(99, Math.round(88 + (p.transport || 0) * 0.05 - (p.tax || 0) * 0.1))),
    crimeRate: Math.max(2, Math.round(42 - (p.security || 0) * 0.32 - (p.welfare || 0) * 0.1)),
    healthIndex: Math.max(20, Math.min(99, Math.round(55 + (p.healthcare || 0) * 0.42))),
    educationIndex: Math.max(20, Math.min(99, Math.round(58 + (p.education || 0) * 0.38))),
    tourism: Math.max(10, Math.min(99, Math.round(60 + (p.transport || 0) * 0.2 + businessesOwned * 2))),
    businesses: businessesOwned,
    properties: propertiesOwned,
    vehicles: Object.values(db.assets).filter((a) => a.kind === 'vehicle').length,
    taxRate: p.tax || 24,
    termEnd: gov.termEnd,
    electedAt: gov.electedAt,
  };
}

/* ------------------------------------------------------------------ *
 * Profile snapshot sent to the client
 * ------------------------------------------------------------------ */

export function profile(user) {
  const gov = db.government;
  const role = roleOf(user);
  const election = activeElection();
  const vehicles = assetsFor(user.id, 'vehicle');
  const properties = assetsFor(user.id, 'property');
  const businesses = assetsFor(user.id, 'business');
  const friends = friendshipsOf(user.id).map((f) => {
    const other = userById(f.a === user.id ? f.b : f.a);
    return other
      ? {
          ...publicUser(other),
          online: isOnline(other.id),
          role: roleOf(other) || other.role,
        }
      : null;
  }).filter(Boolean);

  const incoming = db.friendRequests
    .filter((r) => r.toId === user.id && r.status === 'pending')
    .map((r) => ({ id: r.id, from: publicUser(userById(r.fromId)), ts: r.ts }));
  const outgoing = db.friendRequests
    .filter((r) => r.fromId === user.id && r.status === 'pending')
    .map((r) => ({ id: r.id, to: publicUser(userById(r.toId)), ts: r.ts }));

  const team = db.securityTeams[user.id] || null;
  const sessions = Object.values(db.servers).map((s) => ({
    id: s.id,
    name: s.name,
    region: s.region,
    visibility: s.visibility,
    maxPlayers: s.maxPlayers,
    players: s.members ? s.members.filter((m) => isOnline(m)).length : 0,
    hostId: s.hostId,
    code: s.code || null,
  }));

  return {
    user: {
      id: user.id,
      username: user.username,
      friendCode: user.friendCode,
      role: user.role,
      character: user.character,
      outfitId: user.outfitId,
      createdAt: user.createdAt,
      flags: user.flags || {},
    },
    wallet: {
      cash: money(walletOf(user).cash),
      bank: money(walletOf(user).bank),
      netWorth: money(netWorth(user)),
    },
    assets: { vehicles, properties, businesses },
    transactions: transactionsFor(user.id, 30),
    friends,
    requests: { incoming, outgoing },
    government: {
      presidentId: gov.presidentId,
      presidentName: gov.presidentName,
      role,
      ministers: gov.ministers,
      policies: gov.policies,
      projects: gov.projects,
      approval: gov.approval,
      treasury: gov.treasury,
      termEnd: gov.termEnd,
      electedAt: gov.electedAt,
      stats: countryStats(),
      announcements: db.announcements.slice(-6).reverse(),
    },
    election: election
      ? {
          id: election.id,
          status: election.status,
          opensAt: election.openedAt,
          closesAt: election.closesAt,
          candidates: election.candidates.map((c) => ({
            userId: c.userId,
            name: c.name,
            party: c.party,
            slogan: c.slogan,
            votes: election.votes ? Object.values(election.votes).filter((v) => v === c.userId).length : c.votes,
            isMe: c.userId === user.id,
          })),
          myVote: election.votes ? election.votes[user.id] || null : null,
          winnerId: election.winnerId,
        }
      : null,
    security: team
      ? {
          ...team,
          guards: team.guards.map((g) => ({
            ...g,
            vehicleName: g.vehicleId ? assetsFor(user.id, 'vehicle').find((a) => a.id === g.vehicleId)?.name || null : null,
          })),
          roles: SECURITY_ROLES,
        }
      : { id: null, name: null, guards: [], uniform: false, motorcade: false, hq: 'security-hq', roles: SECURITY_ROLES },
    sessions,
    session: db.servers[user.sessionId] || db.servers['neon-bay-01'],
    world: { online: onlineCount(), name: WORLD.spawn ? 'Republic of Aventia' : '' },
    position: user.position,
  };
}

/* ------------------------------------------------------------------ *
 * Actions
 * ------------------------------------------------------------------ */

export function handleAction(ctx, type, payload = {}) {
  const { user } = ctx;
  const handler = ACTIONS[type];
  if (!handler) return { ok: false, error: `Unknown action: ${type}` };
  try {
    const result = handler(ctx, payload) || {};
    if (result.ok !== false) saveStore();
    return result;
  } catch (err) {
    console.error(`[action:${type}]`, err);
    return { ok: false, error: 'Server error while processing that action.' };
  }
}

const ACTIONS = {};

ACTIONS['sync'] = ({ user }) => ({ ok: true, data: profile(user) });

ACTIONS['profile:save'] = ({ user }, payload) => {
  const character = payload.character;
  if (!character || typeof character !== 'object') return { ok: false, error: 'Invalid character.' };
  user.character = {
    name: String(character.name || user.username).slice(0, 24),
    gender: String(character.gender || 'unspecified').slice(0, 16),
    skin: String(character.skin || '#e5b98d').slice(0, 9),
    hair: String(character.hair || 'Crew Cut').slice(0, 24),
    hairColor: String(character.hairColor || '#1b1410').slice(0, 9),
    shirt: String(character.shirt || '#2f6fd0').slice(0, 9),
    pants: String(character.pants || '#22262c').slice(0, 9),
    accent: String(character.accent || '#e8e8e8').slice(0, 9),
    body: String(character.body || 'Athletic').slice(0, 16),
    height: num(character.height, 0.85, 1.15, 1),
  };
  if (typeof payload.outfitId === 'string' && OUTFITS.some((o) => o.id === payload.outfitId)) {
    user.outfitId = payload.outfitId;
  }
  return { ok: true, data: profile(user) };
};

ACTIONS['bank:transfer'] = ({ user, emitToUser }, payload) => {
  const amount = Math.round(num(payload.amount, 1, 500_000_000_000));
  if (!amount) return { ok: false, error: 'Enter a transfer amount.' };
  const target = userByName(payload.to) || userByFriendCode(payload.to);
  if (!target) return { ok: false, error: 'No citizen found with that username or friend code.' };
  if (target.id === user.id) return { ok: false, error: 'You cannot transfer to yourself.' };
  const w = walletOf(user);
  if (w.bank < amount) return { ok: false, error: 'Insufficient bank balance.' };
  w.bank -= amount;
  walletOf(target).bank += amount;
  recordTransaction(user, { type: 'transfer-out', amount: -amount, description: `Transfer to ${target.username}`, counterparty: target.username });
  recordTransaction(target, { type: 'transfer-in', amount, description: `Transfer from ${user.username}`, counterparty: user.username });
  emitToUser?.(target.id, 'notice', {
    kind: 'money',
    text: `${user.character?.name || user.username} transferred ${amount.toLocaleString()} AVC to your account.`,
  });
  return { ok: true, data: profile(user), message: `Sent ${amount.toLocaleString()} AVC to ${target.username}.` };
};

ACTIONS['bank:deposit'] = ({ user }, payload) => {
  const amount = Math.round(num(payload.amount, 1, 1_000_000_000));
  const w = walletOf(user);
  if (amount <= 0) return { ok: false, error: 'Enter a deposit amount.' };
  if (w.cash < amount) return { ok: false, error: 'Not enough cash on hand.' };
  w.cash -= amount;
  w.bank += amount;
  recordTransaction(user, { type: 'deposit', amount, description: 'Cash deposit' });
  return { ok: true, data: profile(user), message: 'Deposit complete.' };
};

ACTIONS['bank:withdraw'] = ({ user }, payload) => {
  const amount = Math.round(num(payload.amount, 1, 1_000_000_000));
  const w = walletOf(user);
  if (amount <= 0) return { ok: false, error: 'Enter a withdrawal amount.' };
  if (w.bank < amount) return { ok: false, error: 'Insufficient bank balance.' };
  w.bank -= amount;
  w.cash += amount;
  recordTransaction(user, { type: 'withdraw', amount, description: 'Cash withdrawal' });
  return { ok: true, data: profile(user), message: 'Withdrawal complete.' };
};

ACTIONS['shop:buyVehicle'] = ({ user }, payload) => {
  const model = vehicleById(payload.model);
  if (!model || model.presidential) return { ok: false, error: 'That vehicle is not for sale.' };
  if (!charge(user, model.price, `Purchase ${model.name}`)) return { ok: false, error: 'Insufficient funds.' };
  const color = typeof payload.color === 'string' ? payload.color.slice(0, 9) : model.color;
  const asset = grantAsset(user.id, { kind: 'vehicle', itemId: model.id, name: model.name, price: model.price, color });
  return { ok: true, data: profile(user), asset, message: `${model.name} delivered to your garage.` };
};

ACTIONS['shop:buyProperty'] = ({ user }, payload) => {
  const prop = PROPERTIES.find((p) => p.id === payload.id);
  if (!prop) return { ok: false, error: 'Unknown property.' };
  const taken = Object.values(db.assets).some((a) => a.kind === 'property' && a.itemId === prop.id);
  if (taken) return { ok: false, error: 'That property is already owned by another citizen.' };
  if (!charge(user, prop.price, `Purchase ${prop.name}`)) return { ok: false, error: 'Insufficient funds.' };
  const asset = grantAsset(user.id, { kind: 'property', itemId: prop.id, name: prop.name, price: prop.price });
  user.stats = user.stats || {};
  user.stats.propertiesOwned = assetsFor(user.id, 'property').length;
  return { ok: true, data: profile(user), asset, message: `${prop.name} is now yours.` };
};

ACTIONS['shop:buyBusiness'] = ({ user }, payload) => {
  const biz = BUSINESSES.find((b) => b.id === payload.id);
  if (!biz) return { ok: false, error: 'Unknown business.' };
  const taken = Object.values(db.assets).some((a) => a.kind === 'business' && a.itemId === biz.id);
  if (taken) return { ok: false, error: 'That business is already owned.' };
  if (!charge(user, biz.price, `Acquire ${biz.name}`)) return { ok: false, error: 'Insufficient funds.' };
  grantAsset(user.id, { kind: 'business', itemId: biz.id, name: biz.name, price: biz.price });
  db.businesses[biz.id] = { id: biz.id, ownerId: user.id, acquiredAt: Date.now() };
  return { ok: true, data: profile(user), message: `You now control ${biz.name}.` };
};

ACTIONS['shop:buyOutfit'] = ({ user }, payload) => {
  const outfit = OUTFITS.find((o) => o.id === payload.id);
  if (!outfit || outfit.presidential) return { ok: false, error: 'That outfit is not available.' };
  user.ownedOutfits = Array.isArray(user.ownedOutfits) ? user.ownedOutfits : ['casual'];
  if (!user.ownedOutfits.includes(outfit.id)) {
    if (!charge(user, outfit.price, `Purchase outfit ${outfit.name}`)) return { ok: false, error: 'Insufficient funds.' };
    user.ownedOutfits.push(outfit.id);
  }
  user.outfitId = outfit.id;
  if (user.character) {
    user.character.shirt = outfit.shirt;
    user.character.pants = outfit.pants;
    user.character.accent = outfit.accent;
  }
  return { ok: true, data: profile(user), message: `${outfit.name} equipped.` };
};

ACTIONS['vehicle:customize'] = ({ user }, payload) => {
  const asset = db.assets[payload.assetId];
  if (!asset || asset.userId !== user.id || asset.kind !== 'vehicle') return { ok: false, error: 'Vehicle not found.' };
  const color = String(payload.color || '').slice(0, 9);
  if (!/^#[0-9a-fA-F]{6}$/.test(color)) return { ok: false, error: 'Pick a valid colour.' };
  asset.color = color;
  return { ok: true, data: profile(user), message: 'Vehicle resprayed.' };
};

ACTIONS['vehicle:spawn'] = ({ user }, payload) => {
  const modelId = String(payload.model || '');
  const worldCar = WORLD_VEHICLES.find((v) => v.id === payload.worldId);
  const owned = assetsFor(user.id, 'vehicle').find((a) => a.itemId === modelId);
  if (!owned && !worldCar && !vehicleById(modelId)) return { ok: false, error: 'You do not own that vehicle.' };
  if (owned || worldCar) {
    user.vehicle = modelId;
    return { ok: true, data: { model: modelId, assetId: owned?.id || null, color: owned?.color || vehicleById(modelId)?.color } };
  }
  return { ok: false, error: 'You do not own that vehicle.' };
};

ACTIONS['friends:request'] = ({ user, emitToUser }, payload) => {
  const target = userByName(payload.query) || userByFriendCode(payload.query);
  if (!target) return { ok: false, error: 'No citizen found with that username or friend code.' };
  if (target.id === user.id) return { ok: false, error: 'You cannot add yourself.' };
  if (areFriends(user.id, target.id)) return { ok: false, error: 'You are already friends.' };
  const existing = db.friendRequests.find(
    (r) => r.status === 'pending' && ((r.fromId === user.id && r.toId === target.id) || (r.fromId === target.id && r.toId === user.id)),
  );
  if (existing) return { ok: false, error: 'A friend request is already pending.' };
  db.friendRequests.push({ id: newId('fr'), fromId: user.id, toId: target.id, status: 'pending', ts: Date.now() });
  emitToUser?.(target.id, 'notice', { kind: 'friend', text: `${user.character?.name || user.username} sent you a friend request.` });
  return { ok: true, data: profile(user), message: `Friend request sent to ${target.username}.` };
};

ACTIONS['friends:respond'] = ({ user, emitToUser }, payload) => {
  const request = db.friendRequests.find((r) => r.id === payload.requestId && r.toId === user.id && r.status === 'pending');
  if (!request) return { ok: false, error: 'That request is no longer available.' };
  request.status = payload.accept ? 'accepted' : 'rejected';
  if (payload.accept) {
    db.friendships.push({ id: newId('fs'), a: request.fromId, b: user.id, createdAt: Date.now() });
    emitToUser?.(request.fromId, 'notice', {
      kind: 'friend',
      text: `${user.character?.name || user.username} accepted your friend request.`,
    });
  }
  return { ok: true, data: profile(user), message: payload.accept ? 'Friend added.' : 'Request declined.' };
};

ACTIONS['friends:remove'] = ({ user }, payload) => {
  const idx = db.friendships.findIndex(
    (f) => (f.a === user.id && f.b === payload.friendId) || (f.b === user.id && f.a === payload.friendId),
  );
  if (idx === -1) return { ok: false, error: 'Not on your friends list.' };
  db.friendships.splice(idx, 1);
  return { ok: true, data: profile(user), message: 'Friend removed.' };
};

ACTIONS['session:create'] = ({ user }, payload) => {
  const name = String(payload.name || `${user.username}'s World`).slice(0, 40);
  const id = newId('srv');
  const code = newId('x').slice(-6).toUpperCase();
  db.servers[id] = {
    id,
    name,
    region: 'Private Session',
    visibility: payload.visibility === 'public' ? 'public' : 'private',
    maxPlayers: Math.round(num(payload.maxPlayers, 2, 32, 8)),
    hostId: user.id,
    members: [user.id],
    invites: [],
    code,
    createdAt: Date.now(),
  };
  user.sessionId = id;
  return { ok: true, data: profile(user), message: `Session "${name}" created. Invite code ${code}.` };
};

ACTIONS['session:join'] = ({ user }, payload) => {
  const server = db.servers[payload.sessionId];
  if (!server) return { ok: false, error: 'Session not found.' };
  server.members = Array.isArray(server.members) ? server.members : [];
  if (server.visibility === 'private' && !server.members.includes(user.id) && server.hostId !== user.id) {
    return { ok: false, error: 'That session is private — ask the host for an invite.' };
  }
  const active = server.members.filter((m) => isOnline(m)).length;
  if (active >= server.maxPlayers && !server.members.includes(user.id)) return { ok: false, error: 'That session is full.' };
  if (!server.members.includes(user.id)) server.members.push(user.id);
  user.sessionId = server.id;
  return { ok: true, data: profile(user), message: `Joined ${server.name}.` };
};

ACTIONS['session:invite'] = ({ user, emitToUser }, payload) => {
  const friendId = payload.friendId;
  if (!areFriends(user.id, friendId)) return { ok: false, error: 'You can only invite friends.' };
  const server = db.servers[user.sessionId];
  if (!server) return { ok: false, error: 'Join a session first.' };
  server.invites = Array.isArray(server.invites) ? server.invites : [];
  if (!server.invites.includes(friendId)) server.invites.push(friendId);
  if (!server.members.includes(friendId)) server.members.push(friendId);
  emitToUser?.(friendId, 'session:invite', {
    sessionId: server.id,
    name: server.name,
    from: user.character?.name || user.username,
    code: server.code || null,
  });
  return { ok: true, message: `Invited to ${server.name}.` };
};

ACTIONS['session:leave'] = ({ user }) => {
  const server = db.servers[user.sessionId];
  if (server && server.members) server.members = server.members.filter((m) => m !== user.id);
  user.sessionId = 'neon-bay-01';
  return { ok: true, data: profile(user), message: 'Returned to Neon Bay Central.' };
};

ACTIONS['gov:candidate'] = ({ user }, payload) => {
  const election = activeElection();
  if (!election || election.status !== 'open') return { ok: false, error: 'No election is currently open.' };
  if (election.candidates.some((c) => c.userId === user.id)) return { ok: false, error: 'You are already a candidate.' };
  if (election.closesAt < Date.now()) return { ok: false, error: 'Voting has closed.' };
  election.candidates.push({
    userId: user.id,
    name: user.character?.name || user.username,
    party: String(payload.party || 'Independent').slice(0, 40),
    slogan: String(payload.slogan || 'A new Aventia.').slice(0, 90),
    votes: 0,
  });
  return { ok: true, data: profile(user), message: 'You are on the ballot. Campaign well.' };
};

ACTIONS['gov:vote'] = ({ user }, payload) => {
  const election = activeElection();
  if (!election || election.status !== 'open') return { ok: false, error: 'Voting is closed.' };
  if (election.closesAt < Date.now()) return { ok: false, error: 'Voting has closed.' };
  const candidate = election.candidates.find((c) => c.userId === payload.candidateId);
  if (!candidate) return { ok: false, error: 'Unknown candidate.' };
  election.votes = election.votes || {};
  election.votes[user.id] = candidate.userId;
  return { ok: true, data: profile(user), message: `Vote cast for ${candidate.name}.` };
};

ACTIONS['gov:appoint'] = ({ user, emitToUser }, payload) => {
  if (!canGovern(user)) return { ok: false, error: 'Only the President can make appointments.' };
  if (roleOf(user) !== 'president' && user.role !== 'admin') return { ok: false, error: 'Only the President can make appointments.' };
  const role = GOVERNMENT_ROLES.find((r) => r.id === payload.roleId);
  if (!role || role.id === 'president') return { ok: false, error: 'Unknown office.' };
  const target = userById(payload.userId) || userByName(payload.userId);
  if (!target) return { ok: false, error: 'Citizen not found.' };
  if (db.government.presidentId === target.id) return { ok: false, error: 'The President cannot hold a ministry.' };
  db.government.ministers[role.id] = { userId: target.id, name: target.character?.name || target.username, appointedAt: Date.now() };
  emitToUser?.(target.id, 'notice', { kind: 'gov', text: `You were appointed ${role.title} of Aventia.` });
  return { ok: true, data: profile(user), message: `${target.username} appointed ${role.title}.` };
};

ACTIONS['gov:dismiss'] = ({ user }, payload) => {
  if (roleOf(user) !== 'president' && user.role !== 'admin') return { ok: false, error: 'Only the President can dismiss ministers.' };
  if (!db.government.ministers[payload.roleId]) return { ok: false, error: 'Unknown office.' };
  db.government.ministers[payload.roleId] = { userId: null, name: 'Vacant' };
  return { ok: true, data: profile(user), message: 'Office vacated.' };
};

ACTIONS['gov:policy'] = ({ user }, payload) => {
  const role = roleOf(user);
  if (!role && user.role !== 'admin') return { ok: false, error: 'Only government officials can set policy.' };
  const policy = POLICIES.find((p) => p.id === payload.policyId);
  if (!policy) return { ok: false, error: 'Unknown policy.' };
  const value = Math.round(num(payload.value, policy.min, policy.max, policy.default));
  db.government.policies[policy.id] = value;
  if (policy.id === 'tax') db.government.taxRate = value;
  // Policy shifts public mood.
  const delta = (policy.id === 'welfare' || policy.id === 'healthcare' || policy.id === 'education' ? 1 : 0) * (value > policy.default ? 0.6 : -0.4);
  db.government.approval = Math.max(5, Math.min(99, db.government.approval + delta));
  return { ok: true, data: profile(user), message: `${policy.name} set to ${value}${policy.unit}.` };
};

ACTIONS['gov:project'] = ({ user }, payload) => {
  const role = roleOf(user);
  if (!role && user.role !== 'admin') return { ok: false, error: 'Only government officials can start projects.' };
  const project = PROJECTS.find((p) => p.id === payload.projectId);
  if (!project) return { ok: false, error: 'Unknown project.' };
  const gov = db.government;
  if (gov.projects.some((p) => p.id === project.id && p.status === 'active')) return { ok: false, error: 'That project is already underway.' };
  if (gov.treasury < project.cost) return { ok: false, error: 'Treasury cannot fund that project.' };
  gov.treasury -= project.cost;
  gov.projects.push({ id: project.id, name: project.name, cost: project.cost, status: 'active', startedAt: Date.now(), by: user.character?.name || user.username });
  gov.approval = Math.min(99, gov.approval + project.approval);
  return { ok: true, data: profile(user), message: `${project.name} approved and funded.` };
};

ACTIONS['gov:announce'] = ({ user, broadcast }, payload) => {
  const role = roleOf(user);
  if (!role && user.role !== 'admin') return { ok: false, error: 'Only government officials can address the nation.' };
  const text = String(payload.text || '').trim().slice(0, 320);
  if (text.length < 3) return { ok: false, error: 'Write an announcement first.' };
  const announcement = {
    id: newId('ann'),
    byId: user.id,
    byName: user.character?.name || user.username,
    office: GOVERNMENT_ROLES.find((r) => r.id === role)?.title || 'Administrator',
    text,
    ts: Date.now(),
  };
  db.announcements.push(announcement);
  if (db.announcements.length > 100) db.announcements.splice(0, db.announcements.length - 100);
  broadcast?.('gov:announcement', announcement);
  return { ok: true, data: profile(user), message: 'Announcement broadcast nationwide.' };
};

ACTIONS['gov:setPresident'] = ({ user, emitToUser }, payload) => {
  if (user.role !== 'admin' && roleOf(user) !== 'president') {
    return { ok: false, error: 'Only the President or a server administrator can transfer the office.' };
  }
  const target = userById(payload.userId) || userByName(payload.userId);
  if (!target) return { ok: false, error: 'Citizen not found.' };
  installPresident(target.id);
  emitToUser?.(target.id, 'notice', { kind: 'gov', text: 'You are now the President of the Republic of Aventia.' });
  return { ok: true, data: profile(user), message: `${target.username} is now President.` };
};

ACTIONS['gov:startElection'] = ({ user, broadcast }) => {
  if (user.role !== 'admin' && roleOf(user) !== 'president') return { ok: false, error: 'Only the President or an administrator can open an election.' };
  for (const e of db.elections) if (e.status === 'open') e.status = 'closed';
  const election = {
    id: newId('el'),
    status: 'open',
    openedAt: Date.now(),
    closesAt: Date.now() + 1000 * 60 * 60 * 24 * 7,
    candidates: [],
    votes: {},
    winnerId: null,
  };
  const president = userById(db.government.presidentId);
  if (president) {
    election.candidates.push({
      userId: president.id,
      name: president.character?.name || president.username,
      party: 'Aventia Unity Party',
      slogan: 'Continue the work.',
      votes: 0,
    });
  }
  db.elections.push(election);
  broadcast?.('gov:announcement', {
    id: newId('ann'),
    byName: 'Electoral Commission',
    office: 'Government',
    text: 'A national election is now open. Citizens may register as candidates and vote.',
    ts: Date.now(),
  });
  return { ok: true, data: profile(user), message: 'A new election is open.' };
};

ACTIONS['security:hire'] = ({ user }, payload) => {
  const role = SECURITY_ROLES.find((r) => r.id === payload.roleId);
  if (!role) return { ok: false, error: 'Unknown security role.' };
  let team = db.securityTeams[user.id];
  if (!team) {
    team = {
      id: newId('team'),
      ownerId: user.id,
      name: `${user.character?.name || user.username} Security Detail`,
      guards: [],
      uniform: true,
      motorcade: false,
      hq: 'security-hq',
      createdAt: Date.now(),
    };
    db.securityTeams[user.id] = team;
  }
  if (team.guards.length >= 12) return { ok: false, error: 'Your detail is at full strength (12).' };
  if (!charge(user, role.cost, `Hire ${role.title}`)) return { ok: false, error: 'Insufficient funds to hire security.' };
  const used = new Set(team.guards.map((g) => g.name));
  const name = BODYGUARD_NAMES.find((n) => !used.has(n)) || `Agent ${team.guards.length + 1}`;
  const guard = { id: newId('gd'), name, role: role.id, skill: role.skill, vehicleId: null, hiredAt: Date.now() };
  team.guards.push(guard);
  return { ok: true, data: profile(user), message: `${name} joined your security detail as ${role.title}.` };
};

ACTIONS['security:dismiss'] = ({ user }, payload) => {
  const team = db.securityTeams[user.id];
  if (!team) return { ok: false, error: 'You have no security detail.' };
  const before = team.guards.length;
  team.guards = team.guards.filter((g) => g.id !== payload.guardId);
  if (team.guards.length === before) return { ok: false, error: 'Guard not found.' };
  return { ok: true, data: profile(user), message: 'Guard dismissed.' };
};

ACTIONS['security:assignVehicle'] = ({ user }, payload) => {
  const team = db.securityTeams[user.id];
  if (!team) return { ok: false, error: 'Hire security staff first.' };
  const guard = team.guards.find((g) => g.id === payload.guardId);
  if (!guard) return { ok: false, error: 'Guard not found.' };
  if (payload.assetId) {
    const asset = db.assets[payload.assetId];
    if (!asset || asset.userId !== user.id || asset.kind !== 'vehicle') return { ok: false, error: 'You do not own that vehicle.' };
    guard.vehicleId = asset.id;
  } else {
    guard.vehicleId = null;
  }
  return { ok: true, data: profile(user), message: 'Security vehicle assigned.' };
};

ACTIONS['security:update'] = ({ user }, payload) => {
  const team = db.securityTeams[user.id];
  if (!team) return { ok: false, error: 'No security detail.' };
  if (typeof payload.name === 'string') team.name = payload.name.trim().slice(0, 40) || team.name;
  if (typeof payload.uniform === 'boolean') team.uniform = payload.uniform;
  if (typeof payload.motorcade === 'boolean') team.motorcade = payload.motorcade;
  return { ok: true, data: profile(user), message: 'Security detail updated.' };
};

ACTIONS['session:rename'] = ({ user }, payload) => {
  const server = db.servers[user.sessionId];
  if (!server || server.hostId !== user.id) return { ok: false, error: 'Only the host can rename this session.' };
  server.name = String(payload.name || server.name).slice(0, 40);
  return { ok: true, data: profile(user), message: 'Session renamed.' };
};

ACTIONS['admin:grant'] = ({ user }, payload) => {
  if (user.role !== 'admin') return { ok: false, error: 'Administrator only.' };
  const target = userById(payload.userId) || userByName(payload.username);
  if (!target) return { ok: false, error: 'Citizen not found.' };
  const amount = Math.round(num(payload.amount, -1_000_000_000, 1_000_000_000, 0));
  addFunds(target, amount, 'Administrative adjustment', 'admin');
  return { ok: true, message: 'Balance adjusted.' };
};

/* ------------------------------------------------------------------ *
 * Simulation tick: income, election tally, treasury
 * ------------------------------------------------------------------ */

let tickCount = 0;

export function tick(broadcast) {
  tickCount += 1;
  const now = Date.now();

  // Passive income for online citizens (salaries, property rent, business profit).
  for (const userId of ONLINE.keys()) {
    const user = userById(userId);
    if (!user) continue;
    let income = 0;
    const role = roleOf(user);
    if (role) {
      const office = GOVERNMENT_ROLES.find((r) => r.id === role);
      if (office) income += office.salary / 60;
    }
    for (const asset of assetsFor(userId, 'property')) {
      const prop = PROPERTIES.find((p) => p.id === asset.itemId);
      if (prop) income += prop.income / 60;
    }
    for (const asset of assetsFor(userId, 'business')) {
      const biz = BUSINESSES.find((b) => b.id === asset.itemId);
      if (biz) income += biz.income / 60;
    }
    if (income > 0) {
      const w = walletOf(user);
      w.bank += income;
      if (tickCount % 5 === 0) {
        recordTransaction(user, { type: 'income', amount: income * 5, description: 'Salary, rent and business income' });
      }
    }
  }

  // Treasury accrues tax revenue from owned businesses.
  const gov = db.government;
  if (gov) {
    const taxRate = gov.policies?.tax ?? 24;
    gov.treasury += Object.keys(db.businesses).length * 1_800_000 * (taxRate / 24) + Object.keys(db.users).length * 40_000;
    gov.approval = Math.max(3, Math.min(99, gov.approval + (Math.random() - 0.5) * 0.35));
  }

  // Election tally
  const election = activeElection();
  if (election && election.status === 'open' && election.closesAt <= now) {
    const votes = election.votes || {};
    const tally = new Map();
    for (const candidateId of Object.values(votes)) tally.set(candidateId, (tally.get(candidateId) || 0) + 1);
    for (const c of election.candidates) {
      c.votes = (c.votes || 0) + (tally.get(c.userId) || 0);
    }
    const sorted = [...election.candidates].sort((a, b) => (b.votes || 0) - (a.votes || 0));
    election.status = 'closed';
    if (sorted.length && (sorted[0].votes || 0) > 0) {
      election.winnerId = sorted[0].userId;
      installPresident(sorted[0].userId);
      db.announcements.push({
        id: newId('ann'),
        byName: 'Electoral Commission',
        office: 'Government',
        text: `${sorted[0].name} of the ${sorted[0].party} has won the presidential election with ${sorted[0].votes} votes.`,
        ts: Date.now(),
      });
      broadcast?.('gov:announcement', db.announcements[db.announcements.length - 1]);
    }
    saveStore(true);
  }
}

export function startSimulation(io) {
  const broadcast = (event, data) => io.emit(event, data);
  const interval = setInterval(() => {
    try {
      tick(broadcast);
    } catch (err) {
      console.error('[tick]', err);
    }
  }, 60_000);
  interval.unref?.();
  return interval;
}
