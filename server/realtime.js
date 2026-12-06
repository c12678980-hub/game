/**
 * NATION LIFE RP — realtime multiplayer layer (Socket.IO).
 *
 * Server-authoritative presence: the server owns each citizen's position,
 * session membership and chat, and relays it to everyone in the same session.
 * Voice chat uses WebRTC between peers; this layer only relays signalling.
 */
import { sessionUser } from './auth.js';
import { db, saveStore, userById } from './store.js';
import { handleAction, profile, markOnline, markOffline, ONLINE, isOnline, onlineCount, roleOf } from './game.js';
import { WORLD } from '../shared/world.js';

const MOVE_HZ = 12; // max movement packets per second per socket
const CHAT_WINDOW_MS = 3000;
const CHAT_MAX = 4;

const sanitizeText = (value, max = 240) =>
  String(value ?? '')
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .slice(0, max)
    .trim();

function clampWorld(x, z) {
  const limit = WORLD.half - 20;
  return [Math.max(-limit, Math.min(limit, x)), Math.max(-limit, Math.min(limit, z))];
}

function sessionUsers(sessionId) {
  const ids = new Set();
  for (const [userId, sockets] of ONLINE) {
    if (!sockets.size) continue;
    const user = userById(userId);
    if (!user) continue;
    const sid = user.sessionId || 'neon-bay-01';
    if (sid === sessionId) ids.add(userId);
  }
  return [...ids];
}

function presencePayload(userId) {
  const user = userById(userId);
  if (!user) return null;
  const team = db.securityTeams[user.id];
  return {
    id: user.id,
    name: user.character?.name || user.username,
    username: user.username,
    role: roleOf(user) || user.role,
    outfitId: user.outfitId,
    character: user.character,
    position: user.position || { x: 0, y: 0, z: 0, yaw: 0 },
    vehicle: user.vehicle || null,
    guards: team ? team.guards.map((g) => ({ name: g.name, role: g.role, uniform: team.uniform })) : [],
    motorcade: !!team?.motorcade,
  };
}

function sessionPresence(sessionId) {
  return sessionUsers(sessionId).map(presencePayload).filter(Boolean);
}

function broadcastPresence(io, sessionId) {
  io.to(`session:${sessionId}`).emit('players', sessionPresence(sessionId));
}

function friendIdsOf(userId) {
  return db.friendships
    .filter((f) => f.a === userId || f.b === userId)
    .map((f) => (f.a === userId ? f.b : f.a));
}

export function attachRealtime(io) {
  io.use((socket, next) => {
    const token = socket.handshake.auth?.token || socket.handshake.query?.token;
    const user = token ? sessionUser(token) : null;
    if (!user) return next(new Error('unauthorized'));
    socket.data.userId = user.id;
    next();
  });

  io.on('connection', (socket) => {
    const userId = socket.data.userId;
    const user = userById(userId);
    if (!user) return socket.disconnect(true);

    if (!user.sessionId || !db.servers[user.sessionId]) user.sessionId = 'neon-bay-01';
    const sessionId = user.sessionId;

    socket.join(`user:${userId}`);
    socket.join(`session:${sessionId}`);
    markOnline(userId, socket.id);

    const ctx = {
      user,
      io,
      emitToUser: (targetId, event, data) => io.to(`user:${targetId}`).emit(event, data),
      broadcast: (event, data) => io.to(`session:${sessionId}`).emit(event, data),
    };

    // Initial state
    socket.emit('state', profile(user));
    socket.emit('players', sessionPresence(sessionId));
    socket.emit('chat:history', (db.chat || []).filter((m) => m.scope === 'global').slice(-30));
    io.to(`session:${sessionId}`).except(socket.id).emit('player:join', presencePayload(userId));
    broadcastPresence(io, sessionId);

    // Tell friends where their friends are.
    for (const fid of friendIdsOf(userId)) {
      io.to(`user:${fid}`).emit('friend:online', { id: userId, name: user.character?.name || user.username });
    }

    let moveBudget = MOVE_HZ;
    const moveTimer = setInterval(() => {
      moveBudget = MOVE_HZ;
    }, 1000);
    moveTimer.unref?.();

    let chatTimestamps = [];

    socket.on('action', async (payload, ack) => {
      const type = sanitizeText(payload?.type, 40);
      const data = payload?.payload && typeof payload.payload === 'object' ? payload.payload : {};
      if (!type) return typeof ack === 'function' && ack({ ok: false, error: 'Missing action type.' });

      if (type === 'session:join' || type === 'session:create' || type === 'session:leave') {
        const previous = user.sessionId;
        const result = handleAction(ctx, type, data);
        if (result.ok && user.sessionId !== previous) {
          socket.leave(`session:${previous}`);
          socket.join(`session:${user.sessionId}`);
          broadcastPresence(io, previous);
          io.to(`session:${previous}`).emit('player:leave', { id: userId });
          io.to(`session:${user.sessionId}`).emit('player:join', presencePayload(userId));
          broadcastPresence(io, user.sessionId);
          io.to(`session:${user.sessionId}`).emit('chat', {
            id: `sys-${Date.now()}`,
            from: 'system',
            name: 'Nation Life RP',
            text: `${user.character?.name || user.username} joined the session.`,
            scope: 'global',
            ts: Date.now(),
          });
        }
        return typeof ack === 'function' && ack(result);
      }

      const result = handleAction(ctx, type, data);
      if (typeof ack === 'function') ack(result);
    });

    socket.on('move', (packet) => {
      if (!packet || typeof packet !== 'object') return;
      if (moveBudget <= 0) return;
      moveBudget -= 1;
      const p = packet.p;
      if (!Array.isArray(p) || p.length < 3) return;
      const [x, z] = clampWorld(Number(p[0]) || 0, Number(p[2]) || 0);
      const y = Math.max(-5, Math.min(400, Number(p[1]) || 0));
      const yaw = Number(packet.r) || 0;
      user.position = { x, y, z, yaw };
      user.vehicle = typeof packet.m === 'string' ? packet.m.slice(0, 40) : null;
      user.speed = Math.max(0, Math.min(160, Number(packet.s) || 0));
      socket.to(`session:${user.sessionId}`).emit('player:move', {
        id: userId,
        p: [x, y, z],
        r: yaw,
        m: user.vehicle,
        s: user.speed,
      });
    });

    socket.on('chat', (packet, ack) => {
      const now = Date.now();
      chatTimestamps = chatTimestamps.filter((t) => now - t < CHAT_WINDOW_MS);
      if (chatTimestamps.length >= CHAT_MAX) {
        return typeof ack === 'function' && ack({ ok: false, error: 'Slow down — chat rate limited.' });
      }
      chatTimestamps.push(now);
      const text = sanitizeText(packet?.text, 240);
      if (!text) return typeof ack === 'function' && ack({ ok: false, error: 'Empty message.' });
      const scope = ['local', 'global', 'friends', 'gov'].includes(packet?.scope) ? packet.scope : 'global';
      const message = {
        id: `c-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        from: userId,
        name: user.character?.name || user.username,
        role: roleOf(user) || user.role,
        text,
        scope,
        ts: now,
      };

      db.chat = Array.isArray(db.chat) ? db.chat : [];
      if (scope === 'global' || scope === 'gov') {
        db.chat.push(message);
        if (db.chat.length > 300) db.chat.splice(0, db.chat.length - 300);
        saveStore();
      }

      if (scope === 'local') {
        io.to(`session:${user.sessionId}`).emit('chat', message);
      } else if (scope === 'friends') {
        socket.emit('chat', message);
        for (const fid of friendIdsOf(userId)) io.to(`user:${fid}`).emit('chat', message);
      } else {
        io.emit('chat', message);
      }
      if (typeof ack === 'function') ack({ ok: true });
    });

    // --- WebRTC voice chat signalling -------------------------------------
    socket.on('voice:state', (packet) => {
      socket.to(`session:${user.sessionId}`).emit('voice:state', {
        id: userId,
        name: user.character?.name || user.username,
        on: !!packet?.on,
      });
    });

    socket.on('voice:signal', (packet) => {
      const target = String(packet?.to || '');
      if (!target || !isOnline(target)) return;
      io.to(`user:${target}`).emit('voice:signal', { from: userId, data: packet?.data });
    });

    socket.on('friend:locate', (ack) => {
      const friends = friendIdsOf(userId).map((fid) => {
        const friend = userById(fid);
        if (!friend) return null;
        return {
          id: fid,
          name: friend.character?.name || friend.username,
          online: isOnline(fid),
          position: friend.position || null,
          sessionId: friend.sessionId || null,
          role: roleOf(friend) || friend.role,
        };
      }).filter(Boolean);
      if (typeof ack === 'function') ack({ ok: true, friends });
    });

    socket.on('disconnect', () => {
      clearInterval(moveTimer);
      markOffline(userId, socket.id);
      saveStore();
      if (!isOnline(userId)) {
        socket.to(`session:${user.sessionId}`).emit('player:leave', { id: userId });
        broadcastPresence(io, user.sessionId);
        io.to(`session:${user.sessionId}`).emit('voice:state', { id: userId, on: false });
        for (const fid of friendIdsOf(userId)) {
          io.to(`user:${fid}`).emit('friend:offline', { id: userId });
        }
      }
    });
  });

  // Periodic reconciliation of presence so late joiners and packet loss converge.
  const reconcile = setInterval(() => {
    const sessions = new Set(Object.values(db.users).filter((u) => isOnline(u.id)).map((u) => u.sessionId || 'neon-bay-01'));
    for (const sid of sessions) broadcastPresence(io, sid);
  }, 8000);
  reconcile.unref?.();
  return reconcile;
}

export { onlineCount };
