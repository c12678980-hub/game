/**
 * Account authentication: scrypt password hashing + opaque session tokens.
 * Passwords never leave the server in any form.
 */
import crypto from 'node:crypto';
import { db, newId, userByName, saveStore } from './store.js';

const KEY_LEN = 64;
const SCRYPT = { N: 16384, r: 8, p: 1 };

export function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const hash = crypto.scryptSync(password, salt, KEY_LEN, SCRYPT).toString('hex');
  return { salt, hash };
}

export function verifyPassword(password, salt, expectedHash) {
  if (!salt || !expectedHash) return false;
  const candidate = crypto.scryptSync(password, salt, KEY_LEN, SCRYPT);
  const expected = Buffer.from(expectedHash, 'hex');
  if (candidate.length !== expected.length) return false;
  return crypto.timingSafeEqual(candidate, expected);
}

export function createSession(user) {
  const token = crypto.randomBytes(32).toString('hex');
  db.sessions[token] = { userId: user.id, createdAt: Date.now(), lastSeen: Date.now() };
  // Keep the session table bounded.
  const tokens = Object.keys(db.sessions);
  if (tokens.length > 5000) {
    tokens
      .sort((a, b) => db.sessions[a].createdAt - db.sessions[b].createdAt)
      .slice(0, tokens.length - 5000)
      .forEach((t) => delete db.sessions[t]);
  }
  saveStore();
  return token;
}

export function sessionUser(token) {
  if (!token) return null;
  const session = db.sessions[token];
  if (!session) return null;
  const user = db.users[session.userId];
  if (!user) return null;
  session.lastSeen = Date.now();
  return user;
}

export function destroySession(token) {
  if (token && db.sessions[token]) {
    delete db.sessions[token];
    saveStore();
  }
}

export function newSessionId() {
  return newId('sess');
}

const USERNAME_RE = /^[a-zA-Z0-9_]{3,18}$/;

export function validateCredentials(username, password) {
  if (!USERNAME_RE.test(String(username || ''))) {
    return 'Username must be 3-18 characters: letters, numbers or underscore.';
  }
  if (typeof password !== 'string' || password.length < 6 || password.length > 72) {
    return 'Password must be 6-72 characters.';
  }
  return null;
}

export { userByName };
