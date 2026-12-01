# CLAUDE.md

Weekly class booking app for a physiotherapy instructor (Nikol). UI text is **Slovak**; code and comments are English.

## Stack
- Node.js ≥ 22.13, ES modules, Express 4, built-in `node:sqlite` (`DatabaseSync`). No other runtime deps, no build step. Frontend JS only for the admin "unsaved changes" highlight (`DIRTY_SCRIPT` in `src/views.js`, forms marked `data-dirty`).
- Server-rendered HTML from template strings in `src/views.js`; plain HTML forms + POST → 303 redirect, flash messages via a short-lived cookie.

## Layout
- `server.js` – entry point; opens DB, ensures an admin exists, starts the server (prints the schedule and `/admin` addresses).
- `src/db.js` – schema (created on startup with `CREATE TABLE IF NOT EXISTS`), `tx()` helper.
- `src/logic.js` – all domain rules. Throw `UserError` for messages meant for the user.
- `src/time.js` – date helpers. Dates are `YYYY-MM-DD` strings, times `HH:MM`, both in studio local time (`Europe/Bratislava`); compare `"date time"` strings directly.
- `src/app.js` – routes; `createApp({ db, now, baseUrl })`, `now` is injectable for tests.
- `src/views.js` – HTML; always escape user data with `esc()`. Home is a week calendar grid (pure CSS); each session links to `/termin/:courseId/:date`, where the names and actions are. Courses have no length in the DB; the grid draws them as `SESSION_MINUTES` (60) and shows one spare hour around the sessions, at least `MIN_HOURS` (4) in total.

## Domain rules
- A course recurs weekly (`weekday` 1=Mon…7=Sun, `time`). Sessions are not stored; they are computed per date. Only deviations are stored.
- Stable members (`memberships` with `added_on`/`removed_on`) attend by default. `attendance_changes`: `cancel` (member won't come) or `join` (someone takes a free slot).
- `courses.capacity` is the total number of places, stable members included (older DBs are migrated on startup from `extra_slots`: capacity = members + extra_slots). Free = capacity − attendees. A member can be added only while members < capacity, and capacity cannot be set below the member count.
- Admin = instructor: never a course member or session attendee (enforced in `addMember`, `joinSession`, `setAdmin`).
- Changes lock at 20:00 the day before the session (`LOCK_HOUR`). Admin bypasses the lock and capacity.
- `cancelled_sessions` = admin called off a session; it is not counted in history.
- History counts past, non-cancelled sessions: a member who did not cancel counts as attended.
- Courses are archived (`archived_on`), never deleted, so history stays intact.
- The schedule and attendance pages are public (no login): visitors see everyone and can cancel/join for any non-admin person (lock and capacity still apply). Pages carry `noindex`.
- Auth is only for `/admin`: password-only form at `/admin/login`, checked against the scrypt hash from env `ADMIN_PASSWORD_HASH` (fallback: constant in `src/auth.js`; `npm run hash-password` makes one) (never commit the plain password; tests inject their own hash). Success sets the `sid` cookie to the first admin's token; 10 failures per IP lock login for 15 min. "Odhlásiť všetky zariadenia" rotates the token. Only role is `is_admin`; there must always be at least one admin.

## Commands
- `npm start` / `npm run dev` (watch mode)
- `npm run demo` – in-memory demo with mock data (3 courses × 5 people, history), port 3001; same admin password as production.
- `npm test` – `node --test`, uses in-memory SQLite. Add tests for any rule change in `test/logic.test.js`.
