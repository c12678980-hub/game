import { useCallback, useEffect, useRef, useState } from 'react';
import { connectGame } from './net.js';
import { getToken, setToken, loadSession, logout as apiLogout } from './api.js';
import AuthScreen from './ui/AuthScreen.jsx';
import GameScreen from './ui/GameScreen.jsx';

export default function App() {
  const [phase, setPhase] = useState('boot');
  const [profile, setProfile] = useState(null);
  const [net, setNet] = useState(null);
  const [error, setError] = useState('');
  const [toasts, setToasts] = useState([]);
  const netRef = useRef(null);

  const notify = useCallback((text, kind = 'info') => {
    const id = Math.random().toString(36).slice(2);
    setToasts((list) => [...list.slice(-3), { id, text, kind }]);
    setTimeout(() => setToasts((list) => list.filter((t) => t.id !== id)), 5600);
  }, []);

  const startSocket = useCallback(
    (token) => {
      const conn = connectGame(token);
      netRef.current = conn;
      conn.socket.on('state', (next) => setProfile(next));
      conn.socket.on('notice', (n) => notify(n?.text || 'Update received.', n?.kind || 'info'));
      conn.socket.on('session:invite', (invite) =>
        notify(`World invite: ${invite.name} — open Multiplayer to join.`, 'session'),
      );
      conn.socket.on('connect_error', (err) => {
        if (err?.message?.includes('auth')) {
          setToken(null);
          setPhase('auth');
          setError('Your session expired. Please sign in again.');
        }
      });
      conn.socket.on('disconnect', () => notify('Connection lost — reconnecting…', 'warn'));
      setNet(conn);
      return conn;
    },
    [notify],
  );

  useEffect(() => {
    const token = getToken();
    if (!token) {
      setPhase('auth');
      return;
    }
    let alive = true;
    loadSession(token)
      .then((res) => {
        if (!alive) return;
        if (res?.ok && res.data) {
          setProfile(res.data);
          startSocket(token);
          setPhase('game');
        } else {
          setToken(null);
          setPhase('auth');
        }
      })
      .catch(() => alive && setPhase('auth'));
    return () => {
      alive = false;
    };
  }, [startSocket]);

  const handleAuthed = useCallback(
    (data) => {
      setToken(data.token);
      setProfile(data.profile);
      startSocket(data.token);
      setError('');
      setPhase('game');
    },
    [startSocket],
  );

  const handleLogout = useCallback(async () => {
    try {
      await apiLogout();
    } catch {
      /* ignore */
    }
    netRef.current?.socket?.disconnect();
    netRef.current = null;
    setNet(null);
    setProfile(null);
    setToken(null);
    setPhase('auth');
  }, []);

  return (
    <>
      {phase === 'game' && profile && net ? (
        <GameScreen profile={profile} net={net} notify={notify} onLogout={handleLogout} />
      ) : phase === 'auth' ? (
        <AuthScreen onAuthed={handleAuthed} notice={error} />
      ) : (
        <div className="boot-screen">
          <div className="boot-mark">NATION LIFE</div>
          <div className="boot-sub">Republic of Aventia</div>
          <div className="boot-bar">
            <span />
          </div>
          <p className="boot-note">Connecting to the national network…</p>
        </div>
      )}

      <div className="toast-stack">
        {toasts.map((t) => (
          <div key={t.id} className={`toast toast-${t.kind}`}>
            {t.text}
          </div>
        ))}
      </div>
    </>
  );
}
