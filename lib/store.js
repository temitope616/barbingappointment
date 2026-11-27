// Storage adapter.
// - On Vercel: Upstash Redis (content + bookings) and Vercel Blob (images).
// - Locally: data/db.json and public/uploads/.
const fs = require('fs');
const path = require('path');
const seed = require('./seed.json');

const REDIS_URL = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
const REDIS_TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
const BLOB_TOKEN = process.env.BLOB_READ_WRITE_TOKEN;
const ON_VERCEL = !!process.env.VERCEL;

// Fill in any keys missing from stored content (e.g. after an update adds new fields).
function withDefaults(content) {
  const c = content || {};
  const out = { ...JSON.parse(JSON.stringify(seed)), ...c };
  for (const k of ['shop', 'copy', 'sections', 'theme', 'settings']) out[k] = { ...seed[k], ...(c[k] || {}) };
  out.shop.hours = { ...seed.shop.hours, ...((c.shop || {}).hours || {}) };
  return out;
}

// ---------- Redis backend ----------
function redisStore() {
  const { Redis } = require('@upstash/redis');
  const redis = new Redis({ url: REDIS_URL, token: REDIS_TOKEN });
  return {
    mode: 'redis',
    async getContent() { return withDefaults(await redis.get('content')); },
    async setContent(c) { await redis.set('content', c); },
    async listBookings() { return Object.values((await redis.hgetall('bookings')) || {}); },
    async getBooking(id) { return redis.hget('bookings', id); },
    async saveBooking(b) { await redis.hset('bookings', { [b.id]: b }); },
    async deleteBooking(id) { await redis.hdel('bookings', id); },
    async withLock(key, fn) {
      for (let i = 0; i < 20; i++) {
        if (await redis.set('lock:' + key, '1', { nx: true, ex: 10 })) {
          try { return await fn(); } finally { await redis.del('lock:' + key); }
        }
        await new Promise((r) => setTimeout(r, 150));
      }
      throw new Error('Busy — please try again.');
    },
  };
}

// ---------- File backend ----------
function fileStore() {
  const dir = ON_VERCEL ? '/tmp' : path.join(__dirname, '..', 'data');
  const file = path.join(dir, 'db.json');
  fs.mkdirSync(dir, { recursive: true });
  const read = () => (fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : { content: null, bookings: [] });
  const write = (db) => { fs.writeFileSync(file + '.tmp', JSON.stringify(db, null, 2)); fs.renameSync(file + '.tmp', file); };
  let chain = Promise.resolve();
  return {
    mode: ON_VERCEL ? 'temporary' : 'file',
    async getContent() { return withDefaults(read().content); },
    async setContent(c) { const db = read(); db.content = c; write(db); },
    async listBookings() { return read().bookings; },
    async getBooking(id) { return read().bookings.find((b) => b.id === id) || null; },
    async saveBooking(b) { const db = read(); const i = db.bookings.findIndex((x) => x.id === b.id); i >= 0 ? (db.bookings[i] = b) : db.bookings.push(b); write(db); },
    async deleteBooking(id) { const db = read(); db.bookings = db.bookings.filter((b) => b.id !== id); write(db); },
    async withLock(_key, fn) { const run = chain.then(fn, fn); chain = run.catch(() => {}); return run; },
  };
}

const store = REDIS_URL && REDIS_TOKEN ? redisStore() : fileStore();

// ---------- Images ----------
store.imageMode = BLOB_TOKEN ? 'blob' : ON_VERCEL ? 'none' : 'file';
store.saveImage = async (buffer, ext, contentType) => {
  const name = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  if (BLOB_TOKEN) {
    const { put } = require('@vercel/blob');
    const blob = await put(`gallery/${name}`, buffer, { access: 'public', contentType });
    return blob.url;
  }
  if (ON_VERCEL) throw new Error('Image uploads need Vercel Blob storage. Connect a Blob store in your Vercel project (Storage tab), then redeploy.');
  const dir = path.join(__dirname, '..', 'public', 'uploads');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, name), buffer);
  return `/uploads/${name}`;
};

module.exports = store;
