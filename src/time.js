// Dates are plain 'YYYY-MM-DD' strings and times 'HH:MM' strings in local
// (studio) time. Comparing "YYYY-MM-DD HH:MM" strings is chronological.

export const TZ = process.env.TZ_STUDIO || 'Europe/Bratislava';
export const LOCK_HOUR = '20:00'; // changes close at this time the day before

export const WEEKDAYS = ['', 'Pondelok', 'Utorok', 'Streda', 'Štvrtok', 'Piatok', 'Sobota', 'Nedeľa'];
export const WEEKDAYS_SHORT = ['', 'po', 'ut', 'st', 'št', 'pi', 'so', 'ne'];

/** Current local date/time in the studio time zone. */
export function nowLocal(date = new Date(), tz = TZ) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    }).formatToParts(date).map((p) => [p.type, p.value]),
  );
  return { date: `${parts.year}-${parts.month}-${parts.day}`, time: `${parts.hour}:${parts.minute}` };
}

export function stamp(now) {
  return `${now.date} ${now.time}`;
}

function toUTC(dateStr) {
  return new Date(`${dateStr}T00:00:00Z`);
}

export function isValidDate(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = toUTC(s);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

export function isValidTime(s) {
  return typeof s === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
}

export function addDays(dateStr, n) {
  const d = toUTC(dateStr);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** ISO weekday: 1 = Monday … 7 = Sunday. */
export function isoWeekday(dateStr) {
  const d = toUTC(dateStr).getUTCDay();
  return d === 0 ? 7 : d;
}

export function mondayOf(dateStr) {
  return addDays(dateStr, 1 - isoWeekday(dateStr));
}

/** The moment ("YYYY-MM-DD HH:MM") after which a session can no longer be changed. */
export function lockStamp(dateStr) {
  return `${addDays(dateStr, -1)} ${LOCK_HOUR}`;
}

export function isLocked(dateStr, now) {
  return stamp(now) >= lockStamp(dateStr);
}

export function formatDate(dateStr) {
  const [, m, d] = dateStr.split('-');
  return `${Number(d)}.${Number(m)}.`;
}

export function formatDateLong(dateStr) {
  const [y, m, d] = dateStr.split('-');
  return `${Number(d)}.${Number(m)}.${y}`;
}
