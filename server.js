import { openDb } from './src/db.js';
import { createApp } from './src/app.js';
import { ensureAdmin, listUsers, sharedToken } from './src/logic.js';

const db = openDb();
const port = Number(process.env.PORT || 3000);
const baseUrl = (process.env.BASE_URL || '').replace(/\/$/, '');

const created = ensureAdmin(db, process.env.ADMIN_NAME || 'Admin');
if (created || process.env.PRINT_ADMIN_LINKS === '1') {
  for (const u of listUsers(db).filter((x) => x.is_admin)) {
    console.log(`Admin "${u.name}" login link: ${baseUrl || `http://localhost:${port}`}/login/${u.token}`);
  }
  console.log(`Shared member link: ${baseUrl || `http://localhost:${port}`}/k/${sharedToken(db)}`);
}

createApp({ db, baseUrl }).listen(port, () => console.log(`Listening on :${port}`));
