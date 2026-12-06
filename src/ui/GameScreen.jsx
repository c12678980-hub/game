import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { GameEngine } from '../game/engine.js';
import { BUILDINGS, WORLD, LOCATIONS } from '../../shared/world.js';
import { money, compactMoney } from '../api.js';
import {
  BankPanel,
  GaragePanel,
  PropertyPanel,
  BusinessPanel,
  FriendsPanel,
  SessionsPanel,
  GovernmentPanel,
  SecurityPanel,
  CharacterPanel,
  MapPanel,
  SettingsPanel,
} from './panels.jsx';

const PANEL_COMPONENTS = {
  bank: BankPanel,
  garage: GaragePanel,
  properties: PropertyPanel,
  business: BusinessPanel,
  friends: FriendsPanel,
  sessions: SessionsPanel,
  government: GovernmentPanel,
  security: SecurityPanel,
  character: CharacterPanel,
  map: MapPanel,
  settings: SettingsPanel,
};

const NAV = [
  { id: 'map', label: 'Map', glyph: '◎' },
  { id: 'bank', label: 'Bank', glyph: '₳' },
  { id: 'garage', label: 'Garage', glyph: '⚙' },
  { id: 'properties', label: 'Property', glyph: '⌂' },
  { id: 'business', label: 'Business', glyph: '▲' },
  { id: 'friends', label: 'Friends', glyph: '☰' },
  { id: 'sessions', label: 'Worlds', glyph: '⊕' },
  { id: 'government', label: 'Government', glyph: '★' },
  { id: 'security', label: 'Security', glyph: '⛨' },
  { id: 'character', label: 'Citizen', glyph: '☺' },
  { id: 'settings', label: 'Settings', glyph: '≡' },
];

function loadSettings() {
  try {
    const raw = localStorage.getItem('nationlife.settings');
    if (raw) return { quality: 'high', sensitivity: 1, fov: 68, invertY: false, ...JSON.parse(raw) };
  } catch {
    /* ignore */
  }
  return { quality: 'high', sensitivity: 1, fov: 68, invertY: false };
}

export default function GameScreen({ profile, net, notify, onLogout }) {
  const canvasRef = useRef(null);
  const engineRef = useRef(null);
  const minimapRef = useRef(null);
  const [panel, setPanel] = useState(null);
  const [status, setStatus] = useState(null);
  const [online, setOnline] = useState(profile.world?.online || 1);
  const [locked, setLocked] = useState(false);
  const [settings, setSettings] = useState(loadSettings);
  const [chatLog, setChatLog] = useState([]);
  const [chatText, setChatText] = useState('');
  const [chatScope, setChatScope] = useState('global');
  const [chatOpen, setChatOpen] = useState(false);
  const [booting, setBooting] = useState(true);
  const [touch, setTouch] = useState(false);
  const panelRef = useRef(null);
  panelRef.current = panel;

  const isPresident = profile.government?.presidentId === profile.user.id || profile.user.role === 'admin';

  const send = useCallback((type, payload) => net.action(type, payload), [net]);

  /* ------------------------------ engine ----------------------------- */
  useEffect(() => {
    if (!canvasRef.current) return undefined;
    const engine = new GameEngine(canvasRef.current, {
      quality: settings.quality,
      onEvent: (evt) => {
        if (evt.type === 'ready') setBooting(false);
        if (evt.type === 'pointerlock') setLocked(!!evt.locked);
        if (evt.type === 'hotkey') {
          setPanel((cur) => (cur === evt.panel ? null : evt.panel));
        }
        if (evt.type === 'escape') {
          setPanel((cur) => (cur ? null : cur));
          setChatOpen(false);
        }
        if (evt.type === 'notice' && evt.text) notify(evt.text, evt.kind || 'info');
      },
    });
    engineRef.current = engine;
    // Defer world construction by a tick so React can paint the HUD first.
    const bootTimer = setTimeout(() => {
      engine.init(profile).catch(() => setBooting(false));
    }, 60);
    setTouch(window.matchMedia('(pointer: coarse)').matches);
    return () => {
      clearTimeout(bootTimer);
      engine.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings.quality]);

  useEffect(() => {
    engineRef.current?.setProfile(profile);
  }, [profile]);

  /* --------------------------- net listeners -------------------------- */
  useEffect(() => {
    const socket = net.socket;
    const onPlayers = (list) => {
      if (!Array.isArray(list)) return;
      const others = list.filter((p) => p && p.id !== profile.user.id);
      setOnline(others.length + 1);
      engineRef.current?.setRemotePlayers(others);
    };
    const onJoin = (p) => {
      if (!p || p.id === profile.user.id) return;
      engineRef.current?.addRemote(p);
    };
    const onLeave = ({ id } = {}) => engineRef.current?.removeRemote(id);
    const onMove = (packet) => {
      if (!packet?.p) return;
      engineRef.current?.updateRemote({
        id: packet.id,
        x: packet.p[0],
        z: packet.p[2],
        yaw: packet.r,
        mode: packet.m,
      });
    };
    const onChat = (msg) => {
      if (!msg?.text) return;
      setChatLog((log) => [...log.slice(-80), msg]);
    };
    const onHistory = (list) => Array.isArray(list) && setChatLog(list);

    socket.on('players', onPlayers);
    socket.on('player:join', onJoin);
    socket.on('player:leave', onLeave);
    socket.on('player:move', onMove);
    socket.on('chat', onChat);
    socket.on('chat:history', onHistory);
    return () => {
      socket.off('players', onPlayers);
      socket.off('player:join', onJoin);
      socket.off('player:leave', onLeave);
      socket.off('player:move', onMove);
      socket.off('chat', onChat);
      socket.off('chat:history', onHistory);
    };
  }, [net, profile.user.id]);

  /* ------------------------- movement broadcast ----------------------- */
  useEffect(() => {
    const timer = setInterval(() => {
      const engine = engineRef.current;
      if (!engine || !engine.player || !net.socket.connected) return;
      const s = engine.status();
      setStatus(s);
      const p = engine.player?.position;
      if (!p) return;
      net.socket.emit('move', {
        p: [Number(p.x.toFixed(2)), Number(p.y.toFixed(2)), Number(p.z.toFixed(2))],
        r: Number((s.yaw || 0).toFixed(3)),
        m: s.mode,
        s: s.speed,
      });
    }, 130);
    return () => clearInterval(timer);
  }, [net]);

  /* --------------------------- input gating -------------------------- */
  useEffect(() => {
    engineRef.current?.setInputEnabled(!panel && !chatOpen);
  }, [panel, chatOpen]);

  useEffect(() => {
    localStorage.setItem('nationlife.settings', JSON.stringify(settings));
    const engine = engineRef.current;
    if (!engine) return;
    engine.sensitivity = settings.sensitivity;
    engine.invertY = settings.invertY;
    if (engine.camera) {
      engine.camera.fov = settings.fov;
      engine.camera.updateProjectionMatrix?.();
    }
  }, [settings]);

  /* ---------------------------- minimap ------------------------------ */
  useEffect(() => {
    const canvas = minimapRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    const S = 168;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = S * dpr;
    canvas.height = S * dpr;
    ctx.scale(dpr, dpr);
    const span = 340;
    let raf = 0;

    const draw = () => {
      const engine = engineRef.current;
      raf = requestAnimationFrame(draw);
      if (!engine) return;
      const s = engine.status();
      const cx = s.position.x;
      const cz = s.position.z;
      const toX = (x) => ((x - cx + span / 2) / span) * S;
      const toY = (z) => ((z - cz + span / 2) / span) * S;
      ctx.clearRect(0, 0, S, S);
      ctx.fillStyle = '#060a11';
      ctx.fillRect(0, 0, S, S);

      for (const b of BUILDINGS) {
        if (Math.abs(b.x - cx) > span || Math.abs(b.z - cz) > span) continue;
        ctx.fillStyle = b.interior ? 'rgba(240,207,122,0.85)' : 'rgba(110,132,160,0.5)';
        ctx.fillRect(toX(b.x - b.w / 2), toY(b.z - b.d / 2), Math.max(1.5, (b.w / span) * S), Math.max(1.5, (b.d / span) * S));
      }

      const data = engine.minimapData();
      for (const p of data.players) {
        ctx.fillStyle = p.friend ? '#4fd18b' : '#5aa9e6';
        ctx.beginPath();
        ctx.arc(toX(p.x), toY(p.z), 2.6, 0, Math.PI * 2);
        ctx.fill();
      }
      for (const v of data.vehicles) {
        ctx.fillStyle = 'rgba(200,210,225,0.75)';
        ctx.fillRect(toX(v.x) - 1.5, toY(v.z) - 1.5, 3, 3);
      }

      ctx.save();
      ctx.translate(S / 2, S / 2);
      ctx.rotate(-(s.yaw || 0));
      ctx.fillStyle = '#f0cf7a';
      ctx.beginPath();
      ctx.moveTo(0, -6);
      ctx.lineTo(4, 5);
      ctx.lineTo(0, 2.5);
      ctx.lineTo(-4, 5);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      ctx.strokeStyle = 'rgba(240,207,122,0.18)';
      ctx.strokeRect(0.5, 0.5, S - 1, S - 1);
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, []);

  /* ------------------------------ chat ------------------------------- */
  const submitChat = async (e) => {
    e?.preventDefault?.();
    const text = chatText.trim();
    if (!text) return;
    setChatText('');
    const res = await net.chat(text, chatScope);
    if (res && res.ok === false) notify(res.error || 'Message blocked.', 'warn');
  };

  /* ----------------------------- touch ------------------------------- */
  const joystick = useRef({ active: false, x: 0, y: 0, id: null });
  const onStick = (e) => {
    const pad = e.currentTarget.getBoundingClientRect();
    const t = e.touches?.[0];
    if (!t) return;
    const dx = (t.clientX - (pad.left + pad.width / 2)) / (pad.width / 2);
    const dy = (t.clientY - (pad.top + pad.height / 2)) / (pad.height / 2);
    const len = Math.hypot(dx, dy) || 1;
    const scale = Math.min(1, len) / len;
    engineRef.current?.setTouchMove(dx * scale, -dy * scale);
  };

  const activePanel = panel && PANEL_COMPONENTS[panel];
  const ActivePanel = activePanel;
  const s = {
    district: 'Neon Bay',
    prompt: '',
    mode: 'foot',
    speed: 0,
    hour: 12,
    weather: 'clear',
    ...(status || {}),
    position: status?.position || { x: 0, z: 0 },
  };
  const nearbyLocations = useMemo(
    () =>
      LOCATIONS.filter((l) => Math.hypot(l.x - s.position.x, l.z - s.position.z) < 220)
        .slice(0, 3)
        .map((l) => l.name),
    [s.position.x, s.position.z],
  );

  return (
    <div className="game-root">
      <canvas ref={canvasRef} className="game-canvas" />

      {/* top HUD */}
      <div className="hud hud-top">
        <div className="hud-brand">
          <span className="brand-mark">NATION LIFE</span>
          <span className="brand-sub">Republic of Aventia</span>
        </div>
        <div className="hud-mid">
          <span className="chip">{s.district}</span>
          <span className="chip chip-dim">
            {String(Math.floor(s.hour)).padStart(2, '0')}:00 · {s.weather}
          </span>
          {s.vehicle && <span className="chip chip-gold">{s.vehicle}</span>}
        </div>
        <div className="hud-money">
          <div>
            <span>Cash</span>
            <strong>{compactMoney(profile.wallet.cash)}</strong>
          </div>
          <div>
            <span>Bank</span>
            <strong className="gold">{compactMoney(profile.wallet.bank)}</strong>
          </div>
          <div>
            <span>Citizens online</span>
            <strong>{online}</strong>
          </div>
        </div>
      </div>

      {/* minimap + office */}
      <div className="hud hud-tl">
        <canvas ref={minimapRef} className="minimap" />
        <div className="hud-office">
          <strong>{profile.user.character?.name || profile.user.username}</strong>
          <span>{isPresident ? 'PRESIDENT OF AVENTIA' : profile.government?.role ? profile.government.role.replace('-', ' ').toUpperCase() : 'CITIZEN'}</span>
          <span className="muted-small">Friend code {profile.user.friendCode}</span>
        </div>
      </div>

      {/* prompt */}
      <div className="hud hud-bottom">
        <div className="prompt-bar">
          {s.prompt || 'Explore the city · M map · B bank · E enter · F drive'}
        </div>
        <div className="hud-meta">
          <span>{s.mode === 'vehicle' ? `${s.speed} km/h` : s.mode === 'interior' ? 'Interior' : 'On foot'}</span>
          <span>
            X {s.position.x} · Z {s.position.z}
          </span>
          {nearbyLocations.length > 0 && <span>Near {nearbyLocations[0]}</span>}
        </div>
      </div>

      {/* nav rail */}
      <nav className="nav-rail">
        {NAV.map((item) => (
          <button
            key={item.id}
            className={`nav-btn ${panel === item.id ? 'active' : ''}`}
            onClick={() => setPanel((cur) => (cur === item.id ? null : item.id))}
            title={item.label}
          >
            <span className="nav-glyph">{item.glyph}</span>
            <span className="nav-label">{item.label}</span>
          </button>
        ))}
      </nav>

      {/* chat */}
      <div className={`chat ${chatOpen ? 'chat-open' : ''}`}>
        <button className="chat-head" onClick={() => setChatOpen((v) => !v)}>
          <span>City chat</span>
          <span className="chat-count">{chatLog.length}</span>
        </button>
        {chatOpen && (
          <>
            <div className="chat-log">
              {chatLog.length === 0 && <div className="muted-small">No messages yet.</div>}
              {chatLog.slice(-40).map((m, i) => (
                <div key={m.id || i} className={`chat-line ${m.scope === 'session' ? 'scope-session' : ''}`}>
                  <span className="chat-name">{m.name || m.username || 'Citizen'}</span>
                  {m.role && m.role !== 'citizen' && <span className="chat-role">{m.role}</span>}
                  <span className="chat-text">{m.text}</span>
                </div>
              ))}
            </div>
            <form className="chat-form" onSubmit={submitChat}>
              <div className="seg seg-sm">
                {['global', 'session'].map((sc) => (
                  <button type="button" key={sc} className={chatScope === sc ? 'active' : ''} onClick={() => setChatScope(sc)}>
                    {sc === 'global' ? 'Country' : 'World'}
                  </button>
                ))}
              </div>
              <input
                value={chatText}
                onChange={(e) => setChatText(e.target.value)}
                placeholder="Say something…"
                maxLength={240}
                onKeyDown={(e) => e.stopPropagation()}
              />
              <button className="btn btn-sm btn-gold" type="submit">
                Send
              </button>
            </form>
          </>
        )}
      </div>

      {/* pointer lock hint */}
      {!locked && !panel && !booting && (
        <button className="lock-hint" onClick={() => canvasRef.current?.requestPointerLock?.()}>
          Click to capture mouse · WASD to move · E enter · F drive
        </button>
      )}

      {booting && (
        <div className="loading-veil">
          <div className="boot-mark">NATION LIFE</div>
          <div className="boot-sub">Streaming Neon Bay…</div>
          <div className="boot-bar">
            <span />
          </div>
        </div>
      )}

      {/* touch controls */}
      {touch && (
        <div className="touch-controls">
          <div
            className="stick"
            onTouchStart={onStick}
            onTouchMove={onStick}
            onTouchEnd={() => engineRef.current?.setTouchMove(0, 0)}
          >
            <span />
          </div>
          <div className="touch-btns">
            <button onClick={() => engineRef.current?.interact('enter')}>E</button>
            <button onClick={() => engineRef.current?.interact('vehicle')}>F</button>
            <button onClick={() => engineRef.current?.interact('horn')}>G</button>
          </div>
        </div>
      )}

      {ActivePanel && (
        <ActivePanel
          profile={profile}
          send={send}
          notify={notify}
          engine={engineRef.current}
          isPresident={isPresident}
          onClose={() => setPanel(null)}
          settings={settings}
          setSettings={setSettings}
          onLogout={onLogout}
          onTeleport={(x, z) => {
            engineRef.current?.teleport(x, z);
            setPanel(null);
            notify('Fast travel complete.', 'good');
          }}
        />
      )}
    </div>
  );
}
