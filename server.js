import { openDb } from './src/db.js';
import { createApp } from './src/app.js';
import { ensureAdmin } from './src/logic.js';

const db = openDb();
const port = Number(process.env.PORT || 3000);
const baseUrl = (process.env.BASE_URL || '').replace(/\/$/, '');

ensureAdmin(db, process.env.ADMIN_NAME || 'Admin');

createApp({ db, baseUrl }).listen(port, () => {
  const base = baseUrl || `http://localhost:${port}`;
  console.log(`Listening on :${port}`);
  console.log(`Schedule: ${base}/   Admin (password): ${base}/admin`);
});
