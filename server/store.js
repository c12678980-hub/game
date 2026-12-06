/**
 * Persistent document store for NATION LIFE RP.
 *
 * The game server is a single Node process, so an in-memory document store with
 * atomic, debounced writes to a JSON file gives us durable accounts, wallets,
 * assets, government and security state without a native database dependency.
 * Writes go through a temp file + rename so a crash never truncates the save.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const DATA_DIR = process.env.DATA_DIR || path.join(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'nationlife.json');

export function newId(prefix = 'id') {
  return `${prefix}_${crypto.randomBytes(8).toString('hex')}`;
}

function emptyDb() {
  return {
    version: 1,
    createdAt: Date.now(),
    users: {},
    sessions: {},
    assets: {},
    transactions: [],
    friendRequests: [],
    friendships: [],
    servers: {},
    businesses: {},
    government: null,
    elections: [],
    securityTeams: {},
    announcements: [],
    chat: [],
    meta: {},
  };
}

export const db = emptyDb();

let saveTimer = null;
let dirty = false;

export function loadStore() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  try {
    if (fs.existsSync(DB_FILE)) {
      const raw = fs.readFileSync(DB_FILE, 'utf8');
      const parsed = JSON.parse(raw);
      Object.assign(db, emptyDb(), parsed);
      for (const key of ['users', 'sessions', 'assets', 'servers', 'businesses', 'securityTeams']) {
        db[key] = db[key] || {};
      }
      for (const key of ['transactions', 'friendRequests', 'friendships', 'elections', 'announcements', 'chat']) {
        db[key] = Array.isArray(db[key]) ? db[key] : [];
      }
      console.log(`[store] loaded ${Object.keys(db.users).length} accounts from ${DB_FILE}`);
    } else {
      console.log(`[store] no save file yet, starting fresh at ${DB_FILE}`);
    }
  } catch (err) {
    console.error('[store] failed to read save file, starting fresh:', err.message);
  }
  return db;
}

export function saveStore(immediate = false) {
  dirty = true;
  if (immediate) {
    flush();
    return;
  }
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    flush();
  }, 400);
}

function flush() {
  if (!dirty) return;
  dirty = false;
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const tmp = `${DB_FILE}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(db));
    fs.renameSync(tmp, DB_FILE);
  } catch (err) {
    console.error('[store] save failed:', err.message);
    dirty = true;
  }
}

process.on('exit', () => flush());
process.on('SIGTERM', () => {
  flush();
  process.exit(0);
});
process.on('SIGINT', () => {
  flush();
  process.exit(0);
});

/* ------------------------------------------------------------------ *
 * Query helpers
 * ------------------------------------------------------------------ */

export function userById(id) {
  return db.users[id] || null;
}

export function userByName(username) {
  const needle = String(username || '').trim().toLowerCase();
  if (!needle) return null;
  return Object.values(db.users).find((u) => u.username.toLowerCase() === needle) || null;
}

export function userByFriendCode(code) {
  const needle = String(code || '').trim().toUpperCase();
  if (!needle) return null;
  return Object.values(db.users).find((u) => u.friendCode === needle) || null;
}

export function createUser({ username, passwordHash, salt, character, role = 'player' }) {
  const id = newId('usr');
  const user = {
    id,
    username,
    friendCode: `AV-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
    passwordHash,
    salt,
    role,
    createdAt: Date.now(),
    lastLogin: Date.now(),
    character: character || null,
    outfitId: 'casual',
    wallet: { cash: 250000, bank: 750000 },
    position: null,
    interior: null,
    vehicle: null,
    online: false,
    sessionId: 'neon-bay-01',
    stats: { playtime: 0, distance: 0, vehiclesDriven: 0, propertiesOwned: 0 },
    flags: {},
  };
  db.users[id] = user;
  return user;
}

export function walletOf(user) {
  if (!user.wallet) user.wallet = { cash: 0, bank: 0 };
  return user.wallet;
}

export function totalLiquid(user) {
  const w = walletOf(user);
  return w.cash + w.bank;
}

export function recordTransaction(user, entry) {
  const w = walletOf(user);
  const tx = {
    id: newId('tx'),
    userId: user.id,
    type: entry.type,
    amount: Math.round(entry.amount),
    balanceAfter: Math.round(w.cash + w.bank),
    description: entry.description || '',
    counterparty: entry.counterparty || null,
    ts: Date.now(),
  };
  db.transactions.push(tx);
  if (db.transactions.length > 4000) db.transactions.splice(0, db.transactions.length - 4000);
  saveStore();
  return tx;
}

export function transactionsFor(userId, limit = 40) {
  const out = [];
  for (let i = db.transactions.length - 1; i >= 0 && out.length < limit; i -= 1) {
    if (db.transactions[i].userId === userId) out.push(db.transactions[i]);
  }
  return out;
}

export function assetsFor(userId, kind = null) {
  return Object.values(db.assets).filter((a) => a.userId === userId && (!kind || a.kind === kind));
}

export function grantAsset(userId, asset) {
  const id = newId('ast');
  const record = {
    id,
    userId,
    kind: asset.kind,
    itemId: asset.itemId,
    name: asset.name,
    price: asset.price || 0,
    color: asset.color || null,
    plate: asset.plate || null,
    granted: !!asset.granted,
    acquiredAt: Date.now(),
  };
  db.assets[id] = record;
  return record;
}

export function removeAsset(userId, assetId) {
  const asset = db.assets[assetId];
  if (!asset || asset.userId !== userId) return false;
  delete db.assets[assetId];
  return true;
}

export function friendshipsOf(userId) {
  return db.friendships.filter((f) => f.a === userId || f.b === userId);
}

export function areFriends(a, b) {
  return db.friendships.some((f) => (f.a === a && f.b === b) || (f.a === b && f.b === a));
}

export function publicUser(user) {
  if (!user) return null;
  return {
    id: user.id,
    username: user.username,
    friendCode: user.friendCode,
    role: user.role,
    character: user.character,
    outfitId: user.outfitId,
    online: !!user.online,
    sessionId: user.sessionId || 'neon-bay-01',
    position: user.position,
    createdAt: user.createdAt,
    netWorth: totalLiquid(user) + assetsFor(user.id).reduce((sum, a) => sum + (a.price || 0), 0),
  };
}
