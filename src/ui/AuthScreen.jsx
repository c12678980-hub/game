import { useState } from 'react';
import { login, register } from '../api.js';

const DEMO = [
  { username: 'president', password: 'aventia2026', label: 'President Alexander Voss', role: 'Head of State' },
  { username: 'magnate', password: 'wealth2026', label: 'Isabella Cross', role: 'Billionaire Investor' },
  { username: 'chief', password: 'security2026', label: 'Victor Hale', role: 'Security Chief' },
];

const SKINS = ['#f2d0b3', '#e5b98d', '#c98e63', '#a4693f', '#7c4a2a', '#5a3620'];
const HAIRS = ['Slick Back', 'Buzz', 'Long Wave', 'Fade', 'Bun', 'Curls'];
const BODIES = ['Athletic', 'Slim', 'Muscular', 'Average'];
const SHIRTS = ['#0b0d10', '#1c1f24', '#2f6fd0', '#7a1f4a', '#39d0a0', '#c8a24a', '#ff2d55'];
const PANTS = ['#12141a', '#1b2028', '#22262c', '#2b3646', '#3a2a1e'];

export default function AuthScreen({ onAuthed, notice }) {
  const [mode, setMode] = useState('login');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(notice || '');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [char, setChar] = useState({
    name: '',
    gender: 'male',
    skin: SKINS[1],
    hair: HAIRS[0],
    body: BODIES[0],
    shirt: SHIRTS[0],
    pants: PANTS[1],
  });

  const submitLogin = async (e) => {
    e?.preventDefault?.();
    setBusy(true);
    setError('');
    const res = await login(username.trim(), password);
    setBusy(false);
    if (res.ok) onAuthed({ token: res.token, profile: res.data });
    else setError(res.error || 'Unable to sign in.');
  };

  const submitRegister = async (e) => {
    e?.preventDefault?.();
    if (!char.name.trim()) return setError('Choose a citizen name.');
    setBusy(true);
    setError('');
    const res = await register(username.trim(), password, { ...char, name: char.name.trim() });
    setBusy(false);
    if (res.ok) onAuthed({ token: res.token, profile: res.data });
    else setError(res.error || 'Unable to create account.');
  };

  const quickLogin = async (account) => {
    setUsername(account.username);
    setPassword(account.password);
    setBusy(true);
    setError('');
    const res = await login(account.username, account.password);
    setBusy(false);
    if (res.ok) onAuthed({ token: res.token, profile: res.data });
    else setError(res.error || 'Demo account unavailable.');
  };

  return (
    <div className="auth-shell">
      <div className="auth-backdrop" />
      <div className="auth-vignette" />

      <header className="auth-top">
        <div className="brand">
          <div className="brand-mark">NL</div>
          <div>
            <div className="brand-name">NATION LIFE</div>
            <div className="brand-sub">Roleplay · Republic of Aventia</div>
          </div>
        </div>
        <div className="auth-top-meta">
          <span className="pill pill-live">LIVE SERVER</span>
          <span className="pill">Persistent World</span>
        </div>
      </header>

      <main className="auth-main">
        <section className="auth-hero">
          <p className="eyebrow">OPEN WORLD COUNTRY SIMULATOR</p>
          <h1>
            Live the life of
            <span> absolute power.</span>
          </h1>
          <p className="hero-copy">
            One country. Six districts. Private jets, supercars, penthouses and the Presidential Palace.
            Build wealth, hire protection, run for office and rule alongside your friends in a persistent
            multiplayer world.
          </p>
          <div className="hero-stats">
            <div>
              <strong>6</strong>
              <span>Districts</span>
            </div>
            <div>
              <strong>12+</strong>
              <span>Enterable venues</span>
            </div>
            <div>
              <strong>20+</strong>
              <span>Vehicles &amp; aircraft</span>
            </div>
            <div>
              <strong>AVC</strong>
              <span>Live economy</span>
            </div>
          </div>
          <div className="hero-tags">
            <span>Presidential elections</span>
            <span>Bodyguard details</span>
            <span>Private islands</span>
            <span>Voice &amp; text chat</span>
          </div>
        </section>

        <section className="auth-card">
          <div className="auth-tabs">
            <button className={mode === 'login' ? 'active' : ''} onClick={() => setMode('login')}>
              Sign In
            </button>
            <button className={mode === 'register' ? 'active' : ''} onClick={() => setMode('register')}>
              Create Citizen
            </button>
          </div>

          {mode === 'login' ? (
            <form onSubmit={submitLogin} className="auth-form">
              <label>
                Username
                <input
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="your username"
                  autoComplete="username"
                  maxLength={20}
                />
              </label>
              <label>
                Password
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  autoComplete="current-password"
                />
              </label>
              <button className="btn btn-gold" disabled={busy} type="submit">
                {busy ? 'Connecting…' : 'Enter Aventia'}
              </button>
              <div className="demo-block">
                <span className="demo-label">DEMO ACCOUNTS</span>
                {DEMO.map((d) => (
                  <button
                    type="button"
                    key={d.username}
                    className="demo-row"
                    onClick={() => quickLogin(d)}
                    disabled={busy}
                  >
                    <span className="demo-name">{d.label}</span>
                    <span className="demo-role">{d.role}</span>
                    <span className="demo-cred">
                      {d.username} / {d.password}
                    </span>
                  </button>
                ))}
              </div>
            </form>
          ) : (
            <form onSubmit={submitRegister} className="auth-form">
              <div className="grid-2">
                <label>
                  Username
                  <input
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="3–20 characters"
                    maxLength={20}
                    autoComplete="username"
                  />
                </label>
                <label>
                  Password
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="min 8 characters"
                    autoComplete="new-password"
                  />
                </label>
              </div>
              <label>
                Citizen Name
                <input
                  value={char.name}
                  onChange={(e) => setChar({ ...char, name: e.target.value })}
                  placeholder="e.g. Marcus Vale"
                  maxLength={24}
                />
              </label>

              <div className="creator-row">
                <span className="creator-label">Gender</span>
                <div className="seg">
                  {['male', 'female'].map((g) => (
                    <button
                      type="button"
                      key={g}
                      className={char.gender === g ? 'active' : ''}
                      onClick={() => setChar({ ...char, gender: g })}
                    >
                      {g === 'male' ? 'Male' : 'Female'}
                    </button>
                  ))}
                </div>
              </div>

              <div className="creator-row">
                <span className="creator-label">Skin</span>
                <div className="swatches">
                  {SKINS.map((s) => (
                    <button
                      type="button"
                      key={s}
                      className={char.skin === s ? 'swatch active' : 'swatch'}
                      style={{ background: s }}
                      onClick={() => setChar({ ...char, skin: s })}
                    />
                  ))}
                </div>
              </div>

              <div className="creator-row">
                <span className="creator-label">Hair</span>
                <div className="chips">
                  {HAIRS.map((h) => (
                    <button
                      type="button"
                      key={h}
                      className={char.hair === h ? 'chip active' : 'chip'}
                      onClick={() => setChar({ ...char, hair: h })}
                    >
                      {h}
                    </button>
                  ))}
                </div>
              </div>

              <div className="creator-row">
                <span className="creator-label">Build</span>
                <div className="chips">
                  {BODIES.map((b) => (
                    <button
                      type="button"
                      key={b}
                      className={char.body === b ? 'chip active' : 'chip'}
                      onClick={() => setChar({ ...char, body: b })}
                    >
                      {b}
                    </button>
                  ))}
                </div>
              </div>

              <div className="creator-row">
                <span className="creator-label">Outfit</span>
                <div className="swatches">
                  {SHIRTS.map((s) => (
                    <button
                      type="button"
                      key={s}
                      className={char.shirt === s ? 'swatch active' : 'swatch'}
                      style={{ background: s }}
                      onClick={() => setChar({ ...char, shirt: s })}
                    />
                  ))}
                </div>
              </div>

              <button className="btn btn-gold" disabled={busy} type="submit">
                {busy ? 'Creating citizen…' : 'Create Citizen & Play'}
              </button>
            </form>
          )}

          {error && <div className="auth-error">{error}</div>}
          <p className="auth-foot">
            New citizens start with AVC 250,000 cash, an apartment allowance and a starter vehicle voucher.
          </p>
        </section>
      </main>

      <footer className="auth-foot-bar">
        <span>NATION LIFE RP · v1.0 · Server-authoritative multiplayer</span>
        <span>WASD move · Shift sprint · E enter · F drive · Mouse look · Esc menu</span>
      </footer>
    </div>
  );
}
