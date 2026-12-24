// خادم موقع رِقّة: يقدّم ملفات dist/ ويشغّل واجهة المنتدى على /api.
// Node 22+ فقط، بدون أي حزم خارجية (node:http + node:sqlite + node:crypto).
//
// التشغيل:
//   node server/server.mjs            (افتراضي: http://localhost:8787)
//   PORT=3000 node server/server.mjs
//   RAQQA_MOD_EMAIL=you@mail.com RAQQA_MOD_PASSWORD=... node server/server.mjs
//
// أول تشغيل: بيتعمل ملف قاعدة البيانات data/forum.db، وبيتصنع حساب مشرفة.
// لو مفيش RAQQA_MOD_PASSWORD، بيتولد باسورد عشوائي وبيتطبع في الكونسول مرة واحدة.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
const DATA_DIR = path.join(ROOT, 'data');
const DB_PATH = process.env.RAQQA_DB || path.join(DATA_DIR, 'forum.db');
const PORT = Number(process.env.PORT || 8787);
const SESSION_COOKIE = 'rq_sess';
const SESSION_DAYS = 30;

fs.mkdirSync(DATA_DIR, { recursive: true });
const db = new DatabaseSync(DB_PATH);
db.exec(`
PRAGMA journal_mode = WAL;
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  pass_hash TEXT NOT NULL,
  city TEXT,
  intro TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  role TEXT NOT NULL DEFAULT 'member',
  created TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  created TEXT NOT NULL,
  expires TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS threads (
  id TEXT PRIMARY KEY,
  cat TEXT NOT NULL,
  user_id TEXT NOT NULL,
  author TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  pinned INTEGER NOT NULL DEFAULT 0,
  locked INTEGER NOT NULL DEFAULT 0,
  deleted INTEGER NOT NULL DEFAULT 0,
  created TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS replies (
  id TEXT PRIMARY KEY,
  thread_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  author TEXT NOT NULL,
  staff INTEGER NOT NULL DEFAULT 0,
  body TEXT NOT NULL,
  deleted INTEGER NOT NULL DEFAULT 0,
  created TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS reports (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL,
  target_id TEXT NOT NULL,
  thread_id TEXT,
  user_id TEXT NOT NULL,
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open',
  created TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_threads_cat ON threads(cat, created);
CREATE INDEX IF NOT EXISTS idx_replies_thread ON replies(thread_id, created);
`);

// ---------- أدوات ----------
const now = () => new Date().toISOString();
const id = (p) => `${p}_${crypto.randomBytes(8).toString('hex')}`;

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${hash}`;
}
function checkPassword(password, stored) {
  const [scheme, salt, hash] = String(stored).split('$');
  if (scheme !== 'scrypt' || !salt || !hash) return false;
  const calc = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(hash, 'hex');
  return calc.length === expected.length && crypto.timingSafeEqual(calc, expected);
}

function send(res, code, body, headers = {}) {
  const isObj = body && typeof body === 'object' && !Buffer.isBuffer(body);
  const payload = isObj ? JSON.stringify(body) : body;
  res.writeHead(code, {
    'Content-Type': isObj ? 'application/json; charset=utf-8' : 'text/plain; charset=utf-8',
    'Cache-Control': 'no-store',
    ...headers,
  });
  res.end(payload);
}

function readBody(req, limit = 64 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) {
        reject(new Error('too_large'));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8');
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error('bad_json'));
      }
    });
    req.on('error', reject);
  });
}

function parseCookies(req) {
  const out = {};
  const raw = req.headers.cookie || '';
  for (const part of raw.split(';')) {
    const i = part.indexOf('=');
    if (i > -1) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

function currentUser(req) {
  const token = parseCookies(req)[SESSION_COOKIE];
  if (!token) return null;
  const row = db.prepare('SELECT u.*, s.expires FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ?').get(token);
  if (!row) return null;
  if (new Date(row.expires) < new Date()) {
    db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
    return null;
  }
  return row;
}

// حد بسيط على المحاولات: 30 طلب في الدقيقة لكل IP
const buckets = new Map();
function rateLimited(req) {
  const ip = req.socket.remoteAddress || 'x';
  const t = Date.now();
  const b = buckets.get(ip) || { count: 0, reset: t + 60000 };
  if (t > b.reset) {
    b.count = 0;
    b.reset = t + 60000;
  }
  b.count += 1;
  buckets.set(ip, b);
  return b.count > 30;
}

const CATEGORIES = [
  { slug: 'motherhood', title: 'ملاذ الأمومة' },
  { slug: 'wellness', title: 'واحة العافية' },
  { slug: 'empowerment', title: 'دروب التمكين' },
  { slug: 'crafts', title: 'شغف وحرف' },
  { slug: 'kids', title: 'أكاديمية الصغار' },
  { slug: 'souls', title: 'رواق الأرواح' },
  { slug: 'elegance', title: 'أيقونة الأناقة' },
  { slug: 'home', title: 'زوايا المنزل' },
  { slug: 'support', title: 'دعم وتساؤلات' },
];
const CAT_SLUGS = new Set(CATEGORIES.map((c) => c.slug));

const clean = (v, max) => String(v ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim().slice(0, max);
const isEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v);

// ---------- حساب المشرفة الأول ----------
(function bootstrapModerator() {
  const exists = db.prepare("SELECT id FROM users WHERE role = 'moderator' LIMIT 1").get();
  if (exists) return;
  const email = (process.env.RAQQA_MOD_EMAIL || 'mod@raqqa.local').toLowerCase();
  const password = process.env.RAQQA_MOD_PASSWORD || crypto.randomBytes(9).toString('base64url');
  db.prepare('INSERT INTO users (id,name,email,pass_hash,status,role,created) VALUES (?,?,?,?,?,?,?)').run(
    id('u'), 'إدارة رِقّة', email, hashPassword(password), 'approved', 'moderator', now()
  );
  console.log('=========================================================');
  console.log('تم إنشاء حساب المشرفة الأول:');
  console.log('  البريد:  ' + email);
  if (!process.env.RAQQA_MOD_PASSWORD) {
    console.log('  كلمة السر (تظهر مرة واحدة، غيّريها بعد الدخول): ' + password);
  } else {
    console.log('  كلمة السر: (من متغير البيئة RAQQA_MOD_PASSWORD)');
  }
  console.log('=========================================================');
})();

// ---------- API ----------
async function handleApi(req, res, url) {
  const p = url.pathname.replace(/^\/api/, '') || '/';
  const method = req.method;

  if (p === '/health') return send(res, 200, { ok: true });

  if (p === '/categories' && method === 'GET') return send(res, 200, { categories: CATEGORIES });

  if (p === '/me' && method === 'GET') {
    const u = currentUser(req);
    return send(res, 200, { user: u ? { id: u.id, name: u.name, role: u.role, status: u.status } : null });
  }

  if (p === '/register' && method === 'POST') {
    const b = await readBody(req);
    const name = clean(b.name, 40);
    const email = clean(b.email, 120).toLowerCase();
    const password = String(b.password || '');
    const city = clean(b.city, 40);
    const intro = clean(b.intro, 400);
    if (name.length < 2) return send(res, 400, { error: 'الاسم قصير جدًا.' });
    if (!isEmail(email)) return send(res, 400, { error: 'البريد الإلكتروني غير صحيح.' });
    if (password.length < 8) return send(res, 400, { error: 'كلمة السر لازم ٨ حروف على الأقل.' });
    const dup = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
    if (dup) return send(res, 409, { error: 'البريد مسجل قبل كده.' });
    db.prepare('INSERT INTO users (id,name,email,pass_hash,city,intro,status,role,created) VALUES (?,?,?,?,?,?,?,?,?)').run(
      id('u'), name, email, hashPassword(password), city, intro, 'pending', 'member', now()
    );
    return send(res, 201, { ok: true, message: 'تم إنشاء الحساب. حسابك في انتظار موافقة الإشراف، وهنبلغك على البريد.' });
  }

  if (p === '/login' && method === 'POST') {
    const b = await readBody(req);
    const email = clean(b.email, 120).toLowerCase();
    const password = String(b.password || '');
    const u = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
    if (!u || !checkPassword(password, u.pass_hash)) return send(res, 401, { error: 'البريد أو كلمة السر غلط.' });
    if (u.status !== 'approved') {
      return send(res, 403, { error: u.status === 'pending' ? 'حسابك لسه تحت المراجعة.' : 'الحساب موقوف. راسلي الإشراف.' });
    }
    const token = crypto.randomBytes(32).toString('hex');
    const expires = new Date(Date.now() + SESSION_DAYS * 86400000).toISOString();
    db.prepare('INSERT INTO sessions (token,user_id,created,expires) VALUES (?,?,?,?)').run(token, u.id, now(), expires);
    return send(res, 200, { user: { id: u.id, name: u.name, role: u.role, status: u.status } }, {
      'Set-Cookie': `${SESSION_COOKIE}=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${SESSION_DAYS * 86400}`,
    });
  }

  if (p === '/logout' && method === 'POST') {
    const token = parseCookies(req)[SESSION_COOKIE];
    if (token) db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
    return send(res, 200, { ok: true }, { 'Set-Cookie': `${SESSION_COOKIE}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0` });
  }

  if (p === '/threads' && method === 'GET') {
    const cat = url.searchParams.get('cat');
    const rows = cat && CAT_SLUGS.has(cat)
      ? db.prepare('SELECT * FROM threads WHERE deleted = 0 AND cat = ? ORDER BY pinned DESC, created DESC LIMIT 100').all(cat)
      : db.prepare('SELECT * FROM threads WHERE deleted = 0 ORDER BY pinned DESC, created DESC LIMIT 100').all();
    const count = db.prepare('SELECT thread_id, COUNT(*) AS n FROM replies WHERE deleted = 0 GROUP BY thread_id').all();
    const counts = Object.fromEntries(count.map((r) => [r.thread_id, r.n]));
    return send(res, 200, {
      threads: rows.map((t) => ({
        id: t.id, cat: t.cat, author: t.author, title: t.title, created: t.created,
        pinned: !!t.pinned, locked: !!t.locked, replies_count: counts[t.id] || 0,
      })),
    });
  }

  if (p === '/threads' && method === 'POST') {
    const u = currentUser(req);
    if (!u) return send(res, 401, { error: 'محتاجة تسجيل دخول.' });
    const b = await readBody(req);
    const cat = clean(b.cat, 30);
    const title = clean(b.title, 140);
    const body = clean(b.body, 8000);
    if (!CAT_SLUGS.has(cat)) return send(res, 400, { error: 'القسم غير صحيح.' });
    if (title.length < 5) return send(res, 400, { error: 'العنوان قصير جدًا.' });
    if (body.length < 10) return send(res, 400, { error: 'المحتوى قصير جدًا.' });
    const tid = id('t');
    db.prepare('INSERT INTO threads (id,cat,user_id,author,title,body,created) VALUES (?,?,?,?,?,?,?)').run(
      tid, cat, u.id, u.name, title, body, now()
    );
    return send(res, 201, { thread: { id: tid } });
  }

  const mThread = p.match(/^\/threads\/([A-Za-z0-9_]+)$/);
  if (mThread && method === 'GET') {
    const t = db.prepare('SELECT * FROM threads WHERE id = ? AND deleted = 0').get(mThread[1]);
    if (!t) return send(res, 404, { error: 'الموضوع مش موجود.' });
    const replies = db.prepare('SELECT * FROM replies WHERE thread_id = ? AND deleted = 0 ORDER BY created ASC LIMIT 500').all(t.id);
    return send(res, 200, {
      thread: {
        id: t.id, cat: t.cat, author: t.author, title: t.title, body: t.body, created: t.created,
        pinned: !!t.pinned, locked: !!t.locked,
        replies: replies.map((r) => ({ id: r.id, author: r.author, body: r.body, created: r.created, staff: !!r.staff })),
      },
    });
  }

  const mReply = p.match(/^\/threads\/([A-Za-z0-9_]+)\/replies$/);
  if (mReply && method === 'POST') {
    const u = currentUser(req);
    if (!u) return send(res, 401, { error: 'محتاجة تسجيل دخول.' });
    const t = db.prepare('SELECT * FROM threads WHERE id = ? AND deleted = 0').get(mReply[1]);
    if (!t) return send(res, 404, { error: 'الموضوع مش موجود.' });
    if (t.locked) return send(res, 403, { error: 'الموضوع مقفول.' });
    const b = await readBody(req);
    const body = clean(b.body, 8000);
    if (body.length < 2) return send(res, 400, { error: 'الرد قصير جدًا.' });
    const rid = id('r');
    db.prepare('INSERT INTO replies (id,thread_id,user_id,author,staff,body,created) VALUES (?,?,?,?,?,?,?)').run(
      rid, t.id, u.id, u.name, u.role === 'moderator' ? 1 : 0, body, now()
    );
    return send(res, 201, { reply: { id: rid } });
  }

  if (p === '/report' && method === 'POST') {
    const u = currentUser(req);
    if (!u) return send(res, 401, { error: 'محتاجة تسجيل دخول.' });
    const b = await readBody(req);
    const kind = b.kind === 'reply' ? 'reply' : 'thread';
    const target = clean(b.id, 40);
    const reason = clean(b.reason, 300);
    if (!target || reason.length < 3) return send(res, 400, { error: 'البلاغ ناقص.' });
    let threadId = null;
    if (kind === 'thread') threadId = target;
    else {
      const r = db.prepare('SELECT thread_id FROM replies WHERE id = ?').get(target);
      threadId = r ? r.thread_id : null;
    }
    db.prepare('INSERT INTO reports (id,kind,target_id,thread_id,user_id,reason,created) VALUES (?,?,?,?,?,?,?)').run(
      id('rep'), kind, target, threadId, u.id, reason, now()
    );
    return send(res, 201, { ok: true });
  }

  // ---- إشراف ----
  const mod = currentUser(req);
  if (p.startsWith('/mod/') && (!mod || mod.role !== 'moderator')) {
    return send(res, 403, { error: 'الصفحة دي للمشرفات بس.' });
  }
  if (p === '/mod/queue' && method === 'GET') {
    const users = db.prepare("SELECT id,name,email,city,intro,created FROM users WHERE status = 'pending' ORDER BY created ASC").all();
    const reports = db.prepare("SELECT r.*, t.title AS thread_title FROM reports r LEFT JOIN threads t ON t.id = r.thread_id WHERE r.status = 'open' ORDER BY r.created ASC").all();
    return send(res, 200, { users, reports });
  }
  const mModUser = p.match(/^\/mod\/users\/([A-Za-z0-9_]+)$/);
  if (mModUser && method === 'POST') {
    const b = await readBody(req);
    const action = b.action === 'approve' ? 'approved' : b.action === 'reject' ? 'rejected' : null;
    if (!action) return send(res, 400, { error: 'إجراء غير معروف.' });
    db.prepare('UPDATE users SET status = ? WHERE id = ?').run(action, mModUser[1]);
    return send(res, 200, { ok: true });
  }
  const mModThread = p.match(/^\/mod\/threads\/([A-Za-z0-9_]+)$/);
  if (mModThread && method === 'POST') {
    const b = await readBody(req);
    const tid = mModThread[1];
    if (b.action === 'pin') db.prepare('UPDATE threads SET pinned = 1 WHERE id = ?').run(tid);
    else if (b.action === 'unpin') db.prepare('UPDATE threads SET pinned = 0 WHERE id = ?').run(tid);
    else if (b.action === 'lock') db.prepare('UPDATE threads SET locked = 1 WHERE id = ?').run(tid);
    else if (b.action === 'unlock') db.prepare('UPDATE threads SET locked = 0 WHERE id = ?').run(tid);
    else if (b.action === 'delete') db.prepare('UPDATE threads SET deleted = 1 WHERE id = ?').run(tid);
    else return send(res, 400, { error: 'إجراء غير معروف.' });
    db.prepare("UPDATE reports SET status = 'closed' WHERE thread_id = ?").run(tid);
    return send(res, 200, { ok: true });
  }
  const mModReply = p.match(/^\/mod\/replies\/([A-Za-z0-9_]+)$/);
  if (mModReply && method === 'POST') {
    db.prepare('UPDATE replies SET deleted = 1 WHERE id = ?').run(mModReply[1]);
    return send(res, 200, { ok: true });
  }

  return send(res, 404, { error: 'مسار غير معروف.' });
}

// ---------- ملفات ثابتة ----------
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
};

function serveStatic(req, res, url) {
  let rel = decodeURIComponent(url.pathname);
  if (rel.endsWith('/')) rel += 'index.html';
  if (rel === '/') rel = '/index.html';
  const filePath = path.join(DIST, path.normalize(rel).replace(/^(\.\.[/\\])+/, ''));
  if (!filePath.startsWith(DIST)) return send(res, 403, 'Forbidden');
  let target = filePath;
  if (fs.existsSync(target) && fs.statSync(target).isDirectory()) target = path.join(target, 'index.html');
  if (!fs.existsSync(target)) {
    const notFound = path.join(DIST, '404.html');
    if (fs.existsSync(notFound)) {
      res.writeHead(404, { 'Content-Type': MIME['.html'] });
      return res.end(fs.readFileSync(notFound));
    }
    return send(res, 404, 'Not found');
  }
  const ext = path.extname(target).toLowerCase();
  const headers = { 'Content-Type': MIME[ext] || 'application/octet-stream' };
  if (ext === '.html') headers['Cache-Control'] = 'no-cache';
  else headers['Cache-Control'] = 'public, max-age=3600';
  res.writeHead(200, headers);
  fs.createReadStream(target).pipe(res);
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  if (url.pathname.startsWith('/api')) {
    if (rateLimited(req)) return send(res, 429, { error: 'محاولات كتير، استني دقيقة.' });
    try {
      return await handleApi(req, res, url);
    } catch (e) {
      if (e.message === 'too_large') return send(res, 413, { error: 'الطلب كبير جدًا.' });
      if (e.message === 'bad_json') return send(res, 400, { error: 'صيغة الطلب غير صحيحة.' });
      console.error(e);
      return send(res, 500, { error: 'خطأ في السيرفر.' });
    }
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, 'Method not allowed');
  serveStatic(req, res, url);
});

server.listen(PORT, () => {
  console.log(`خادم رِقّة شغال على http://localhost:${PORT}`);
  if (!fs.existsSync(path.join(DIST, 'index.html'))) {
    console.log('تنبيه: dist/ مش موجود. شغّل: node build.mjs');
  }
});
