import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  token TEXT NOT NULL UNIQUE,
  is_admin INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- A weekly recurring course, e.g. every Thursday 16:00.
CREATE TABLE IF NOT EXISTS courses (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  weekday INTEGER NOT NULL CHECK (weekday BETWEEN 1 AND 7), -- 1 = Monday
  time TEXT NOT NULL,                                        -- 'HH:MM'
  capacity INTEGER NOT NULL DEFAULT 4,                       -- total places, stable members included
  start_date TEXT NOT NULL,                                  -- first session on/after this date
  archived_on TEXT                                           -- no sessions on/after this date
);

-- Stable members. A membership is active for sessions with
-- added_on <= date AND (removed_on IS NULL OR date < removed_on), which keeps history correct.
CREATE TABLE IF NOT EXISTS memberships (
  id INTEGER PRIMARY KEY,
  course_id INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  added_on TEXT NOT NULL,
  removed_on TEXT
);

-- Deviations from the default for one session:
--   'cancel' = a stable member will not come, 'join' = someone takes a free slot.
CREATE TABLE IF NOT EXISTS attendance_changes (
  course_id INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  date TEXT NOT NULL,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('cancel', 'join')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (course_id, date, user_id)
);

-- Sessions the admin called off (holiday, illness …).
CREATE TABLE IF NOT EXISTS cancelled_sessions (
  course_id INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  date TEXT NOT NULL,
  note TEXT,
  PRIMARY KEY (course_id, date)
);
`;

export function openDb(file = process.env.DB_FILE || 'data/app.db') {
  if (file !== ':memory:') mkdirSync(dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec('PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL;');
  db.exec(SCHEMA);
  migrateCapacity(db);
  // The admin is the instructor and never attends; drop rows left by older versions.
  db.exec(`DELETE FROM memberships WHERE user_id IN (SELECT id FROM users WHERE is_admin = 1);
    DELETE FROM attendance_changes WHERE user_id IN (SELECT id FROM users WHERE is_admin = 1);`);
  return db;
}

// Older versions stored extra_slots (places on top of the members); now the course
// stores its total capacity. Convert once: capacity = current members + extra_slots.
function migrateCapacity(db) {
  const cols = db.prepare('PRAGMA table_info(courses)').all().map((c) => c.name);
  if (cols.includes('capacity')) return;
  tx(db, () => {
    db.exec('ALTER TABLE courses ADD COLUMN capacity INTEGER NOT NULL DEFAULT 4');
    db.exec(`UPDATE courses SET capacity = extra_slots + (
      SELECT COUNT(DISTINCT m.user_id) FROM memberships m JOIN users u ON u.id = m.user_id
      WHERE m.course_id = courses.id AND m.removed_on IS NULL AND u.is_admin = 0)`);
  });
}

/** Run fn inside a transaction. */
export function tx(db, fn) {
  db.exec('BEGIN');
  try {
    const r = fn();
    db.exec('COMMIT');
    return r;
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}
