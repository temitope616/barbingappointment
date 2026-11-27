// Shared helpers for the public pages: theme, formatting, site data, nav.
window.B = (() => {
  const $ = (s, el = document) => el.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
  const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const fmt12 = (t) => { const [h, m] = t.split(':').map(Number); return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`; };
  let cur = '₦';
  const money = (n) => cur + Number(n || 0).toLocaleString('en-NG');

  // ---- theme ----
  const store = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch {} } };
  const systemDark = () => matchMedia('(prefers-color-scheme: dark)').matches;
  const currentTheme = () => document.documentElement.dataset.theme || (systemDark() ? 'dark' : 'light');
  function applySiteDefault(def) {
    if (!store.get('theme') && (def === 'light' || def === 'dark')) document.documentElement.dataset.theme = def;
  }
  function bindToggle() {
    document.querySelectorAll('[data-theme-toggle]').forEach((btn) => btn.addEventListener('click', () => {
      const next = currentTheme() === 'dark' ? 'light' : 'dark';
      document.documentElement.dataset.theme = next; store.set('theme', next);
    }));
  }

  // ---- data binding ----
  function bindText(site) {
    document.querySelectorAll('[data-bind]').forEach((el) => {
      const v = el.dataset.bind.split('.').reduce((o, k) => o?.[k], site);
      if (v != null) el.textContent = v;
    });
  }

  async function loadSite() {
    const site = await fetch('/api/site').then((r) => r.json());
    cur = site.shop.currency || '₦';
    applySiteDefault(site.theme?.default);
    bindText(site);
    document.querySelectorAll('.brand-mark').forEach((el) => (el.textContent = (site.shop.name || 'B').trim()[0]));
    const y = document.getElementById('year'); if (y) y.textContent = new Date().getFullYear();
    return site;
  }

  const nav = document.getElementById('nav');
  if (nav && !nav.classList.contains('solid')) addEventListener('scroll', () => nav.classList.toggle('scrolled', scrollY > 40), { passive: true });
  bindToggle();

  const menuBtn = document.querySelector('[data-menu-toggle]');
  if (nav && menuBtn) {
    const setMenu = (open) => { nav.classList.toggle('menu-open', open); menuBtn.setAttribute('aria-expanded', open); menuBtn.setAttribute('aria-label', open ? 'Close menu' : 'Open menu'); };
    menuBtn.addEventListener('click', () => setMenu(!nav.classList.contains('menu-open')));
    nav.querySelectorAll('.nav-links a').forEach((a) => a.addEventListener('click', () => setMenu(false)));
    addEventListener('keydown', (e) => { if (e.key === 'Escape') setMenu(false); });
  }

  return { $, esc, DAYS, ymd, fmt12, money, loadSite };
})();
