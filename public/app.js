// BSC Hockey App – Frontend. Spricht nur mit dem eigenen Server (/api), nie direkt mit Tuurio.

/* ---------- Helpers ---------- */
const TZ = 'Europe/Berlin';
const fKey = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' });
const fTime = new Intl.DateTimeFormat('de-DE', { timeZone: TZ, hour: '2-digit', minute: '2-digit' });
const fHM = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const dayKey = d => fKey.format(d), kd = k => new Date(k + 'T12:00:00Z');
const addDays = (k, n) => { const d = kd(k); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const WD = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'], WDL = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
const MO = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'], MOL = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
const wdOf = k => kd(k).getUTCDay();
const dLong = k => { const d = kd(k); return WDL[d.getUTCDay()] + ', ' + d.getUTCDate() + '. ' + MOL[d.getUTCMonth()]; };
const dShort = k => { const d = kd(k); return d.getUTCDate() + '. ' + MO[d.getUTCMonth()]; };
const mins = d => { const [h, m] = fHM.format(d).split(':').map(Number); return h * 60 + m; };
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const mondayOf = k => { const w = wdOf(k); return addDays(k, w === 0 ? -6 : 1 - w); };
const ini = n => String(n || '?').split(/\s+/).map(x => x[0]).join('').slice(0, 2).toUpperCase();
const $ = id => document.getElementById(id);
const store = { get(k, d) { try { const v = localStorage.getItem('bsc-' + k); return v ? JSON.parse(v) : d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('bsc-' + k, JSON.stringify(v)); } catch { } } };
let toastT; function toast(m) { const t = $('toast'); if (!t) return; t.textContent = m; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 2600); }
const dateOf = iso => iso ? dShort(dayKey(new Date(iso))) : '';
const TUURIO = 'https://tuurio.com/dashboard/';

const I = p => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${p}</svg>`;
const IC = {
  start: I('<path d="M3 11 12 4l9 7"/><path d="M5 10v10h14V10"/>'), termine: I('<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>'),
  chats: I('<path d="M4 5h16v11H9l-5 4z"/>'), neuigkeiten: I('<path d="M4 5h13v14H6a2 2 0 0 1-2-2z"/><path d="M17 9h3v8a2 2 0 0 1-2 2M8 9h5M8 13h5"/>'),
  mehr: I('<circle cx="5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/>'), umfragen: I('<path d="M5 20V10M12 20V4M19 20v-7"/>'),
  pinnwand: I('<path d="M12 3l3 6 6 1-4.5 4 1 6L12 17l-5.5 3 1-6L3 10l6-1z"/>'), dateien: I('<path d="M3 7h6l2 2h10v10H3z"/>'),
  ergebnisse: I('<path d="M7 4h10v4a5 5 0 0 1-10 0zM12 13v4M8 20h8"/>'), profil: I('<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4-6 8-6s7 2 8 6"/>'),
  pin: I('<path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21Z"/><circle cx="12" cy="9.5" r="2.5"/>'), back: I('<path d="M15 5l-7 7 7 7"/>'),
  x: I('<path d="M6 6l12 12M18 6 6 18"/>'), check: I('<path d="M5 12.5 10 17l9-10"/>'), file: I('<path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5"/>'),
  heart: I('<path d="M12 20s-8-4.6-8-10a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 10c0 5.4-8 10-8 10z"/>'), img: I('<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="10" r="2"/><path d="m21 16-5-5-8 8"/>'),
  ext: I('<path d="M14 4h6v6M20 4l-9 9M18 14v6H4V6h6"/>'), reload: I('<path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7"/>')
};

/* ---------- API ---------- */
async function api(path, opts = {}) {
  const r = await fetch('/api' + path, { ...opts, headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'bsc-app', ...(opts.headers || {}) }, credentials: 'same-origin' });
  const j = await r.json().catch(() => ({}));
  if (r.status === 401 && path !== '/login') { showLogin(); throw new Error(j.error || 'Bitte anmelden.'); }
  if (!r.ok) throw new Error(j.error || `Fehler ${r.status}`);
  return j;
}

/* ---------- Normalisierung Termine ---------- */
function teamOf(e) {
  let t = (e.team || '').replace(/\b\d{2}_/g, '');
  if (!t || /^(Mehrere Gruppen|Ganze Community)$/.test(t) || !/[a-zA-Z]/.test(t)) {
    const m = e.title.match(/\b([mw])\s?U\s?(\d{1,2})\b/i); if (m) return m[1].toLowerCase() + 'U' + m[2];
    if (/^1\. Herren/.test(e.title)) return '1. Herren';
    const b = e.title.match(/^BSC ([34])\b/); if (b) return 'BSC ' + b[1];
    return t || 'Verein';
  }
  return t.replace('wU16, wU18', 'wU16/18').replace('Wusel U6', 'U6 Wusel');
}
const cleanTitle = (t, team) => { t = t.replace(/\p{Extended_Pictographic}|️|\p{Emoji_Modifier}/gu, '').replace(/\s+/g, ' ').trim(); return (t === team || /^[mw]U\d+$/.test(t)) ? t + ' · Spieltag' : t; };
function kindOf(c, t) { if (c === 'TRAINING') return 'training'; if (c === 'GAME') return 'game'; if (c) return 'other'; if (/feier/i.test(t)) return 'other';
  if (/spieltag|turnier|pokal|meisterschaft|endrunde|\bvs\b|gegen|liga/i.test(t)) return 'game'; if (/training|athletik/i.test(t)) return 'training'; return 'other'; }
const KL = { training: 'Training', game: 'Spiel', other: 'Termin' };
function norm(e) { const s = new Date(e.start), en = new Date(e.end); const team = teamOf(e);
  return { ...e, s, e: en, tbd: (en - s) <= 5 * 6e4, kind: kindOf(e.category, e.title), title: cleanTitle(e.title, team), team, day: dayKey(s) }; }
const ORDER = ['U6 Wusel', 'wU8', 'mU8', 'wU10', 'mU10', 'wU12', 'mU12', 'wU14', 'mU14', 'wU16', 'mU16', 'wU16/18', 'wU18', 'mU18', '1. Damen', '1 B. Damen', '1. Herren', 'BSC 3', 'BSC 4'];
const rank = t => { const i = ORDER.indexOf(t); return i < 0 ? 99 : i; };

/* ---------- State ---------- */
const S = {
  me: null, route: 'start', events: new Map(), months: new Set(), detail: new Map(),
  teams: new Set(store.get('teams', [])), kind: 'all', view: store.get('view', 'list'), day: dayKey(new Date()), sel: null, showPast: false, pfilter: 'all',
  news: null, channels: null, chats: null, chatTab: 'PRIVATE', newsTab: 'news', market: null, mkMine: false, files: null, folderPath: [], polls: null, pollOpen: true, q: ''
};
const NOW = () => new Date();
const TODAY = () => dayKey(new Date());
const isWide = () => matchMedia('(min-width:1100px)').matches;
const canWeek = () => matchMedia('(min-width:900px)').matches;
const allEvents = () => [...S.events.values()].filter(e => !e.cancelled).sort((a, b) => a.s - b.s || a.title.localeCompare(b.title));
const TEAMS = () => [...new Set(allEvents().map(e => e.team))].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
const filtered = () => allEvents().filter(e => (S.teams.size === 0 || S.teams.has(e.team)) && (S.kind === 'all' || e.kind === S.kind));
const mine = e => e.invitedMe && e.invitedMe.length > 0;

async function loadMonth(k) {
  if (S.months.has(k)) return; S.months.add(k);
  try { (await api('/events?month=' + k)).forEach(e => S.events.set(e.id, norm(e))); }
  catch (e) { S.months.delete(k); throw e; }
}
const monthKey = (y, m) => String(m + 1).padStart(2, '0') + '-' + y;
async function loadAround(k, before = 1, after = 2) {
  const d = kd(k); const y = d.getUTCFullYear(), m = d.getUTCMonth(); const list = [];
  for (let i = -before; i <= after; i++) { const dt = new Date(Date.UTC(y, m + i, 1)); list.push(monthKey(dt.getUTCFullYear(), dt.getUTCMonth())); }
  await Promise.all(list.map(loadMonth));
}

/* ---------- Login ---------- */
function showLogin(msg) {
  document.body.innerHTML = `<main class="login"><form id="loginForm" autocomplete="on">
    <span class="crest" aria-hidden="true">BSC</span><h1>BSC Hockey</h1><p>Mit deinem Tuurio-Konto anmelden. Das Passwort geht nur an Tuurio und wird nicht gespeichert.</p>
    <div class="field"><label for="em">E-Mail</label><input id="em" name="email" type="email" autocomplete="username" required></div>
    <div class="field"><label for="pw">Passwort</label><input id="pw" name="password" type="password" autocomplete="current-password" required></div>
    <p class="err" id="lerr">${esc(msg || '')}</p><button class="btn pri" type="submit">Anmelden</button></form></main><div class="toast" id="toast" role="status"></div>`;
  $('loginForm').addEventListener('submit', async ev => {
    ev.preventDefault(); const f = ev.target; f.classList.add('busy'); $('lerr').textContent = '';
    try { const { me } = await api('/login', { method: 'POST', body: JSON.stringify({ email: $('em').value, password: $('pw').value }) }); S.me = me; boot(); }
    catch (e) { $('lerr').textContent = e.message; f.classList.remove('busy'); }
  });
}

/* ---------- Shell ---------- */
const ROUTES = { start: 'Start', termine: 'Termine', chats: 'Chats', neuigkeiten: 'Neuigkeiten', mehr: 'Mehr', umfragen: 'Umfragen', pinnwand: 'Pinnwand', dateien: 'Dateien', ergebnisse: 'Ergebnisse', profil: 'Account' };
const MORE = ['umfragen', 'pinnwand', 'dateien', 'ergebnisse', 'profil'];
let SHEET;
function shell() {
  document.body.innerHTML = `<div class="app"><nav class="side" id="side" aria-label="Hauptnavigation"></nav><div style="min-width:0">
    <header class="top"><div class="top-in gut"><span class="crest" aria-hidden="true">BSC</span><h1 id="title">Start</h1><div class="acts" id="acts"></div></div></header>
    <div id="stripSlot"></div><div class="content gut" id="view"></div></div></div>
    <nav class="tabs" id="tabs" aria-label="Navigation"></nav><div class="scrim" id="scrim"></div>
    <section class="sheet" id="sheet" aria-label="Details"></section><div class="toast" id="toast" role="status"></div>`;
  SHEET = $('sheet'); $('scrim').addEventListener('click', closeSheet);
}
const unread = () => (S.chats || []).filter(c => c.unread).length;
function renderNav() {
  const cur = S.route, tabCur = MORE.includes(cur) ? 'mehr' : cur;
  const b = k => k === 'chats' && unread() ? `<span class="badge num">${unread()}</span>` : '';
  $('tabs').innerHTML = ['start', 'termine', 'chats', 'neuigkeiten', 'mehr'].map(k => `<a href="#${k}"${k === tabCur ? ' aria-current="page"' : ''}>${IC[k]}${ROUTES[k]}${b(k)}</a>`).join('');
  const L = k => `<a href="#${k}"${k === cur ? ' aria-current="page"' : ''}>${IC[k]}${ROUTES[k]}${b(k)}</a>`;
  $('side').innerHTML = `<div class="brand"><span class="crest">BSC</span><div><b>BSC Hockey</b><small>${esc(S.me?.school || '')}</small></div></div>` +
    ['start', 'termine', 'chats', 'neuigkeiten'].map(L).join('') + `<div class="grp">Verein</div>` + ['umfragen', 'pinnwand', 'dateien', 'ergebnisse'].map(L).join('') + `<div class="grp">Ich</div>` + L('profil');
}
const loading = t => `<div class="loading">${esc(t || 'Lade …')}</div>`;
const failed = (e, retry) => `<div class="empty">${esc(e.message)}<br><button class="btn" data-retry="${retry}" style="margin-top:10px">Erneut versuchen</button></div>`;
const imgTag = (src, cls = 'thumb', alt = '') => src ? `<img class="${cls}" src="${esc(src)}" alt="${esc(alt)}" loading="lazy" data-full="${esc(src)}">` : '';

/* ---------- Termine: Teile ---------- */
function relText(ev) { const n = NOW(); if (ev.s <= n && ev.e > n) return 'Läuft gerade'; const d = Math.round((kd(ev.day) - kd(TODAY())) / 864e5);
  if (d === 0) { const m = Math.round((ev.s - n) / 6e4); return m < 60 ? `Heute, in ${m} Min.` : `Heute, in ${Math.round(m / 60)} Std.`; } return d === 1 ? 'Morgen' : `In ${d} Tagen`; }
const timeLine = e => e.tbd ? 'Zeit folgt' : `${fTime.format(e.s)}–${fTime.format(e.e)}`;
function nextCard(list) { const ev = list.find(e => e.e > NOW()); if (!ev) return '';
  return `<button class="next" data-ev="${ev.id}"><span class="rel">Als Nächstes · ${relText(ev)}</span><h2>${esc(ev.title)}</h2><p>${esc(ev.team)} · ${dShort(ev.day)} · ${esc(ev.location)}</p><span class="big num">${ev.tbd ? '–' : fTime.format(ev.s)}<small>${ev.tbd ? 'Zeit folgt' : 'Uhr'}</small></span></button>`; }
const STATE_LABEL = { ATTENDING: '✓ Zugesagt', MAYBE_ATTENDING: '? Vielleicht', NOT_ATTENDING: '✕ Abgesagt' };
function card(e) { const y = e.invited ? Math.min(100, e.yes / e.invited * 100) : 0, m = e.invited ? Math.min(100 - y, e.maybe / e.invited * 100) : 0;
  return `<button class="ev${e.e < NOW() ? ' past' : ''}${S.sel === e.id ? ' selected' : ''}" data-ev="${e.id}"><div class="ev-time num">${e.tbd ? '<b>–</b><span>Zeit folgt</span>' : `<b>${fTime.format(e.s)}</b><span>${fTime.format(e.e)}</span>`}</div>
  <div><div class="ev-top"><span class="team">${esc(e.team)}</span><span class="kind ${e.kind}">${KL[e.kind]}</span>${mine(e) && STATE_LABEL[e.myState] ? `<span class="mine">${STATE_LABEL[e.myState]}</span>` : ''}</div>
  <h4>${esc(e.title)}</h4><p class="loc">${esc(e.location)}</p>${e.showAttending ? `<div class="meter"><div class="track"><span class="y" style="width:${y}%"></span><span class="m" style="width:${m}%"></span></div><small class="num"><b>${e.yes}</b> zugesagt${e.maybe ? ` · ${e.maybe} vielleicht` : ''}</small></div>` : ''}</div></button>`; }
function dayRange() { const ev = allEvents(); if (!ev.length) return [TODAY()]; const a = mondayOf(ev[0].day < TODAY() ? ev[0].day : TODAY()), b = ev[ev.length - 1].day; const out = []; for (let k = a; k <= b; k = addDays(k, 1)) out.push(k); return out; }
function stripHTML() { const by = {}; filtered().forEach(e => (by[e.day] = by[e.day] || []).push(e));
  return `<div class="strip-wrap"><nav class="strip gut" id="strip" aria-label="Tage">${dayRange().map((k, i) => { const d = kd(k), l = by[k] || [];
    const mo = (i === 0 || d.getUTCDate() === 1) ? `<span class="mo">${MO[d.getUTCMonth()]}</span>` : '';
    return `<button class="day${l.length ? '' : ' empty'}${k === TODAY() ? ' today' : ''}${k === S.day ? ' sel' : ''}${wdOf(k) === 1 && i > 0 ? ' week' : ''}" data-day="${k}" aria-label="${dLong(k)}, ${l.length} Termine">${mo}<span class="wd">${WD[d.getUTCDay()]}</span><span class="dn num">${d.getUTCDate()}</span><span class="dots">${l.slice(0, 4).map(e => `<i class="${e.kind === 'game' ? 'g' : ''}"></i>`).join('')}</span></button>`; }).join('')}</nav></div>`; }
function listHTML() { const f = filtered(); if (!f.length) return '<div class="empty">Für diese Auswahl gibt es keine Termine.</div>';
  const T = TODAY(); const pastN = new Set(f.filter(e => e.day < T).map(e => e.day)).size; const shown = S.showPast ? f : f.filter(e => e.day >= T);
  const by = new Map(); shown.forEach(e => { if (!by.has(e.day)) by.set(e.day, []); by.get(e.day).push(e); });
  let h = (!S.showPast && pastN) ? `<button class="chip" id="showPast" style="align-self:flex-start">Frühere Tage anzeigen (${pastN})</button>` : '';
  for (const [k, l] of by) { const t = k === T, d = kd(k); h += `<section class="daysec" data-day="${k}"><div class="dayhd"><h3>${t ? 'Heute' : WDL[d.getUTCDay()]}</h3><span>${t ? `<span class="tt">${WDL[d.getUTCDay()]}</span>, ` : ''}${d.getUTCDate()}. ${MOL[d.getUTCMonth()]}</span></div>`;
    let nd = !t; for (const e of l) { if (!nd && e.s > NOW()) { h += '<div class="nowline">Jetzt</div>'; nd = true; } h += card(e); } if (!nd) h += '<div class="nowline">Jetzt</div>'; h += '</section>'; }
  return `<div style="display:flex;flex-direction:column;gap:18px">${h}</div>`; }
const H0 = 8, H1 = 22;
function weekHTML() { const mon = mondayOf(S.day), days = [...Array(7)].map((_, i) => addDays(mon, i)); const f = filtered().filter(e => e.day >= mon && e.day <= days[6]); const H = 52; const T = TODAY();
  const head = '<div class="wk-head"><div></div>' + days.map(k => { const d = kd(k); return `<div class="${k === T ? 'today' : ''}"><div class="wd">${WD[d.getUTCDay()]}</div><div class="dn num">${d.getUTCDate()}</div></div>`; }).join('') + '</div>';
  const open = '<div class="wk-open"><div>Zeit offen</div>' + days.map(k => `<div>${f.filter(e => e.day === k && e.tbd).map(e => `<button class="wk-ev ${e.kind}${S.sel === e.id ? ' selected' : ''}" data-ev="${e.id}"><b>${esc(e.title)}</b><span>${esc(e.team)}</span></button>`).join('')}</div>`).join('') + '</div>';
  const hours = '<div class="wk-hours">' + [...Array(H1 - H0)].map((_, i) => i ? `<span class="num" style="top:${i * H}px">${String(H0 + i).padStart(2, '0')}:00</span>` : '').join('') + '</div>';
  const cols = days.map(k => { const evs = f.filter(e => e.day === k && !e.tbd).sort((a, b) => a.s - b.s || b.e - a.e); const pos = new Map(); let cl = [], ce = 0;
    const flush = () => { const ends = []; cl.forEach(e => { let i = ends.findIndex(x => x <= e.s); if (i < 0) { i = ends.length; ends.push(0); } ends[i] = +e.e; pos.set(e.id, { c: i }); }); cl.forEach(e => pos.get(e.id).n = ends.length); cl = []; ce = 0; };
    evs.forEach(e => { if (cl.length && +e.s >= ce) flush(); cl.push(e); ce = Math.max(ce, +e.e); }); flush();
    const inner = evs.map(e => { const p = pos.get(e.id); const st = Math.max(mins(e.s), H0 * 60), en = Math.min(Math.max(mins(e.e), st + 20), H1 * 60);
      return `<button class="wk-ev ${e.kind}${e.e < NOW() ? ' past' : ''}${S.sel === e.id ? ' selected' : ''}" data-ev="${e.id}" style="top:${(st - H0 * 60) / 60 * H}px;height:${Math.max(22, (en - st) / 60 * H - 2)}px;left:calc(${p.c / p.n * 100}% + 2px);width:calc(${100 / p.n}% - 4px)" title="${esc(e.title)}"><b>${esc(e.title)}</b><span class="num">${fTime.format(e.s)} · ${esc(e.team)}</span></button>`; }).join('');
    let now = ''; if (k === T) { const m = mins(NOW()); if (m >= H0 * 60 && m <= H1 * 60) now = `<div class="wk-now" style="top:${(m - H0 * 60) / 60 * H}px"></div>`; }
    return `<div class="wk-col${k === T ? ' today' : ''}">${inner}${now}</div>`; }).join('');
  return `<div class="wk-wrap"><div class="wk">${head}${open}<div class="wk-body">${hours}${cols}</div></div></div>`; }

/* ---------- Views ---------- */
function vStart() {
  const h = +fHM.format(NOW()).slice(0, 2); const greet = h < 11 ? 'Guten Morgen' : h < 18 ? 'Hallo' : 'Guten Abend';
  const up = allEvents().filter(e => e.e > NOW()); const my = up.filter(mine);
  const horizon = addDays(TODAY(), 21);
  const open = my.filter(e => e.day <= horizon && e.showAttending && e.canChange && (!e.myState || e.myState === 'UNKNOWN')).slice(0, 6);
  const chats = (S.chats || []).filter(c => c.unread).slice(0, 3);
  return `<div class="stack"><div class="hello"><h2>${greet}, ${esc((S.me?.name || '').split(' ')[0])}</h2><p>${dLong(TODAY())}</p></div>
  ${nextCard(my.length ? my : up)}
  <section class="sec"><div class="sec-hd"><h2>Rückmeldung fehlt</h2><a class="link" href="#termine">Alle Termine</a></div>
   <div class="card">${open.length ? open.map(e => `<div class="qr"><button style="text-align:left;min-width:0" data-ev="${e.id}"><h4>${esc(e.title)}</h4><p class="num">${esc(e.team)} · ${WD[wdOf(e.day)]} ${dShort(e.day)} · ${timeLine(e)}</p></button>${qbtns(e, e.invitedMe[0], e.myState)}</div>`).join('') : '<div class="empty">Keine offenen Rückmeldungen in den nächsten drei Wochen.</div>'}</div></section>
  ${chats.length ? `<section class="sec"><div class="sec-hd"><h2>Ungelesene Chats</h2><a class="link" href="#chats">Alle Chats</a></div><div class="card">${chats.map(chatRow).join('')}</div></section>` : ''}
  <section class="sec"><div class="sec-hd"><h2>Neuigkeiten</h2><a class="link" href="#neuigkeiten">Alle</a></div>
   <div class="card">${S.news ? S.news.slice(0, 3).map(n => `<a class="row" href="#neuigkeiten" style="color:inherit;text-decoration:none"><span class="av k">${ini(n.author || n.group)}</span><span class="grow"><h4>${esc(n.title || n.text.slice(0, 60))}</h4><p>${esc(n.author || n.group)} · ${dateOf(n.created)}</p></span></a>`).join('') : loading()}</div></section></div>`;
}
const STATES = [['ATTENDING', '✓', 'Dabei'], ['MAYBE_ATTENDING', '?', 'Vielleicht'], ['NOT_ATTENDING', '✕', 'Nicht dabei']];
const qbtns = (e, member, cur) => `<div class="qbtns" role="group" aria-label="Rückmeldung">${STATES.map(([k, s, l]) => `<button data-rsvp="${e.id}" data-member="${member}" data-v="${k}" aria-pressed="${cur === k}" aria-label="${l}" data-vk="${k === 'ATTENDING' ? 'yes' : k === 'MAYBE_ATTENDING' ? 'maybe' : 'no'}">${s}</button>`).join('')}</div>`;

function vTermine() {
  const week = S.view === 'week' && canWeek(); const f = filtered(); const mon = mondayOf(S.day);
  return `<div class="tgrid"><div class="tmain"><div class="filters"><div class="chips" role="group" aria-label="Teams"><button class="chip" data-team="" aria-pressed="${S.teams.size === 0}">Alle Teams</button>${TEAMS().map(t => `<button class="chip" data-team="${esc(t)}" aria-pressed="${S.teams.has(t)}">${esc(t)}</button>`).join('')}</div>
   <div class="frow"><div class="seg" role="group" aria-label="Art">${[['all', 'Alle'], ['training', 'Training'], ['game', 'Spiele']].map(([k, l]) => `<button data-kind="${k}" aria-pressed="${S.kind === k}">${l}</button>`).join('')}</div>
   <div class="seg viewseg" role="group" aria-label="Ansicht"><button data-view="list" aria-pressed="${!week}">Liste</button><button data-view="week" aria-pressed="${week}">Woche</button></div></div></div>
   ${week ? `<div class="frow"><div class="weeknav"><button class="ibtn" data-wk="-1" aria-label="Vorige Woche">${IC.back}</button><button class="ibtn" data-wk="1" aria-label="Nächste Woche" style="transform:scaleX(-1)">${IC.back}</button><h2 class="num">${dShort(mon)} – ${dShort(addDays(mon, 6))}</h2></div><span class="count num">${f.filter(e => e.day >= mon && e.day <= addDays(mon, 6)).length} Termine</span></div>${weekHTML()}`
      : `${nextCard(f)}<span class="count num">${f.filter(e => e.day >= TODAY()).length} kommende Termine</span>${listHTML()}<button class="btn" data-more style="align-self:center">Weitere Monate laden</button>`}
  </div><div id="detailSlot"></div></div>`;
}

function detailHTML() {
  const base = S.events.get(S.sel); if (!base) return '<div class="empty">Wähle einen Termin, um Details, Rückmeldungen und Teilnehmer zu sehen.</div>';
  const d = S.detail.get(S.sel); const e = d ? { ...base, ...norm(d), participants: d.participants } : base;
  const ps = e.participants || null; const no = ps ? ps.filter(p => p.state === 'NOT_ATTENDING').length : null; const open = ps ? ps.filter(p => p.state === 'UNKNOWN').length : null;
  const W = n => e.invited ? n / e.invited * 100 : 0;
  const names = { [S.me?.id]: 'mich' }; (S.me?.children || []).forEach(c => names[c.id] = c.name);
  const whoList = (e.invitedMe && e.invitedMe.length) ? e.invitedMe : (e.canChange ? [S.me?.id] : []);
  const stateOf = id => (ps && ps.find(p => p.id === id)?.state) || (id === S.me?.id ? e.myState : 'UNKNOWN');
  const canCheck = e.canEdit && e.s <= new Date(Date.now() + 3600e3);
  const shown = ps ? ps.filter(p => S.pfilter === 'all' || p.state === S.pfilter) : [];
  const confirmedN = ps ? ps.filter(p => p.confirmed).length : 0;
  const locKnown = e.location && !/^(-?folgt-?|N\.N\.)$/i.test(e.location.trim()); const q = encodeURIComponent(/berlin|\d{5}/i.test(e.location) ? e.location : e.location + ', Berlin');
  const more = allEvents().filter(x => x.team === e.team && x.e > NOW() && x.id !== e.id).slice(0, 3);
  return `<div class="grip" aria-hidden="true"></div><button class="ibtn x" data-close aria-label="Schließen">${IC.x}</button>
  <div class="dt"><div class="ev-top"><span class="team">${esc(e.team)}</span><span class="kind ${e.kind}">${KL[e.kind]}</span></div>
  <h2>${esc(e.title)}</h2><p class="when num">${dLong(e.day)} · ${timeLine(e)}</p>
  <div class="blk"><div class="loc2">${IC.pin}<div><div>${locKnown ? esc(e.location) : 'Ort wird noch bekanntgegeben'}</div>${locKnown ? `<a class="link" href="https://www.google.com/maps/search/?api=1&query=${q}" target="_blank" rel="noopener">Route planen ↗</a>` : ''}</div></div>
   ${e.deadline && e.s > NOW() ? `<p class="hint">Rückmeldung möglich bis ${dateOf(e.deadline)}, ${fTime.format(new Date(e.deadline))} Uhr</p>` : ''}
   ${d ? (e.message ? `<p class="desc">${esc(e.message)}</p>` : '') : loading('Lade Details …')}</div>
  ${e.showAttending && whoList.length ? `<div class="blk"><div class="label">Rückmeldung</div>${whoList.map(id => `<div class="who">Für ${esc(names[id] || 'Person')}</div><div class="rsvp" role="group">${STATES.map(([k, , t]) => `<button data-rsvp="${e.id}" data-member="${id}" data-v="${k}" aria-pressed="${stateOf(id) === k}" data-v2="${k === 'ATTENDING' ? 'yes' : k === 'MAYBE_ATTENDING' ? 'maybe' : 'no'}">${t}</button>`).join('')}</div>`).join('')}${e.canChange ? '' : '<p class="hint">Die Rückmeldefrist ist abgelaufen.</p>'}</div>` : ''}
  ${e.showAttending ? `<div class="blk"><div class="label">Teilnehmer</div>
   <div class="stats num"><div class="stat"><b>${e.yes}</b><span>Zusagen</span></div><div class="stat"><b>${e.maybe}</b><span>Vielleicht</span></div><div class="stat no"><b>${no ?? '–'}</b><span>Absagen</span></div><div class="stat"><b>${open ?? '–'}</b><span>Offen</span></div></div>
   <div class="bigbar" aria-hidden="true"><span class="y" style="width:${W(e.yes)}%"></span><span class="m" style="width:${W(e.maybe)}%"></span><span class="n" style="width:${W(no || 0)}%"></span></div>
   ${ps ? `<div class="chips">${[['all', 'Alle'], ['ATTENDING', 'Zusagen'], ['MAYBE_ATTENDING', 'Vielleicht'], ['NOT_ATTENDING', 'Absagen'], ['UNKNOWN', 'Offen']].map(([k, l]) => `<button class="chip" data-pf="${k}" aria-pressed="${S.pfilter === k}">${l}</button>`).join('')}</div>
   ${canCheck ? `<div class="frow"><span class="hint num">${confirmedN} als anwesend bestätigt</span><button class="btn" data-chkall style="padding:7px 12px;font-size:14px">Alle Zusagen bestätigen</button></div>` : ''}
   <div class="plist">${shown.map(p => `<div class="prow"><span class="av">${ini(p.name)}</span><span class="nm"><b>${esc(p.name)}</b>${p.note ? `<small>${esc(p.note)}</small>` : ''}</span><span class="st ${p.state}">${{ ATTENDING: 'Zusage', MAYBE_ATTENDING: 'Vielleicht', NOT_ATTENDING: 'Absage', UNKNOWN: 'Offen' }[p.state] || ''}</span>${canCheck ? `<button class="chk" data-chk="${p.id}" aria-pressed="${p.confirmed}" aria-label="Anwesend">${p.confirmed ? IC.check : ''}</button>` : ''}</div>`).join('') || '<p class="hint">Niemand in diesem Status.</p>'}</div>` : (d ? '' : '')}</div>` : ''}
  <div class="blk"><a class="btn" href="${TUURIO}" target="_blank" rel="noopener">${IC.ext} In Tuurio öffnen (Chat, Bearbeiten)</a></div>
  ${more.length ? `<div class="blk"><div class="label">Weitere Termine ${esc(e.team)}</div><ul class="more-ev">${more.map(x => `<li><button data-ev="${x.id}"><b class="num">${WD[wdOf(x.day)]} ${dShort(x.day)}</b><span>${esc(x.title)}</span></button></li>`).join('')}</ul></div>` : ''}</div>`;
}

const chatRow = c => `<a class="row" href="${TUURIO}" target="_blank" rel="noopener" style="color:inherit;text-decoration:none"><span class="av ${c.eventDate ? 'y' : ''}">${ini(c.title)}</span><span class="grow"><h4>${esc(c.title)}</h4><p>${esc(c.text)}</p></span><span style="display:flex;flex-direction:column;align-items:flex-end;gap:4px"><span class="meta">${dateOf(c.date)}</span>${c.unread ? '<span class="unread">neu</span>' : ''}</span></a>`;
function vChats() {
  const tabs = [['PRIVATE', 'Privat'], ['GROUP', 'Gruppen']];
  return `<div class="stack"><div class="seg" role="group">${tabs.map(([k, t]) => `<button data-ctab="${k}" aria-pressed="${S.chatTab === k}">${t}</button>`).join('')}</div>
  <div class="card">${S.chats === null ? loading() : S.chats.error ? failed(S.chats.error, 'chats') : S.chats.map(chatRow).join('') || '<div class="empty">Keine Chats.</div>'}</div>
  <p class="hint">Chats öffnen sich vorerst in Tuurio. Lesen und Schreiben direkt hier folgt in einer späteren Phase.</p></div>`;
}
function vNews() {
  const t = S.newsTab; const head = `<div class="seg" role="group"><button data-ntab="news" aria-pressed="${t === 'news'}">News</button><button data-ntab="kanaele" aria-pressed="${t === 'kanaele'}">Kanäle</button></div>`;
  if (t === 'kanaele') return `<div class="stack">${head}${S.channels === null ? loading() : S.channels.error ? failed(S.channels.error, 'channels') : `<div class="grid2">${S.channels.map(c => `<div class="card chan">${c.image ? `<img src="${esc(c.image)}" alt="" loading="lazy" data-full="${esc(c.image)}" style="height:120px;width:100%;object-fit:cover;cursor:zoom-in">` : `<div class="cv"><span>${esc(c.name)}</span></div>`}<div class="bd"><h4 style="margin:0;font:700 20px/1.1 var(--f-display);text-transform:uppercase">${esc(c.name)}</h4><div class="label">Letzter Beitrag${c.sent ? ' · ' + dateOf(c.sent) : ''}</div><p>${esc((c.last || c.description).slice(0, 160))}</p><span class="team" style="align-self:flex-start">${c.subscribed ? 'Abonniert' : 'Nicht abonniert'}</span></div></div>`).join('')}</div>`}</div>`;
  const q = S.q.toLowerCase();
  return `<div class="stack">${head}<label class="search"><input id="newsQ" placeholder="News durchsuchen" value="${esc(S.q)}" aria-label="News durchsuchen"></label>
  ${S.news === null ? loading() : S.news.error ? failed(S.news.error, 'news') : (S.news.filter(n => !q || (n.title + n.text + n.author).toLowerCase().includes(q)).map(n => `<article class="card post"><div class="hd"><span class="av k">${ini(n.author || n.group)}</span><div><b>${esc(n.author || n.group)}</b><small>${esc(n.group)} · ${dateOf(n.created)}</small></div></div>${imgTag(n.image)}${n.title ? `<h3>${esc(n.title)}</h3>` : ''}<p style="white-space:pre-line">${esc(n.text)}</p><div class="ft"><span>${IC.heart} ${n.reactions}</span><span>${n.readCount} gelesen</span></div></article>`).join('') || '<div class="empty">Keine Treffer.</div>')}</div>`;
}
function vMehr() { const sub = { umfragen: 'Abstimmungen', pinnwand: 'Biete, Suche, Fundsachen', dateien: 'Dokumente des Vereins', ergebnisse: 'Spiele aus dem Kalender', profil: 'Profil und Abmelden' };
  return `<div class="tiles">${MORE.map(k => `<a class="card tile" href="#${k}">${IC[k]}<b>${ROUTES[k]}</b><small>${sub[k]}</small></a>`).join('')}</div>`; }
function vUmfragen() {
  const head = `<div class="seg" role="group"><button data-popen="1" aria-pressed="${S.pollOpen}">Aktiv</button><button data-popen="0" aria-pressed="${!S.pollOpen}">Archiv</button></div>`;
  if (S.polls === null) return `<div class="stack">${head}${loading()}</div>`; if (S.polls.error) return `<div class="stack">${head}${failed(S.polls.error, 'polls')}</div>`;
  return `<div class="stack">${head}${S.polls.map(p => { const opts = p.answers || p.options || p.possibleAnswers || []; const total = opts.reduce((a, o) => a + (o.count ?? o.votes?.length ?? o.voters?.length ?? 0), 0);
    return `<section class="card poll"><div class="label">${esc(p.target?.showingName || '')}</div><h3>${esc(p.title || p.question || p.name || 'Umfrage')}</h3>${opts.map(o => { const n = o.count ?? o.votes?.length ?? o.voters?.length ?? 0; const w = total ? n / total * 100 : 0;
      return `<div class="opt"><span class="fill" style="width:${w}%"></span><span><b>${esc(o.text || o.title || o.answer || o.name || '')}</b></span><span class="num">${n}</span></div>`; }).join('')}<a class="link" href="${TUURIO}" target="_blank" rel="noopener">In Tuurio abstimmen ↗</a></section>`; }).join('') || '<div class="empty">Keine Umfragen.</div>'}</div>`;
}
function vPinnwand() {
  const head = `<div class="seg" role="group"><button data-mk="0" aria-pressed="${!S.mkMine}">Alle</button><button data-mk="1" aria-pressed="${S.mkMine}">Meine</button></div>`;
  if (S.market === null) return `<div class="stack">${head}${loading()}</div>`; if (S.market.error) return `<div class="stack">${head}${failed(S.market.error, 'market')}</div>`;
  return `<div class="stack">${head}<div class="grid2">${S.market.map(m => `<article class="card mk"><div class="ph">${m.image ? `<img src="${esc(m.image)}" alt="" loading="lazy" data-full="${esc(m.image)}">` : IC.img}</div><div class="bd"><h4>${esc(m.title)}</h4><p>${esc(m.text)}</p>${m.price ? `<span class="price num">${m.price} €</span>` : ''}<p class="hint">${esc(m.author)} · ${dateOf(m.created)}</p></div></article>`).join('') || '<div class="empty">Keine Einträge.</div>'}</div></div>`;
}
function vDateien() {
  if (S.files === null) return loading(); if (S.files.error) return failed(S.files.error, 'files');
  let f = S.files; for (const n of S.folderPath) f = f.folders.find(x => x.name === n) || f;
  return `<div class="stack">${S.folderPath.length ? `<div class="frow"><button class="btn" data-up>${IC.back} Zurück</button><span class="count">${esc(S.folderPath.join(' / '))}</span></div>` : ''}
  <div class="grid2">${f.folders.map(x => `<button class="card row folder" data-folder="${esc(x.name)}">${IC.dateien}<span class="grow"><h4>${esc(x.name)}</h4><p>${x.folders.length ? x.folders.length + ' Ordner · ' : ''}${x.files.length} Dateien</p></span></button>`).join('')}</div>
  ${f.files.length ? `<div class="card">${f.files.map(x => `<a class="row" href="${TUURIO}" target="_blank" rel="noopener" style="color:inherit;text-decoration:none"><span class="av">${IC.file}</span><span class="grow"><h4>${esc(x.name)}</h4><p>In Tuurio öffnen</p></span></a>`).join('')}</div>` : (f.folders.length ? '' : '<div class="empty">Dieser Ordner ist leer.</div>')}</div>`;
}
function vErgebnisse() { const games = allEvents().filter(e => e.kind === 'game'); const past = games.filter(e => e.e < NOW()).slice(-10).reverse(), up = games.filter(e => e.e > NOW()).slice(0, 10);
  const row = e => `<button class="row" data-ev="${e.id}"><span class="av ${e.e < NOW() ? 'k' : 'y'}">${esc(e.team.replace(/^\d\.?\s?/, '').slice(0, 4))}</span><span class="grow"><h4>${esc(e.title)}</h4><p class="num">${WD[wdOf(e.day)]} ${dShort(e.day)} · ${timeLine(e)}</p></span></button>`;
  return `<div class="stack"><section class="sec"><div class="sec-hd"><h2>Nächste Spiele</h2></div><div class="card">${up.map(row).join('') || '<div class="empty">Keine.</div>'}</div></section>
  <section class="sec"><div class="sec-hd"><h2>Zuletzt gespielt</h2></div><div class="card">${past.map(row).join('') || '<div class="empty">Keine.</div>'}</div></section><p class="hint">Ergebnisse eintragen folgt, sobald der Ergebnisdienst genutzt wird.</p></div>`; }
function vProfil() { const m = S.me || {};
  return `<div class="stack"><div class="card profile">${m.image ? `<img src="${esc(m.image)}" alt="" style="width:56px;height:56px;border-radius:50%;object-fit:cover">` : `<span class="av y">${ini(m.name)}</span>`}<div><h3>${esc(m.name)}</h3><p>${esc(m.school)}${m.rights?.manageSchool ? ' · Admin' : ''}</p></div></div>
  <section class="sec"><div class="label">Verknüpfte Personen</div><div class="card">${(m.children || []).map(c => `<div class="row"><span class="av">${ini(c.name)}</span><span class="grow"><h4>${esc(c.name)}</h4></span></div>`).join('') || '<div class="empty">Keine verknüpften Personen.</div>'}</div></section>
  <section class="sec"><div class="card"><a class="row" href="${TUURIO}" target="_blank" rel="noopener" style="color:inherit;text-decoration:none"><span class="grow"><h4>Tuurio öffnen</h4><p>Einstellungen, Shop, Kurse</p></span>${IC.ext}</a><button class="row" data-logout><span class="grow"><h4>Abmelden</h4><p>Sitzung auf diesem Gerät beenden</p></span></button></div></section></div>`; }

const VIEWS = { start: vStart, termine: vTermine, chats: vChats, neuigkeiten: vNews, mehr: vMehr, umfragen: vUmfragen, pinnwand: vPinnwand, dateien: vDateien, ergebnisse: vErgebnisse, profil: vProfil };

/* ---------- Daten nachladen ---------- */
const LOADERS = {
  news: async () => { S.news = await api('/news'); }, channels: async () => { S.channels = await api('/broadcasts'); },
  chats: async () => { S.chats = await api('/chats?type=' + S.chatTab); }, market: async () => { S.market = await api('/market' + (S.mkMine ? '?mine=1' : '')); },
  files: async () => { S.files = await api('/files'); }, polls: async () => { S.polls = await api('/polls?open=' + (S.pollOpen ? '1' : '0')); }
};
const KEYMAP = { news: 'news', channels: 'channels', chats: 'chats', market: 'market', files: 'files', polls: 'polls' };
async function need(name, force) { const k = KEYMAP[name]; if (!force && S[k] !== null && !S[k]?.error) return; S[k] = null; render();
  try { await LOADERS[name](); } catch (e) { S[k] = { error: e }; } render(); }
function needsFor(r) { return { start: ['news', 'chats'], chats: ['chats'], neuigkeiten: [S.newsTab === 'news' ? 'news' : 'channels'], pinnwand: ['market'], dateien: ['files'], umfragen: ['polls'] }[r] || []; }

/* ---------- Render ---------- */
function render() {
  if (!SHEET) return; const r = S.route; renderNav(); $('title').textContent = ROUTES[r];
  $('acts').innerHTML = r === 'termine' ? `<button class="tbtn icon" data-reload aria-label="Aktualisieren">${IC.reload}</button><button class="tbtn" data-today>Heute</button>` : `<button class="tbtn icon" data-reload aria-label="Aktualisieren">${IC.reload}</button>`;
  $('stripSlot').innerHTML = r === 'termine' ? stripHTML() : '';
  if (SHEET.parentElement !== document.body) document.body.appendChild(SHEET);
  $('view').innerHTML = VIEWS[r]();
  const slot = $('detailSlot');
  if (r === 'termine' && isWide() && slot) { slot.replaceWith(SHEET); SHEET.classList.remove('open'); SHEET.innerHTML = detailHTML(); }
  else if (!SHEET.classList.contains('open')) SHEET.innerHTML = '';
  if (r === 'termine') keepStrip();
  const w = document.querySelector('.strip-wrap'); document.documentElement.style.setProperty('--strip', (w ? w.offsetHeight : 0) + 'px');
}
const refreshDetail = () => { if (SHEET.innerHTML || (S.route === 'termine' && isWide())) SHEET.innerHTML = detailHTML(); };
async function loadDetail(id, force) {
  if (!force && S.detail.has(id)) return;
  try { S.detail.set(id, await api('/events/' + id)); } catch (e) { toast(e.message); }
  if (S.sel === id) refreshDetail();
}
function openEvent(id) {
  S.sel = id; S.pfilter = 'all'; const ev = S.events.get(id); if (ev) S.day = ev.day;
  if (S.route !== 'termine' && isWide()) { location.hash = '#termine'; loadDetail(id); return; }
  document.querySelectorAll('.ev.selected,.wk-ev.selected').forEach(n => n.classList.remove('selected'));
  document.querySelectorAll(`.ev[data-ev="${id}"],.wk-ev[data-ev="${id}"]`).forEach(n => n.classList.add('selected'));
  SHEET.innerHTML = detailHTML();
  if (!(S.route === 'termine' && isWide())) { SHEET.classList.add('open'); $('scrim').classList.add('open'); SHEET.scrollTop = 0; }
  loadDetail(id);
}
function closeSheet() { SHEET?.classList.remove('open'); $('scrim')?.classList.remove('open'); }
function keepStrip() { const st = $('strip'); const b = st && st.querySelector('.sel'); if (b) st.scrollLeft = b.offsetLeft - st.clientWidth / 2 + b.clientWidth / 2; }
let lockSpy = 0;
function goDay(k) { S.day = k; if (S.view === 'week' && canWeek()) { render(); return; }
  if (k < TODAY() && !S.showPast) { S.showPast = true; render(); }
  document.querySelectorAll('.day').forEach(b => b.classList.toggle('sel', b.dataset.day === k)); keepStrip();
  const secs = [...document.querySelectorAll('.daysec')]; const t = secs.find(s => s.dataset.day >= k) || secs[secs.length - 1];
  if (t) { lockSpy = Date.now() + 900; const top = document.querySelector('.top').offsetHeight + (document.querySelector('.strip-wrap')?.offsetHeight || 0); scrollTo({ top: t.getBoundingClientRect().top + scrollY - top + 1, behavior: 'smooth' }); } }

/* ---------- Schreiben ---------- */
async function rsvp(id, member, state, btn) {
  const ev = S.events.get(id); const group = btn.closest('[role=group]'); group?.classList.add('busy');
  try {
    await api(`/events/${id}/rsvp`, { method: 'POST', body: JSON.stringify({ state, memberId: member }) });
    toast({ ATTENDING: 'Zusage gespeichert', MAYBE_ATTENDING: 'Als „vielleicht“ gespeichert', NOT_ATTENDING: 'Absage gespeichert' }[state]);
    if (ev && member === S.me?.id) { const old = ev.myState; ev.myState = state; if (old === 'ATTENDING') ev.yes--; if (old === 'MAYBE_ATTENDING') ev.maybe--; if (state === 'ATTENDING') ev.yes++; if (state === 'MAYBE_ATTENDING') ev.maybe++; }
    await loadDetail(id, true);
    if (S.route === 'start') render(); else { const c = document.querySelector(`.ev[data-ev="${id}"]`); if (c && ev) c.outerHTML = card(ev); refreshDetail(); }
  } catch (e) { toast('Nicht gespeichert: ' + e.message); group?.classList.remove('busy'); }
}
async function confirmP(evId, pid, on) {
  const d = S.detail.get(evId); const p = d?.participants.find(x => x.id === pid); if (!p) return;
  await api(`/events/${evId}/confirm/${pid}`, { method: on ? 'POST' : 'DELETE' }); p.confirmed = on;
}

/* ---------- Ereignisse ---------- */
function bindEvents() {
  document.addEventListener('click', async ev => {
    const img = ev.target.closest('img[data-full]'); if (img) { lightbox(img.dataset.full); return; }
    const t = ev.target.closest('button'); if (!t) return; const d = t.dataset;
    if (d.rsvp !== undefined) { rsvp(d.rsvp, d.member, d.v, t); return; }
    if (d.ev !== undefined) { openEvent(d.ev); return; }
    if (d.close !== undefined) { closeSheet(); return; }
    if (d.day) { goDay(d.day); return; }
    if (d.team !== undefined) { const n = d.team; if (!n) S.teams.clear(); else S.teams.has(n) ? S.teams.delete(n) : S.teams.add(n); store.set('teams', [...S.teams]); render(); return; }
    if (d.kind) { S.kind = d.kind; render(); return; }
    if (d.view) { S.view = d.view; store.set('view', S.view); render(); return; }
    if (d.wk) { S.day = addDays(mondayOf(S.day), 7 * +d.wk); await loadAround(S.day, 0, 1).catch(e => toast(e.message)); render(); return; }
    if (d.today !== undefined) { S.day = TODAY(); if (S.view === 'week' && canWeek()) render(); else goDay(TODAY()); return; }
    if (d.more !== undefined) { const last = allEvents().pop(); t.classList.add('busy'); await loadAround(last ? last.day : TODAY(), 0, 2).catch(e => toast(e.message)); render(); return; }
    if (t.id === 'showPast') { const y = scrollY, h = document.documentElement.scrollHeight; S.showPast = true; render(); scrollTo(0, y + document.documentElement.scrollHeight - h); return; }
    if (d.pf) { S.pfilter = d.pf; refreshDetail(); return; }
    if (d.chk) { const on = t.getAttribute('aria-pressed') !== 'true'; t.classList.add('busy'); try { await confirmP(S.sel, d.chk, on); } catch (e) { toast('Nicht gespeichert: ' + e.message); } refreshDetail(); return; }
    if (d.chkall !== undefined) { const det = S.detail.get(S.sel); const todo = det.participants.filter(p => p.state === 'ATTENDING' && !p.confirmed); t.classList.add('busy'); let ok = 0;
      for (const p of todo) { try { await confirmP(S.sel, p.id, true); ok++; t.textContent = `Bestätige … ${ok}/${todo.length}`; } catch (e) { toast('Abgebrochen: ' + e.message); break; } }
      toast(`${ok} Teilnehmer bestätigt`); refreshDetail(); return; }
    if (d.ctab) { S.chatTab = d.ctab; need('chats', true); return; }
    if (d.ntab) { S.newsTab = d.ntab; S.q = ''; render(); needsFor('neuigkeiten').forEach(n => need(n)); return; }
    if (d.popen) { S.pollOpen = d.popen === '1'; need('polls', true); return; }
    if (d.mk) { S.mkMine = d.mk === '1'; need('market', true); return; }
    if (d.folder) { S.folderPath.push(d.folder); render(); return; }
    if (d.up !== undefined) { S.folderPath.pop(); render(); return; }
    if (d.retry) { need(d.retry, true); return; }
    if (d.reload !== undefined) { t.classList.add('busy'); if (S.route === 'termine' || S.route === 'start' || S.route === 'ergebnisse') { const ms = [...S.months]; S.months.clear(); S.events.clear(); S.detail.clear(); await Promise.all(ms.map(loadMonth)).catch(e => toast(e.message)); }
      for (const n of needsFor(S.route)) await need(n, true); render(); toast('Aktualisiert'); return; }
    if (d.logout !== undefined) { await api('/logout', { method: 'POST' }).catch(() => { }); showLogin('Abgemeldet.'); return; }
  });
  document.addEventListener('input', ev => { if (ev.target.id === 'newsQ') { S.q = ev.target.value; const pos = ev.target.selectionStart; render(); const n = $('newsQ'); n.focus(); n.setSelectionRange(pos, pos); } });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') { document.querySelector('.lightbox')?.remove(); closeSheet(); } });
  addEventListener('scroll', () => { if (S.route !== 'termine' || (S.view === 'week' && canWeek()) || Date.now() < lockSpy) return;
    const top = document.querySelector('.top').offsetHeight + (document.querySelector('.strip-wrap')?.offsetHeight || 0) + 20; let cur = null;
    for (const s of document.querySelectorAll('.daysec')) { if (s.getBoundingClientRect().top <= top) cur = s.dataset.day; else break; }
    if (cur && cur !== S.day) { S.day = cur; document.querySelectorAll('.day').forEach(b => b.classList.toggle('sel', b.dataset.day === cur)); keepStrip(); } }, { passive: true });
  addEventListener('hashchange', route);
  let lw = isWide(); addEventListener('resize', () => { if (isWide() !== lw) { lw = isWide(); closeSheet(); render(); } });
  setInterval(() => { if (document.visibilityState === 'visible' && S.route === 'start') render(); }, 60e3);
}
function lightbox(src) { const el = document.createElement('div'); el.className = 'lightbox';
  el.innerHTML = `<img src="${esc(src)}" alt=""><div class="bar"><a href="${esc(src)}" download>Speichern</a><button type="button">Schließen</button></div>`;
  el.addEventListener('click', e => { if (e.target === el || e.target.tagName === 'BUTTON') el.remove(); }); document.body.appendChild(el); }

function route() {
  const h = location.hash.slice(1); S.route = ROUTES[h] ? h : 'start'; S.q = ''; closeSheet();
  if (S.route === 'termine' && isWide() && S.sel === null) { const f = allEvents().find(e => e.e > NOW()); if (f) { S.sel = f.id; loadDetail(f.id); } }
  render(); scrollTo(0, 0); needsFor(S.route).forEach(n => need(n));
}

/* ---------- Start ---------- */
let bound = false;
async function boot() {
  shell(); $('view').innerHTML = loading('Lade Termine …');
  if (!bound) { bindEvents(); bound = true; }
  try { if (!S.me) S.me = (await api('/me')).me; await loadAround(TODAY(), 1, 2); }
  catch (e) { if (SHEET && $('view')) $('view').innerHTML = failed(e, 'boot'); return; }
  route();
}
document.addEventListener('click', e => { if (e.target.closest('[data-retry="boot"]')) boot(); });
(async () => { try { S.me = (await api('/me')).me; boot(); } catch { /* showLogin wurde bereits aufgerufen oder Netzwerkfehler */ if (!document.getElementById('loginForm')) showLogin(); } })();
