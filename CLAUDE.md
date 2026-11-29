# CLAUDE.md

Weekly class booking app for a physiotherapy instructor (Nikol). UI text is **Slovak**; code and comments are English.

## Stack
- Node.js ≥ 22.13, ES modules, Express 4, built-in `node:sqlite` (`DatabaseSync`). No other runtime deps, no build step, no frontend JS.
- Server-rendered HTML from template strings in `src/views.js`; plain HTML forms + POST → 303 redirect, flash messages via a short-lived cookie.

## Layout
- `server.js` – entry point; opens DB, ensures an admin exists (prints its login link), starts the server.
- `src/db.js` – schema (created on startup with `CREATE TABLE IF NOT EXISTS`), `tx()` helper.
- `src/logic.js` – all domain rules. Throw `UserError` for messages meant for the user.
- `src/time.js` – date helpers. Dates are `YYYY-MM-DD` strings, times `HH:MM`, both in studio local time (`Europe/Bratislava`); compare `"date time"` strings directly.
- `src/app.js` – routes; `createApp({ db, now, baseUrl })`, `now` is injectable for tests.
- `src/views.js` – HTML; always escape user data with `esc()`.

## Domain rules
- A course recurs weekly (`weekday` 1=Mon…7=Sun, `time`). Sessions are not stored; they are computed per date. Only deviations are stored.
- Stable members (`memberships` with `added_on`/`removed_on`) attend by default. `attendance_changes`: `cancel` (member won't come) or `join` (someone takes a free slot).
- Capacity = active members + `extra_slots`. Free = capacity − attendees.
- Changes lock at 20:00 the day before the session (`LOCK_HOUR`). Admin bypasses the lock and capacity.
- `cancelled_sessions` = admin called off a session; it is not counted in history.
- History counts past, non-cancelled sessions: a member who did not cancel counts as attended.
- Courses are archived (`archived_on`), never deleted, so history stays intact.
- Auth: per-user secret token in a login link → `sid` cookie. Only role is `is_admin`; there must always be at least one admin.
- Shared member link `/k/<token>` (token in `settings.shared_token`) → `club` cookie. Visitors see everyone and can cancel/join for any non-admin person (lock and capacity still apply). A personal `sid` takes precedence.

## Commands
- `npm start` / `npm run dev` (watch mode)
- `npm test` – `node --test`, uses in-memory SQLite. Add tests for any rule change in `test/logic.test.js`.
