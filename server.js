// BSC Hockey App – Backend-for-Frontend für die Tuurio-API
// Keine Abhängigkeiten außer Node >= 20. Hält das Tuurio-Token serverseitig,
// der Browser bekommt nur ein httpOnly-Sitzungscookie.
import http from 'node:http';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const env = (k, d) => process.env[k] ?? d;
const PORT = +env('PORT', 8080);
const SCHOOL = env('TUURIO_SCHOOL_ID', '');                 // aus der Tuurio-URL: #/dashboard/<ID>/…
const ALLOWED = env('ALLOWED_EMAILS', '').toLowerCase().split(',').map(s => s.trim()).filter(Boolean);
const ORIGIN = env('PUBLIC_ORIGIN', '');                    // z. B. https://tuurio.example.de
const SECRET = env('SESSION_SECRET', '');                   // mind. 32 Zeichen
const DATA_DIR = env('DATA_DIR', '/data');
const API = env('TUURIO_API', 'https://api.tuurio.com/auth');           // nur für Tests überschreiben
const IDT = env('FIREBASE_IDT', 'https://identitytoolkit.googleapis.com'); // nur für Tests
const STS = env('FIREBASE_STS', 'https://securetoken.googleapis.com');     // nur für Tests
const SESSION_DAYS = +env('SESSION_DAYS', 30);
let FIREBASE_KEY = env('TUURIO_FIREBASE_KEY', '');

const OPEN = ALLOWED.includes('*');                         // ALLOWED_EMAILS=* erlaubt jedes Tuurio-Konto des Vereins
if (!SCHOOL || !SECRET || SECRET.length < 32 || !ALLOWED.length) {
  console.error('Fehlende Konfiguration: TUURIO_SCHOOL_ID, SESSION_SECRET (>= 32 Zeichen) und ALLOWED_EMAILS (Adressen oder *) sind Pflicht.');
  process.exit(1);
}

/* ---------- Firebase-Key ---------- */
// Der Web-API-Key ist öffentlich im Tuurio-Webclient enthalten. Ohne Konfiguration wird er von dort gelesen.
async function firebaseKey() {
  if (FIREBASE_KEY) return FIREBASE_KEY;
  const html = await fetch('https://tuurio.com/dashboard/').then(r => r.text());
  const m = html.match(/main\.dart\.js\?v=\d+/);
  const js = await fetch('https://tuurio.com/dashboard/' + (m ? m[0] : 'main.dart.js')).then(r => r.text());
  const keys = [...new Set(js.match(/AIza[0-9A-Za-z_\-]{35}/g) || [])];
  if (!keys.length) throw new Error('Firebase-Key nicht gefunden. Bitte TUURIO_FIREBASE_KEY setzen.');
  FIREBASE_KEY = keys[0];
  return FIREBASE_KEY;
}

/* ---------- Sitzungen (verschlüsselt auf Platte) ---------- */
const KEY = crypto.createHash('sha256').update(SECRET).digest();
const sessions = new Map(); // sid -> {email, idToken, refreshToken, exp, me, created}
const seal = obj => { const iv = crypto.randomBytes(12); const c = crypto.createCipheriv('aes-256-gcm', KEY, iv);
  const enc = Buffer.concat([c.update(JSON.stringify(obj)), c.final()]); return Buffer.concat([iv, c.getAuthTag(), enc]).toString('base64'); };
const open = b64 => { const b = Buffer.from(b64, 'base64'); const d = crypto.createDecipheriv('aes-256-gcm', KEY, b.subarray(0, 12));
  d.setAuthTag(b.subarray(12, 28)); return JSON.parse(Buffer.concat([d.update(b.subarray(28)), d.final()]).toString()); };
const SFILE = path.join(DATA_DIR, 'sessions.bin');
async function loadSessions() { try { const o = open((await readFile(SFILE)).toString()); for (const [k, v] of Object.entries(o)) sessions.set(k, v); } catch { /* frisch */ } }
let saveT; function saveSessions() { clearTimeout(saveT); saveT = setTimeout(async () => {
  try { await mkdir(DATA_DIR, { recursive: true }); await writeFile(SFILE, seal(Object.fromEntries(sessions)), { mode: 0o600 }); } catch (e) { console.error('Sitzungen nicht gespeichert:', e.message); } }, 300); }
const hashSid = sid => crypto.createHash('sha256').update(sid).digest('hex');

/* ---------- Tuurio-Auth ---------- */
async function signIn(email, password) {
  const key = await firebaseKey();
  const r = await fetch(`${IDT}/v1/accounts:signInWithPassword?key=${key}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Referer: 'https://tuurio.com/' },
    body: JSON.stringify({ email, password, returnSecureToken: true }) });
  const j = await r.json();
  if (!r.ok) { const msg = j?.error?.message || 'UNKNOWN';
    if (/REFERER|REFERRER|API_KEY/i.test(msg)) throw Object.assign(new Error('Tuurio erlaubt den Login von diesem Server nicht (API-Key gesperrt).'), { code: 502 });
    throw Object.assign(new Error('E-Mail oder Passwort stimmt nicht.'), { code: 401 }); }
  return { idToken: j.idToken, refreshToken: j.refreshToken, exp: Date.now() + (+j.expiresIn - 120) * 1000 };
}
async function refresh(s) {
  const key = await firebaseKey();
  const r = await fetch(`${STS}/v1/token?key=${key}`, {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', Referer: 'https://tuurio.com/' },
    body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: s.refreshToken }) });
  const j = await r.json();
  if (!r.ok) throw Object.assign(new Error('Sitzung abgelaufen. Bitte neu anmelden.'), { code: 401 });
  s.idToken = j.id_token; s.refreshToken = j.refresh_token; s.exp = Date.now() + (+j.expires_in - 120) * 1000; saveSessions();
}
async function tuurio(s, method, p, body) {
  if (Date.now() > s.exp) await refresh(s);
  const r = await fetch(API + p, { method, headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'X-Firebase-Auth': s.idToken },
    body: body === undefined ? undefined : JSON.stringify(body) });
  const t = await r.text(); let j = null; try { j = t ? JSON.parse(t) : null; } catch { j = t; }
  if (!r.ok) throw Object.assign(new Error(`Tuurio antwortet mit ${r.status}`), { code: r.status === 401 || r.status === 403 ? r.status : 502 });
  return j;
}

/* ---------- Mapping (nur benötigte Felder an den Browser) ---------- */
const slimEvent = (e, meIds) => ({
  id: e.id, start: e.start, end: e.end, category: e.category || '', title: e.title || '', team: e.target?.showingName || e.target?.name || '',
  location: e.location || '', message: e.message || '', invited: (e.members || []).length, yes: e.attendingCount || 0, maybe: e.maybeAttendingCount || 0,
  confirmed: e.confirmedCount || 0, cancelled: !!e.cancelled, fullDay: !!e.fullDayEvent, deadline: e.attendanceCheckEndTime || null,
  showAttending: e.showAttending !== false, canChange: !!e.canChangeAttendingState, canEdit: !!e.canEdit, myState: e.myAttendingState || 'UNKNOWN',
  invitedMe: (e.members || []).filter(id => meIds.includes(id)), chatId: e.chatId || null });
const img = o => { const u = o && (o.secureUrl || o.url || o.webUrl); return u ? '/api/img?u=' + encodeURIComponent(u) : null; };
const text = s => String(s || '').replace(/<br\s*\/?>/gi, '\n').replace(/<\/p>/gi, '\n').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').trim();

async function loadMe(s) {
  const st = await tuurio(s, 'GET', `/school/v2/${SCHOOL}/status`);
  s.me = { id: st.id, name: st.info?.name || s.email, image: img(st.info?.image), school: st.school?.name || 'Verein',
    memberCount: st.school?.memberCount || null, rights: st.rights || {},
    children: (st.info?.children || []).map(c => ({ id: c.id || c.memberId || c, name: c.name || c.info?.name || 'Kind' })) };
  saveSessions(); return s.me;
}

/* ---------- HTTP ---------- */
const send = (res, code, obj, headers = {}) => { const b = typeof obj === 'string' || Buffer.isBuffer(obj) ? obj : JSON.stringify(obj);
  res.writeHead(code, { 'Content-Type': typeof obj === 'object' && !Buffer.isBuffer(obj) ? 'application/json; charset=utf-8' : 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', ...headers }); res.end(b); };
const readBody = req => new Promise((ok, no) => { let d = ''; req.on('data', c => { d += c; if (d.length > 1e5) { no(new Error('zu groß')); req.destroy(); } }); req.on('end', () => { try { ok(d ? JSON.parse(d) : {}); } catch { no(Object.assign(new Error('Ungültige Anfrage'), { code: 400 })); } }); });
const cookies = req => Object.fromEntries((req.headers.cookie || '').split(';').map(c => c.trim().split('=')).filter(x => x[0]).map(([k, ...v]) => [k, decodeURIComponent(v.join('='))]));
const secureCookie = ORIGIN.startsWith('https://');
const setSid = (res, sid, maxAge) => res.setHeader('Set-Cookie', `sid=${sid}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secureCookie ? '; Secure' : ''}`);

const attempts = new Map(); // ip -> [timestamps]
function limited(ip) { const now = Date.now(); const a = (attempts.get(ip) || []).filter(t => now - t < 15 * 60e3); attempts.set(ip, a); return a.length >= 8; }

const STATES = new Set(['ATTENDING', 'MAYBE_ATTENDING', 'NOT_ATTENDING']);
const ID = /^[0-9a-f]{24}$/;
const IMG_HOSTS = new Set(['api.tuurio.com', 'schoolapi.tuurio.com']);

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.ico': 'image/x-icon' };
const SEC_HEADERS = { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin', 'X-Frame-Options': 'DENY',
  'Content-Security-Policy': "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'" };

async function serveStatic(req, res, p) {
  const rel = p === '/' ? '/index.html' : p;
  const file = path.normalize(path.join(__dirname, 'public', rel));
  if (!file.startsWith(path.join(__dirname, 'public')) || !existsSync(file)) return serveStatic(req, res, '/');
  const ext = path.extname(file);
  res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=3600', ...SEC_HEADERS });
  res.end(await readFile(file));
}

async function handle(req, res) {
  const url = new URL(req.url, 'http://x'); const p = url.pathname;
  if (!p.startsWith('/api/')) return serveStatic(req, res, p);
  const ip = (req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();

  // CSRF-Schutz für alle schreibenden Aufrufe
  if (req.method !== 'GET') {
    const o = req.headers.origin; if (ORIGIN && o && o !== ORIGIN) return send(res, 403, { error: 'Ungültiger Ursprung' });
    if (req.headers['x-requested-with'] !== 'bsc-app') return send(res, 403, { error: 'Ungültige Anfrage' });
  }

  if (p === '/api/health') return send(res, 200, { ok: true });

  if (p === '/api/login' && req.method === 'POST') {
    if (limited(ip)) return send(res, 429, { error: 'Zu viele Versuche. Bitte in 15 Minuten erneut versuchen.' });
    attempts.get(ip).push(Date.now());
    const { email = '', password = '' } = await readBody(req);
    const mail = String(email).trim().toLowerCase();
    if (!OPEN && !ALLOWED.includes(mail)) return send(res, 403, { error: 'Dieses Konto ist für die App nicht freigeschaltet.' });
    const tok = await signIn(mail, String(password));
    const sid = crypto.randomBytes(32).toString('base64url');
    const s = { email: mail, ...tok, created: Date.now() };
    try { await loadMe(s); }
    catch { return send(res, 403, { error: 'Dieses Tuurio-Konto ist kein Mitglied im Verein.' }); }
    sessions.set(hashSid(sid), s);
    setSid(res, sid, SESSION_DAYS * 86400);
    return send(res, 200, { me: s.me });
  }

  const sid = cookies(req).sid; const key = sid && hashSid(sid); const s = key && sessions.get(key);
  if (!s || Date.now() - s.created > SESSION_DAYS * 864e5) { if (key) sessions.delete(key); return send(res, 401, { error: 'Bitte anmelden.' }); }

  if (p === '/api/logout' && req.method === 'POST') { sessions.delete(key); saveSessions(); setSid(res, '', 0); return send(res, 200, { ok: true }); }
  if (p === '/api/me') return send(res, 200, { me: s.me || await loadMe(s) });

  const meIds = [s.me?.id, ...(s.me?.children || []).map(c => c.id)].filter(Boolean);
  let m;

  if (p === '/api/events') {
    const month = url.searchParams.get('month') || '';
    if (!/^\d{2}-\d{4}$/.test(month)) return send(res, 400, { error: 'Monat im Format MM-JJJJ' });
    const days = await tuurio(s, 'GET', `/event/v2/${SCHOOL}?time=${month}`);
    const byId = new Map(); (days || []).forEach(d => (d.events || []).forEach(e => byId.set(e.id, slimEvent(e, meIds))));
    return send(res, 200, [...byId.values()]);
  }
  if ((m = p.match(/^\/api\/events\/([0-9a-f]{24})$/))) {
    const [e, part] = await Promise.all([tuurio(s, 'GET', `/event/${SCHOOL}/event/${m[1]}?overwriteReal=true`), tuurio(s, 'GET', `/event/${SCHOOL}/event/${m[1]}/attendanceInternal`).catch(() => [])]);
    return send(res, 200, { ...slimEvent(e, meIds), message: text(e.message), participants: (part || []).map(x => ({ id: x.id, name: x.name, state: x.state, confirmed: !!x.confirmed, note: x.note || '', canEdit: !!x.canEdit })) });
  }
  if ((m = p.match(/^\/api\/events\/([0-9a-f]{24})\/rsvp$/)) && req.method === 'POST') {
    const { state, memberId } = await readBody(req);
    if (!STATES.has(state) || !meIds.includes(memberId)) return send(res, 400, { error: 'Ungültige Rückmeldung' });
    await tuurio(s, 'POST', `/event/${SCHOOL}/event/${m[1]}/attendance/${state}?memberId=${memberId}`);
    return send(res, 200, { ok: true });
  }
  if ((m = p.match(/^\/api\/events\/([0-9a-f]{24})\/confirm\/([0-9a-f]{24})$/)) && (req.method === 'POST' || req.method === 'DELETE')) {
    await tuurio(s, req.method, `/event/${SCHOOL}/event/${m[1]}/confirmation/${m[2]}`);
    return send(res, 200, { ok: true });
  }
  if (p === '/api/news') {
    const l = await tuurio(s, 'GET', `/school/v3/${SCHOOL}/news`);
    return send(res, 200, (l || []).filter(n => n.published !== false).map(n => ({ id: n.id, title: n.title || '', text: text(n.message), created: n.created, author: n.sender?.info?.name || '',
      group: n.target?.showingName || '', image: img(n.mainImage || n.image), reactions: (n.reactions || []).length, readCount: n.readCount || 0 })));
  }
  if (p === '/api/broadcasts') {
    const l = await tuurio(s, 'GET', `/broadcast/v2/school/${SCHOOL}`);
    return send(res, 200, (l || []).map(b => ({ id: b.id, name: b.name || b.broadcastName, description: b.description || '', last: text(b.lastMessage), sent: b.sent, subscribed: !!b.subscribed, image: img(b.image) })));
  }
  if (p === '/api/chats') {
    const type = url.searchParams.get('type') || 'PRIVATE';
    if (!/^[A-Z_]{3,20}$/.test(type)) return send(res, 400, { error: 'Ungültiger Typ' });
    const l = await tuurio(s, 'POST', `/chats/v7/${SCHOOL}`, type);
    return send(res, 200, (l || []).map(c => ({ id: c.chatId, title: c.title || '', text: text(c.text), date: c.date, unread: !!c.hasUnreads, kind: c.messageType || '', eventDate: c.eventDate || null, image: img(c.image) })));
  }
  if (p === '/api/market') {
    const l = await tuurio(s, 'GET', `/school/v2/${SCHOOL}/market?isMine=${url.searchParams.get('mine') === '1'}`);
    return send(res, 200, (l || []).filter(x => !x.finished).map(x => ({ id: x.id, title: x.title, text: text(x.message), price: x.price || 0, created: x.created, author: x.senderName || '', mine: !!x.mine, type: x.type, image: img(x.image) })));
  }
  if (p === '/api/files') {
    const walk = f => ({ name: f.name, path: f.fullPath, folders: (f.folders || []).map(walk), files: (f.files || []).map(x => ({ name: x.name || x.fileName || 'Datei', id: x.id || null, size: x.size || x.bytes || null })) });
    return send(res, 200, walk(await tuurio(s, 'GET', `/school/${SCHOOL}/filesdir`)));
  }
  if (p === '/api/polls') {
    const l = await tuurio(s, 'GET', `/polls/v2/${SCHOOL}?open=${url.searchParams.get('open') !== '0'}&limit=50`);
    return send(res, 200, l || []);
  }
  if (p === '/api/img') {
    let u; try { u = new URL(url.searchParams.get('u') || ''); } catch { return send(res, 400, 'Ungültige Adresse'); }
    if (u.protocol !== 'https:' || !IMG_HOSTS.has(u.hostname)) return send(res, 400, 'Host nicht erlaubt');
    if (Date.now() > s.exp) await refresh(s);
    if (u.pathname.startsWith('/images/')) u.searchParams.set('token', s.idToken);
    const r = await fetch(u, { headers: { 'X-Firebase-Auth': s.idToken } });
    if (!r.ok) return send(res, 404, 'Bild nicht gefunden');
    const b = Buffer.from(await r.arrayBuffer());
    const type = b[0] === 0xff && b[1] === 0xd8 ? 'image/jpeg' : b[0] === 0x89 && b[1] === 0x50 ? 'image/png' : b.subarray(0, 4).toString() === 'RIFF' ? 'image/webp' : b.subarray(0, 3).toString() === 'GIF' ? 'image/gif' : null;
    if (!type) return send(res, 415, 'Kein Bild');
    res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'private, max-age=86400', 'X-Content-Type-Options': 'nosniff' }); return res.end(b);
  }
  return send(res, 404, { error: 'Unbekannter Endpunkt' });
}

await loadSessions();
http.createServer(async (req, res) => {
  try { await handle(req, res); }
  catch (e) { const code = e.code && Number.isInteger(e.code) ? e.code : 500; if (code >= 500) console.error(req.method, req.url.split('?')[0], e.message);
    if (!res.headersSent) send(res, code, { error: code >= 500 && !e.code ? 'Interner Fehler' : e.message }); }
}).listen(PORT, () => console.log(`BSC Hockey App läuft auf Port ${PORT}`));
