// Writes a consistent copy of the SQLite database (safe while the app is running).
// Usage: node scripts/backup.js [target-dir]   (default: backups/)
// Keeps the newest KEEP copies and deletes older ones.
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';

const KEEP = 30;
const source = process.env.DB_FILE || 'data/app.db';
const dir = process.argv[2] || 'backups';
mkdirSync(dir, { recursive: true });

const stamp = new Date().toISOString().slice(0, 10);
const target = join(dir, `app-${stamp}.db`);
rmSync(target, { force: true });

const db = new DatabaseSync(source, { readOnly: true });
db.prepare('VACUUM INTO ?').run(target);
db.close();

const old = readdirSync(dir).filter((f) => /^app-\d{4}-\d{2}-\d{2}\.db$/.test(f)).sort().slice(0, -KEEP);
for (const f of old) rmSync(join(dir, f));
console.log(`Backup: ${target}`);
