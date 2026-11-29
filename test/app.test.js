import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/db.js';
import { createApp } from '../src/app.js';
import * as L from '../src/logic.js';

async function start() {
  const db = openDb(':memory:');
  const admin = L.ensureAdmin(db, 'Nikol');
  const anna = L.createUser(db, 'Anna');
  const c = L.createCourse(db, { name: 'Štvrtok', weekday: 4, time: '16:00', extraSlots: 2 }, '2026-11-01');
  L.addMember(db, c.id, anna.id, '2026-11-01');
  const app = createApp({ db, now: () => ({ date: '2026-11-30', time: '10:00' }) });
  const server = app.listen(0);
  await new Promise((r) => server.once('listening', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const as = (u) => ({ cookie: `sid=${u.token}` });
  return { db, admin, anna, c, base, as, close: () => server.close() };
}

test('login link sets cookie; anonymous users are asked to log in', async () => {
  const t = await start();
  try {
    assert.equal((await fetch(`${t.base}/`)).status, 401);
    const r = await fetch(`${t.base}/login/${t.anna.token}`, { redirect: 'manual' });
    assert.equal(r.status, 302);
    assert.match(r.headers.get('set-cookie'), /sid=/);
    assert.equal((await fetch(`${t.base}/login/nope`)).status, 404);
  } finally { t.close(); }
});

test('week page lists attendees and user can cancel', async () => {
  const t = await start();
  try {
    let html = await (await fetch(`${t.base}/?week=2026-11-30`, { headers: t.as(t.anna) })).text();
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
    html = await (await fetch(`${t.base}/?week=2026-11-30`, { headers: t.as(t.anna) })).text();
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

test('shared link: everyone sees all names and can mark anyone as not coming', async () => {
  const t = await start();
  try {
    const token = L.sharedToken(t.db);
    assert.equal((await fetch(`${t.base}/k/nope`)).status, 404);
    const r = await fetch(`${t.base}/k/${token}`, { redirect: 'manual' });
    assert.equal(r.status, 302);
    assert.match(r.headers.get('set-cookie'), /club=/);
    const club = { cookie: `club=${token}` };
    const form = { ...club, 'content-type': 'application/x-www-form-urlencoded' };

    let html = await (await fetch(`${t.base}/?week=2026-11-30`, { headers: club })).text();
    assert.match(html, /Anna/);
    assert.match(html, /neprídem/);

    // No name picked → error, nothing changes.
    await fetch(`${t.base}/session/cancel`, { method: 'POST', redirect: 'manual', headers: form, body: new URLSearchParams({ course: t.c.id, date: '2026-12-03' }) });
    // Admin cannot be targeted through the shared link.
    await fetch(`${t.base}/session/join`, { method: 'POST', redirect: 'manual', headers: form, body: new URLSearchParams({ course: t.c.id, date: '2026-12-03', user: t.admin.id }) });
    let s = L.sessionInfo(t.db, t.c, '2026-12-03', { date: '2026-11-30', time: '10:00' });
    assert.deepEqual(s.attendees.map((a) => a.name), ['Anna']);

    const res = await fetch(`${t.base}/session/cancel`, { method: 'POST', redirect: 'manual', headers: form, body: new URLSearchParams({ course: t.c.id, date: '2026-12-03', user: t.anna.id, back: '/?week=2026-11-30' }) });
    assert.equal(res.status, 303);
    s = L.sessionInfo(t.db, t.c, '2026-12-03', { date: '2026-11-30', time: '10:00' });
    assert.deepEqual(s.excused.map((a) => a.name), ['Anna']);
    html = await (await fetch(`${t.base}/?week=2026-11-30`, { headers: club })).text();
    assert.match(html, /predsa prídem/);

    assert.equal((await fetch(`${t.base}/dochadzka`, { headers: club })).status, 200);
    assert.equal((await fetch(`${t.base}/admin`, { headers: club })).status, 403);

    // A new shared link invalidates the old one.
    L.regenerateSharedToken(t.db);
    assert.equal((await fetch(`${t.base}/`, { headers: club })).status, 401);
  } finally { t.close(); }
});
