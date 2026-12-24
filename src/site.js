// سلوك الموقع: قائمة الموبايل، فلاتر المقالات، نسخ الرابط.
(function () {
  const navToggle = document.querySelector('.nav-toggle');
  const nav = document.getElementById('mainnav');
  if (navToggle && nav) {
    navToggle.addEventListener('click', () => {
      const open = nav.classList.toggle('open');
      navToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
  }

  // فلاتر صفحة المقالات
  const filters = document.querySelectorAll('.filter');
  const grid = document.getElementById('articles-grid');
  if (filters.length && grid) {
    filters.forEach((btn) => {
      btn.addEventListener('click', () => {
        filters.forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        const f = btn.dataset.filter;
        grid.querySelectorAll('.grid-item').forEach((item) => {
          const show = f === 'all' || item.dataset.section === f;
          item.classList.toggle('hidden', !show);
        });
      });
    });
  }

  // نسخ رابط المقال
  document.querySelectorAll('[data-copy]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const url = btn.dataset.copy || location.href;
      const label = btn.textContent;
      try {
        await navigator.clipboard.writeText(url);
        btn.textContent = 'اتنسخ ✓';
      } catch {
        btn.textContent = 'اختاري الرابط من الشريط';
      }
      setTimeout(() => (btn.textContent = label), 2200);
    });
  });
})();
