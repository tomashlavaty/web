import { openDb } from './src/db.js';
import { createApp } from './src/app.js';
import { ensureAdmin } from './src/logic.js';

const db = openDb();
const port = Number(process.env.PORT || 3000);
// Some hosts (e.g. alwaysdata) require binding to a specific address given in IP/HOST.
const host = process.env.IP || process.env.HOST || undefined;
const baseUrl = (process.env.BASE_URL || '').replace(/\/$/, '');

ensureAdmin(db, process.env.ADMIN_NAME || 'Admin');

createApp({ db, baseUrl }).listen(port, host, () => {
  const base = baseUrl || `http://localhost:${port}`;
  console.log(`Listening on :${port}`);
  console.log(`Schedule: ${base}/   Admin (password): ${base}/admin`);
});
