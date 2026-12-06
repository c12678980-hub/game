import { io } from 'socket.io-client';

/**
 * Realtime connection to the authoritative game server. One socket per
 * browser session; the server owns presence, chat and all economy actions.
 */
export function connectGame(token) {
  const socket = io({
    auth: { token },
    query: { token },
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 800,
  });

  const action = (type, payload = {}) =>
    new Promise((resolve) => {
      let settled = false;
      const timer = setTimeout(() => {
        if (!settled) {
          settled = true;
          resolve({ ok: false, error: 'The server did not respond. Check your connection.' });
        }
      }, 12000);
      socket.emit('action', { type, payload }, (res) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(res || { ok: false, error: 'No response from server.' });
      });
    });

  const chat = (text, scope = 'global') =>
    new Promise((resolve) => {
      socket.emit('chat', { text, scope }, (res) => resolve(res || { ok: true }));
    });

  return { socket, action, chat };
}
