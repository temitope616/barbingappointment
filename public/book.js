(async () => {
  const { $, esc, DAYS, ymd, fmt12, money, loadSite } = window.B;
  const site = await loadSite();
  document.title = `Book — ${site.shop.name}`;
  const state = { service: null, date: null, time: null };

  // Services
  $('#svcOptions').innerHTML = site.services.map((s) => `<button type="button" class="svc-opt" data-id="${esc(s.id)}"><span><b>${esc(s.name)}</b><small>${s.duration} min</small></span><span class="p">${money(s.price)}</span></button>`).join('');
  $('#svcOptions').addEventListener('click', (e) => { const b = e.target.closest('.svc-opt'); if (b) selectService(b.dataset.id); });

  // Dates
  const days = site.settings.bookingWindowDays || 30;
  const base = new Date(); base.setHours(0, 0, 0, 0);
  const out = [];
  for (let i = 0; i < days; i++) {
    const d = new Date(base); d.setDate(base.getDate() + i);
    const key = ymd(d);
    const off = site.shop.hours[DAYS[d.getDay()]].closed || (site.blockedDates || []).includes(key);
    out.push(`<button type="button" class="date" data-date="${key}" ${off ? 'disabled' : ''}><span class="w">${i === 0 ? 'Today' : d.toLocaleDateString('en', { weekday: 'short' })}</span><span class="d">${d.getDate()}</span><span class="m">${d.toLocaleDateString('en', { month: 'short' })}</span></button>`);
  }
  $('#dates').innerHTML = out.join('');
  $('#dates').addEventListener('click', (e) => {
    const b = e.target.closest('.date'); if (!b) return;
    state.date = b.dataset.date; state.time = null;
    document.querySelectorAll('.date').forEach((x) => x.classList.toggle('on', x === b));
    loadTimes(); update();
  });

  function selectService(id) {
    state.service = site.services.find((s) => s.id === id) || null; state.time = null;
    document.querySelectorAll('.svc-opt').forEach((x) => x.classList.toggle('on', x.dataset.id === id));
    loadTimes(); update();
  }

  let req = 0;
  async function loadTimes() {
    const box = $('#times');
    if (!state.service || !state.date) { box.innerHTML = '<p class="muted small">Select a service and day to see open times.</p>'; return; }
    const my = ++req;
    box.innerHTML = '<p class="muted small">Checking the book…</p>';
    const { slots } = await fetch(`/api/availability?date=${state.date}&service=${encodeURIComponent(state.service.id)}`).then((r) => r.json());
    if (my !== req) return;
    box.innerHTML = slots.length
      ? slots.map((t) => `<button type="button" class="time" data-t="${t}">${fmt12(t)}</button>`).join('')
      : '<p class="muted small">Fully booked that day — try another date.</p>';
  }
  $('#times').addEventListener('click', (e) => {
    const b = e.target.closest('.time'); if (!b) return;
    state.time = b.dataset.t;
    document.querySelectorAll('.time').forEach((x) => x.classList.toggle('on', x === b));
    update();
  });

  const form = $('#bookForm');
  form.addEventListener('input', update);
  function update() {
    const s = state.service;
    $('#sumSvc').textContent = s ? s.name : '—';
    $('#sumDur').textContent = s ? `${s.duration} min` : '—';
    $('#sumPrice').textContent = s ? money(s.price) : '—';
    $('#sumDate').textContent = state.date ? new Date(state.date + 'T00:00').toLocaleDateString('en', { weekday: 'short', day: 'numeric', month: 'short' }) : '—';
    $('#sumTime').textContent = state.time ? fmt12(state.time) : '—';
    const done = [!!s, !!state.date, !!state.time, !!(form.name.value.trim() && form.phone.value.trim())];
    document.querySelectorAll('#progress span').forEach((el, i) => el.classList.toggle('on', done[i]));
    document.querySelectorAll('.step').forEach((el) => el.classList.toggle('done', done[+el.dataset.step]));
  }

  const pre = new URLSearchParams(location.search).get('service');
  if (pre && site.services.some((s) => s.id === pre)) selectService(pre);
  const firstOpen = $('.date:not([disabled])');
  if (firstOpen) firstOpen.click();

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const err = $('#formError'); err.textContent = '';
    if (!state.service) return (err.textContent = 'Pick a service first.');
    if (!state.date) return (err.textContent = 'Choose a day.');
    if (!state.time) return (err.textContent = 'Choose a time.');
    if (!form.name.value.trim() || !form.phone.value.trim()) return (err.textContent = 'Add your name and phone number so I can reach you.');
    const fd = Object.fromEntries(new FormData(form));
    const btn = $('#bookBtn'); btn.disabled = true; btn.textContent = 'Booking…';
    try {
      const r = await fetch('/api/bookings', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...fd, serviceId: state.service.id, date: state.date, time: state.time }) });
      const data = await r.json();
      if (!r.ok) { err.textContent = data.error; if (r.status === 409) loadTimes(); return; }
      const b = data.booking;
      $('#confirmText').textContent = `${b.serviceName} on ${new Date(b.date + 'T00:00').toLocaleDateString('en', { weekday: 'long', day: 'numeric', month: 'long' })} at ${fmt12(b.time)}. See you then, ${b.name.split(' ')[0]}.`;
      $('#confirmRef').textContent = 'Ref ' + b.ref;
      $('#confirmModal').hidden = false;
      form.reset(); state.time = null; loadTimes(); update();
    } catch { err.textContent = 'Network problem — please try again or call us.'; }
    finally { btn.disabled = false; btn.textContent = 'Confirm booking'; }
  });
  $('#confirmClose').addEventListener('click', () => { $('#confirmModal').hidden = true; scrollTo({ top: 0, behavior: 'smooth' }); });
})();
