import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/db.js';
import { createApp } from '../src/app.js';
import * as L from '../src/logic.js';
import { checkPassword, createLoginLimiter, hashPassword } from '../src/auth.js';

const TEST_PASSWORD = 'test-heslo';
const TEST_HASH = hashPassword(TEST_PASSWORD);

async function start() {
  const db = openDb(':memory:');
  const admin = L.ensureAdmin(db, 'Nikol');
  const anna = L.createUser(db, 'Anna');
  const c = L.createCourse(db, { name: 'Štvrtok', weekday: 4, time: '16:00', extraSlots: 2 }, '2026-11-01');
  L.addMember(db, c.id, anna.id, '2026-11-01');
  const app = createApp({ db, now: () => ({ date: '2026-11-30', time: '10:00' }), adminPasswordHash: TEST_HASH });
  const server = app.listen(0);
  await new Promise((r) => server.once('listening', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const as = (u) => ({ cookie: `sid=${u.token}` });
  return { db, admin, anna, c, base, as, close: () => server.close() };
}

test('admin logs in with the password only; wrong password is rejected', async () => {
  const t = await start();
  try {
    const login = (password) => fetch(`${t.base}/admin/login`, {
      method: 'POST', redirect: 'manual', headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ password }),
    });
    // Anonymous /admin goes to the login form.
    const r0 = await fetch(`${t.base}/admin`, { redirect: 'manual' });
    assert.equal(r0.headers.get('location'), '/admin/login');
    assert.match(await (await fetch(`${t.base}/admin/login`)).text(), /type="password"/);

    const bad = await login('zle');
    assert.equal(bad.headers.get('location'), '/admin/login');
    assert.doesNotMatch(bad.headers.get('set-cookie'), /sid=/);

    const ok = await login(TEST_PASSWORD);
    assert.equal(ok.headers.get('location'), '/admin');
    const sid = ok.headers.get('set-cookie').match(/sid=([^;]+)/)[1];
    assert.equal((await fetch(`${t.base}/admin`, { headers: { cookie: `sid=${sid}` } })).status, 200);

    // Old-style login links no longer exist.
    assert.equal((await fetch(`${t.base}/login/${t.admin.token}`, { redirect: 'manual' })).status, 404);

    // "Logout everywhere" invalidates the session cookie.
    await fetch(`${t.base}/admin/logout-everywhere`, { method: 'POST', redirect: 'manual', headers: { cookie: `sid=${sid}` } });
    assert.equal((await fetch(`${t.base}/admin`, { redirect: 'manual', headers: { cookie: `sid=${sid}` } })).status, 302);
  } finally { t.close(); }
});

test('password check and login limiter', () => {
  assert.ok(checkPassword(TEST_PASSWORD, TEST_HASH));
  assert.ok(!checkPassword('Test-heslo', TEST_HASH));
  assert.ok(!checkPassword('', TEST_HASH));
  assert.ok(!checkPassword(undefined, TEST_HASH));
  let now = 0;
  const lim = createLoginLimiter({ maxFailures: 3, windowMs: 1000, clock: () => now });
  for (let i = 0; i < 3; i++) lim.fail('ip');
  assert.ok(lim.blocked('ip'));
  assert.ok(!lim.blocked('other'));
  now = 1001;
  assert.ok(!lim.blocked('ip'));
});

test('week page lists attendees and user can cancel', async () => {
  const t = await start();
  try {
    let html = await (await fetch(`${t.base}/termin/${t.c.id}/2026-12-03`, { headers: t.as(t.anna) })).text();
    assert.match(html, /Anna/);
    assert.match(html, /Voľné: 2/);
    assert.match(html, /Neprídem/);
    const r = await fetch(`${t.base}/session/cancel`, {
      method: 'POST', redirect: 'manual',
      headers: { ...t.as(t.anna), 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ course: t.c.id, date: '2026-12-03', back: '/?week=2026-11-30' }),
    });
    assert.equal(r.status, 303);
    assert.equal(r.headers.get('location'), '/?week=2026-11-30');
    html = await (await fetch(`${t.base}/termin/${t.c.id}/2026-12-03`, { headers: t.as(t.anna) })).text();
    assert.match(html, /Voľné: 3/);
    assert.match(html, /Predsa prídem/);
  } finally { t.close(); }
});

test('admin pages are admin-only; non-admin cannot act for others', async () => {
  const t = await start();
  try {
    assert.equal((await fetch(`${t.base}/admin`, { headers: t.as(t.anna) })).status, 403);
    assert.equal((await fetch(`${t.base}/admin`, { headers: t.as(t.admin) })).status, 200);
    // Anna passes user=admin; the server must ignore it and act on Anna.
    await fetch(`${t.base}/session/join`, {
      method: 'POST', redirect: 'manual',
      headers: { ...t.as(t.anna), 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ course: t.c.id, date: '2026-12-03', user: t.admin.id }),
    });
    const s = L.sessionInfo(t.db, t.c, '2026-12-03', { date: '2026-11-30', time: '10:00' });
    assert.ok(!s.attendees.some((a) => a.id === t.admin.id));
  } finally { t.close(); }
});

test('admin can create course and add member', async () => {
  const t = await start();
  try {
    const post = (path, body) => fetch(`${t.base}${path}`, {
      method: 'POST', redirect: 'manual',
      headers: { ...t.as(t.admin), 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams(body),
    });
    await post('/admin/courses', { name: 'Pondelok', weekday: '1', time: '16:00', extraSlots: '3' });
    const mon = L.listCourses(t.db).find((c) => c.name === 'Pondelok');
    assert.equal(mon.extra_slots, 3);
    await post(`/admin/courses/${mon.id}/members`, { user: t.anna.id });
    assert.deepEqual(L.currentMembers(t.db, mon.id).map((u) => u.name), ['Anna']);
    const bad = await post('/admin/courses', { name: 'X', weekday: '9', time: '16:00', extraSlots: '1' });
    assert.match(bad.headers.get('set-cookie'), /flash=/);
  } finally { t.close(); }
});

test('public schedule: anyone sees all names and can mark a member as not coming', async () => {
  const t = await start();
  try {
    const form = { 'content-type': 'application/x-www-form-urlencoded' };

    let html = await (await fetch(`${t.base}/termin/${t.c.id}/2026-12-03`)).text();
    assert.match(html, /Anna/);
    // "neprídem" only opens a "Si Anna?" confirmation; the form submit is inside it.
    assert.match(html, /<button type="button" class="mini danger" popovertarget="(c-[^"]+)">neprídem<\/button>\s*<div popover id="\1"/);
    assert.match(html, /<h3>Si Anna\?<\/h3>/);

    // No name picked → error, nothing changes.
    await fetch(`${t.base}/session/cancel`, { method: 'POST', redirect: 'manual', headers: form, body: new URLSearchParams({ course: t.c.id, date: '2026-12-03' }) });
    // The admin cannot be targeted from the public page.
    await fetch(`${t.base}/session/join`, { method: 'POST', redirect: 'manual', headers: form, body: new URLSearchParams({ course: t.c.id, date: '2026-12-03', user: t.admin.id }) });
    let s = L.sessionInfo(t.db, t.c, '2026-12-03', { date: '2026-11-30', time: '10:00' });
    assert.deepEqual(s.attendees.map((a) => a.name), ['Anna']);

    const res = await fetch(`${t.base}/session/cancel`, { method: 'POST', redirect: 'manual', headers: form, body: new URLSearchParams({ course: t.c.id, date: '2026-12-03', user: t.anna.id, back: '/?week=2026-11-30' }) });
    assert.equal(res.status, 303);
    s = L.sessionInfo(t.db, t.c, '2026-12-03', { date: '2026-11-30', time: '10:00' });
    assert.deepEqual(s.excused.map((a) => a.name), ['Anna']);
    html = await (await fetch(`${t.base}/termin/${t.c.id}/2026-12-03`)).text();
    assert.match(html, /predsa prídem/);

    assert.equal((await fetch(`${t.base}/dochadzka`)).status, 200);
    assert.equal((await fetch(`${t.base}/admin`, { redirect: 'manual' })).headers.get('location'), '/admin/login');
    // Admin actions stay closed to the public.
    await fetch(`${t.base}/admin/users`, { method: 'POST', redirect: 'manual', headers: form, body: new URLSearchParams({ name: 'Hacker' }) });
    assert.ok(!L.listUsers(t.db).some((u) => u.name === 'Hacker'));
  } finally { t.close(); }
});

test('admin sees no join/cancel buttons for themself and is not offered as a person to add', async () => {
  const t = await start();
  try {
    const html = await (await fetch(`${t.base}/termin/${t.c.id}/2026-12-03`, { headers: t.as(t.admin) })).text();
    assert.doesNotMatch(html, />Prídem</);
    assert.doesNotMatch(html, /<option value="\d+">Nikol<\/option>/);
    const r = await fetch(`${t.base}/session/join`, {
      method: 'POST', redirect: 'manual',
      headers: { ...t.as(t.admin), 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ course: t.c.id, date: '2026-12-03' }),
    });
    assert.match(decodeURIComponent(r.headers.get('set-cookie')), /cvičiteľ/);
  } finally { t.close(); }
});

test('home page is a week calendar; a session links to its detail page', async () => {
  const t = await start();
  try {
    const html = await (await fetch(`${t.base}/?week=2026-11-30`)).text();
    assert.match(html, /class="cal"/);
    assert.match(html, new RegExp(`href="/termin/${t.c.id}/2026-12-03"`));
    assert.match(html, /<i>1\/3 <\/i><em class="cnt">voľné 2<\/em>/);
    assert.doesNotMatch(html, /action="\/session\//); // actions live on the detail page
    assert.doesNotMatch(html, /class="dh[^"]*">(so|ne) /); // no weekend columns without weekend sessions
    L.createCourse(t.db, { name: 'Sobota', weekday: 6, time: '10:00', extraSlots: 3 }, '2026-11-01');
    const withSat = await (await fetch(`${t.base}/?week=2026-11-30`)).text();
    assert.match(withSat, /class="dh[^"]*">so /);
    assert.doesNotMatch(withSat, /class="dh[^"]*">ne /);
    // Not a session day of this course → 404.
    assert.equal((await fetch(`${t.base}/termin/${t.c.id}/2026-12-02`)).status, 404);
  } finally { t.close(); }
});

test('public page: join a free slot by typing a name', async () => {
  const t = await start();
  try {
    const tomas = L.createUser(t.db, 'Tomáš Kráľ');
    const html = await (await fetch(`${t.base}/termin/${t.c.id}/2026-12-03`)).text();
    assert.match(html, /<input name="name" list="names-/);
    assert.match(html, /<option value="Tomáš Kráľ">/);
    assert.doesNotMatch(html, /<option value="Nikol">/);
    const post = (name) => fetch(`${t.base}/session/join`, {
      method: 'POST', redirect: 'manual', headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ course: t.c.id, date: '2026-12-03', name }),
    });
    await post('Tomáš'); // not an exact name → nothing happens
    await post('Nikol'); // the admin cannot be signed up
    let s = L.sessionInfo(t.db, t.c, '2026-12-03', { date: '2026-11-30', time: '10:00' });
    assert.deepEqual(s.attendees.map((a) => a.name), ['Anna']);
    await post('tomáš kráľ');
    s = L.sessionInfo(t.db, t.c, '2026-12-03', { date: '2026-11-30', time: '10:00' });
    assert.ok(s.attendees.some((a) => a.id === tomas.id));
  } finally { t.close(); }
});

test('admin cancels a single session; the next week stays', async () => {
  const t = await start();
  try {
    const page = await (await fetch(`${t.base}/termin/${t.c.id}/2026-12-03`, { headers: t.as(t.admin) })).text();
    assert.match(page, /Zrušiť len štvrtok 3\.12\./);
    const r = await fetch(`${t.base}/admin/session`, {
      method: 'POST', redirect: 'manual',
      headers: { ...t.as(t.admin), 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ course: t.c.id, date: '2026-12-03', cancelled: '1', note: 'Dovolenka', back: `/termin/${t.c.id}/2026-12-03` }),
    });
    assert.equal(r.headers.get('location'), `/termin/${t.c.id}/2026-12-03`);
    const now = { date: '2026-11-30', time: '10:00' };
    assert.equal(L.sessionInfo(t.db, t.c, '2026-12-03', now).cancelled, true);
    assert.equal(L.sessionInfo(t.db, t.c, '2026-12-10', now).cancelled, false);
    // Public sees it as cancelled, with the reason.
    assert.match(await (await fetch(`${t.base}/?week=2026-11-30`)).text(), /<em class="cnt">zrušené<\/em>/);
    assert.match(await (await fetch(`${t.base}/termin/${t.c.id}/2026-12-03`)).text(), /Dovolenka/);
    // Anonymous visitors cannot cancel sessions.
    await fetch(`${t.base}/admin/session`, {
      method: 'POST', redirect: 'manual', headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ course: t.c.id, date: '2026-12-10', cancelled: '1' }),
    });
    assert.equal(L.sessionInfo(t.db, t.c, '2026-12-10', now).cancelled, false);
  } finally { t.close(); }
});
