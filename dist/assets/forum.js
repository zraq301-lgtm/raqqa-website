// منتدى رِقّة — واجهة العميل.
// بيشتغل بوضعين: API حقيقي لو الخادم شغال (/api)، أو وضع تجريبي محلي بـ localStorage
// عشان تقدري تشوفي الشكل والتفاعل قبل النشر. وضع العرض الحقيقي هو API.
(function () {
  const root = document.getElementById('forum-root');
  if (!root) return;

  const state = {
    mode: null, // 'api' | 'demo'
    me: null,
    categories: [],
    threads: [],
    thread: null,
    view: 'list',
    cat: 'all',
    error: '',
    ok: '',
    queue: null,
  };

  // ---------- أدوات ----------
  const h = (tag, props, ...kids) => {
    const el = document.createElement(tag);
    if (props) {
      for (const [k, v] of Object.entries(props)) {
        if (v === undefined || v === null || v === false) continue;
        if (k === 'class') el.className = v;
        else if (k === 'text') el.textContent = v;
        else if (k === 'html') el.innerHTML = v;
        else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
        else el.setAttribute(k, v);
      }
    }
    for (const kid of kids.flat()) {
      if (kid === null || kid === undefined || kid === false) continue;
      el.appendChild(typeof kid === 'string' ? document.createTextNode(kid) : kid);
    }
    return el;
  };
  const fmt = (iso) => {
    const d = new Date(iso);
    const months = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
    return `${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()}، ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  };
  const uid = () => Math.random().toString(36).slice(2, 10);

  // ---------- وضع تجريبي ----------
  const DEMO_KEY = 'raqqa_forum_demo_v1';
  const demo = {
    load() {
      try {
        return JSON.parse(localStorage.getItem(DEMO_KEY)) || null;
      } catch {
        return null;
      }
    },
    save(db) {
      localStorage.setItem(DEMO_KEY, JSON.stringify(db));
    },
    seed() {
      const now = Date.now();
      const day = 86400000;
      const db = {
        users: [
          { id: 'u_mod', name: 'إدارة رِقّة', email: 'mod@demo.local', pass: 'demo1234', status: 'approved', role: 'moderator' },
          { id: 'u_1', name: 'أم يوسف', email: 'om@demo.local', pass: 'demo1234', status: 'approved', role: 'member' },
          { id: 'u_2', name: 'نور', email: 'noor@demo.local', pass: 'demo1234', status: 'approved', role: 'member' },
        ],
        session: null,
        threads: [
          {
            id: 't1', cat: 'motherhood', author: 'أم يوسف', title: 'شنطة الولادة: إيه اللي ندمت إني ماجبتهوش؟',
            body: 'أنا على وش ولادة أول مرة، وجهزت الشنطة من قايمة المنتدى. حابة أعرف من اللي جربوا: إيه الحاجة اللي حسيتوا إنها كانت ضرورية وبعدين لقيتوها مش موجودة؟',
            created: new Date(now - 2 * day).toISOString(), replies: [
              { id: 'r1', author: 'نور', body: 'شاحن طويل جدًا، أنا نسيت الشاحن وفضلت أدور على واحد طول الليل. وكمان شفايف مرطبة، الهوا في المستشفى بينشف الوش.', created: new Date(now - 2 * day + 3600000).toISOString() },
              { id: 'r2', author: 'إدارة رِقّة', body: 'نصيحة صغيرة: حطي الأوراق في كيس شفاف لوحده عشان تلاقيها بسرعة وقت الدخول.', created: new Date(now - day).toISOString(), staff: true },
            ], pinned: true, locked: false, reports: [],
          },
          {
            id: 't2', cat: 'wellness', author: 'نور', title: 'إزاي بتظبطي الأكل مع وقت شغل طويل؟',
            body: 'أنا بخرج من البيت ٧ الصبح وبرجع ٧ بالليل، وكل يوم بخلص على سندوتشات. عايزة أفكار وجبات تتحضر مرة واحدة في الأسبوع.',
            created: new Date(now - 3 * day).toISOString(), replies: [
              { id: 'r3', author: 'أم يوسف', body: 'أنا بعملها Sunday: سلطة تونة، رز بسمتي، وفراخ مشوية، وأقسمهم علب. تاخد مني ساعتين وتكفي ٤ أيام.', created: new Date(now - 2 * day).toISOString() },
            ], pinned: false, locked: false, reports: [],
          },
          {
            id: 't3', cat: 'souls', author: 'أم يوسف', title: 'صاحبة بتتكلم عني في غيابي، أعمل إيه؟',
            body: 'وصلني إن صاحبتي بتتكلم عني في جروب. مش عارفة أواجهها ولا أسيب المسافة. إيه اللي يحفظ الود من غير ما أبقى غلطانة؟',
            created: new Date(now - 4 * day).toISOString(), replies: [], pinned: false, locked: false, reports: [],
          },
          {
            id: 't4', cat: 'crafts', author: 'نور', title: 'أول مرة كروشيه: إبرة مقاس كام؟',
            body: 'اشتريت خيط قطن وسمكته متوسطة. الإبرة اللي عندي ٢.٥ مم وحسيت الشغل بيتعب إيدي. أغيرها؟',
            created: new Date(now - 5 * day).toISOString(), replies: [
              { id: 'r4', author: 'إدارة رِقّة', body: 'جربي ٤ مم مع خيط متوسط. الإبرة الرفيعة مع خيط سميك بتتعب الإيد وبتخلي الشغل مشدود.', created: new Date(now - 5 * day + 7200000).toISOString(), staff: true },
            ], pinned: false, locked: false, reports: [],
          },
          {
            id: 't5', cat: 'kids', author: 'أم يوسف', title: 'أنشطة لطفل سنتين في البيت',
            body: 'مش عايزة أزود شاشات. عندكم أفكار بأدوات موجودة في البيت؟',
            created: new Date(now - 6 * day).toISOString(), replies: [], pinned: false, locked: false, reports: [],
          },
          {
            id: 't6', cat: 'elegance', author: 'نور', title: 'ألوان طرح تناسب البشرة الحنطية',
            body: 'بجرب ألوان وكل مرة أحس إني ببقى باهتة. إيه الدرجات اللي بتليق فعلًا؟',
            created: new Date(now - 7 * day).toISOString(), replies: [], pinned: false, locked: false, reports: [],
          },
        ],
      };
      demo.save(db);
      return db;
    },
    db() {
      return demo.load() || demo.seed();
    },
  };

  const CATS = [
    { slug: 'motherhood', title: 'ملاذ الأمومة', desc: 'الحمل، الولادة، أول سنة، ومشاعرك.' },
    { slug: 'wellness', title: 'واحة العافية', desc: 'تغذية، نوم، وطاقة.' },
    { slug: 'empowerment', title: 'دروب التمكين', desc: 'وقت وتنظيم وأهداف.' },
    { slug: 'crafts', title: 'شغف وحرف', desc: 'كروشيه وتريكو وحرف.' },
    { slug: 'kids', title: 'أكاديمية الصغار', desc: 'أنشطة ومهارات مع طفلك.' },
    { slug: 'souls', title: 'رواق الأرواح', desc: 'صحبة وأخلاق ونفس.' },
    { slug: 'elegance', title: 'أيقونة الأناقة', desc: 'حجاب وإطلالة.' },
    { slug: 'home', title: 'زوايا المنزل', desc: 'مطبخ وتنظيم بيت.' },
    { slug: 'support', title: 'دعم وتساؤلات', desc: 'أسئلة عن المنتدى والإشراف.' },
  ];

  // ---------- API ----------
  async function api(path, opts = {}) {
    const res = await fetch('/api' + path, {
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      ...opts,
      body: opts.body ? JSON.stringify(opts.body) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'حصل خطأ، جربي تاني.');
    return data;
  }

  async function boot() {
    try {
      await api('/health');
      state.mode = 'api';
      state.me = (await api('/me')).user;
      state.categories = (await api('/categories')).categories;
      await loadThreads();
    } catch {
      state.mode = 'demo';
      state.categories = CATS;
      state.me = demoSession();
      await loadThreads();
    }
    route();
  }

  function demoSession() {
    const db = demo.db();
    return db.session ? db.users.find((u) => u.id === db.session) || null : null;
  }

  async function loadThreads() {
    if (state.mode === 'api') {
      const q = state.cat && state.cat !== 'all' ? `?cat=${encodeURIComponent(state.cat)}` : '';
      state.threads = (await api('/threads' + q)).threads;
    } else {
      const db = demo.db();
      state.threads = db.threads
        .filter((t) => state.cat === 'all' || t.cat === state.cat)
        .sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || new Date(b.created) - new Date(a.created))
        .map((t) => ({ ...t, replies_count: t.replies.length }));
    }
  }

  // ---------- تنقّل ----------
  function go(hash) {
    location.hash = hash;
  }
  window.addEventListener('hashchange', () => {
    route();
  });

  async function route() {
    const hash = location.hash.replace(/^#\/?/, '');
    state.error = '';
    try {
      if (hash.startsWith('t/')) {
        state.view = 'thread';
        await openThread(hash.slice(2));
      } else if (hash === 'new') {
        state.view = 'new';
      } else if (hash === 'auth') {
        state.view = 'auth';
      } else if (hash === 'mod') {
        state.view = 'mod';
        await loadQueue();
      } else {
        state.view = 'list';
        await loadThreads();
      }
    } catch (e) {
      state.error = e.message;
      state.view = 'list';
    }
    render();
  }

  async function openThread(id) {
    if (state.mode === 'api') {
      state.thread = (await api('/threads/' + encodeURIComponent(id))).thread;
    } else {
      const db = demo.db();
      state.thread = db.threads.find((t) => t.id === id) || null;
    }
    if (!state.thread) throw new Error('الموضوع مش موجود.');
  }

  async function loadQueue() {
    if (state.mode === 'api') {
      state.queue = await api('/mod/queue');
    } else {
      const db = demo.db();
      state.queue = {
        users: db.users.filter((u) => u.status === 'pending'),
        reports: db.threads.flatMap((t) =>
          (t.reports || []).map((r) => ({ id: t.id + ':' + r.id, thread_title: t.title, thread_id: t.id, reason: r.reason, created: r.created }))
        ),
      };
    }
  }

  // ---------- رسم ----------
  function render() {
    root.textContent = '';
    const wrap = h('div', { class: 'forum-shell' });
    wrap.appendChild(sidebar());
    const main = h('div', { class: 'forum-main' });

    if (state.mode === 'demo') {
      main.appendChild(
        h('div', { class: 'forum-banner demo' },
          'نسخة تجريبية: البيانات محفوظة في متصفحك بس، مش على السيرفر. المنتدى الحقيقي بيشتغل لما الموقع يتنشر بخادم المنتدى.'
        )
      );
    }
    if (state.error) main.appendChild(h('div', { class: 'notice err', text: state.error }));
    if (state.ok) main.appendChild(h('div', { class: 'notice ok', text: state.ok }));

    if (state.view === 'thread') main.appendChild(viewThread());
    else if (state.view === 'new') main.appendChild(viewNew());
    else if (state.view === 'auth') main.appendChild(viewAuth());
    else if (state.view === 'mod') main.appendChild(viewMod());
    else main.appendChild(viewList());

    wrap.appendChild(main);
    root.appendChild(wrap);
    state.ok = '';
  }

  function sidebar() {
    const cats = h('ul', { class: 'forum-cats' },
      h('li', null, h('button', {
        class: state.cat === 'all' ? 'active' : '',
        onclick: async () => { state.cat = 'all'; go(''); await route(); },
      }, 'كل الأقسام'))
    );
    for (const c of state.categories) {
      cats.appendChild(
        h('li', null, h('button', {
          class: state.cat === c.slug ? 'active' : '',
          onclick: async () => { state.cat = c.slug; go(''); await route(); },
        }, c.title))
      );
    }
    const side = h('aside', { class: 'forum-side' },
      h('h3', null, 'الأقسام'), cats
    );
    if (state.me) {
      side.appendChild(h('div', { class: 'muted small', style: 'border-top:1px solid var(--line);padding-top:12px;margin-bottom:12px' },
        `داخلة باسم: ${state.me.name}` + (state.me.role === 'moderator' ? ' (مشرفة)' : '')
      ));
      if (state.me.role === 'moderator') {
        side.appendChild(h('a', { class: 'btn btn-small btn-ghost', href: '#/mod' }, 'لوحة الإشراف'));
      }
      side.appendChild(h('button', { class: 'btn btn-small btn-ghost', onclick: logout, style: 'margin-top:8px' }, 'خروج'));
    } else {
      side.appendChild(h('a', { class: 'btn btn-small btn-primary', href: '#/auth' }, 'تسجيل الدخول'));
    }
    return side;
  }

  function viewList() {
    const box = h('div', { class: 'forum-main' });
    const toolbar = h('div', { class: 'forum-toolbar' },
      h('h2', { style: 'margin:0' }, 'المواضيع'),
      state.me
        ? h('a', { class: 'btn btn-small btn-primary', href: '#/new' }, 'موضوع جديد')
        : h('a', { class: 'btn btn-small btn-primary', href: '#/auth' }, 'سجّلي وشاركي')
    );
    box.appendChild(toolbar);

    if (!state.threads.length) {
      box.appendChild(h('p', { class: 'muted' }, 'لسه مفيش مواضيع في القسم ده. كوني أول واحدة تبدأ كلام.'));
      return box;
    }
    for (const t of state.threads) {
      const cat = state.categories.find((c) => c.slug === t.cat);
      box.appendChild(
        h('article', { class: 'thread-item' },
          h('div', { style: 'display:flex;gap:8px;flex-wrap:wrap' },
            cat ? h('span', { class: 'tag' }, cat.title) : null,
            t.pinned ? h('span', { class: 'tag pinned' }, 'مثبّت') : null,
            t.locked ? h('span', { class: 'tag locked' }, 'مقفول') : null
          ),
          h('h3', null, h('a', { href: `#/t/${t.id}` }, t.title)),
          h('div', { class: 'meta' },
            h('span', null, t.author),
            h('span', null, fmt(t.created)),
            h('span', null, `${t.replies_count ?? (t.replies ? t.replies.length : 0)} رد`)
          )
        )
      );
    }
    return box;
  }

  function viewThread() {
    const t = state.thread;
    const cat = state.categories.find((c) => c.slug === t.cat);
    const box = h('div', { class: 'forum-main' });
    box.appendChild(h('div', null, h('a', { href: '#/', class: 'muted small' }, '← رجوع للمواضيع')));
    box.appendChild(
      h('article', { class: 'thread-body' },
        h('div', { style: 'display:flex;gap:8px;flex-wrap:wrap;margin-bottom:8px' },
          cat ? h('span', { class: 'tag' }, cat.title) : null,
          t.pinned ? h('span', { class: 'tag pinned' }, 'مثبّت') : null,
          t.locked ? h('span', { class: 'tag locked' }, 'مقفول') : null
        ),
        h('h2', { style: 'margin-top:0' }, t.title),
        h('div', { class: 'meta', style: 'padding:0 0 12px' }, h('span', null, t.author), h('span', null, fmt(t.created))),
        h('p', { style: 'white-space:pre-wrap' }, t.body)
      )
    );

    const replies = t.replies || [];
    for (const r of replies) {
      box.appendChild(
        h('div', { class: 'reply' },
          h('div', { class: 'who' }, r.author, r.staff ? h('span', { class: 'badge' }, 'إشراف') : null, h('span', null, fmt(r.created))),
          h('p', { style: 'white-space:pre-wrap' }, r.body)
        )
      );
    }

    if (t.locked) {
      box.appendChild(h('p', { class: 'muted' }, 'الموضوع مقفول، مش ممكن الرد عليه.'));
    } else if (state.me) {
      const ta = h('textarea', { placeholder: 'اكتبي ردك هنا…' });
      box.appendChild(
        h('form', {
          class: 'thread-body',
          onsubmit: async (e) => {
            e.preventDefault();
            const body = ta.value.trim();
            if (!body) return;
            try {
              if (state.mode === 'api') await api(`/threads/${t.id}/replies`, { method: 'POST', body: { body } });
              else {
                const db = demo.db();
                const th = db.threads.find((x) => x.id === t.id);
                th.replies.push({ id: uid(), author: state.me.name, body, created: new Date().toISOString() });
                demo.save(db);
              }
              state.ok = 'تم إضافة الرد.';
              await route();
            } catch (err) {
              state.error = err.message;
              render();
            }
          },
        },
          h('div', { class: 'field' }, h('label', null, 'ردك'), ta),
          h('button', { class: 'btn btn-primary', type: 'submit' }, 'أضيفي الرد')
        )
      );
    } else {
      box.appendChild(h('p', { class: 'muted' }, h('a', { href: '#/auth' }, 'سجّلي الدخول'), ' عشان تردي على الموضوع.'));
    }

    if (state.me) {
      box.appendChild(
        h('div', { style: 'display:flex;gap:8px;flex-wrap:wrap;margin-top:8px' },
          h('button', {
            class: 'btn btn-small btn-ghost',
            onclick: async () => {
              const reason = prompt('اكتبي سبب الإبلاغ (محتوى مخالف، إساءة، سبام…)');
              if (!reason) return;
              try {
                if (state.mode === 'api') await api('/report', { method: 'POST', body: { kind: 'thread', id: t.id, reason } });
                else {
                  const db = demo.db();
                  const th = db.threads.find((x) => x.id === t.id);
                  th.reports = th.reports || [];
                  th.reports.push({ id: uid(), reason, created: new Date().toISOString() });
                  demo.save(db);
                }
                state.ok = 'تم إرسال البلاغ للإشراف.';
                render();
              } catch (err) {
                state.error = err.message;
                render();
              }
            },
          }, 'بلاغ عن الموضوع')
        )
      );
    }
    return box;
  }

  function viewNew() {
    if (!state.me) {
      return h('div', { class: 'auth-card' }, h('h2', null, 'محتاجة تسجيل دخول'), h('a', { class: 'btn btn-primary', href: '#/auth' }, 'تسجيل الدخول'));
    }
    const catSel = h('select', null, ...state.categories.map((c) => h('option', { value: c.slug }, c.title)));
    const title = h('input', { type: 'text', maxlength: '140', placeholder: 'عنوان الموضوع' });
    const body = h('textarea', { placeholder: 'اكتبي التفاصيل… من فضلك بدون بيانات شخصية حساسة.' });
    return h('form', {
      class: 'auth-card',
      style: 'max-width:720px',
      onsubmit: async (e) => {
        e.preventDefault();
        if (!title.value.trim() || !body.value.trim()) {
          state.error = 'العنوان والمحتوى مطلوبين.';
          render();
          return;
        }
        try {
          let id;
          if (state.mode === 'api') {
            id = (await api('/threads', { method: 'POST', body: { cat: catSel.value, title: title.value.trim(), body: body.value.trim() } })).thread.id;
          } else {
            const db = demo.db();
            id = uid();
            db.threads.push({
              id, cat: catSel.value, author: state.me.name,
              title: title.value.trim(), body: body.value.trim(),
              created: new Date().toISOString(), replies: [], pinned: false, locked: false, reports: [],
            });
            demo.save(db);
          }
          go(`t/${id}`);
        } catch (err) {
          state.error = err.message;
          render();
        }
      },
    },
      h('h2', null, 'موضوع جديد'),
      h('div', { class: 'field' }, h('label', null, 'القسم'), catSel),
      h('div', { class: 'field' }, h('label', null, 'العنوان'), title),
      h('div', { class: 'field' }, h('label', null, 'المحتوى'), body,
        h('span', { class: 'hint' }, 'ممنوع نشر بيانات شخصية حساسة أو محتوى مخالف.')),
      h('button', { class: 'btn btn-primary', type: 'submit' }, 'نشر الموضوع')
    );
  }

  function viewAuth() {
    let tab = 'login';
    const box = h('div', { class: 'auth-card' });
    const draw = () => {
      box.textContent = '';
      const tabs = h('div', { class: 'tabs' },
        h('button', { class: tab === 'login' ? 'active' : '', onclick: () => { tab = 'login'; draw(); } }, 'دخول'),
        h('button', { class: tab === 'register' ? 'active' : '', onclick: () => { tab = 'register'; draw(); } }, 'تسجيل جديد')
      );
      box.appendChild(tabs);
      if (state.mode === 'demo') {
        box.appendChild(h('div', { class: 'notice', style: 'background:#fff7e6;border:1px solid #eed9a8' },
          'وضع تجريبي: التسجيل بيشتغل فورًا بدون مراجعة إشراف. في النسخة الحقيقية كل حساب جديد بيتراجع قبل التفعيل.'));
      }
      if (tab === 'login') {
        const email = h('input', { type: 'email', required: true, placeholder: 'بريدك الإلكتروني' });
        const pass = h('input', { type: 'password', required: true, placeholder: 'كلمة السر' });
        box.appendChild(h('form', {
          onsubmit: async (e) => {
            e.preventDefault();
            try {
              if (state.mode === 'api') {
                state.me = (await api('/login', { method: 'POST', body: { email: email.value.trim(), password: pass.value } })).user;
              } else {
                const db = demo.db();
                const u = db.users.find((x) => x.email === email.value.trim().toLowerCase() && x.pass === pass.value);
                if (!u) throw new Error('البريد أو كلمة السر غلط.');
                if (u.status !== 'approved') throw new Error('حسابك لسه تحت المراجعة.');
                db.session = u.id;
                demo.save(db);
                state.me = u;
              }
              state.ok = 'أهلًا بيكي.';
              go('');
              await route();
            } catch (err) {
              state.error = err.message;
              render();
            }
          },
        },
          h('div', { class: 'field' }, h('label', null, 'البريد الإلكتروني'), email),
          h('div', { class: 'field' }, h('label', null, 'كلمة السر'), pass),
          h('button', { class: 'btn btn-primary', type: 'submit' }, 'دخول')
        ));
        if (state.mode === 'demo') {
          box.appendChild(h('p', { class: 'hint small', style: 'margin-top:14px' },
            'تجربة سريعة: om@demo.local / demo1234 أو mod@demo.local / demo1234 (مشرفة).'));
        }
      } else {
        const name = h('input', { type: 'text', required: true, maxlength: '40', placeholder: 'الاسم أو الكنية' });
        const email = h('input', { type: 'email', required: true, placeholder: 'بريدك الإلكتروني' });
        const pass = h('input', { type: 'password', required: true, minlength: '8', placeholder: '٨ حروف على الأقل' });
        const city = h('input', { type: 'text', maxlength: '40', placeholder: 'المدينة (اختياري)' });
        const intro = h('textarea', { maxlength: '400', placeholder: 'تعريف بسيط عنك (اختياري)' });
        const attest = h('input', { type: 'checkbox', required: true });
        box.appendChild(h('form', {
          onsubmit: async (e) => {
            e.preventDefault();
            try {
              if (state.mode === 'api') {
                const r = await api('/register', { method: 'POST', body: {
                  name: name.value.trim(), email: email.value.trim(), password: pass.value,
                  city: city.value.trim(), intro: intro.value.trim(),
                } });
                state.ok = r.message || 'تم إنشاء الحساب، في انتظار موافقة الإشراف.';
                tab = 'login';
                draw();
              } else {
                const db = demo.db();
                if (db.users.some((u) => u.email === email.value.trim().toLowerCase())) throw new Error('البريد مسجل قبل كده.');
                const u = { id: uid(), name: name.value.trim(), email: email.value.trim().toLowerCase(), pass: pass.value, status: 'approved', role: 'member' };
                db.users.push(u);
                db.session = u.id;
                demo.save(db);
                state.me = u;
                state.ok = 'تم إنشاء الحساب (وضع تجريبي).';
                go('');
                await route();
              }
            } catch (err) {
              state.error = err.message;
              render();
            }
          },
        },
          h('div', { class: 'field' }, h('label', null, 'الاسم'), name),
          h('div', { class: 'field' }, h('label', null, 'البريد الإلكتروني'), email),
          h('div', { class: 'field' }, h('label', null, 'كلمة السر'), pass, h('span', { class: 'hint' }, '٨ حروف على الأقل، ويفضل حروف وأرقام.')),
          h('div', { class: 'field' }, h('label', null, 'المدينة'), city),
          h('div', { class: 'field' }, h('label', null, 'تعريف قصير'), intro),
          h('label', { class: 'field', style: 'flex-direction:row;align-items:flex-start;gap:10px' }, attest,
            h('span', { class: 'hint' }, 'أقر إن المنتدى للنساء فقط، وإني هلتزم بقواعد النشر (بدون إساءة أو بيانات شخصية للغير).')),
          h('button', { class: 'btn btn-primary', type: 'submit' }, 'إنشاء حساب')
        ));
      }
    };
    draw();
    return box;
  }

  function viewMod() {
    if (!state.me || state.me.role !== 'moderator') {
      return h('div', { class: 'auth-card' }, h('h2', null, 'الإشراف'), h('p', { class: 'muted' }, 'الصفحة دي للمشرفات بس.'), h('a', { class: 'btn btn-primary', href: '#/auth' }, 'تسجيل الدخول'));
    }
    const q = state.queue || { users: [], reports: [] };
    const box = h('div', { class: 'forum-main' });
    box.appendChild(h('h2', { style: 'margin:0' }, 'لوحة الإشراف'));
    box.appendChild(h('h3', null, `طلبات انتساب (${q.users.length})`));
    if (!q.users.length) box.appendChild(h('p', { class: 'muted' }, 'مفيش طلبات جديدة.'));
    for (const u of q.users) {
      box.appendChild(
        h('div', { class: 'thread-item' },
          h('strong', null, u.name),
          h('span', { class: 'muted small' }, `${u.email} — ${fmt(u.created)}`),
          h('div', { class: 'mod-actions' },
            h('button', { class: 'btn btn-small btn-primary', onclick: () => modUser(u.id, 'approve') }, 'قبول'),
            h('button', { class: 'btn btn-small btn-ghost', onclick: () => modUser(u.id, 'reject') }, 'رفض')
          )
        )
      );
    }
    box.appendChild(h('h3', null, `بلاغات (${q.reports.length})`));
    if (!q.reports.length) box.appendChild(h('p', { class: 'muted' }, 'مفيش بلاغات.'));
    for (const r of q.reports) {
      box.appendChild(
        h('div', { class: 'thread-item' },
          h('strong', null, r.thread_title),
          h('span', { class: 'muted small' }, `السبب: ${r.reason} — ${fmt(r.created)}`),
          h('div', { class: 'mod-actions' },
            h('a', { class: 'btn btn-small btn-ghost', href: `#/t/${r.thread_id}` }, 'افتحي الموضوع'),
            h('button', { class: 'btn btn-small btn-ghost', onclick: () => modThread(r.thread_id, 'lock') }, 'قفل'),
            h('button', { class: 'btn btn-small btn-ghost', onclick: () => modThread(r.thread_id, 'delete') }, 'حذف')
          )
        )
      );
    }
    return box;
  }

  async function modUser(id, action) {
    try {
      if (state.mode === 'api') await api(`/mod/users/${id}`, { method: 'POST', body: { action } });
      else {
        const db = demo.db();
        const u = db.users.find((x) => x.id === id);
        if (u) u.status = action === 'approve' ? 'approved' : 'rejected';
        demo.save(db);
      }
      state.ok = 'تم التحديث.';
      await route();
    } catch (err) {
      state.error = err.message;
      render();
    }
  }

  async function modThread(id, action) {
    try {
      if (state.mode === 'api') await api(`/mod/threads/${id}`, { method: 'POST', body: { action } });
      else {
        const db = demo.db();
        if (action === 'delete') db.threads = db.threads.filter((t) => t.id !== id);
        else {
          const t = db.threads.find((x) => x.id === id);
          if (t) t.locked = action === 'lock';
        }
        demo.save(db);
      }
      state.ok = 'تم التحديث.';
      await route();
    } catch (err) {
      state.error = err.message;
      render();
    }
  }

  async function logout() {
    try {
      if (state.mode === 'api') await api('/logout', { method: 'POST' });
      else {
        const db = demo.db();
        db.session = null;
        demo.save(db);
      }
    } catch {}
    state.me = null;
    state.ok = 'خرجتي من الحساب.';
    go('');
    await route();
  }

  boot();
})();
