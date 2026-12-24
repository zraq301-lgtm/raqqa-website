// مولّد موقع رِقّة — Node قياسي بدون أي حزم خارجية.
// التشغيل: node build.mjs            (أو SITE_URL=https://example.com node build.mjs)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const DIST = path.join(ROOT, 'dist');

const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'site.config.json'), 'utf8'));
const sections = JSON.parse(fs.readFileSync(path.join(ROOT, 'content/sections.json'), 'utf8'));
const articles = JSON.parse(fs.readFileSync(path.join(ROOT, 'content/articles.json'), 'utf8'));
const posts = JSON.parse(fs.readFileSync(path.join(ROOT, 'content/posts.json'), 'utf8'));
const videos = JSON.parse(fs.readFileSync(path.join(ROOT, 'content/videos.json'), 'utf8'));
const gallery = JSON.parse(fs.readFileSync(path.join(ROOT, 'content/gallery.json'), 'utf8'));

const SITE_URL = (process.env.SITE_URL || cfg.url || '').replace(/\/$/, '');
const today = new Date().toISOString().slice(0, 10);

// ---------- أدوات ----------
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const sectionBySlug = Object.fromEntries(sections.map((s) => [s.slug, s]));
const articleBySlug = Object.fromEntries(articles.map((a) => [a.slug, a]));

const AR_MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
function arDate(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return `${d} ${AR_MONTHS[m - 1]} ${y}`;
}

function mdToHtml(md) {
  const lines = md.split('\n');
  const out = [];
  let para = [];
  let list = [];
  const flushPara = () => {
    if (para.length) { out.push(`<p>${para.join(' ')}</p>`); para = []; }
  };
  const flushList = () => {
    if (list.length) { out.push(`<ul>${list.map((li) => `<li>${li}</li>`).join('')}</ul>`); list = []; }
  };
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) { flushPara(); flushList(); continue; }
    if (line.startsWith('## ')) { flushPara(); flushList(); out.push(`<h2>${line.slice(3)}</h2>`); continue; }
    if (line.startsWith('- ')) { flushPara(); list.push(line.slice(2)); continue; }
    if (/^\d+\.\s/.test(line)) { flushPara(); list.push(line.replace(/^\d+\.\s/, '')); continue; }
    if (line.startsWith('> ')) { flushPara(); flushList(); out.push(`<blockquote>${line.slice(2)}</blockquote>`); continue; }
    flushList();
    para.push(line);
  }
  flushPara(); flushList();
  return out.join('\n');
}

// ---------- الكروت (صور SVG) ----------
const ACCENTS = {
  pink: ['#fbe4ec', '#f3c9d9'],
  sage: ['#eaf1e6', '#d6e4cd'],
  gold: ['#fbf1dd', '#f0dcb4'],
  mauve: ['#f0e2ea', '#dcc0d1'],
  peach: ['#fdeadd', '#f6d3bb'],
  lilac: ['#efe6f2', '#dccbe4'],
  rose: ['#fbe3e6', '#f2c6cd'],
  beige: ['#f8f0e4', '#ecdfc9'],
};

function wrapTitle(title, maxChars = 26) {
  const words = title.split(/\s+/);
  const lines = [];
  let cur = '';
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w;
    if (next.length > maxChars && cur) { lines.push(cur); cur = w; } else { cur = next; }
  }
  if (cur) lines.push(cur);
  return lines.slice(0, 3);
}

function cardSvg({ title, kicker, accent = 'mauve' }) {
  const [c1, c2] = ACCENTS[accent] || ACCENTS.mauve;
  const lines = wrapTitle(title);
  const fontSize = lines.length >= 3 ? 62 : 72;
  const lineH = fontSize * 1.35;
  const startY = 400 - ((lines.length - 1) * lineH) / 2;
  const titleTspans = lines
    .map((l, i) => `<tspan x="960" y="${Math.round(startY + i * lineH)}">${esc(l)}</tspan>`)
    .join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 800" width="1200" height="800" role="img" aria-label="${esc(title)}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/>
    </linearGradient>
    <linearGradient id="gold" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#d9b866"/><stop offset="1" stop-color="#b98f3e"/>
    </linearGradient>
    <radialGradient id="glow" cx="0.2" cy="0.15" r="0.75">
      <stop offset="0" stop-color="#ffffff" stop-opacity="0.85"/><stop offset="1" stop-color="#ffffff" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="1200" height="800" fill="url(#bg)"/>
  <rect width="1200" height="800" fill="url(#glow)"/>
  <circle cx="140" cy="120" r="190" fill="#ffffff" opacity="0.35"/>
  <circle cx="1080" cy="700" r="230" fill="#ffffff" opacity="0.22"/>
  <path d="M0 620 C 260 560, 420 700, 700 640 S 1080 540, 1200 600 L1200 800 L0 800 Z" fill="#ffffff" opacity="0.35"/>
  <g transform="translate(120,150)" fill="none" stroke="url(#gold)" stroke-width="3">
    <circle r="34"/><circle r="20" opacity="0.6"/>
  </g>
  <text x="1120" y="150" text-anchor="end" font-family="Segoe UI, Tahoma, sans-serif" font-size="28" fill="#8a6a4a" letter-spacing="2">${esc(kicker)}</text>
  <text text-anchor="end" font-family="Segoe UI, Tahoma, Arial, sans-serif" font-size="${fontSize}" font-weight="700" fill="#3a2a33">${titleTspans}</text>
  <g transform="translate(90,700)">
    <rect x="0" y="-42" width="6" height="56" rx="3" fill="url(#gold)"/>
    <text x="24" y="-12" font-family="Segoe UI, Tahoma, sans-serif" font-size="30" font-weight="700" fill="#5d3d50">${esc(cfg.name)}</text>
    <text x="24" y="22" font-family="Segoe UI, Tahoma, sans-serif" font-size="22" fill="#7d6373">${esc(cfg.tagline)}</text>
  </g>
</svg>`;
}

// ---------- الأيقونات ----------
const ICONS = {
  heart: '<path d="M12 20s-7-4.6-7-9.2A4.1 4.1 0 0 1 12 8a4.1 4.1 0 0 1 7 2.8C19 15.4 12 20 12 20z"/>',
  leaf: '<path d="M5 19c0-8 5-13 14-13 0 9-5 13-14 13z"/><path d="M5 19c3-4 6-6 10-8"/>',
  compass: '<circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>',
  spool: '<circle cx="12" cy="12" r="8"/><path d="M8 8h8M8 16h8M12 4v16"/>',
  star: '<path d="M12 4l2.4 5.2 5.6.7-4.1 3.9 1 5.6L12 16.8 7.1 19.4l1-5.6L4 9.9l5.6-.7z"/>',
  arch: '<path d="M5 20V11a7 7 0 0 1 14 0v9"/><path d="M9 20v-9a3 3 0 0 1 6 0v9"/>',
  veil: '<path d="M12 3c5 0 8 3.6 8 8 0 4.4-3.6 8-8 10-4.4-2-8-5.6-8-10 0-4.4 3-8 8-8z"/><path d="M8 11c2.7 1.6 5.3 1.6 8 0"/>',
  pot: '<path d="M5 10h14v6a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4z"/><path d="M3 10h18M9 6c0-1 1-2 3-2s3 1 3 2"/>',
  play: '<circle cx="12" cy="12" r="9"/><path d="M10 8.5l6 3.5-6 3.5z"/>',
  chat: '<path d="M4 6h16v10H9l-5 4z"/>',
  book: '<path d="M5 5h6a3 3 0 0 1 3 3v11a2.5 2.5 0 0 0-2.5-2.5H5z"/><path d="M19 5h-2a3 3 0 0 0-3 3v11a2.5 2.5 0 0 1 2.5-2.5H19z"/>',
  image: '<rect x="4" y="5" width="16" height="14" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="M5 17l4.5-4.5 3 3L16 12l3 3"/>',
};
const icon = (name, cls = 'ico') => `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ICONS.heart}</svg>`;

const LOGO = `<svg class="logo" viewBox="0 0 48 48" aria-hidden="true">
  <defs><linearGradient id="lg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#d9b866"/><stop offset="1" stop-color="#b07595"/></linearGradient></defs>
  <path d="M8 10h32v20a6 6 0 0 1-6 6H22l-9 6v-6H8a2 2 0 0 1-2-2V12a2 2 0 0 1 2-2z" fill="url(#lg)" opacity="0.18"/>
  <path d="M8 10h32v20a6 6 0 0 1-6 6H22l-9 6v-6H8a2 2 0 0 1-2-2V12a2 2 0 0 1 2-2z" fill="none" stroke="url(#lg)" stroke-width="2.4"/>
  <path d="M24 30s-7-4.4-7-9a3.8 3.8 0 0 1 7-2.2A3.8 3.8 0 0 1 31 21c0 4.6-7 9-7 9z" fill="#c26a8f"/>
  <path d="M17 15c2-3 5-4 8-3-1 3-3 5-6 5.5" fill="none" stroke="#7fa06a" stroke-width="2"/>
</svg>`;

// ---------- التخطيط ----------
const NAV = [
  { href: 'index.html', label: 'الرئيسية', key: 'home' },
  { href: 'articles/index.html', label: 'المقالات', key: 'articles' },
  { href: 'posts/index.html', label: 'البوستات', key: 'posts' },
  { href: 'videos/index.html', label: 'الفيديوهات', key: 'videos' },
  { href: 'gallery/index.html', label: 'الصور', key: 'gallery' },
  { href: 'forum/index.html', label: 'المنتدى', key: 'forum' },
  { href: 'about.html', label: 'عن التطبيق', key: 'about' },
];

function layout({ prefix = '', title, description, content, active = '', bodyClass = '', extraScript = '' }) {
  const navHtml = NAV.map(
    (n) => `<a href="${prefix}${n.href}"${n.key === active ? ' class="active" aria-current="page"' : ''}>${n.label}</a>`
  ).join('');
  const fullTitle = title ? `${title} | ${cfg.name}` : `${cfg.name} — ${cfg.tagline}`;
  return `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(fullTitle)}</title>
<meta name="description" content="${esc(description || cfg.description)}">
<meta name="theme-color" content="${cfg.themeColor}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="${esc(cfg.name)}">
<meta property="og:title" content="${esc(fullTitle)}">
<meta property="og:description" content="${esc(description || cfg.description)}">
${SITE_URL ? `<meta property="og:image" content="${SITE_URL}/assets/cards/og.svg">` : ''}
<link rel="icon" href="${prefix}favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="${prefix}assets/theme.css">
</head>
<body class="${bodyClass}">
<a class="skip" href="#main">تخطي إلى المحتوى</a>
<header class="topbar">
  <div class="wrap topbar-inner">
    <a class="brand" href="${prefix}index.html">${LOGO}<span class="brand-text"><strong>${esc(cfg.name)}</strong><small>${esc(cfg.tagline)}</small></span></a>
    <button class="nav-toggle" aria-expanded="false" aria-controls="mainnav">القائمة</button>
    <nav id="mainnav" class="mainnav" aria-label="التنقل الرئيسي">${navHtml}</nav>
    <a class="btn btn-small btn-play" href="${esc(cfg.playUrl)}" rel="noopener">حمّل التطبيق</a>
  </div>
</header>
<main id="main">
${content}
</main>
<footer class="site-footer">
  <div class="wrap footer-grid">
    <div>
      <a class="brand brand-footer" href="${prefix}index.html">${LOGO}<span class="brand-text"><strong>${esc(cfg.name)}</strong><small>${esc(cfg.tagline)}</small></span></a>
      <p class="muted">${esc(cfg.shortDescription)}</p>
      <a class="btn btn-play" href="${esc(cfg.playUrl)}" rel="noopener">${icon('play')} التطبيق على Google Play</a>
    </div>
    <div>
      <h3>الأقسام</h3>
      <ul class="plain">
        ${sections.slice(0, 6).map((s) => `<li><a href="${prefix}sections/${s.slug}.html">${esc(s.title)}</a></li>`).join('')}
      </ul>
    </div>
    <div>
      <h3>الموقع</h3>
      <ul class="plain">
        <li><a href="${prefix}articles/index.html">كل المقالات</a></li>
        <li><a href="${prefix}forum/index.html">${esc(cfg.forumName)}</a></li>
        <li><a href="${prefix}about.html">عن التطبيق</a></li>
        <li><a href="${prefix}privacy.html">سياسة الخصوصية</a></li>
        <li><a href="${prefix}terms.html">شروط الاستخدام</a></li>
        <li><a href="${prefix}contact.html">تواصل معنا</a></li>
      </ul>
    </div>
  </div>
  <div class="wrap footer-bottom">
    <p class="muted">© ${new Date().getFullYear()} ${esc(cfg.name)}. المحتوى للمعلومات العامة وليس بديلاً عن استشارة الطبيب أو المتخصص.</p>
  </div>
</footer>
<script src="${prefix}assets/site.js" defer></script>
${extraScript}
</body>
</html>`;
}

// ---------- مكوّنات ----------
function articleCard(a, prefix) {
  const s = sectionBySlug[a.section];
  return `<article class="card">
  <a class="card-media" href="${prefix}articles/${a.slug}.html">
    <img src="${prefix}assets/cards/${a.slug}.svg" alt="كارت مقال: ${esc(a.title)}" loading="lazy" width="1200" height="800">
  </a>
  <div class="card-body">
    <a class="chip chip-${s.accent}" href="${prefix}sections/${s.slug}.html">${esc(s.title)}</a>
    <h3><a href="${prefix}articles/${a.slug}.html">${esc(a.title)}</a></h3>
    <p>${esc(a.excerpt)}</p>
    <div class="meta"><span>${arDate(a.date)}</span><span>${a.readingMinutes} دقائق قراءة</span></div>
  </div>
</article>`;
}

function sectionTile(s, prefix) {
  return `<a class="tile tile-${s.accent}" href="${prefix}sections/${s.slug}.html">
  <span class="tile-ico">${icon(s.icon)}</span>
  <strong>${esc(s.title)}</strong>
  <span class="tile-sum">${esc(s.summary)}</span>
</a>`;
}

// ---------- الصفحات ----------
function write(rel, html) {
  const p = path.join(DIST, rel);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, html);
}

function pageIndex() {
  const featured = articles.slice(0, 3);
  const latestPosts = posts.slice(0, 4);
  const content = `
<section class="hero">
  <div class="wrap hero-inner">
    <div class="hero-copy">
      <span class="eyebrow">الموقع الرسمي لتطبيق ${esc(cfg.name)}</span>
      <h1>${esc(cfg.name)}، <span class="grad">أنوثة وتمكين</span></h1>
      <p class="lead">${esc(cfg.shortDescription)} تطبيق عربي بالكامل للمرأة: صحتك، أمومتك، عافيتك ومهاراتك، بمحتوى محترم ومصادر واضحة.</p>
      <div class="hero-actions">
        <a class="btn btn-play" href="${esc(cfg.playUrl)}" rel="noopener">${icon('play')} حمّلي التطبيق من Google Play</a>
        <a class="btn btn-ghost" href="articles/index.html">اقرئي المقالات</a>
      </div>
      <ul class="hero-points">
        <li>${icon('book')} مقالات موثوقة بمصادر</li>
        <li>${icon('chat')} منتدى نسائي بإشراف</li>
        <li>${icon('play')} فيديوهات ودروس عملية</li>
      </ul>
    </div>
    <div class="hero-art" aria-hidden="true">
      <div class="phone">
        <div class="phone-top"></div>
        <div class="phone-body">
          <span class="pill">ملاذ الأمومة</span>
          <span class="pill">واحة العافية</span>
          <span class="pill">دروب التمكين</span>
          <span class="pill">شغف وحرف</span>
          <span class="pill">أكاديمية الصغار</span>
          <span class="pill">رواق الأرواح</span>
        </div>
      </div>
      <div class="blob blob-1"></div>
      <div class="blob blob-2"></div>
    </div>
  </div>
</section>

<section class="band">
  <div class="wrap">
    <div class="band-head">
      <h2>أقسام الموقع</h2>
      <a class="link-more" href="articles/index.html">كل المقالات ←</a>
    </div>
    <div class="tiles">
      ${sections.map((s) => sectionTile(s, '')).join('')}
    </div>
  </div>
</section>

<section class="wrap section">
  <div class="band-head"><h2>مقالات مختارة</h2><a class="link-more" href="articles/index.html">المزيد ←</a></div>
  <div class="grid-3">
    ${featured.map((a) => articleCard(a, '')).join('')}
  </div>
</section>

<section class="band band-soft">
  <div class="wrap">
    <div class="band-head"><h2>آخر البوستات</h2><a class="link-more" href="posts/index.html">كل البوستات ←</a></div>
    <div class="posts-strip">
      ${latestPosts
        .map((p) => {
          const s = sectionBySlug[p.section];
          return `<article class="post">
        <a class="chip chip-${s.accent}" href="sections/${s.slug}.html">${esc(s.title)}</a>
        <p>${esc(p.text)}</p>
        <div class="meta"><span>${arDate(p.date)}</span>${p.article ? `<a href="articles/${p.article}.html">اقرئي المقال</a>` : ''}</div>
      </article>`;
        })
        .join('')}
    </div>
  </div>
</section>

<section class="wrap section">
  <div class="band-head"><h2>مكتبة الفيديوهات</h2><a class="link-more" href="videos/index.html">كل الفيديوهات ←</a></div>
  <div class="grid-3">
    ${videos
      .slice(0, 3)
      .map(
        (v) => `<article class="video-card">
      <span class="video-ico">${icon('play')}</span>
      <h3>${esc(v.title)}</h3>
      <p>${esc(v.summary)}</p>
      <div class="meta"><span>${esc(v.speaker)}</span><span>داخل التطبيق</span></div>
    </article>`
      )
      .join('')}
  </div>
</section>

<section class="wrap section forum-cta">
  <div class="forum-cta-inner">
    <div>
      <h2>${esc(cfg.forumName)}</h2>
      <p>${esc(cfg.forumTagline)}</p>
    </div>
    <a class="btn btn-primary" href="forum/index.html">دخول المنتدى</a>
  </div>
</section>

<section class="wrap section app-block">
  <div class="app-block-inner">
    <div>
      <span class="eyebrow">تطبيق ${esc(cfg.name)}</span>
      <h2>كل حاجة في مكان واحد</h2>
      <p>عشر تبويبات في التطبيق: ملاذ الأمومة، واحة العافية، دروب التمكين، شغف وحرف، أكاديمية الصغار، رواق الأرواح، أيقونة الأناقة، فنون الطهي وزوايا المنزل، مكتبة الفيديوهات، وجولات ٣٦٠ للاسترخاء.</p>
      <ul class="plain check">
        <li>عربي بالكامل، من غير ترجمة.</li>
        <li>محتوى محترم بعيد عن الإسفاف.</li>
        <li>مصادر واضحة في المقالات الصحية.</li>
        <li>تحديثات ومحتوى جديد باستمرار.</li>
      </ul>
      <a class="btn btn-play" href="${esc(cfg.playUrl)}" rel="noopener">${icon('play')} صفحة التطبيق على Google Play</a>
    </div>
    <div class="app-shot" aria-hidden="true">
      <div class="shot shot-1"></div><div class="shot shot-2"></div><div class="shot shot-3"></div>
    </div>
  </div>
</section>
`;
  write('index.html', layout({ title: '', description: cfg.description, content, active: 'home' }));
}

function pageSections() {
  for (const s of sections) {
    const list = articles.filter((a) => a.section === s.slug);
    const content = `
<section class="page-head accent-${s.accent}">
  <div class="wrap">
    <span class="eyebrow">${esc(cfg.name)}</span>
    <h1>${esc(s.title)}</h1>
    <p class="lead">${esc(s.summary)}</p>
  </div>
</section>
<section class="wrap section">
  ${list.length ? `<div class="grid-3">${list.map((a) => articleCard(a, '../')).join('')}</div>` : '<p class="muted">لسه في مقالات بتتجهز في القسم ده.</p>'}
</section>`;
    write(`sections/${s.slug}.html`, layout({ prefix: '../', title: s.title, description: s.summary, content, active: '' }));
  }
}

function pageArticles() {
  const chips = sections
    .map((s) => `<button class="filter" data-filter="${s.slug}">${esc(s.title)}</button>`)
    .join('');
  const content = `
<section class="page-head">
  <div class="wrap">
    <h1>المقالات</h1>
    <p class="lead">مقالات مكتوبة بالعربي، بمصادر واضحة في المواضيع الصحية، ولغة هادية في الباقي.</p>
    <div class="filters">
      <button class="filter active" data-filter="all">الكل</button>
      ${chips}
    </div>
  </div>
</section>
<section class="wrap section">
  <div class="grid-3" id="articles-grid">
    ${articles.map((a) => `<div class="grid-item" data-section="${a.section}">${articleCard(a, '../')}</div>`).join('')}
  </div>
  <p class="muted small">المحتوى للمعلومات العامة، وليس بديلاً عن استشارة الطبيب.</p>
</section>`;
  write('articles/index.html', layout({ prefix: '../', title: 'المقالات', description: 'مقالات رِقّة في الصحة والأمومة والمهارات.', content, active: 'articles' }));
}

function pageArticlePages() {
  for (const a of articles) {
    const s = sectionBySlug[a.section];
    const related = articles.filter((x) => x.section === a.section && x.slug !== a.slug).slice(0, 2);
    const sources = a.sources && a.sources.length
      ? `<div class="sources"><h3>المصادر</h3><ul class="plain">${a.sources
          .map((src) => `<li><a href="${esc(src.url)}" rel="noopener nofollow" target="_blank">${esc(src.label)}</a></li>`)
          .join('')}</ul></div>`
      : '';
    const content = `
<article class="article">
  <div class="wrap article-wrap">
    <nav class="crumbs"><a href="../index.html">الرئيسية</a> / <a href="index.html">المقالات</a> / <a href="../sections/${s.slug}.html">${esc(s.title)}</a></nav>
    <header class="article-head">
      <a class="chip chip-${s.accent}" href="../sections/${s.slug}.html">${esc(s.title)}</a>
      <h1>${esc(a.title)}</h1>
      <p class="lead">${esc(a.excerpt)}</p>
      <div class="meta"><span>${arDate(a.date)}</span><span>${a.readingMinutes} دقائق قراءة</span></div>
    </header>
    <figure class="article-cover">
      <img src="../assets/cards/${a.slug}.svg" alt="كارت مقال: ${esc(a.title)}" width="1200" height="800">
    </figure>
    <div class="prose">
      ${mdToHtml(a.body)}
    </div>
    <div class="disclaimer">${esc(cfg.name)} بتقدم معلومات عامة للتوعية، وليست بديلاً عن تشخيص أو استشارة طبيب أو متخصص.</div>
    ${sources}
    <div class="share">
      <span>شاركي المقال:</span>
      <button class="btn btn-small" data-copy="${esc((SITE_URL || '') + '/articles/' + a.slug + '.html')}">نسخ الرابط</button>
    </div>
    ${
      related.length
        ? `<section class="section"><h2>مقالات قريبة</h2><div class="grid-2">${related
            .map((r) => articleCard(r, '../'))
            .join('')}</div></section>`
        : ''
    }
  </div>
</article>`;
    write(`articles/${a.slug}.html`, layout({ prefix: '../', title: a.title, description: a.excerpt, content, active: 'articles' }));
  }
}

function pagePosts() {
  const content = `
<section class="page-head">
  <div class="wrap">
    <h1>البوستات</h1>
    <p class="lead">كلام قصير ينفع تشاركيه، كل بوست مربوط بمقال في الموقع.</p>
  </div>
</section>
<section class="wrap section">
  <div class="posts-list">
    ${posts
      .map((p) => {
        const s = sectionBySlug[p.section];
        return `<article class="post post-wide">
      <a class="chip chip-${s.accent}" href="../sections/${s.slug}.html">${esc(s.title)}</a>
      <p>${esc(p.text)}</p>
      <div class="meta"><span>${arDate(p.date)}</span>${p.article ? `<a href="../articles/${p.article}.html">المقال الكامل ←</a>` : ''}</div>
    </article>`;
      })
      .join('')}
  </div>
</section>`;
  write('posts/index.html', layout({ prefix: '../', title: 'البوستات', description: 'بوستات رِقّة القصيرة.', content, active: 'posts' }));
}

function pageVideos() {
  const content = `
<section class="page-head">
  <div class="wrap">
    <h1>الفيديوهات</h1>
    <p class="lead">مكتبة الفيديوهات في تطبيق ${esc(cfg.name)}: حلقات توعوية ودروس عملية. المشاهدة الكاملة داخل التطبيق.</p>
  </div>
</section>
<section class="wrap section">
  <div class="grid-3">
    ${videos
      .map((v) => {
        const s = sectionBySlug[v.section];
        return `<article class="video-card">
      <span class="video-ico">${icon('play')}</span>
      <a class="chip chip-${s.accent}" href="../sections/${s.slug}.html">${esc(s.title)}</a>
      <h3>${esc(v.title)}</h3>
      <p>${esc(v.summary)}</p>
      <div class="meta"><span>${esc(v.speaker)}</span>${v.note ? `<span>${esc(v.note)}</span>` : '<span>داخل التطبيق</span>'}</div>
      <a class="btn btn-small btn-ghost" href="${esc(cfg.playUrl)}" rel="noopener">شاهدي في التطبيق</a>
    </article>`;
      })
      .join('')}
  </div>
</section>`;
  write('videos/index.html', layout({ prefix: '../', title: 'الفيديوهات', description: 'مكتبة فيديوهات تطبيق رِقّة.', content, active: 'videos' }));
}

function pageGallery() {
  const content = `
<section class="page-head">
  <div class="wrap">
    <h1>الصور</h1>
    <p class="lead">كروت ${esc(cfg.name)} الجاهزة للمشاركة، بنفس هوية التطبيق. اضغطي على أي كارت للوصول للمقال.</p>
  </div>
</section>
<section class="wrap section">
  <div class="grid-3">
    ${gallery
      .map((g) => {
        const a = articleBySlug[g.article];
        if (!a) return '';
        const s = sectionBySlug[a.section];
        return `<figure class="gallery-item">
      <a href="../articles/${a.slug}.html"><img src="../assets/cards/${a.slug}.svg" alt="${esc(g.title)}" loading="lazy" width="1200" height="800"></a>
      <figcaption><span class="chip chip-${s.accent}">${esc(s.title)}</span><span class="muted small">${esc(g.note)}</span></figcaption>
    </figure>`;
      })
      .join('')}
  </div>
</section>`;
  write('gallery/index.html', layout({ prefix: '../', title: 'الصور', description: 'كروت رِقّة للمشاركة.', content, active: 'gallery' }));
}

function pageAbout() {
  const content = `
<section class="page-head">
  <div class="wrap">
    <h1>عن تطبيق ${esc(cfg.name)}</h1>
    <p class="lead">${esc(cfg.description)}</p>
  </div>
</section>
<section class="wrap section prose narrow">
  <h2>إيه اللي جوه التطبيق</h2>
  <ul>
    ${sections.map((s) => `<li><strong>${esc(s.title)}</strong>: ${esc(s.summary)}</li>`).join('')}
  </ul>
  <h2>مكتبة الفيديوهات</h2>
  <p>حلقات توعوية مع د. هالة سمير، مقسّمة على تخصصات: ملاذ الروح، نور وبصيرة، جسدك أمانة، وأسرار الفراش. المشاهدة داخل التطبيق.</p>
  <h2>عالم ${esc(cfg.name)}</h2>
  <p>أكتر من ٨٠ جولة ٣٦٠ درجة للاسترخاء: شلالات، جبال، وصحراء وادي رم. تلبسي السماعة وتخرجي من يومك دقايق.</p>
  <h2>ليه ${esc(cfg.name)}</h2>
  <ul>
    <li>عربي بالكامل، من غير ترجمة.</li>
    <li>محتوى محترم وبعيد عن الإسفاف.</li>
    <li>شغال من غير تعقيد وسريع في التحميل.</li>
    <li>محتوى جديد بيضاف باستمرار.</li>
  </ul>
  <div class="callout">
    <p>التطبيق متاح على Google Play.</p>
    <a class="btn btn-play" href="${esc(cfg.playUrl)}" rel="noopener">${icon('play')} صفحة التطبيق</a>
  </div>
  <p class="muted small">هذا الموقع هو الموقع الرسمي للتطبيق، وفيه مقالات وبوستات وصور وفيديوهات ومنتدى نسائي.</p>
</section>`;
  write('about.html', layout({ title: 'عن التطبيق', description: cfg.description, content, active: 'about' }));
}

function pagePrivacy() {
  const content = `
<section class="page-head">
  <div class="wrap"><h1>سياسة الخصوصية</h1><p class="lead">آخر تحديث: ${arDate(today)}</p></div>
</section>
<section class="wrap section prose narrow">
  <p>سياسة الخصوصية دي بتشرح إزاي موقع ${esc(cfg.name)} وتطبيق ${esc(cfg.name)} بيتعاملوا مع بياناتك. باستخدامك الموقع أو التطبيق، إنتي موافقة على اللي مكتوب هنا.</p>

  <h2>١. بيانات بنجمعها</h2>
  <ul>
    <li><strong>المنتدى:</strong> الاسم أو الكنية، البريد الإلكتروني، وكلمة سر مشفرة. مش بنخزن كلمة السر كنص مقروء.</li>
    <li><strong>المحتوى اللي بتكتبيه:</strong> المواضيع والردود اللي بتكتبيها في المنتدى.</li>
    <li><strong>بيانات تقنية:</strong> عنوان IP ووقت الزيارة ونوع المتصفح، لأغراض الأمان ومنع الإساءة.</li>
    <li><strong>التطبيق:</strong> بيانات الجهاز الأساسية اللازمة للتشغيل والإشعارات، حسب ما هو معلن في صفحة التطبيق على Google Play.</li>
  </ul>

  <h2>٢. استخدام البيانات</h2>
  <ul>
    <li>تشغيل الموقع والمنتدى والرد على طلباتك.</li>
    <li>حماية المجتمع من الإساءة والسبام، ومتابعة الشكاوى.</li>
    <li>تحسين المحتوى ومعرفة الأقسام الأكثر استخدامًا.</li>
  </ul>

  <h2>٣. الإعلانات</h2>
  <p>التطبيق بيحتوي على إعلانات من شبكات إعلانية (مثل Google AdMob). الشبكات دي ممكن تستخدم معرّفات الجهاز لعرض إعلانات مناسبة. تقدر تتحكم في الإعلانات المخصصة من إعدادات Google في جهازك.</p>

  <h2>٤. المشاركة مع أطراف تالتة</h2>
  <p>مش بنبيع بياناتك. المشاركة بتقتصر على مزوّدي الخدمات اللازمين لتشغيل الموقع (استضافة، إعلانات، أدوات أمان)، أو لو القانون بيفرض ده.</p>

  <h2>٥. المنتدى وخصوصية المشاركات</h2>
  <p>المواضيع والردود في المنتدى ظاهرة لكل العضوات المسجلات. من فضلك متكتبيش بيانات شخصية حساسة (رقم قومي، عنوان تفصيلي، أرقام بنكية). الإشراف بيراجع الشكاوى ويقدر يحذف المحتوى المخالف.</p>

  <h2>٦. الاحتفاظ بالبيانات وحذفها</h2>
  <p>بنحتفظ ببيانات الحساب طالما الحساب موجود. تقدري تطلبي حذف حسابك ومحتواك بالتواصل معانا، وهننفذ الحذف في مدة معقولة، ما عدا البيانات اللي القانون بيفرض الاحتفاظ بيها.</p>

  <h2>٧. الأطفال</h2>
  <p>الموقع والمنتدى مخصصين للبالغين. المحتوى الخاص بالأطفال في التطبيق (أكاديمية الصغار) موجّه للأم لتستخدمه مع طفلها، ومش بيجمع بيانات من الأطفال.</p>

  <h2>٨. أمان البيانات</h2>
  <p>بنستخدم اتصال مشفر (HTTPS)، وتخزين كلمات السر بصيغة مشفرة، وحدود على عدد المحاولات. مع ذلك، مفيش نظام على الإنترنت آمن بنسبة ١٠٠٪.</p>

  <h2>٩. تغييرات على السياسة</h2>
  <p>لو السياسة اتغيرت، هنحدّث التاريخ في أعلى الصفحة. الاستخدام بعد التحديث يعتبر موافقة على النسخة الجديدة.</p>

  <h2>١٠. التواصل</h2>
  <p>لأي سؤال عن الخصوصية أو طلب حذف بيانات: <a href="mailto:${esc(cfg.supportEmail)}">${esc(cfg.supportEmail)}</a>.</p>
</section>`;
  write('privacy.html', layout({ title: 'سياسة الخصوصية', description: 'سياسة خصوصية موقع وتطبيق رِقّة.', content, active: '' }));
}

function pageTerms() {
  const content = `
<section class="page-head">
  <div class="wrap"><h1>شروط الاستخدام</h1><p class="lead">آخر تحديث: ${arDate(today)}</p></div>
</section>
<section class="wrap section prose narrow">
  <p>باستخدامك موقع ${esc(cfg.name)} أو منتداه، إنتي موافقة على الشروط دي. لو مش موافقة، من فضلك متستخدميش الموقع.</p>

  <h2>١. طبيعة المحتوى</h2>
  <p>المحتوى في الموقع والتطبيق للتوعية والمعلومات العامة. مش بديل عن استشارة طبيب أو متخصص، ومفيش بينّا علاقة طبيب ومريض من خلال الموقع.</p>

  <h2>٢. حساب المنتدى</h2>
  <ul>
    <li>المنتدى للنساء فقط، والتسجيل بيتطلب بيانات صحيحة.</li>
    <li>الحساب شخصي، وممنوع مشاركة كلمة السر مع حد تاني.</li>
    <li>الإدارة تقدر ترفض أو توقف أي حساب مخالف.</li>
  </ul>

  <h2>٣. قواعد النشر</h2>
  <ul>
    <li>ممنوع الإساءة، السب، التهديد، أو التنمّر.</li>
    <li>ممنوع نشر بيانات شخصية لطرف تاني من غير إذنه.</li>
    <li>ممنوع السبام، الإعلانات، أو الروابط المشبوهة.</li>
    <li>ممنوع نشر محتوى جنسي صريح أو محتوى مخالف للقانون.</li>
    <li>المواضيع الطبية تُكتب كتجارب شخصية أو أسئلة، مش كتشخيص أو وصفة علاج.</li>
  </ul>

  <h2>٤. ملكية المحتوى</h2>
  <p>محتوى الموقع والتطبيق (النصوص والتصميم والصور) ملك لـ${esc(cfg.name)}، وممنوع نسخه أو إعادة نشره تجاريًا من غير إذن. المحتوى اللي بتكتبيه في المنتدى بيفضل ملكك، وإنتي بتدينا ترخيص لعرضه داخل المنتدى.</p>

  <h2>٥. الإشراف والحذف</h2>
  <p>الإدارة بتراجع الشكاوى وتقدر تحذف أو تعدّل أي محتوى مخالف، وتوقف الحساب المخالف بدون إشعار مسبق في الحالات الجسيمة.</p>

  <h2>٦. حدود المسؤولية</h2>
  <p>بنحاول إن المعلومات تكون دقيقة ومحدّثة، لكن مش بنضمن خلوها من الأخطاء. القرارات الصحية أو الشخصية مسؤوليتك مع متخصصك.</p>

  <h2>٧. التغييرات</h2>
  <p>ممكن نحدّث الشروط من وقت للتاني، والتاريخ في أعلى الصفحة بيتغير مع كل تحديث.</p>

  <h2>٨. التواصل</h2>
  <p>لأي سؤال عن الشروط: <a href="mailto:${esc(cfg.supportEmail)}">${esc(cfg.supportEmail)}</a>.</p>
</section>`;
  write('terms.html', layout({ title: 'شروط الاستخدام', description: 'شروط استخدام موقع ومنتدى رِقّة.', content, active: '' }));
}

function pageContact() {
  const content = `
<section class="page-head">
  <div class="wrap"><h1>تواصل معنا</h1><p class="lead">سؤال، ملاحظة، شكوى، أو طلب حذف بيانات؟ اكتبيلنا.</p></div>
</section>
<section class="wrap section narrow">
  <div class="callout">
    <p>البريد الرسمي للدعم: <a href="mailto:${esc(cfg.supportEmail)}">${esc(cfg.supportEmail)}</a></p>
    <p class="muted small">هنرد في أقرب وقت ممكن. لو شكوى في المنتدى، اكتبي اسم الموضوع ورابطه.</p>
  </div>
  <div class="callout">
    <p>التطبيق على Google Play:</p>
    <a class="btn btn-play" href="${esc(cfg.playUrl)}" rel="noopener">${icon('play')} صفحة التطبيق</a>
  </div>
</section>`;
  write('contact.html', layout({ title: 'تواصل معنا', description: 'التواصل مع فريق رِقّة.', content, active: '' }));
}

function page404() {
  const content = `
<section class="page-head">
  <div class="wrap"><h1>الصفحة مش موجودة</h1><p class="lead">الرابط قديم أو مكتوب غلط.</p></div>
</section>
<section class="wrap section">
  <a class="btn btn-primary" href="${SITE_URL ? SITE_URL + '/' : '/index.html'}">رجوع للرئيسية</a>
</section>`;
  write('404.html', layout({ title: '٤٠٤', description: 'الصفحة غير موجودة.', content, active: '' }));
}

function pageForum() {
  const content = `
<section class="page-head">
  <div class="wrap">
    <h1>${esc(cfg.forumName)}</h1>
    <p class="lead">${esc(cfg.forumTagline)}</p>
  </div>
</section>
<section class="wrap section">
  <div id="forum-root" data-demo="true">
    <noscript>المنتدى محتاج JavaScript. فعّليه في المتصفح عشان تقدري تدخلي.</noscript>
  </div>
</section>`;
  write('forum/index.html', layout({ prefix: '../', title: cfg.forumName, description: cfg.forumTagline, content, active: 'forum', bodyClass: 'forum-page', extraScript: '<script src="../assets/forum.js" defer></script>' }));
}

function staticAssets() {
  // app-ads.txt
  const ads = [
    `google.com, ${cfg.admobPublisherId}, DIRECT, ${cfg.admobCertAuthorityId}`,
    ...(cfg.extraAppAdsLines || []),
  ].join('\n');
  fs.writeFileSync(path.join(DIST, 'app-ads.txt'), ads + '\n');

  // robots.txt
  const robots = ['User-agent: *', 'Allow: /', 'Disallow: /api/', SITE_URL ? `Sitemap: ${SITE_URL}/sitemap.xml` : '']
    .filter(Boolean)
    .join('\n');
  fs.writeFileSync(path.join(DIST, 'robots.txt'), robots + '\n');

  // sitemap.xml
  if (SITE_URL) {
    const urls = [
      '/',
      '/articles/',
      '/posts/',
      '/videos/',
      '/gallery/',
      '/forum/',
      '/about.html',
      '/privacy.html',
      '/terms.html',
      '/contact.html',
      ...sections.map((s) => `/sections/${s.slug}.html`),
      ...articles.map((a) => `/articles/${a.slug}.html`),
    ];
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => `  <url><loc>${SITE_URL}${u}</loc><changefreq>weekly</changefreq></url>`).join('\n')}
</urlset>`;
    fs.writeFileSync(path.join(DIST, 'sitemap.xml'), xml + '\n');
  }

  // favicon + og image
  fs.writeFileSync(path.join(DIST, 'favicon.svg'), LOGO.replace('class="logo"', 'width="48" height="48"'));
  fs.mkdirSync(path.join(DIST, 'assets/cards'), { recursive: true });
  fs.writeFileSync(path.join(DIST, 'assets/cards/og.svg'), cardSvg({ title: `${cfg.name} — ${cfg.tagline}`, kicker: 'الموقع الرسمي للتطبيق', accent: 'mauve' }));

  // GitHub Pages: منع Jekyll
  fs.writeFileSync(path.join(DIST, '.nojekyll'), '');

  // manifest
  fs.writeFileSync(
    path.join(DIST, 'manifest.webmanifest'),
    JSON.stringify(
      {
        name: `${cfg.name} — ${cfg.tagline}`,
        short_name: cfg.name,
        lang: 'ar',
        dir: 'rtl',
        start_url: SITE_URL ? SITE_URL + '/' : './',
        scope: SITE_URL ? SITE_URL + '/' : './',
        display: 'standalone',
        background_color: '#fffdfb',
        theme_color: cfg.themeColor,
        icons: [{ src: SITE_URL ? SITE_URL + '/favicon.svg' : 'favicon.svg', sizes: 'any', type: 'image/svg+xml' }],
      },
      null,
      2
    )
  );

  // assets
  fs.mkdirSync(path.join(DIST, 'assets'), { recursive: true });
  for (const f of ['theme.css', 'site.js', 'forum.js']) {
    fs.copyFileSync(path.join(ROOT, 'src', f), path.join(DIST, 'assets', f));
  }

  // cards
  for (const a of articles) {
    const s = sectionBySlug[a.section];
    fs.writeFileSync(path.join(DIST, 'assets/cards', `${a.slug}.svg`), cardSvg({ title: a.title, kicker: s.title, accent: s.accent }));
  }
}

// ---------- تشغيل ----------
fs.rmSync(DIST, { recursive: true, force: true });
fs.mkdirSync(DIST, { recursive: true });
staticAssets();
pageIndex();
pageSections();
pageArticles();
pageArticlePages();
pagePosts();
pageVideos();
pageGallery();
pageAbout();
pagePrivacy();
pageTerms();
pageContact();
page404();
pageForum();
console.log(`تم بناء الموقع في dist/ — ${articles.length} مقال، ${sections.length} قسم، ${posts.length} بوست، ${videos.length} فيديو، ${gallery.length} صورة.`);
if (!SITE_URL) console.log('ملاحظة: sitemap.xml لم يتولد لأن رابط الموقع مش محدد. شغّل SITE_URL=https://domain.com node build.mjs بعد النشر.');
