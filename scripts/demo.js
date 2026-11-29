// Demo server with mock data in an in-memory database (never touches data/app.db).
// `npm run demo`, then open the printed links. Dates are relative to today,
// so there is always some history and an upcoming week to click through.
import { openDb } from '../src/db.js';
import { createApp } from '../src/app.js';
import * as L from '../src/logic.js';
import { addDays, mondayOf, nowLocal } from '../src/time.js';

const db = openDb(':memory:');
const today = nowLocal();
const monday = mondayOf(today.date);
const start = addDays(monday, -28); // four weeks of history

L.ensureAdmin(db, 'Nikol');

const COURSES = [
  { name: 'Pondelok ráno', weekday: 1, time: '09:00', extraSlots: 2,
    people: ['Anna Nováková', 'Mária Kováčová', 'Jana Horváthová', 'Zuzana Varga', 'Katarína Tóthová'] },
  { name: 'Streda večer', weekday: 3, time: '17:30', extraSlots: 2,
    people: ['Peter Baláž', 'Lucia Molnárová', 'Martin Szabó', 'Eva Šimková', 'Tomáš Novák'] },
  { name: 'Štvrtok poobede', weekday: 4, time: '16:00', extraSlots: 1,
    people: ['Dana Mináčová', 'Boris Kováč', 'Cyril Horváth', 'Ivana Kráľová', 'Michal Polák'] },
];

const courses = COURSES.map(({ people, ...c }) => {
  const course = L.createCourse(db, c, start);
  const members = people.map((name) => L.createUser(db, name));
  for (const m of members) L.addMember(db, course.id, m.id, start);
  return { course, members };
});

// Changes go through the normal rules; asAdmin only skips the time lock so
// that past weeks can be filled in.
const on = (c, week) => addDays(monday, week * 7 + c.course.weekday - 1);
const cancel = (c, week, i) => L.cancelAttendance(db, { courseId: c.course.id, date: on(c, week), userId: c.members[i].id, now: today, asAdmin: true });
const join = (c, week, who) => L.joinSession(db, { courseId: c.course.id, date: on(c, week), userId: who.id, now: today, asAdmin: true });

const [mon, wed, thu] = courses;
// History
cancel(mon, -3, 1); join(mon, -3, wed.members[0]);
cancel(wed, -3, 4);
cancel(thu, -2, 2); join(thu, -2, mon.members[3]);
L.setSessionCancelled(db, wed.course.id, on(wed, -2), true, 'Sviatok');
cancel(mon, -1, 0); cancel(mon, -1, 4);
cancel(wed, -1, 2); join(wed, -1, thu.members[1]);
// This and next week
cancel(thu, 0, 1);
cancel(mon, 1, 2); join(mon, 1, thu.members[4]);
cancel(wed, 1, 0);

const port = Number(process.env.PORT || 3001);
const base = `http://localhost:${port}`;
createApp({ db }).listen(port, () => {
  console.log(`Demo running (in-memory data, ${courses.length} courses × 5 people).`);
  console.log(`Schedule (public): ${base}/`);
  console.log(`Admin (password):  ${base}/admin`);
});
