(() => {
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const fmt12 = (t) => { const [h, m] = t.split(':').map(Number); return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')}${h < 12 ? 'am' : 'pm'}`; };
  const niceDate = (d) => new Date(d + 'T00:00').toLocaleDateString('en', { weekday: 'short', day: 'numeric', month: 'short' });
  const tmpId = () => 'n' + Math.random().toString(36).slice(2, 9);
  const money = (n) => (db?.shop?.currency || '₦') + Number(n || 0).toLocaleString('en-NG');

  // theme toggle for the dashboard itself
  $('#themeBtn').addEventListener('click', () => {
    const cur = document.documentElement.dataset.theme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
    const next = cur === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem('admin-theme', next); } catch {}
  });

  let token = sessionStorage.getItem('adm');
  let db = null;
  let view = 'overview';
  let dirty = false;
  let bkFilter = 'upcoming';

  const api = async (url, opts = {}) => {
    const r = await fetch(url, { ...opts, headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token, ...(opts.headers || {}) } });
    if (r.status === 401) { logout(); throw new Error('auth'); }
    const data = await r.json();
    if (!r.ok) throw new Error(data.error || 'Error');
    return data;
  };
  const toast = (msg) => { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 2200); };
  const markDirty = () => { dirty = true; $('#dirty').hidden = false; };
  const clearDirty = () => { dirty = false; $('#dirty').hidden = true; };

  // ---------- auth ----------
  $('#loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const r = await fetch('/api/admin/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password: e.target.password.value }) });
    const d = await r.json();
    if (!r.ok) return ($('#loginErr').textContent = d.error);
    token = d.token; sessionStorage.setItem('adm', token); boot();
  });
  function logout() { sessionStorage.removeItem('adm'); token = null; $('#app').hidden = true; $('#login').hidden = false; }
  $('#logout').addEventListener('click', logout);

  async function boot() {
    try { db = await api('/api/admin/data'); } catch { return; }
    $('#login').hidden = true; $('#app').hidden = false;
    $('#shopName').textContent = db.shop.name;
    $('#brandMark').textContent = db.shop.name[0];
    $('#todayLabel').textContent = new Date().toLocaleDateString('en', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    const banners = [];
    if (db.storage === 'temporary') banners.push('<b>Storage not connected.</b> Bookings and edits will be lost when the server restarts. In Vercel → Storage, connect <b>Upstash Redis</b>, then redeploy.');
    if (db.images === 'none') banners.push('<b>Photo uploads are off.</b> In Vercel → Storage, connect a <b>Blob</b> store, then redeploy.');
    if (db.usingDefaultPassword) banners.push('<b>Default password in use.</b> Set <code>ADMIN_PASSWORD</code> in your environment variables before sharing this site.');
    $('#banners').innerHTML = banners.map((b) => `<div class="banner">${b}</div>`).join('');
    show(view);
  }

  // ---------- navigation ----------
  const TITLES = { overview: 'Overview', bookings: 'Bookings', content: 'Page text & layout', services: 'Services & prices', gallery: 'Portfolio', shop: 'Shop, hours & photos', reviews: 'Reviews', settings: 'Booking rules' };
  const EDITABLE = ['content', 'services', 'gallery', 'shop', 'reviews', 'settings'];
  $('#sideNav').addEventListener('click', (e) => {
    const a = e.target.closest('a[data-view]'); if (!a) return;
    if (dirty && !confirm('You have unsaved changes. Leave without saving?')) return;
    view = a.dataset.view;
    if (dirty) { clearDirty(); boot(); } else show(view);
    $('.side').classList.remove('open');
  });
  $('#burger').addEventListener('click', () => $('.side').classList.toggle('open'));
  addEventListener('beforeunload', (e) => { if (dirty) e.preventDefault(); });

  function show(v) {
    $$('#sideNav a').forEach((a) => a.classList.toggle('on', a.dataset.view === v));
    $$('.view').forEach((s) => (s.hidden = s.dataset.view !== v));
    $('#viewTitle').textContent = TITLES[v];
    $('#saveBtn').hidden = !EDITABLE.includes(v);
    const upcoming = db.bookings.filter((b) => b.status === 'confirmed' && b.date >= ymd(new Date())).length;
    $('#navBadge').textContent = upcoming || '';
    ({ overview, bookings, content, services, gallery, shop, reviews, settings })[v]();
  }

  // ---------- page text & layout ----------
  const COPY_GROUPS = [
    ['Top menu', [['navServices', 'Services link'], ['navWork', 'Work link'], ['navAbout', 'About link'], ['navVisit', 'Visit link'], ['navCta', 'Book button']]],
    ['Hero (top of page)', [['heroCtaPrimary', 'Main button'], ['heroCtaSecondary', 'Second button'], ['ratingLabel', 'Rating label'], ['ratingValue', 'Rating'], ['ratingNote', 'Rating note', 'full']]],
    ['Price list', [['servicesTitle', 'Heading'], ['servicesIntro', 'Intro text', 'full', 'textarea']]],
    ['Portfolio', [['workTitle', 'Heading'], ['workIntro', 'Intro text (Instagram link follows)', 'full']]],
    ['About', [['aboutTitle', 'Heading'], ['aboutRole', 'Title under your name'], ['stat1Value', 'Stat 1 number'], ['stat1Label', 'Stat 1 label'], ['stat2Value', 'Stat 2 number'], ['stat2Label', 'Stat 2 label'], ['stat3Value', 'Stat 3 number'], ['stat3Label', 'Stat 3 label']]],
    ['Reviews & booking banner', [['reviewsTitle', 'Reviews heading', 'full'], ['ctaTitle', 'Banner heading', 'full'], ['ctaText', 'Banner text', 'full', 'textarea']]],
    ['Visit & footer', [['visitTitle', 'Visit heading'], ['directionsLabel', 'Directions button'], ['footerNote', 'Footer note', 'full']]],
    ['Booking page', [['bookTitle', 'Heading'], ['confirmTitle', 'Confirmation heading'], ['bookIntro', 'Intro text', 'full', 'textarea'], ['bookNote', 'Note under the button', 'full', 'textarea']]],
  ];
  const SECTION_NAMES = { services: 'Price list', work: 'Portfolio', about: 'About', reviews: 'Reviews', cta: 'Booking banner', visit: 'Visit / hours' };
  function content() {
    const c = db.copy;
    $('#copyForm').innerHTML = COPY_GROUPS.map(([title, fields]) => `
      <div class="card copy-group"><div class="card-head"><h3>${title}</h3></div><div class="form">
        ${fields.map(([k, l, cls, t]) => `<label class="${cls || ''}">${l}${t === 'textarea' ? `<textarea data-c="${k}" rows="3">${esc(c[k])}</textarea>` : `<input data-c="${k}" value="${esc(c[k])}">`}</label>`).join('')}
      </div></div>`).join('');
    $$('#copyForm [data-c]').forEach((inp) => inp.addEventListener('input', () => { c[inp.dataset.c] = inp.value; markDirty(); }));

    $('#sectionToggles').innerHTML = Object.entries(SECTION_NAMES).map(([k, l]) => `<div class="toggle"><span>${l}</span><button class="switch ${db.sections[k] !== false ? 'on' : ''}" data-sec="${k}" aria-label="Show ${l}"></button></div>`).join('');
    $$('[data-sec]').forEach((b) => b.addEventListener('click', () => { db.sections[b.dataset.sec] = !b.classList.contains('on'); b.classList.toggle('on'); markDirty(); }));

    const paintSeg = () => $$('#themeDefault button').forEach((b) => b.classList.toggle('on', b.dataset.v === (db.theme.default || 'system')));
    paintSeg();
    $('#themeDefault').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; db.theme.default = b.dataset.v; paintSeg(); markDirty(); };
  }

  // ---------- overview ----------
  function overview() {
    const today = ymd(new Date());
    const live = db.bookings.filter((b) => b.status !== 'cancelled');
    const todays = live.filter((b) => b.date === today).sort((a, b) => a.time.localeCompare(b.time));
    const upcoming = live.filter((b) => b.date >= today && b.status === 'confirmed');
    const weekAgo = new Date(); weekAgo.setDate(weekAgo.getDate() - 6);
    const weekEnd = new Date(); weekEnd.setDate(weekEnd.getDate() + 7);
    const thisWeek = live.filter((b) => b.date >= ymd(weekAgo) && b.date <= today && b.status !== 'no-show');
    const revenue = thisWeek.reduce((s, b) => s + b.price, 0);
    const booked7 = live.filter((b) => b.date >= today && b.date <= ymd(weekEnd)).reduce((s, b) => s + b.price, 0);
    const cancelled = db.bookings.filter((b) => b.status === 'cancelled' || b.status === 'no-show').length;
    const rate = db.bookings.length ? Math.round((cancelled / db.bookings.length) * 100) : 0;

    $('#kpis').innerHTML = [
      ['Today', todays.length, `${todays.filter((b) => b.status === 'completed').length} done · ${money(todays.reduce((s, b) => s + b.price, 0))} booked`],
      ['Upcoming', upcoming.length, 'confirmed appointments'],
      ['Last 7 days', money(revenue), `${thisWeek.length} cuts`],
      ['Next 7 days', money(booked7), `cancel / no-show rate ${rate}%`],
    ].map(([l, v, s]) => `<div class="kpi"><span class="mono muted">${l}</span><strong>${v}</strong><span class="sub">${s}</span></div>`).join('');

    $('#todayCount').textContent = `${todays.length} booked`;
    $('#todayList').innerHTML = todays.length ? todays.map((b) => `
      <div class="tl-item ${b.status === 'completed' ? 'done' : ''}">
        <span class="tl-time">${fmt12(b.time)}</span>
        <div><b>${esc(b.name)}</b><span class="muted small">${esc(b.serviceName)} · ${b.duration}m · <a href="tel:${esc(b.phone)}">${esc(b.phone)}</a></span></div>
        ${b.status === 'confirmed' ? `<button class="btn btn-ghost btn-sm" data-done="${b.id}">Mark done</button>` : `<span class="pill ${b.status}">${b.status}</span>`}
      </div>`).join('') : '<p class="empty">Nothing booked today yet.</p>';
    $$('[data-done]').forEach((b) => b.addEventListener('click', () => setStatus(b.dataset.done, 'completed')));

    const days = [];
    for (let i = 0; i < 14; i++) { const d = new Date(); d.setDate(d.getDate() + i); days.push(d); }
    const counts = days.map((d) => live.filter((b) => b.date === ymd(d)).length);
    const max = Math.max(4, ...counts);
    $('#bars').innerHTML = days.map((d, i) => `<div class="bar ${i === 0 ? 'today' : ''}"><span class="b" data-n="${counts[i]}" style="height:${(counts[i] / max) * 100}%"></span><small>${d.toLocaleDateString('en', { weekday: 'narrow' })}</small></div>`).join('');

    const since = new Date(); since.setDate(since.getDate() - 30);
    const tally = {};
    live.filter((b) => b.date >= ymd(since)).forEach((b) => (tally[b.serviceName] = (tally[b.serviceName] || 0) + 1));
    const top = Object.entries(tally).sort((a, b) => b[1] - a[1]).slice(0, 5);
    const tmax = top[0]?.[1] || 1;
    $('#topServices').innerHTML = top.length ? top.map(([n, c]) => `<div class="top-svc"><span>${esc(n)}</span><span class="mono muted">${c}</span><span class="track"><i style="width:${(c / tmax) * 100}%"></i></span></div>`).join('') : '<p class="empty">No bookings yet.</p>';
  }

  // ---------- bookings ----------
  $('#bkTabs').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; bkFilter = b.dataset.f; $$('#bkTabs button').forEach((x) => x.classList.toggle('on', x === b)); bookings(); });
  $('#bkSearch').addEventListener('input', () => bookings());
  function bookings() {
    const today = ymd(new Date());
    const q = $('#bkSearch').value.trim().toLowerCase();
    let list = db.bookings.slice();
    const f = { upcoming: (b) => b.date >= today && b.status === 'confirmed', today: (b) => b.date === today, past: (b) => b.date < today, cancelled: (b) => b.status === 'cancelled' || b.status === 'no-show', all: () => true }[bkFilter];
    list = list.filter(f);
    if (q) list = list.filter((b) => [b.name, b.phone, b.email, b.ref, b.serviceName].join(' ').toLowerCase().includes(q));
    const asc = bkFilter === 'upcoming' || bkFilter === 'today';
    list.sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time) * (asc ? 1 : -1));
    $('#bkTable').innerHTML = `<thead><tr><th>When</th><th>Client</th><th>Service</th><th>Price</th><th>Status</th><th>Ref</th><th></th></tr></thead><tbody>` +
      (list.length ? list.map((b) => `<tr>
        <td><b>${niceDate(b.date)}</b><span class="muted small">${fmt12(b.time)} · ${b.duration}m</span></td>
        <td><b>${esc(b.name)}</b><span class="muted small"><a href="tel:${esc(b.phone)}">${esc(b.phone)}</a>${b.email ? ' · ' + esc(b.email) : ''}</span>${b.notes ? `<div class="note">“${esc(b.notes)}”</div>` : ''}</td>
        <td>${esc(b.serviceName)}</td>
        <td>${money(b.price)}</td>
        <td><span class="pill ${b.status}">${b.status}</span></td>
        <td class="mono muted">${b.ref}</td>
        <td><div class="actions">
          <button class="ic" title="Mark completed" data-s="completed" data-id="${b.id}">✓</button>
          <button class="ic" title="No-show" data-s="no-show" data-id="${b.id}">⊘</button>
          <button class="ic" title="Cancel" data-s="cancelled" data-id="${b.id}">✕</button>
          <button class="ic" title="Restore" data-s="confirmed" data-id="${b.id}">↺</button>
          <button class="ic danger" title="Delete permanently" data-del="${b.id}">🗑</button>
        </div></td></tr>`).join('') : `<tr><td colspan="7"><p class="empty">No bookings here.</p></td></tr>`) + '</tbody>';
    $$('#bkTable [data-s]').forEach((b) => b.addEventListener('click', () => setStatus(b.dataset.id, b.dataset.s)));
    $$('#bkTable [data-del]').forEach((b) => b.addEventListener('click', async () => {
      if (!confirm('Delete this booking permanently?')) return;
      await api('/api/admin/bookings/' + b.dataset.del, { method: 'DELETE' });
      db.bookings = db.bookings.filter((x) => x.id !== b.dataset.del); toast('Booking deleted'); show(view);
    }));
  }
  async function setStatus(idv, status) {
    const { booking } = await api('/api/admin/bookings/' + idv, { method: 'PATCH', body: JSON.stringify({ status }) });
    Object.assign(db.bookings.find((x) => x.id === idv), booking);
    toast(`Marked ${status}`); show(view);
  }

  // ---------- services ----------
  function services() {
    $('#svcList').innerHTML = db.services.map((s, i) => `
      <div class="edit-row ${s.active === false ? 'off' : ''}" data-i="${i}">
        <label>Name<input data-k="name" value="${esc(s.name)}"></label>
        <label>Category<input data-k="category" value="${esc(s.category || '')}" list="cats"></label>
        <label>Price (₦)<input data-k="price" type="number" min="0" value="${s.price}"></label>
        <label>Minutes<input data-k="duration" type="number" min="5" step="5" value="${s.duration}"></label>
        <div class="tools">
          <button class="ic" data-up title="Move up">↑</button>
          <button class="ic" data-toggle title="${s.active === false ? 'Show on site' : 'Hide from site'}">${s.active === false ? '◌' : '●'}</button>
          <button class="ic danger" data-rm title="Delete">✕</button>
        </div>
        <label class="wide">Description<input data-k="desc" value="${esc(s.desc)}"></label>
      </div>`).join('') + `<datalist id="cats">${[...new Set(db.services.map((s) => s.category).filter(Boolean))].map((c) => `<option value="${esc(c)}">`).join('')}</datalist>`;
    bindList('#svcList', db.services, services);
  }
  $('#addSvc').addEventListener('click', () => { db.services.push({ id: tmpId(), name: 'New service', desc: '', price: 30, duration: 30, category: 'Hair', active: true }); markDirty(); services(); });

  function bindList(sel, arr, rerender) {
    $$(sel + ' [data-i]').forEach((row) => {
      const i = +row.dataset.i;
      $$('[data-k]', row).forEach((inp) => inp.addEventListener('input', () => { arr[i][inp.dataset.k] = inp.type === 'number' ? +inp.value : inp.value; markDirty(); }));
      $('[data-rm]', row)?.addEventListener('click', () => { if (confirm('Remove this item?')) { arr.splice(i, 1); markDirty(); rerender(); } });
      $('[data-up]', row)?.addEventListener('click', () => { if (i > 0) { [arr[i - 1], arr[i]] = [arr[i], arr[i - 1]]; markDirty(); rerender(); } });
      $('[data-toggle]', row)?.addEventListener('click', () => { arr[i].active = arr[i].active === false; markDirty(); rerender(); });
    });
  }

  // ---------- gallery ----------
  function gallery() {
    $('#galGrid').innerHTML = db.gallery.length ? db.gallery.map((g, i) => `
      <div class="gal" data-i="${i}">
        <img src="${esc(g.src)}" alt="">
        <div class="gtools">
          <input data-k="caption" value="${esc(g.caption)}" placeholder="Caption">
          <button class="ic" data-up title="Move earlier">←</button>
          <button class="ic danger" data-rm title="Remove">✕</button>
        </div>
      </div>`).join('') : '<p class="empty">No photos yet — upload some of your best work.</p>';
    bindList('#galGrid', db.gallery, gallery);
  }
  const readFile = (file) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(file); });
  async function shrink(file, max = 1800) {
    const url = await readFile(file);
    const img = await new Promise((r) => { const i = new Image(); i.onload = () => r(i); i.src = url; });
    const scale = Math.min(1, max / Math.max(img.width, img.height));
    const c = document.createElement('canvas'); c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.85);
  }
  async function upload(file) { const { url } = await api('/api/admin/upload', { method: 'POST', body: JSON.stringify({ dataUrl: await shrink(file) }) }); return url; }
  $('#galUpload').addEventListener('change', async (e) => {
    const files = [...e.target.files]; if (!files.length) return;
    toast(`Uploading ${files.length} photo${files.length > 1 ? 's' : ''}…`);
    for (const f of files) db.gallery.unshift({ id: tmpId(), src: await upload(f), caption: '' });
    e.target.value = ''; markDirty(); gallery(); toast('Uploaded — add captions, then save');
  });

  // ---------- shop ----------
  function shop() {
    const s = db.shop;
    const fields = [['name', 'Shop name'], ['barberName', 'Barber name'], ['established', 'Year established'], ['currency', 'Currency symbol'], ['heroLine', 'Headline', 'full'], ['tagline', 'Tagline', 'full'], ['about', 'About (bio)', 'full', 'textarea'], ['phone', 'Phone'], ['email', 'Email'], ['address', 'Street address'], ['city', 'City / area'], ['instagram', 'Instagram handle (no @)'], ['whatsapp', 'WhatsApp number (e.g. 2348030000000)']];
    $('#shopForm').innerHTML = fields.map(([k, l, cls, t]) => `<label class="${cls || ''}">${l}${t === 'textarea' ? `<textarea data-k="${k}" rows="5">${esc(s[k])}</textarea>` : `<input data-k="${k}" value="${esc(s[k])}">`}</label>`).join('');
    $$('#shopForm [data-k]').forEach((inp) => inp.addEventListener('input', () => { s[inp.dataset.k] = inp.value; markDirty(); }));

    const order = [['mon', 'Mon'], ['tue', 'Tue'], ['wed', 'Wed'], ['thu', 'Thu'], ['fri', 'Fri'], ['sat', 'Sat'], ['sun', 'Sun']];
    $('#hoursForm').innerHTML = order.map(([k, l]) => { const h = s.hours[k]; return `<div class="hrow ${h.closed ? 'closed' : ''}" data-d="${k}"><strong>${l}</strong><input type="time" data-h="open" value="${h.open}"><input type="time" data-h="close" value="${h.close}"><label><input type="checkbox" data-h="closed" ${h.closed ? 'checked' : ''}> Closed</label></div>`; }).join('');
    $$('#hoursForm .hrow').forEach((row) => $$('[data-h]', row).forEach((inp) => inp.addEventListener('input', () => {
      const h = s.hours[row.dataset.d];
      h[inp.dataset.h] = inp.type === 'checkbox' ? inp.checked : inp.value;
      row.classList.toggle('closed', h.closed); markDirty();
    })));

    $('#imgPick').innerHTML = [['heroImage', 'Hero (top of page)'], ['aboutImage', 'About photo']].map(([k, l]) => `<figure><span class="muted small">${l}</span><div class="thumb" style="background-image:url('${esc(s[k])}')"></div><label class="btn btn-ghost btn-sm">Replace<input type="file" accept="image/*" data-img="${k}" hidden></label></figure>`).join('');
    $$('[data-img]').forEach((inp) => inp.addEventListener('change', async () => {
      if (!inp.files[0]) return; toast('Uploading…');
      s[inp.dataset.img] = await upload(inp.files[0]); markDirty(); shop(); toast('Image ready — save to publish');
    }));
  }

  // ---------- reviews ----------
  function reviews() {
    $('#revList').innerHTML = db.testimonials.map((t, i) => `
      <div class="edit-row rev" data-i="${i}">
        <label>Client<input data-k="name" value="${esc(t.name)}"></label>
        <label>Review<input data-k="text" value="${esc(t.text)}"></label>
        <label>Stars<input data-k="rating" type="number" min="1" max="5" value="${t.rating || 5}"></label>
        <div class="tools"><button class="ic" data-up title="Move up">↑</button><button class="ic danger" data-rm title="Delete">✕</button></div>
      </div>`).join('') || '<p class="empty">No reviews yet.</p>';
    bindList('#revList', db.testimonials, reviews);
  }
  $('#addRev').addEventListener('click', () => { db.testimonials.push({ id: tmpId(), name: '', text: '', rating: 5 }); markDirty(); reviews(); });

  // ---------- settings ----------
  function settings() {
    const st = db.settings;
    $('#setForm').innerHTML = `
      <label>Time slot interval<select data-k="slotInterval">${[10, 15, 20, 30, 60].map((n) => `<option value="${n}" ${st.slotInterval == n ? 'selected' : ''}>Every ${n} min</option>`).join('')}</select></label>
      <label>Minimum notice<select data-k="minNoticeMin">${[[0, 'None'], [30, '30 min'], [60, '1 hour'], [120, '2 hours'], [240, '4 hours'], [1440, '1 day']].map(([n, l]) => `<option value="${n}" ${st.minNoticeMin == n ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <label class="full">How far ahead clients can book<select data-k="bookingWindowDays">${[7, 14, 21, 30, 60, 90].map((n) => `<option value="${n}" ${st.bookingWindowDays == n ? 'selected' : ''}>${n} days</option>`).join('')}</select></label>`;
    $$('#setForm [data-k]').forEach((inp) => inp.addEventListener('change', () => { st[inp.dataset.k] = +inp.value; markDirty(); }));
    db.blockedDates = (db.blockedDates || []).filter((d) => d >= ymd(new Date())).sort();
    $('#blockList').innerHTML = db.blockedDates.length ? db.blockedDates.map((d) => `<span class="chip">${niceDate(d)}<button data-unblock="${d}" title="Unblock">×</button></span>`).join('') : '<p class="muted small">No days blocked.</p>';
    $$('[data-unblock]').forEach((b) => b.addEventListener('click', () => { db.blockedDates = db.blockedDates.filter((d) => d !== b.dataset.unblock); markDirty(); settings(); }));
  }
  $('#addBlock').addEventListener('click', () => {
    const v = $('#blockDate').value; if (!v) return;
    if (!db.blockedDates.includes(v)) db.blockedDates.push(v);
    const clash = db.bookings.filter((b) => b.date === v && b.status === 'confirmed').length;
    if (clash) toast(`Heads up: ${clash} booking(s) already on that day`);
    markDirty(); settings();
  });

  // ---------- save ----------
  $('#saveBtn').addEventListener('click', async () => {
    const btn = $('#saveBtn'); btn.disabled = true; btn.textContent = 'Saving…';
    try {
      await api('/api/admin/content', { method: 'PUT', body: JSON.stringify({ shop: db.shop, copy: db.copy, sections: db.sections, theme: db.theme, services: db.services, gallery: db.gallery, testimonials: db.testimonials, settings: db.settings, blockedDates: db.blockedDates }) });
      clearDirty(); toast('Saved — live on the site'); await boot();
    } catch (e) { toast('Save failed: ' + e.message); }
    finally { btn.disabled = false; btn.textContent = 'Save changes'; }
  });

  if (token) boot();
})();
