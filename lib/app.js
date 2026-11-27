const express = require('express');
const crypto = require('crypto');
const store = require('./store');

const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'admin123';
const SESSION_SECRET = process.env.SESSION_SECRET || 'local-dev-secret:' + ADMIN_PASSWORD;

const app = express();
app.use(express.json({ limit: '4mb' }));

const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const newId = () => crypto.randomBytes(6).toString('hex');

// ---------- time helpers (shop timezone, not server timezone) ----------
const toMin = (hhmm) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };
const toHHMM = (min) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
function nowIn(tz) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date()).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, minutes: Number(p.hour) * 60 + Number(p.minute) };
}

function slotsFor(content, bookings, date, serviceId) {
  const service = content.services.find((s) => s.id === serviceId && s.active !== false);
  if (!service || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return [];
  if ((content.blockedDates || []).includes(date)) return [];
  const hours = content.shop.hours[DAYS[new Date(date + 'T00:00:00Z').getUTCDay()]];
  if (!hours || hours.closed) return [];

  const now = nowIn(content.settings.timezone || 'Africa/Lagos');
  if (date < now.date) return [];
  const minStart = date === now.date ? now.minutes + (content.settings.minNoticeMin || 0) : -1;

  const step = Number(content.settings.slotInterval) || 15;
  const open = toMin(hours.open), close = toMin(hours.close);
  const taken = bookings.filter((b) => b.date === date && b.status !== 'cancelled').map((b) => [toMin(b.time), toMin(b.time) + b.duration]);

  const out = [];
  for (let t = open; t + service.duration <= close; t += step) {
    if (t < minStart) continue;
    const end = t + service.duration;
    if (!taken.some(([s, e]) => t < e && end > s)) out.push(toHHMM(t));
  }
  return out;
}

// ---------- public ----------
app.get('/api/site', wrap(async (req, res) => {
  const c = await store.getContent();
  res.set('Cache-Control', 'no-store');
  res.json({ ...c, services: c.services.filter((s) => s.active !== false), settings: { bookingWindowDays: c.settings.bookingWindowDays } });
}));

app.get('/api/availability', wrap(async (req, res) => {
  const [c, b] = await Promise.all([store.getContent(), store.listBookings()]);
  res.set('Cache-Control', 'no-store');
  res.json({ slots: slotsFor(c, b, String(req.query.date || ''), String(req.query.service || '')) });
}));

app.post('/api/bookings', wrap(async (req, res) => {
  const { serviceId, date, time, name, phone, email, notes } = req.body || {};
  if (!name || !phone || !serviceId || !date || !time) return res.status(400).json({ error: 'Please fill in your name, phone, service, date and time.' });
  const result = await store.withLock('date:' + date, async () => {
    const [c, all] = await Promise.all([store.getContent(), store.listBookings()]);
    const service = c.services.find((s) => s.id === serviceId);
    if (!service) return { status: 400, body: { error: 'That service is no longer available.' } };
    if (!slotsFor(c, all, date, serviceId).includes(time)) return { status: 409, body: { error: 'Sorry — that slot was just taken. Please pick another time.' } };
    const booking = {
      id: newId(),
      ref: 'BK' + Date.now().toString(36).toUpperCase().slice(-6),
      serviceId, serviceName: service.name, price: service.price, duration: service.duration,
      date, time,
      name: String(name).slice(0, 80), phone: String(phone).slice(0, 30),
      email: String(email || '').slice(0, 120), notes: String(notes || '').slice(0, 500),
      status: 'confirmed', createdAt: new Date().toISOString(),
    };
    await store.saveBooking(booking);
    return { status: 200, body: { booking } };
  });
  res.status(result.status).json(result.body);
}));

// ---------- admin auth (stateless signed token, works on serverless) ----------
const sign = (v) => crypto.createHmac('sha256', SESSION_SECRET).update(v).digest('base64url');
app.post('/api/admin/login', (req, res) => {
  const a = Buffer.from(String((req.body || {}).password || '')), b = Buffer.from(ADMIN_PASSWORD);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return res.status(401).json({ error: 'Wrong password' });
  const exp = String(Date.now() + 12 * 3600 * 1000);
  res.json({ token: `${exp}.${sign(exp)}` });
});
app.use('/api/admin', (req, res, next) => {
  if (req.path === '/login') return next();
  const [exp, sig] = (req.headers.authorization || '').replace('Bearer ', '').split('.');
  const ok = exp && sig && Number(exp) > Date.now() && sig.length === sign(exp).length && crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(sign(exp)));
  if (!ok) return res.status(401).json({ error: 'Session expired' });
  next();
});

// ---------- admin ----------
app.get('/api/admin/data', wrap(async (req, res) => {
  const [content, bookings] = await Promise.all([store.getContent(), store.listBookings()]);
  res.set('Cache-Control', 'no-store');
  res.json({ ...content, bookings, storage: store.mode, images: store.imageMode, usingDefaultPassword: !process.env.ADMIN_PASSWORD });
}));

app.put('/api/admin/content', wrap(async (req, res) => {
  const cur = await store.getContent();
  const body = req.body || {};
  const next = { ...cur };
  for (const k of ['shop', 'copy', 'sections', 'theme', 'settings', 'blockedDates']) if (body[k] !== undefined) next[k] = body[k];
  if (body.services) next.services = body.services.map((s) => ({ ...s, id: s.id && !s.id.startsWith('n') ? s.id : newId(), price: Number(s.price) || 0, duration: Number(s.duration) || 30 }));
  if (body.gallery) next.gallery = body.gallery.map((g) => ({ ...g, id: g.id || newId() }));
  if (body.testimonials) next.testimonials = body.testimonials.map((t) => ({ ...t, id: t.id || newId() }));
  await store.setContent(next);
  res.json({ ok: true });
}));

app.patch('/api/admin/bookings/:id', wrap(async (req, res) => {
  const b = await store.getBooking(req.params.id);
  if (!b) return res.status(404).json({ error: 'Not found' });
  const { status } = req.body || {};
  if (['confirmed', 'completed', 'cancelled', 'no-show'].includes(status)) b.status = status;
  await store.saveBooking(b);
  res.json({ booking: b });
}));

app.delete('/api/admin/bookings/:id', wrap(async (req, res) => {
  await store.deleteBooking(req.params.id);
  res.json({ ok: true });
}));

app.post('/api/admin/upload', wrap(async (req, res) => {
  const m = /^data:image\/(png|jpe?g|webp|gif);base64,(.+)$/.exec((req.body || {}).dataUrl || '');
  if (!m) return res.status(400).json({ error: 'Unsupported image' });
  const ext = m[1] === 'jpeg' ? 'jpg' : m[1];
  const url = await store.saveImage(Buffer.from(m[2], 'base64'), ext, `image/${m[1]}`);
  res.json({ url });
}));

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: err.message || 'Server error' });
});

module.exports = app;
