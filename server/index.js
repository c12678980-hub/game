/**
 * NATION LIFE RP — game server entry point.
 *
 * Serves the built client from /dist and hosts the authoritative Socket.IO
 * game server on the same origin, so the deployed app is one process.
 */
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { Server as SocketServer } from 'socket.io';

import { loadStore, saveStore, userByName, userByFriendCode, createUser } from './store.js';
import { hashPassword, verifyPassword, createSession, sessionUser, destroySession, validateCredentials } from './auth.js';
import { ensureSeed, profile, startSimulation, onlineCount, handleAction } from './game.js';
import { attachRealtime } from './realtime.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const DIST = path.join(ROOT, 'dist');
const PORT = Number(process.env.PORT) || 3001;

loadStore();
ensureSeed();

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '128kb' }));
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'same-origin');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  next();
});

/* ----------------------------- HTTP API ----------------------------- */

app.get('/api/health', (req, res) => {
  res.json({
    ok: true,
    game: 'Nation Life RP',
    version: 1,
    playersOnline: onlineCount(),
    uptime: Math.round(process.uptime()),
  });
});

app.post('/api/auth/register', async (req, res) => {
  const { username, password, character } = req.body || {};
  const problem = validateCredentials(username, password);
  if (problem) return res.status(400).json({ ok: false, error: problem });
  if (userByName(username)) return res.status(409).json({ ok: false, error: 'That username is already taken.' });

  const { salt, hash } = hashPassword(password);
  const user = createUser({
    username: String(username).trim(),
    passwordHash: hash,
    salt,
    role: 'player',
    character: character && typeof character === 'object' ? character : undefined,
  });
  const token = createSession(user);
  saveStore(true);
  res.status(201).json({ ok: true, token, data: profile(user) });
});

app.post('/api/auth/login', async (req, res) => {
  const { username, password } = req.body || {};
  if (!username || !password) return res.status(400).json({ ok: false, error: 'Enter your username and password.' });
  const user = userByName(username) || userByFriendCode(username);
  if (!user || !verifyPassword(password, user.salt, user.passwordHash)) {
    return res.status(401).json({ ok: false, error: 'Invalid username or password.' });
  }
  const token = createSession(user);
  saveStore();
  res.json({ ok: true, token, data: profile(user) });
});

app.get('/api/session', (req, res) => {
  const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  const user = sessionUser(token);
  if (!user) return res.status(401).json({ ok: false, error: 'Session expired.' });
  res.json({ ok: true, data: profile(user) });
});

app.post('/api/auth/logout', (req, res) => {
  const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  destroySession(token);
  res.json({ ok: true });
});

/* --------------------------- Static client -------------------------- */

if (fs.existsSync(DIST)) {
  app.use(express.static(DIST, { index: false, maxAge: '1h' }));
  app.use((req, res, next) => {
    if (req.method !== 'GET' || req.path.startsWith('/api') || req.path.startsWith('/socket.io')) return next();
    res.sendFile(path.join(DIST, 'index.html'));
  });
} else {
  app.get('/', (req, res) => {
    res.type('text/plain').send('Nation Life RP server is running. Build the client with `npm run build`.');
  });
}

app.use((req, res) => res.status(404).json({ ok: false, error: 'Not found' }));

/* ------------------------------ Realtime ---------------------------- */

const server = http.createServer(app);
const io = new SocketServer(server, {
  cors: { origin: true, credentials: true },
  maxHttpBufferSize: 1e6,
  pingInterval: 12000,
  pingTimeout: 20000,
});
attachRealtime(io);
startSimulation(io);

server.listen(PORT, '0.0.0.0', () => {
  console.log(`[nation-life] server listening on 0.0.0.0:${PORT}`);
  console.log(`[nation-life] demo accounts: president / magnate / chief`);
});

function shutdown() {
  console.log('[nation-life] shutting down, saving state...');
  saveStore(true);
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 3000).unref();
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
