// Local development server: serves /public and the API on one port.
// On Vercel this file is not used — static files come from /public and the API from /api/index.js.
const path = require('path');
const fs = require('fs');

// Load .env if present (no extra dependency).
const envFile = path.join(__dirname, '.env');
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*"?(.*?)"?\s*$/.exec(line);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
  }
}

const express = require('express');
const app = require('./lib/app');
const store = require('./lib/store');

const server = express();
server.use(app);
server.use(express.static(path.join(__dirname, 'public'), { extensions: ['html'] }));

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`\n  Site    http://localhost:${PORT}`);
  console.log(`  Book    http://localhost:${PORT}/book`);
  console.log(`  Admin   http://localhost:${PORT}/admin   (password: ${process.env.ADMIN_PASSWORD ? 'from ADMIN_PASSWORD' : 'admin123'})`);
  console.log(`  Storage ${store.mode}\n`);
});
