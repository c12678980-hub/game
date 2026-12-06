import { useEffect, useMemo, useRef, useState } from 'react';
import {
  VEHICLES,
  PROPERTIES,
  BUSINESSES,
  OUTFITS,
  GOVERNMENT_ROLES,
  POLICIES,
  PROJECTS,
  SECURITY_ROLES,
  LOCATIONS,
  BUILDINGS,
  DISTRICTS,
  WORLD,
  vehicleById,
} from '../../shared/world.js';
import { money, compactMoney } from '../api.js';

export function Panel({ title, subtitle, onClose, children, wide = false, actions = null }) {
  return (
    <div className="panel-wrap" onMouseDown={(e) => e.stopPropagation()}>
      <div className={`panel ${wide ? 'panel-wide' : ''}`}>
        <header className="panel-head">
          <div>
            <h2>{title}</h2>
            {subtitle && <p>{subtitle}</p>}
          </div>
          <div className="panel-head-actions">
            {actions}
            <button className="icon-btn" onClick={onClose} aria-label="Close">
              ✕
            </button>
          </div>
        </header>
        <div className="panel-body">{children}</div>
      </div>
    </div>
  );
}

function Stat({ label, value, tone = '' }) {
  return (
    <div className={`stat ${tone}`}>
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function Empty({ children }) {
  return <div className="empty">{children}</div>;
}

/* ------------------------------- BANK ------------------------------- */

export function BankPanel({ profile, send, notify, onClose }) {
  const [mode, setMode] = useState('transfer');
  const [amount, setAmount] = useState('');
  const [target, setTarget] = useState('');
  const [busy, setBusy] = useState(false);

  const run = async () => {
    const value = Math.floor(Number(amount));
    if (!Number.isFinite(value) || value <= 0) return notify('Enter a valid amount.', 'warn');
    setBusy(true);
    const type = `bank:${mode}`;
    const res = await send(type, mode === 'transfer' ? { amount: value, to: target.trim() } : { amount: value });
    setBusy(false);
    notify(res.ok ? res.message || 'Transaction complete.' : res.error, res.ok ? 'good' : 'bad');
    if (res.ok) setAmount('');
  };

  return (
    <Panel title="Liberty National Bank" subtitle="Accounts · transfers · statements" onClose={onClose} wide>
      <div className="stat-row">
        <Stat label="Cash on hand" value={money(profile.wallet.cash)} />
        <Stat label="Bank balance" value={money(profile.wallet.bank)} tone="gold" />
        <Stat label="Net worth" value={money(profile.wallet.netWorth)} tone="good" />
      </div>

      <div className="panel-grid">
        <div className="card">
          <h3>Move funds</h3>
          <div className="seg seg-wide">
            {['transfer', 'deposit', 'withdraw'].map((m) => (
              <button key={m} className={mode === m ? 'active' : ''} onClick={() => setMode(m)}>
                {m === 'transfer' ? 'Transfer' : m === 'deposit' ? 'Deposit' : 'Withdraw'}
              </button>
            ))}
          </div>
          {mode === 'transfer' && (
            <label className="field">
              Recipient username
              <input value={target} onChange={(e) => setTarget(e.target.value)} placeholder="citizen username" />
            </label>
          )}
          <label className="field">
            Amount (AVC)
            <input
              value={amount}
              onChange={(e) => setAmount(e.target.value.replace(/[^0-9]/g, ''))}
              placeholder="0"
              inputMode="numeric"
            />
          </label>
          <div className="quick-amounts">
            {[10000, 100000, 1000000, 10000000].map((v) => (
              <button key={v} onClick={() => setAmount(String(v))}>
                {compactMoney(v).replace('AVC ', '')}
              </button>
            ))}
          </div>
          <button className="btn btn-gold" onClick={run} disabled={busy}>
            {busy ? 'Processing…' : mode === 'transfer' ? 'Send transfer' : mode === 'deposit' ? 'Deposit to bank' : 'Withdraw cash'}
          </button>
        </div>

        <div className="card">
          <h3>Statement</h3>
          <div className="ledger">
            {(profile.transactions || []).length === 0 && <Empty>No transactions yet.</Empty>}
            {(profile.transactions || []).map((t) => (
              <div key={t.id} className="ledger-row">
                <div>
                  <span className="ledger-label">{t.label || t.kind}</span>
                  <span className="ledger-time">{new Date(t.ts).toLocaleString()}</span>
                </div>
                <span className={t.amount >= 0 ? 'amount good' : 'amount bad'}>
                  {t.amount >= 0 ? '+' : '−'}
                  {money(Math.abs(t.amount)).replace('AVC ', '')}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </Panel>
  );
}

/* ------------------------------ GARAGE ------------------------------ */

export function GaragePanel({ profile, send, notify, onClose, engine, onSpawned }) {
  const owned = profile.assets.vehicles || [];
  const [busyId, setBusyId] = useState(null);

  const buy = async (v) => {
    setBusyId(v.id);
    const res = await send('shop:buyVehicle', { id: v.id });
    setBusyId(null);
    notify(res.ok ? `${v.name} added to your garage.` : res.error, res.ok ? 'good' : 'bad');
  };

  const spawn = async (v) => {
    const res = await send('vehicle:spawn', { model: v.itemId || v.id });
    if (!res.ok) return notify(res.error, 'bad');
    const spec = vehicleById(v.itemId || v.id);
    engine?.summonVehicle({ ...spec, color: res.data?.color || v.color || spec.color });
    notify(`${spec.name} delivered to your location.`, 'good');
    onClose();
  };

  const respray = async (v, color) => {
    const res = await send('vehicle:customize', { assetId: v.id, color });
    notify(res.ok ? 'Vehicle resprayed.' : res.error, res.ok ? 'good' : 'bad');
  };

  return (
    <Panel title="Personal Garage" subtitle={`${owned.length} vehicle${owned.length === 1 ? '' : 's'} · ${money(profile.wallet.cash)} cash`} onClose={onClose} wide>
      <h3 className="section-title">Your fleet</h3>
      {owned.length === 0 && <Empty>Your garage is empty. Purchase a vehicle below.</Empty>}
      <div className="tile-grid">
        {owned.map((v) => (
          <div key={v.id} className="tile">
            <div className="tile-top">
              <span className="tile-badge">{v.class}</span>
              <span className="tile-dot" style={{ background: v.color }} />
            </div>
            <h4>{v.name}</h4>
            <p>{v.topSpeed ? `${v.topSpeed} km/h top speed` : 'Luxury class'}</p>
            <div className="tile-actions">
              <button className="btn btn-sm btn-gold" onClick={() => spawn(v)}>
                Drive
              </button>
              <label className="color-pick" title="Respray">
                <input type="color" value={v.color || '#ffffff'} onChange={(e) => respray(v, e.target.value)} />
              </label>
            </div>
          </div>
        ))}
      </div>

      <h3 className="section-title">Dealership</h3>
      <div className="tile-grid">
        {VEHICLES.filter((v) => !v.presidential).map((v) => (
          <div key={v.id} className="tile tile-shop">
            <div className="tile-top">
              <span className="tile-badge">{v.class}</span>
              <span className="tile-dot" style={{ background: v.color }} />
            </div>
            <h4>{v.name}</h4>
            <p>{v.desc || `${v.kind === 'air' ? 'Aircraft' : v.kind === 'boat' ? 'Marine' : 'Vehicle'} · ${v.speed} km/h`}</p>
            <div className="tile-foot">
              <span className="price">{money(v.price)}</span>
              <button className="btn btn-sm" disabled={busyId === v.id} onClick={() => buy(v)}>
                {busyId === v.id ? 'Buying…' : 'Purchase'}
              </button>
            </div>
          </div>
        ))}
      </div>
    </Panel>
  );
}

/* ---------------------------- PROPERTIES ---------------------------- */

export function PropertyPanel({ profile, send, notify, onClose, engine }) {
  const owned = profile.assets.properties || [];
  const ownedIds = new Set(owned.map((p) => p.itemId));

  const buy = async (p) => {
    const res = await send('shop:buyProperty', { id: p.id });
    notify(res.ok ? `${p.name} is now yours.` : res.error, res.ok ? 'good' : 'bad');
  };

  const visit = (p) => {
    const spec = PROPERTIES.find((x) => x.id === (p.itemId || p.id));
    if (!spec) return;
    if (spec.interior && engine) {
      engine.teleport(spec.x, spec.z);
      engine.enterInterior(spec.interior);
    } else if (engine) {
      engine.teleport(spec.x, spec.z + 18);
    }
    notify(`Travelling to ${spec.name}.`, 'good');
    onClose();
  };

  return (
    <Panel title="Property Portfolio" subtitle={`${owned.length} owned · ${money(profile.wallet.netWorth)} net worth`} onClose={onClose} wide>
      <div className="tile-grid">
        {PROPERTIES.map((p) => {
          const mine = ownedIds.has(p.id);
          return (
            <div key={p.id} className={`tile ${mine ? 'tile-owned' : ''}`}>
              <div className="tile-top">
                <span className="tile-badge">{p.tier}</span>
                {mine && <span className="owned-tag">OWNED</span>}
              </div>
              <h4>{p.name}</h4>
              <p>{p.desc}</p>
              <p className="muted-small">Rental income {money(p.income)} / cycle</p>
              <div className="tile-foot">
                <span className="price">{money(p.price)}</span>
                {mine ? (
                  <button className="btn btn-sm btn-gold" onClick={() => visit(p)}>
                    Travel
                  </button>
                ) : (
                  <button className="btn btn-sm" onClick={() => buy(p)}>
                    Purchase
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </Panel>
  );
}

/* ----------------------------- BUSINESS ----------------------------- */

export function BusinessPanel({ profile, send, notify, onClose }) {
  const owned = profile.assets.businesses || [];
  const ownedIds = new Set(owned.map((b) => b.itemId));
  const income = owned.reduce((sum, b) => sum + (b.income || 0), 0);

  const buy = async (b) => {
    const res = await send('shop:buyBusiness', { id: b.id });
    notify(res.ok ? `${b.name} acquired.` : res.error, res.ok ? 'good' : 'bad');
  };

  return (
    <Panel title="Business Empire" subtitle={`${owned.length} businesses · ${money(income)} / cycle`} onClose={onClose} wide>
      <div className="stat-row">
        <Stat label="Owned businesses" value={owned.length} />
        <Stat label="Portfolio income" value={`${money(income)} / cycle`} tone="good" />
        <Stat label="Available cash" value={money(profile.wallet.cash)} tone="gold" />
      </div>
      <div className="tile-grid">
        {BUSINESSES.map((b) => {
          const mine = ownedIds.has(b.id);
          return (
            <div key={b.id} className={`tile ${mine ? 'tile-owned' : ''}`}>
              <div className="tile-top">
                <span className="tile-badge">Enterprise</span>
                {mine && <span className="owned-tag">OWNED</span>}
              </div>
              <h4>{b.name}</h4>
              <p>{b.desc}</p>
              <p className="muted-small">Income {money(b.income)} / cycle</p>
              <div className="tile-foot">
                <span className="price">{money(b.price)}</span>
                <button className="btn btn-sm" disabled={mine} onClick={() => buy(b)}>
                  {mine ? 'Acquired' : 'Invest'}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </Panel>
  );
}

/* ------------------------------ FRIENDS ----------------------------- */

export function FriendsPanel({ profile, send, notify, onClose }) {
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);

  const add = async () => {
    if (!query.trim()) return;
    setBusy(true);
    const res = await send('friends:request', { query: query.trim() });
    setBusy(false);
    notify(res.ok ? res.message || 'Friend request sent.' : res.error, res.ok ? 'good' : 'bad');
    if (res.ok) setQuery('');
  };

  const respond = async (requestId, accept) => {
    const res = await send('friends:respond', { requestId, accept });
    notify(res.ok ? res.message || (accept ? 'Friend added.' : 'Request rejected.') : res.error, res.ok ? 'good' : 'bad');
  };

  const remove = async (friendId) => {
    const res = await send('friends:remove', { friendId });
    notify(res.ok ? 'Friend removed.' : res.error, res.ok ? 'good' : 'bad');
  };

  const invite = async (friendId) => {
    const res = await send('session:invite', { friendId });
    notify(res.ok ? res.message || 'Invite sent.' : res.error, res.ok ? 'good' : 'bad');
  };

  return (
    <Panel title="Social Network" subtitle={`Friend code ${profile.user.friendCode}`} onClose={onClose}>
      <div className="inline-form">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Username or friend code"
          onKeyDown={(e) => e.key === 'Enter' && add()}
        />
        <button className="btn btn-gold" onClick={add} disabled={busy}>
          Add friend
        </button>
      </div>

      {(profile.requests.incoming || []).length > 0 && (
        <>
          <h3 className="section-title">Requests</h3>
          {profile.requests.incoming.map((r) => (
            <div key={r.id} className="list-row">
              <div>
                <strong>{r.from?.name || r.from?.username}</strong>
                <span className="muted-small">@{r.from?.username}</span>
              </div>
              <div className="row-actions">
                <button className="btn btn-sm btn-gold" onClick={() => respond(r.id, true)}>
                  Accept
                </button>
                <button className="btn btn-sm" onClick={() => respond(r.id, false)}>
                  Reject
                </button>
              </div>
            </div>
          ))}
        </>
      )}

      <h3 className="section-title">Friends ({profile.friends.length})</h3>
      {profile.friends.length === 0 && <Empty>No friends yet. Share your friend code to connect.</Empty>}
      {profile.friends.map((f) => (
        <div key={f.id} className="list-row">
          <div>
            <strong>{f.name || f.username}</strong>
            <span className="muted-small">
              <span className={`status-dot ${f.online ? 'online' : ''}`} /> {f.online ? 'Online' : 'Offline'}
              {f.role && f.role !== 'citizen' ? ` · ${f.role}` : ''}
            </span>
          </div>
          <div className="row-actions">
            <button className="btn btn-sm" onClick={() => invite(f.id)}>
              Invite to world
            </button>
            <button className="btn btn-sm btn-ghost" onClick={() => remove(f.id)}>
              Remove
            </button>
          </div>
        </div>
      ))}

      {(profile.requests.outgoing || []).length > 0 && (
        <>
          <h3 className="section-title">Sent</h3>
          {profile.requests.outgoing.map((r) => (
            <div key={r.id} className="list-row">
              <div>
                <strong>{r.to?.name || r.to?.username}</strong>
                <span className="muted-small">Awaiting response</span>
              </div>
            </div>
          ))}
        </>
      )}
    </Panel>
  );
}

/* ------------------------------ SESSIONS ---------------------------- */

export function SessionsPanel({ profile, send, notify, onClose }) {
  const [name, setName] = useState('');
  const [visibility, setVisibility] = useState('private');

  const create = async () => {
    const res = await send('session:create', { name: name || undefined, visibility });
    notify(res.ok ? `World created${res.data?.session?.code ? ` · code ${res.data.session.code}` : ''}.` : res.error, res.ok ? 'good' : 'bad');
  };

  const join = async (id) => {
    const res = await send('session:join', { sessionId: id });
    notify(res.ok ? `Joined ${res.data?.session?.name || 'session'}.` : res.error, res.ok ? 'good' : 'bad');
  };

  const leave = async () => {
    const res = await send('session:leave', {});
    notify(res.ok ? 'Returned to Neon Bay Central.' : res.error, res.ok ? 'good' : 'bad');
  };

  return (
    <Panel title="Multiplayer Worlds" subtitle={`Currently in ${profile.session?.name || 'Neon Bay Central'}`} onClose={onClose} wide>
      <div className="inline-form">
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Private world name" />
        <div className="seg">
          {['private', 'public'].map((v) => (
            <button key={v} className={visibility === v ? 'active' : ''} onClick={() => setVisibility(v)}>
              {v === 'private' ? 'Private' : 'Public'}
            </button>
          ))}
        </div>
        <button className="btn btn-gold" onClick={create}>
          Create world
        </button>
        <button className="btn btn-ghost" onClick={leave}>
          Leave to central
        </button>
      </div>

      <div className="server-list">
        {(profile.sessions || []).map((s) => {
          const current = s.id === profile.session?.id;
          return (
            <div key={s.id} className={`server-row ${current ? 'current' : ''}`}>
              <div>
                <strong>{s.name}</strong>
                <span className="muted-small">
                  {s.region} · {s.visibility} · {s.players}/{s.maxPlayers} citizens
                  {s.code ? ` · code ${s.code}` : ''}
                </span>
              </div>
              <div className="row-actions">
                {current ? (
                  <span className="pill pill-live">CONNECTED</span>
                ) : (
                  <button className="btn btn-sm" onClick={() => join(s.id)}>
                    Join
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </Panel>
  );
}

/* ----------------------------- GOVERNMENT --------------------------- */

export function GovernmentPanel({ profile, send, notify, onClose, isPresident }) {
  const gov = profile.government;
  const election = profile.election;
  const [party, setParty] = useState('Aventia Forward');
  const [slogan, setSlogan] = useState('Prosperity for every citizen.');
  const [announcement, setAnnouncement] = useState('');
  const [appointId, setAppointId] = useState('');

  const act = async (type, payload, okMessage) => {
    const res = await send(type, payload);
    notify(res.ok ? res.message || okMessage : res.error, res.ok ? 'good' : 'bad');
  };

  return (
    <Panel
      title="Government of Aventia"
      subtitle={`${gov.presidentName || 'Vacant office'} · ${gov.role ? gov.role.replace('-', ' ') : 'Citizen'}`}
      onClose={onClose}
      wide
    >
      <div className="stat-row">
        <Stat label="President" value={gov.presidentName || 'Vacant'} tone="gold" />
        <Stat label="Approval" value={`${Math.round(gov.approval)}%`} tone={gov.approval > 50 ? 'good' : 'bad'} />
        <Stat label="Treasury" value={compactMoney(gov.treasury)} />
        <Stat label="Term ends" value={gov.termEnd ? new Date(gov.termEnd).toLocaleDateString() : '—'} />
      </div>

      {gov.stats && (
        <div className="stat-row stat-row-6">
          {Object.entries(gov.stats).map(([k, v]) => (
            <Stat key={k} label={k.replace(/([A-Z])/g, ' $1')} value={typeof v === 'number' ? Math.round(v) : v} />
          ))}
        </div>
      )}

      <div className="panel-grid">
        <div className="card">
          <h3>Election</h3>
          {election ? (
            <>
              <p className="muted-small">
                Voting {election.status} · closes {new Date(election.closesAt).toLocaleString()}
              </p>
              {election.candidates.length === 0 && <Empty>No candidates registered yet.</Empty>}
              {election.candidates.map((c) => (
                <div key={c.userId} className="list-row">
                  <div>
                    <strong>
                      {c.name} {c.isMe && <span className="tag-me">YOU</span>}
                    </strong>
                    <span className="muted-small">
                      {c.party} · {c.votes} votes · “{c.slogan}”
                    </span>
                  </div>
                  <button
                    className="btn btn-sm"
                    disabled={!!election.myVote || election.status !== 'open'}
                    onClick={() => act('gov:vote', { candidateId: c.userId }, 'Vote cast.')}
                  >
                    {election.myVote === c.userId ? 'Voted' : 'Vote'}
                  </button>
                </div>
              ))}
              {!election.candidates.some((c) => c.isMe) && election.status === 'open' && (
                <div className="stack">
                  <label className="field">
                    Party
                    <input value={party} onChange={(e) => setParty(e.target.value)} maxLength={40} />
                  </label>
                  <label className="field">
                    Slogan
                    <input value={slogan} onChange={(e) => setSlogan(e.target.value)} maxLength={90} />
                  </label>
                  <button className="btn btn-gold" onClick={() => act('gov:candidate', { party, slogan }, 'You are on the ballot.')}>
                    Run for President
                  </button>
                </div>
              )}
            </>
          ) : (
            <Empty>No election is open.</Empty>
          )}
          {(isPresident || profile.user.role === 'admin') && (
            <button className="btn btn-ghost mt" onClick={() => act('gov:startElection', {}, 'Election opened.')}>
              Open a new election
            </button>
          )}
        </div>

        <div className="card">
          <h3>Cabinet</h3>
          {GOVERNMENT_ROLES.filter((r) => r.id !== 'president').map((r) => {
            const holder = gov.ministers?.[r.id];
            return (
              <div key={r.id} className="list-row compact">
                <div>
                  <strong>{r.title}</strong>
                  <span className="muted-small">{holder?.name || 'Vacant'}</span>
                </div>
                {isPresident && (
                  <button
                    className="btn btn-sm btn-ghost"
                    onClick={() => {
                      const value = appointId || profile.friends[0]?.username;
                      if (!value) return notify('Enter a citizen username to appoint.', 'warn');
                      act('gov:appoint', { roleId: r.id, userId: value }, 'Appointment made.');
                    }}
                  >
                    Appoint
                  </button>
                )}
              </div>
            );
          })}
          {isPresident && (
            <label className="field">
              Appointee username
              <input value={appointId} onChange={(e) => setAppointId(e.target.value)} placeholder="citizen username" />
            </label>
          )}
        </div>
      </div>

      <div className="panel-grid">
        <div className="card">
          <h3>Policy controls</h3>
          {POLICIES.map((p) => (
            <div key={p.id} className="slider-row">
              <div>
                <span>{p.name}</span>
                <strong>
                  {gov.policies?.[p.id] ?? p.default}
                  {p.unit}
                </strong>
              </div>
              <input
                type="range"
                min={p.min}
                max={p.max}
                step={p.step}
                defaultValue={gov.policies?.[p.id] ?? p.default}
                disabled={!gov.role && profile.user.role !== 'admin'}
                onMouseUp={(e) => act('gov:policy', { policyId: p.id, value: Number(e.target.value) }, 'Policy updated.')}
                onTouchEnd={(e) => act('gov:policy', { policyId: p.id, value: Number(e.target.value) }, 'Policy updated.')}
              />
              <span className="muted-small">{p.effect}</span>
            </div>
          ))}
        </div>

        <div className="card">
          <h3>Infrastructure projects</h3>
          {PROJECTS.map((p) => {
            const active = (gov.projects || []).some((x) => x.id === p.id && x.status === 'active');
            return (
              <div key={p.id} className="list-row compact">
                <div>
                  <strong>{p.name}</strong>
                  <span className="muted-small">
                    {compactMoney(p.cost)} · +{p.approval}% approval
                  </span>
                </div>
                <button
                  className="btn btn-sm"
                  disabled={active || (!gov.role && profile.user.role !== 'admin')}
                  onClick={() => act('gov:project', { projectId: p.id }, 'Project funded.')}
                >
                  {active ? 'Active' : 'Fund'}
                </button>
              </div>
            );
          })}
        </div>
      </div>

      <div className="card">
        <h3>Address the nation</h3>
        <div className="inline-form">
          <input
            value={announcement}
            onChange={(e) => setAnnouncement(e.target.value)}
            placeholder="Presidential announcement…"
            maxLength={320}
          />
          <button
            className="btn btn-gold"
            disabled={!gov.role && profile.user.role !== 'admin'}
            onClick={() => {
              if (!announcement.trim()) return notify('Write an announcement first.', 'warn');
              act('gov:announce', { text: announcement }, 'Announcement broadcast.');
              setAnnouncement('');
            }}
          >
            Broadcast
          </button>
        </div>
        {(gov.announcements || []).map((a) => (
          <div key={a.id} className="announcement">
            <div className="announcement-head">
              <strong>{a.byName}</strong>
              <span>{a.office}</span>
              <time>{new Date(a.ts).toLocaleString()}</time>
            </div>
            <p>{a.text}</p>
          </div>
        ))}
      </div>
    </Panel>
  );
}

/* ------------------------------ SECURITY ---------------------------- */

export function SecurityPanel({ profile, send, notify, onClose, engine }) {
  const sec = profile.security;
  const [name, setName] = useState(sec.name || '');
  const vehicles = profile.assets.vehicles || [];

  const act = async (type, payload, okMessage) => {
    const res = await send(type, payload);
    notify(res.ok ? res.message || okMessage : res.error, res.ok ? 'good' : 'bad');
  };

  useEffect(() => {
    engine?.setBodyguards(
      (sec.guards || []).map((g) => ({ id: g.id, name: g.name, role: g.role })),
      !!sec.motorcade,
    );
  }, [engine, sec.guards, sec.motorcade]);

  return (
    <Panel title="VIP Protection" subtitle={sec.name || 'No detail established'} onClose={onClose} wide>
      <div className="stat-row">
        <Stat label="Personnel" value={(sec.guards || []).length} />
        <Stat label="Motorcade" value={sec.motorcade ? 'Active' : 'Standby'} tone={sec.motorcade ? 'good' : ''} />
        <Stat label="Uniforms" value={sec.uniform ? 'Issued' : 'Plain clothes'} />
        <Stat label="Command post" value="Aegis HQ" />
      </div>

      <div className="panel-grid">
        <div className="card">
          <h3>Recruit personnel</h3>
          {SECURITY_ROLES.map((r) => (
            <div key={r.id} className="list-row compact">
              <div>
                <strong>{r.title}</strong>
                <span className="muted-small">
                  {money(r.cost)} signing · {money(r.upkeep)} / cycle · skill {r.skill}
                </span>
              </div>
              <button className="btn btn-sm" onClick={() => act('security:hire', { roleId: r.id }, 'Personnel hired.')}>
                Hire
              </button>
            </div>
          ))}
        </div>

        <div className="card">
          <h3>Detail configuration</h3>
          <label className="field">
            Detail name
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="My Security Detail" maxLength={40} />
          </label>
          <button className="btn btn-sm" onClick={() => act('security:update', { name }, 'Detail renamed.')}>
            Save name
          </button>
          <div className="toggle-row">
            <span>Issue uniforms</span>
            <button
              className={`switch ${sec.uniform ? 'on' : ''}`}
              onClick={() => act('security:update', { uniform: !sec.uniform }, 'Uniform setting updated.')}
            >
              <span />
            </button>
          </div>
          <div className="toggle-row">
            <span>Motorcade escorts</span>
            <button
              className={`switch ${sec.motorcade ? 'on' : ''}`}
              onClick={() => act('security:update', { motorcade: !sec.motorcade }, 'Motorcade updated.')}
            >
              <span />
            </button>
          </div>
        </div>
      </div>

      <h3 className="section-title">Security team</h3>
      {(sec.guards || []).length === 0 && <Empty>No personnel yet. Hire bodyguards to form your detail.</Empty>}
      {(sec.guards || []).map((g) => (
        <div key={g.id} className="list-row">
          <div>
            <strong>
              {g.name} <span className="muted-small">· {g.role}</span>
            </strong>
            <span className="muted-small">
              Skill {g.skill} · {g.vehicleName ? `Assigned ${g.vehicleName}` : 'On foot'}
            </span>
          </div>
          <div className="row-actions">
            <select
              className="select"
              value={g.vehicleId || ''}
              onChange={(e) => act('security:assignVehicle', { guardId: g.id, assetId: e.target.value || null }, 'Vehicle assigned.')}
            >
              <option value="">On foot</option>
              {vehicles.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name}
                </option>
              ))}
            </select>
            <button className="btn btn-sm btn-ghost" onClick={() => act('security:dismiss', { guardId: g.id }, 'Personnel dismissed.')}>
              Dismiss
            </button>
          </div>
        </div>
      ))}
    </Panel>
  );
}

/* ----------------------------- CHARACTER ---------------------------- */

export function CharacterPanel({ profile, send, notify, onClose, engine }) {
  const owned = profile.user.ownedOutfits || ['casual'];
  const c = profile.user.character || {};

  const equip = async (o) => {
    const res = await send('shop:buyOutfit', { id: o.id });
    if (!res.ok) return notify(res.error, 'bad');
    notify(`${o.name} equipped.`, 'good');
    if (engine && profile.character) engine.setProfile({ ...profile, character: { ...profile.character } });
  };

  return (
    <Panel title="Citizen Profile" subtitle={`${c.name || profile.user.username} · @${profile.user.username}`} onClose={onClose}>
      <div className="stat-row">
        <Stat label="Citizen" value={c.name || profile.user.username} />
        <Stat label="Friend code" value={profile.user.friendCode} tone="gold" />
        <Stat label="Office" value={profile.government.role ? profile.government.role.replace('-', ' ') : 'Citizen'} />
      </div>

      <h3 className="section-title">Wardrobe</h3>
      <div className="tile-grid">
        {OUTFITS.map((o) => {
          const has = owned.includes(o.id) || o.price === 0;
          return (
            <div key={o.id} className={`tile ${profile.user.outfitId === o.id ? 'tile-owned' : ''}`}>
              <div className="tile-top">
                <span className="tile-badge">{o.presidential ? 'Official' : 'Apparel'}</span>
                <span className="tile-dot" style={{ background: o.shirt }} />
              </div>
              <h4>{o.name}</h4>
              <div className="tile-foot">
                <span className="price">{has ? (profile.user.outfitId === o.id ? 'Equipped' : 'Owned') : money(o.price)}</span>
                <button className="btn btn-sm" onClick={() => equip(o)}>
                  {profile.user.outfitId === o.id ? 'Wear' : has ? 'Equip' : 'Buy'}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </Panel>
  );
}

/* -------------------------------- MAP ------------------------------- */

export function MapPanel({ profile, engine, onClose, onTeleport }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    const size = 640;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    ctx.scale(dpr, dpr);

    const span = WORLD.half * 2 + 400;
    const toX = (x) => ((x + WORLD.half + 200) / span) * size;
    const toY = (z) => ((z + WORLD.half + 200) / span) * size;

    const draw = () => {
      const data = engine?.minimapData?.() || { players: [], vehicles: [] };
      const status = engine?.status?.() || { position: { x: 0, z: 0 } };
      ctx.clearRect(0, 0, size, size);
      ctx.fillStyle = '#070b12';
      ctx.fillRect(0, 0, size, size);

      // districts
      for (const d of DISTRICTS) {
        ctx.fillStyle = 'rgba(200,162,74,0.06)';
        ctx.fillRect(toX(d.x - d.w / 2), toY(d.z - d.d / 2), (d.w / span) * size, (d.d / span) * size);
        ctx.fillStyle = 'rgba(200,162,74,0.55)';
        ctx.font = '600 9px Inter, sans-serif';
        ctx.fillText(d.name.toUpperCase(), toX(d.x - d.w / 2) + 6, toY(d.z - d.d / 2) + 14);
      }

      // ocean
      ctx.fillStyle = 'rgba(30,80,140,0.35)';
      ctx.fillRect(0, toY(WORLD.oceanZ), size, size - toY(WORLD.oceanZ));

      // buildings
      for (const b of BUILDINGS) {
        const landmark = !!b.interior;
        ctx.fillStyle = landmark ? 'rgba(240,207,122,0.85)' : 'rgba(120,140,165,0.32)';
        const w = Math.max(2, (b.w / span) * size);
        const h = Math.max(2, (b.d / span) * size);
        ctx.fillRect(toX(b.x - b.w / 2), toY(b.z - b.d / 2), w, h);
      }

      // locations
      for (const loc of LOCATIONS) {
        ctx.fillStyle = 'rgba(90,169,230,0.9)';
        ctx.beginPath();
        ctx.arc(toX(loc.x), toY(loc.z), 3, 0, Math.PI * 2);
        ctx.fill();
      }

      // friends & players
      for (const p of data.players) {
        ctx.fillStyle = p.friend ? '#4fd18b' : '#5aa9e6';
        ctx.beginPath();
        ctx.arc(toX(p.x), toY(p.z), p.friend ? 5 : 4, 0, Math.PI * 2);
        ctx.fill();
      }

      // player
      ctx.fillStyle = '#f0cf7a';
      ctx.beginPath();
      ctx.arc(toX(status.position.x), toY(status.position.z), 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(240,207,122,0.5)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(toX(status.position.x), toY(status.position.z), 12, 0, Math.PI * 2);
      ctx.stroke();
    };

    draw();
    const timer = setInterval(draw, 700);
    return () => clearInterval(timer);
  }, [engine]);

  return (
    <Panel title="Country Map" subtitle="Republic of Aventia · click to travel" onClose={onClose} wide>
      <div className="map-wrap">
        <canvas
          ref={canvasRef}
          className="world-map"
          onClick={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const span = WORLD.half * 2 + 400;
            const x = ((e.clientX - rect.left) / rect.width) * span - WORLD.half - 200;
            const z = ((e.clientY - rect.top) / rect.height) * span - WORLD.half - 200;
            onTeleport(x, z);
          }}
        />
        <div className="map-legend">
          <span><i className="lg lg-you" /> You</span>
          <span><i className="lg lg-friend" /> Friend</span>
          <span><i className="lg lg-player" /> Citizen</span>
          <span><i className="lg lg-landmark" /> Landmark</span>
          <span><i className="lg lg-loc" /> Service</span>
        </div>
      </div>
      <div className="poi-list">
        {LOCATIONS.slice(0, 24).map((loc) => (
          <button key={loc.id || loc.name} className="poi" onClick={() => onTeleport(loc.x, loc.z + 12)}>
            {loc.name}
          </button>
        ))}
      </div>
    </Panel>
  );
}

/* ------------------------------ SETTINGS ---------------------------- */

export function SettingsPanel({ onClose, settings, setSettings, engine, profile, onLogout }) {
  return (
    <Panel title="Settings" subtitle="Graphics, controls and session" onClose={onClose}>
      <div className="card">
        <h3>Graphics</h3>
        <div className="seg seg-wide">
          {['low', 'medium', 'high'].map((q) => (
            <button
              key={q}
              className={settings.quality === q ? 'active' : ''}
              onClick={() => setSettings({ ...settings, quality: q })}
            >
              {q === 'low' ? 'Performance' : q === 'medium' ? 'Balanced' : 'Cinematic'}
            </button>
          ))}
        </div>
        <p className="muted-small">Quality changes apply the next time you load the world.</p>

        <div className="slider-row">
          <div>
            <span>Camera sensitivity</span>
            <strong>{settings.sensitivity.toFixed(2)}×</strong>
          </div>
          <input
            type="range"
            min="0.3"
            max="2.5"
            step="0.05"
            value={settings.sensitivity}
            onChange={(e) => setSettings({ ...settings, sensitivity: Number(e.target.value) })}
          />
        </div>
        <div className="slider-row">
          <div>
            <span>Field of view</span>
            <strong>{settings.fov}°</strong>
          </div>
          <input
            type="range"
            min="50"
            max="90"
            step="1"
            value={settings.fov}
            onChange={(e) => setSettings({ ...settings, fov: Number(e.target.value) })}
          />
        </div>
        <div className="toggle-row">
          <span>Invert Y axis</span>
          <button className={`switch ${settings.invertY ? 'on' : ''}`} onClick={() => setSettings({ ...settings, invertY: !settings.invertY })}>
            <span />
          </button>
        </div>
      </div>

      <div className="card">
        <h3>Session</h3>
        <div className="list-row compact">
          <div>
            <strong>@{profile.user.username}</strong>
            <span className="muted-small">Friend code {profile.user.friendCode}</span>
          </div>
          <button className="btn btn-sm btn-ghost" onClick={onLogout}>
            Sign out
          </button>
        </div>
        <p className="muted-small">
          Controls — WASD move · Shift sprint · Space jump/brake · E enter or leave · F drive · Mouse look · Esc release cursor ·
          B bank · M map
        </p>
      </div>
    </Panel>
  );
}
