# Barber Website

Portfolio, price list, online booking and an admin dashboard for a barbershop.
Plain HTML/CSS/JS front end, a small Express API, deploys to **Vercel** for free.

- `/` — portfolio home page (services & prices, work, about, reviews, hours)
- `/book` — booking page
- `/admin` — dashboard: bookings, every piece of text on the site, prices, photos, hours, days off, theme

Light and dark mode on both the site and the dashboard. Prices are in Naira (₦) — changeable in the dashboard.

---

## Run it on your computer

```bash
npm install
npm run dev
```

Open http://localhost:3000 — admin is at http://localhost:3000/admin (password `admin123` locally).
Locally, data is saved to `data/db.json` and photos to `public/uploads/`.

To set your own password locally, copy `.env.example` to `.env` and edit it.

---

## Put it on GitHub

```bash
git remote add origin https://github.com/<your-username>/<repo-name>.git
git push -u origin main
```

(Create an empty repo on github.com first — no README — then run the two commands above.)

## Deploy on Vercel

1. Go to **vercel.com → Add New → Project** and import the GitHub repo. Leave the settings as they are (`vercel.json` handles it).
2. **Settings → Environment Variables**, add:
   - `ADMIN_PASSWORD` — your dashboard password
   - `SESSION_SECRET` — any long random string
3. **Storage tab** — connect two free stores to the project:
   - **Upstash Redis** (from the Marketplace) — stores bookings and site content
   - **Blob** — stores uploaded photos
4. **Deployments → Redeploy** so the new variables are picked up.

The dashboard shows a yellow warning if storage or the password isn't set up yet.

> Why the storage step? Vercel servers don't keep files between requests, so bookings and photos must live in a database / file store.

---

## Project layout

```
api/index.js        Vercel serverless entry (routes /api/* to the Express app)
lib/app.js          API routes: site content, availability, bookings, admin
lib/store.js        Storage: Upstash Redis + Vercel Blob in production, local files in dev
lib/seed.json       Starting content (shop info, services, text, photos)
public/             Website, booking page and admin dashboard (static files)
dev-server.js       Local development server
vercel.json         Vercel config
```

To reset local data, delete `data/db.json`.
