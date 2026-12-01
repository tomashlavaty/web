import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/db.js';
import * as L from '../src/logic.js';
import { isLocked, lockStamp, mondayOf, nowLocal } from '../src/time.js';

// 2026-12-03 is a Thursday.
const THU = '2026-12-03';
const TUE = '2026-12-01';

function setup() {
  const db = openDb(':memory:');
  const admin = L.ensureAdmin(db, 'Nikol');
  const course = L.createCourse(db, { name: 'Štvrtok', weekday: 4, time: '16:00', extraSlots: 2 }, '2026-11-01');
  const tue = L.createCourse(db, { name: 'Utorok', weekday: 2, time: '16:00', extraSlots: 1 }, '2026-11-01');
  const people = ['Anna', 'Boris', 'Cyril'].map((n) => L.createUser(db, n));
  for (const p of people) L.addMember(db, course.id, p.id, '2026-11-01');
  return { db, admin, course, tue, people };
}

const before = { date: '2026-11-30', time: '10:00' };

test('time helpers', () => {
  assert.equal(mondayOf(THU), '2026-11-30');
  assert.equal(lockStamp(THU), '2026-12-02 20:00');
  assert.equal(isLocked(THU, { date: '2026-12-02', time: '19:59' }), false);
  assert.equal(isLocked(THU, { date: '2026-12-02', time: '20:00' }), true);
  assert.deepEqual(nowLocal(new Date('2026-07-01T18:30:00Z')), { date: '2026-07-01', time: '20:30' }); // CEST
  assert.deepEqual(nowLocal(new Date('2026-12-31T23:30:00Z')), { date: '2027-01-01', time: '00:30' }); // CET
});

test('members attend by default; capacity = members + extra slots', () => {
  const { db, course } = setup();
  const s = L.sessionInfo(db, course, THU, before);
  assert.deepEqual(s.attendees.map((a) => a.name), ['Anna', 'Boris', 'Cyril']);
  assert.equal(s.capacity, 5);
  assert.equal(s.free, 2);
});

test('cancelling frees a slot that someone else can take; then it is full', () => {
  const { db, course, tue, people: [anna, boris] } = setup();
  L.cancelAttendance(db, { courseId: course.id, date: THU, userId: anna.id, now: before });
  let s = L.sessionInfo(db, course, THU, before);
  assert.equal(s.free, 3);
  assert.deepEqual(s.excused.map((a) => a.name), ['Anna']);

  const guests = ['D', 'E', 'F'].map((n) => L.createUser(db, n));
  for (const g of guests) L.joinSession(db, { courseId: course.id, date: THU, userId: g.id, now: before });
  s = L.sessionInfo(db, course, THU, before);
  assert.equal(s.free, 0);
  assert.equal(s.attendees.filter((a) => a.guest).length, 3);

  // Anna cannot come back, her place is taken.
  assert.throws(() => L.joinSession(db, { courseId: course.id, date: THU, userId: anna.id, now: before }), /voľné miesto/);
  // The Tuesday course has a free slot for Boris as a replacement.
  L.joinSession(db, { courseId: tue.id, date: TUE, userId: boris.id, now: before });
  assert.equal(L.sessionInfo(db, tue, TUE, before).attendees[0].name, 'Boris');
});

test('member can undo own cancellation while there is room', () => {
  const { db, course, people: [anna] } = setup();
  L.cancelAttendance(db, { courseId: course.id, date: THU, userId: anna.id, now: before });
  L.joinSession(db, { courseId: course.id, date: THU, userId: anna.id, now: before });
  const s = L.sessionInfo(db, course, THU, before);
  assert.equal(s.excused.length, 0);
  assert.equal(s.attendees.find((a) => a.id === anna.id).guest, false);
});

test('changes are locked from 20:00 the day before, except for admin', () => {
  const { db, course, admin, people: [anna] } = setup();
  const late = { date: '2026-12-02', time: '20:00' };
  assert.throws(() => L.cancelAttendance(db, { courseId: course.id, date: THU, userId: anna.id, now: late }), /uzavreté/);
  L.cancelAttendance(db, { courseId: course.id, date: THU, userId: anna.id, now: late, asAdmin: true });
  assert.equal(L.sessionInfo(db, course, THU, late).excused.length, 1);
  assert.ok(admin);
});

test('rejects dates that are not a session of the course', () => {
  const { db, course, people: [anna] } = setup();
  assert.throws(() => L.cancelAttendance(db, { courseId: course.id, date: TUE, userId: anna.id, now: before }), /neexistuje/);
  assert.throws(() => L.joinSession(db, { courseId: 999, date: THU, userId: anna.id, now: before }), /neexistuje/);
});

test('history counts default attendance, replacements and excuses', () => {
  const { db, course, tue, people: [anna, boris] } = setup();
  // Thursdays from 2026-11-05 to 2026-11-26 -> 4 sessions, all in the past at this "now".
  const n = { date: '2026-11-27', time: '12:00' };
  const at = (d) => ({ date: d, time: '08:00' });
  L.cancelAttendance(db, { courseId: course.id, date: '2026-11-12', userId: anna.id, now: at('2026-11-10') });
  L.joinSession(db, { courseId: tue.id, date: '2026-11-10', userId: anna.id, now: at('2026-11-08') });
  L.setSessionCancelled(db, course.id, '2026-11-19', true, 'Sviatok');

  const h = L.userHistory(db, anna.id, n);
  assert.equal(h.attended, 3); // 11-05, 11-26 (11-19 cancelled, 11-12 excused) + Tue 11-10 as replacement
  assert.equal(h.guest, 1);
  assert.equal(h.excused, 1);

  const sum = L.attendanceSummary(db, n).find((x) => x.user.id === boris.id);
  assert.equal(sum.attended, 3);
});

test('removing a member keeps past history but drops future sessions', () => {
  const { db, course, people: [anna] } = setup();
  L.removeMember(db, course.id, anna.id, '2026-11-20');
  assert.ok(L.sessionInfo(db, course, '2026-11-19', before).attendees.some((a) => a.id === anna.id));
  assert.ok(!L.sessionInfo(db, course, '2026-11-26', before).attendees.some((a) => a.id === anna.id));
  assert.equal(L.sessionInfo(db, course, '2026-11-26', before).capacity, 4);
});

test('archived course has no sessions afterwards', () => {
  const { db, course } = setup();
  L.archiveCourse(db, course.id, '2026-11-28');
  const c = L.getCourse(db, course.id);
  assert.equal(L.hasSessionOn(c, '2026-11-26'), true);
  assert.equal(L.hasSessionOn(c, THU), false);
});

test('cannot remove the last admin', () => {
  const { db, admin } = setup();
  assert.throws(() => L.setAdmin(db, admin.id, false), /admin/);
});

test('admin is the instructor: cannot be a member or join a session', () => {
  const { db, admin, course, people } = setup();
  assert.throws(() => L.addMember(db, course.id, admin.id, '2026-11-01'), /Admin/);
  assert.throws(() => L.joinSession(db, { courseId: course.id, date: THU, userId: admin.id, now: before, asAdmin: true }), /Admin/);
  // Promoting a current member to admin is refused until they leave their courses.
  assert.throws(() => L.setAdmin(db, people[0].id, true), /Admin/);
  L.removeMember(db, course.id, people[0].id, '2026-11-30');
  L.setAdmin(db, people[0].id, true);
  assert.equal(L.getUser(db, people[0].id).is_admin, 1);
});

test('findParticipantByName: exact name, ignores case and spaces, never the admin', () => {
  const { db, people } = setup();
  assert.equal(L.findParticipantByName(db, '  anna ').id, people[0].id);
  assert.throws(() => L.findParticipantByName(db, 'Ann'), /nepoznáme/);
  assert.throws(() => L.findParticipantByName(db, 'Nikol'), /nepoznáme/); // admin
  assert.throws(() => L.findParticipantByName(db, ''), /Napíš/);
  L.createUser(db, 'Anna');
  assert.throws(() => L.findParticipantByName(db, 'Anna'), /viac ľudí/);
});

test('admin never shows up as attendee, excused or in history, even with old data rows', () => {
  const { db, course, admin } = setup();
  // Simulate rows written by an older version that let the admin be a member.
  db.prepare("INSERT INTO memberships (course_id, user_id, added_on) VALUES (?, ?, '2026-11-01')").run(course.id, admin.id);
  db.prepare("INSERT INTO attendance_changes (course_id, date, user_id, kind) VALUES (?, '2026-12-03', ?, 'cancel')").run(course.id, admin.id);
  const s = L.sessionInfo(db, course, '2026-12-03', before);
  assert.ok(!s.attendees.some((a) => a.id === admin.id));
  assert.ok(!s.excused.some((a) => a.id === admin.id));
  assert.equal(s.capacity, 5);
  assert.ok(!L.currentMembers(db, course.id).some((u) => u.id === admin.id));
  assert.equal(L.userHistory(db, admin.id, { date: '2026-11-27', time: '12:00' }).sessions.length, 0);
});
