(async () => {
  const { $, esc, DAYS, fmt12, money, loadSite } = window.B;
  const DAY_NAMES = { mon: 'Monday', tue: 'Tuesday', wed: 'Wednesday', thu: 'Thursday', fri: 'Friday', sat: 'Saturday', sun: 'Sunday' };
  const site = await loadSite();
  const s = site.shop;

  document.title = `${s.name} — ${s.city}`;
  $('#heroImg').style.backgroundImage = `url("${s.heroImage}")`;
  $('#aboutImg').style.backgroundImage = `url("${s.aboutImage}")`;

  // Section visibility + numbering
  let n = 0;
  document.querySelectorAll('[data-section]').forEach((el) => {
    const on = site.sections[el.dataset.section] !== false;
    el.hidden = !on;
    const idx = el.querySelector('.idx');
    if (on && idx) idx.textContent = String(++n).padStart(2, '0');
  });
  document.querySelectorAll('[data-sec-link]').forEach((a) => (a.hidden = site.sections[a.dataset.secLink] === false));

  const tel = 'tel:' + s.phone.replace(/[^\d+]/g, '');
  $('#heroPhone').href = tel;
  const ig = $('#igLink'); ig.textContent = '@' + s.instagram; ig.href = `https://instagram.com/${s.instagram}`; ig.hidden = !s.instagram;
  const ph = $('#phoneLink'); ph.textContent = s.phone; ph.href = tel;
  const wa = $('#waLink'); const waNum = String(s.whatsapp || '').replace(/\D/g, '');
  if (waNum) wa.href = `https://wa.me/${waNum}`; else { wa.previousElementSibling?.remove(); wa.remove(); }
  const em = $('#emailLink'); em.textContent = s.email; em.href = 'mailto:' + s.email;
  $('#mapsLink').href = 'https://maps.google.com/?q=' + encodeURIComponent(`${s.address}, ${s.city}`);

  // Hours
  const today = DAYS[new Date().getDay()];
  $('#hoursTable').innerHTML = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'].map((k) => {
    const h = s.hours[k];
    return `<tr class="${k === today ? 'today' : ''} ${h.closed ? 'closed' : ''}"><td>${DAY_NAMES[k]}</td><td>${h.closed ? 'Closed' : `${fmt12(h.open)} – ${fmt12(h.close)}`}</td></tr>`;
  }).join('');
  const th = s.hours[today];
  $('#todayHours').textContent = th.closed ? 'Closed today' : `Open ${fmt12(th.open)} – ${fmt12(th.close)}`;

  // Ticker
  const items = site.services.map((x) => `<span>${esc(x.name)}</span>`).join('');
  $('#ticker').innerHTML = items.repeat(4);

  // Menu
  const cats = [...new Set(site.services.map((x) => x.category || 'Services'))];
  $('#menu').innerHTML = cats.map((c) => `<div class="menu-cat">${esc(c)}</div>` + site.services.filter((x) => (x.category || 'Services') === c).map((x) => `
    <a class="menu-item reveal" href="/book?service=${encodeURIComponent(x.id)}">
      <h3>${esc(x.name)} <span class="dur">${x.duration} min</span></h3>
      <span class="price">${money(x.price)}</span>
      <p>${esc(x.desc)}</p>
      <span class="go">Book →</span>
    </a>`).join('')).join('');

  // Gallery
  $('#gallery').innerHTML = site.gallery.map((g) => `<figure class="g-item reveal"><img src="${esc(g.src)}" alt="${esc(g.caption)}" loading="lazy"><figcaption>${esc(g.caption)}</figcaption></figure>`).join('');
  const lb = $('#lightbox');
  $('#gallery').addEventListener('click', (e) => {
    const f = e.target.closest('.g-item'); if (!f) return;
    $('img', lb).src = $('img', f).src; $('p', lb).textContent = $('figcaption', f).textContent; lb.hidden = false;
  });
  lb.addEventListener('click', () => (lb.hidden = true));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') lb.hidden = true; });

  // Reviews
  $('#reviewsList').innerHTML = site.testimonials.map((t) => `<article class="review reveal"><span class="stars">${'★'.repeat(Math.min(5, Math.max(1, t.rating || 5)))}</span><blockquote>“${esc(t.text)}”</blockquote><cite>— ${esc(t.name)}</cite></article>`).join('');

  // Reveal on scroll
  const io = new IntersectionObserver((es) => es.forEach((en) => { if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); } }), { rootMargin: '0px 0px -8% 0px' });
  document.querySelectorAll('.reveal, .section-head').forEach((el) => { el.classList.add('reveal'); io.observe(el); });
})();
