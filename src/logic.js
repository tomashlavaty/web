import { randomBytes } from 'node:crypto';
import { tx } from './db.js';
import { addDays, isLocked, isoWeekday, isValidDate, isValidTime, mondayOf, stamp } from './time.js';

export class UserError extends Error {}

export function newToken() {
  return randomBytes(18).toString('base64url');
}

// ---------- users ----------

export function createUser(db, name, { isAdmin = false } = {}) {
  name = String(name || '').trim();
  if (!name) throw new UserError('Meno je povinné.');
  const token = newToken();
  const r = db.prepare('INSERT INTO users (name, token, is_admin) VALUES (?, ?, ?)').run(name, token, isAdmin ? 1 : 0);
  return getUser(db, Number(r.lastInsertRowid));
}

export function getUser(db, id) {
  return db.prepare('SELECT * FROM users WHERE id = ?').get(id);
}

export function userByToken(db, token) {
  if (!token) return undefined;
  return db.prepare('SELECT * FROM users WHERE token = ?').get(token);
}

/** A participant (non-admin) by exact name, ignoring case and extra spaces. */
export function findParticipantByName(db, name) {
  const wanted = String(name || '').trim().replace(/\s+/g, ' ').toLocaleLowerCase('sk');
  if (!wanted) throw new UserError('Napíš svoje meno.');
  const found = listUsers(db).filter((u) => !u.is_admin && u.name.trim().replace(/\s+/g, ' ').toLocaleLowerCase('sk') === wanted);
  if (found.length === 0) throw new UserError(`Meno „${String(name).trim()}“ nepoznáme. Vyber ho zo zoznamu, ktorý sa ukáže pri písaní.`);
  if (found.length > 1) throw new UserError('S týmto menom je viac ľudí. Požiadaj cvičiteľku, nech ich rozlíši.');
  return found[0];
}

export function listUsers(db) {
  return db.prepare('SELECT * FROM users ORDER BY name COLLATE NOCASE').all();
}

export function renameUser(db, id, name) {
  name = String(name || '').trim();
  if (!name) throw new UserError('Meno je povinné.');
  db.prepare('UPDATE users SET name = ? WHERE id = ?').run(name, id);
}

export function setAdmin(db, id, isAdmin) {
  if (!isAdmin) {
    const admins = db.prepare('SELECT COUNT(*) AS n FROM users WHERE is_admin = 1 AND id != ?').get(id).n;
    if (admins === 0) throw new UserError('Musí zostať aspoň jeden admin.');
  } else {
    const member = db.prepare('SELECT 1 FROM memberships WHERE user_id = ? AND removed_on IS NULL').get(id);
    if (member) throw new UserError('Admin nemôže byť členom kurzu. Najprv túto osobu odober z kurzov.');
  }
  db.prepare('UPDATE users SET is_admin = ? WHERE id = ?').run(isAdmin ? 1 : 0, id);
}

export function regenerateToken(db, id) {
  db.prepare('UPDATE users SET token = ? WHERE id = ?').run(newToken(), id);
}

export function deleteUser(db, id) {
  const u = getUser(db, id);
  if (u?.is_admin) setAdmin(db, id, false); // throws if last admin
  db.prepare('DELETE FROM users WHERE id = ?').run(id);
}

/** Make sure at least one admin exists; returns the admin created, if any. */
export function ensureAdmin(db, name = 'Admin') {
  const n = db.prepare('SELECT COUNT(*) AS n FROM users WHERE is_admin = 1').get().n;
  if (n > 0) return null;
  return createUser(db, name, { isAdmin: true });
}

// ---------- courses ----------

function validateCourse({ name, weekday, time, capacity }) {
  name = String(name || '').trim();
  weekday = Number(weekday);
  capacity = Number(capacity);
  if (!name) throw new UserError('Názov kurzu je povinný.');
  if (!Number.isInteger(weekday) || weekday < 1 || weekday > 7) throw new UserError('Neplatný deň v týždni.');
  if (!isValidTime(time)) throw new UserError('Čas musí byť v tvare HH:MM.');
  if (!Number.isInteger(capacity) || capacity < 1 || capacity > 50) throw new UserError('Kapacita musí byť celé číslo od 1 do 50.');
  return { name, weekday, time, capacity };
}

export function createCourse(db, input, today) {
  const c = validateCourse(input);
  const startDate = input.startDate && isValidDate(input.startDate) ? input.startDate : today;
  const r = db.prepare(
    'INSERT INTO courses (name, weekday, time, capacity, start_date) VALUES (?, ?, ?, ?, ?)',
  ).run(c.name, c.weekday, c.time, c.capacity, startDate);
  return getCourse(db, Number(r.lastInsertRowid));
}

export function updateCourse(db, id, input) {
  const c = validateCourse(input);
  const members = currentMembers(db, id).length;
  if (c.capacity < members) throw new UserError(`Kapacita nemôže byť menšia ako počet stálych členov (${members}).`);
  db.prepare('UPDATE courses SET name = ?, weekday = ?, time = ?, capacity = ? WHERE id = ?')
    .run(c.name, c.weekday, c.time, c.capacity, id);
}

export function archiveCourse(db, id, today) {
  db.prepare('UPDATE courses SET archived_on = ? WHERE id = ? AND archived_on IS NULL').run(today, id);
}

export function restoreCourse(db, id) {
  db.prepare('UPDATE courses SET archived_on = NULL WHERE id = ?').run(id);
}

export function getCourse(db, id) {
  return db.prepare('SELECT * FROM courses WHERE id = ?').get(id);
}

export function listCourses(db, { includeArchived = false } = {}) {
  const where = includeArchived ? '' : 'WHERE archived_on IS NULL';
  return db.prepare(`SELECT * FROM courses ${where} ORDER BY weekday, time, name`).all();
}

// ---------- memberships ----------

export function currentMembers(db, courseId) {
  return db.prepare(`
    SELECT u.* FROM memberships m JOIN users u ON u.id = m.user_id
    WHERE m.course_id = ? AND m.removed_on IS NULL AND u.is_admin = 0 ORDER BY u.name COLLATE NOCASE`).all(courseId);
}

export function addMember(db, courseId, userId, today) {
  const exists = db.prepare(
    'SELECT 1 FROM memberships WHERE course_id = ? AND user_id = ? AND removed_on IS NULL',
  ).get(courseId, userId);
  if (exists) return;
  const user = getUser(db, userId);
  if (!user || !getCourse(db, courseId)) throw new UserError('Neznámy používateľ alebo kurz.');
  if (user.is_admin) throw new UserError('Admin je cvičiteľ, nemôže byť členom kurzu.');
  if (currentMembers(db, courseId).length >= getCourse(db, courseId).capacity) {
    throw new UserError('Kurz je plný. Najprv zvýš kapacitu kurzu.');
  }
  tx(db, () => {
    // A membership added and removed on the same day would otherwise leave an empty row.
    db.prepare('DELETE FROM memberships WHERE course_id = ? AND user_id = ? AND added_on = removed_on').run(courseId, userId);
    db.prepare('INSERT INTO memberships (course_id, user_id, added_on) VALUES (?, ?, ?)').run(courseId, userId, today);
  });
}

export function removeMember(db, courseId, userId, today) {
  db.prepare(
    'UPDATE memberships SET removed_on = ? WHERE course_id = ? AND user_id = ? AND removed_on IS NULL',
  ).run(today, courseId, userId);
}

// ---------- sessions ----------

/** Whether the course has a (possibly cancelled) session on that date. */
export function hasSessionOn(course, date) {
  return isValidDate(date)
    && isoWeekday(date) === course.weekday
    && date >= course.start_date
    && (!course.archived_on || date < course.archived_on);
}

export function sessionDate(course, monday) {
  return addDays(monday, course.weekday - 1);
}

/** Who comes to one session, and how many places are left. */
export function sessionInfo(db, course, date, now) {
  const members = db.prepare(`
    SELECT u.id, u.name FROM memberships m JOIN users u ON u.id = m.user_id
    WHERE m.course_id = ? AND m.added_on <= ? AND (m.removed_on IS NULL OR ? < m.removed_on) AND u.is_admin = 0
    GROUP BY u.id ORDER BY u.name COLLATE NOCASE`).all(course.id, date, date);
  const changes = db.prepare(`
    SELECT c.user_id, c.kind, u.name FROM attendance_changes c JOIN users u ON u.id = c.user_id
    WHERE c.course_id = ? AND c.date = ? AND u.is_admin = 0 ORDER BY c.created_at, u.name`).all(course.id, date);
  const cancelledRow = db.prepare('SELECT note FROM cancelled_sessions WHERE course_id = ? AND date = ?').get(course.id, date);

  const memberIds = new Set(members.map((m) => m.id));
  const cancelIds = new Set(changes.filter((c) => c.kind === 'cancel').map((c) => c.user_id));

  const attendees = members.filter((m) => !cancelIds.has(m.id)).map((m) => ({ id: m.id, name: m.name, guest: false }));
  const excused = members.filter((m) => cancelIds.has(m.id)).map((m) => ({ id: m.id, name: m.name }));
  for (const c of changes) {
    if (c.kind === 'join' && !memberIds.has(c.user_id)) attendees.push({ id: c.user_id, name: c.name, guest: true });
  }
  const capacity = course.capacity;
  return {
    course,
    date,
    time: course.time,
    attendees,
    excused,
    capacity,
    free: Math.max(0, capacity - attendees.length),
    locked: isLocked(date, now),
    past: stamp(now) >= `${date} ${course.time}`,
    cancelled: Boolean(cancelledRow),
    cancelNote: cancelledRow?.note || '',
  };
}

export function weekSessions(db, monday, now) {
  return listCourses(db, { includeArchived: true })
    .map((c) => ({ c, date: sessionDate(c, monday) }))
    .filter(({ c, date }) => hasSessionOn(c, date))
    .map(({ c, date }) => sessionInfo(db, c, date, now))
    .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));
}

function loadSession(db, courseId, date, now) {
  const course = getCourse(db, courseId);
  if (!course || !hasSessionOn(course, date)) throw new UserError('Takýto termín neexistuje.');
  const s = sessionInfo(db, course, date, now);
  if (s.cancelled) throw new UserError('Tento termín je zrušený.');
  return s;
}

function checkOpen(s, asAdmin) {
  if (asAdmin) return;
  if (s.locked) throw new UserError('Zmeny pre tento termín sú už uzavreté (do 20:00 predchádzajúceho dňa).');
}

/** User will not come to this session (frees a place). */
export function cancelAttendance(db, { courseId, date, userId, now, asAdmin = false }) {
  return tx(db, () => {
    const s = loadSession(db, courseId, date, now);
    checkOpen(s, asAdmin);
    const a = s.attendees.find((x) => x.id === userId);
    if (!a) throw new UserError('Na tento termín nie si prihlásený/á.');
    if (a.guest) {
      db.prepare('DELETE FROM attendance_changes WHERE course_id = ? AND date = ? AND user_id = ?').run(courseId, date, userId);
    } else {
      db.prepare(`INSERT INTO attendance_changes (course_id, date, user_id, kind) VALUES (?, ?, ?, 'cancel')
        ON CONFLICT (course_id, date, user_id) DO UPDATE SET kind = 'cancel', created_at = datetime('now')`).run(courseId, date, userId);
    }
  });
}

/** User takes a place in this session (own course after cancelling, or a free slot elsewhere). */
export function joinSession(db, { courseId, date, userId, now, asAdmin = false }) {
  return tx(db, () => {
    const s = loadSession(db, courseId, date, now);
    checkOpen(s, asAdmin);
    const user = getUser(db, userId);
    if (!user) throw new UserError('Neznámy používateľ.');
    if (user.is_admin) throw new UserError('Admin je cvičiteľ, na cvičenie sa neprihlasuje.');
    if (s.attendees.some((x) => x.id === userId)) throw new UserError('Na tento termín už si prihlásený/á.');
    if (s.free <= 0 && !asAdmin) throw new UserError('Na tomto termíne už nie je voľné miesto.');
    if (s.excused.some((x) => x.id === userId)) {
      db.prepare('DELETE FROM attendance_changes WHERE course_id = ? AND date = ? AND user_id = ?').run(courseId, date, userId);
    } else {
      db.prepare(`INSERT INTO attendance_changes (course_id, date, user_id, kind) VALUES (?, ?, ?, 'join')
        ON CONFLICT (course_id, date, user_id) DO UPDATE SET kind = 'join', created_at = datetime('now')`).run(courseId, date, userId);
    }
  });
}

export function setSessionCancelled(db, courseId, date, cancelled, note = '') {
  const course = getCourse(db, courseId);
  if (!course || !hasSessionOn(course, date)) throw new UserError('Takýto termín neexistuje.');
  if (cancelled) {
    db.prepare(`INSERT INTO cancelled_sessions (course_id, date, note) VALUES (?, ?, ?)
      ON CONFLICT (course_id, date) DO UPDATE SET note = excluded.note`).run(courseId, date, String(note || '').trim());
  } else {
    db.prepare('DELETE FROM cancelled_sessions WHERE course_id = ? AND date = ?').run(courseId, date);
  }
}

// ---------- history ----------

/** All sessions of all courses that already took place (not cancelled), newest first. */
function pastSessions(db, now, { userId } = {}) {
  const out = [];
  for (const c of listCourses(db, { includeArchived: true })) {
    let date = addDays(mondayOf(c.start_date), c.weekday - 1);
    if (date < c.start_date) date = addDays(date, 7);
    for (; date <= now.date; date = addDays(date, 7)) {
      if (!hasSessionOn(c, date)) break;
      const s = sessionInfo(db, c, date, now);
      if (!s.past || s.cancelled) continue;
      if (userId && !s.attendees.some((a) => a.id === userId) && !s.excused.some((a) => a.id === userId)) continue;
      out.push(s);
    }
  }
  return out.sort((a, b) => `${b.date} ${b.time}`.localeCompare(`${a.date} ${a.time}`));
}

export function userHistory(db, userId, now) {
  const sessions = pastSessions(db, now, { userId }).map((s) => {
    const a = s.attendees.find((x) => x.id === userId);
    return { course: s.course, date: s.date, time: s.time, attended: Boolean(a), guest: Boolean(a?.guest) };
  });
  return {
    sessions,
    attended: sessions.filter((s) => s.attended).length,
    excused: sessions.filter((s) => !s.attended).length,
    guest: sessions.filter((s) => s.guest).length,
  };
}

/** Attendance counts per user over all past sessions. */
export function attendanceSummary(db, now) {
  const counts = new Map(listUsers(db).map((u) => [u.id, { user: u, attended: 0, excused: 0, guest: 0 }]));
  for (const s of pastSessions(db, now)) {
    for (const a of s.attendees) {
      const c = counts.get(a.id);
      if (!c) continue;
      c.attended += 1;
      if (a.guest) c.guest += 1;
    }
    for (const e of s.excused) {
      const c = counts.get(e.id);
      if (c) c.excused += 1;
    }
  }
  return [...counts.values()];
}
