import { WEEKDAYS, WEEKDAYS_SHORT, addDays, formatDate, formatDateLong, isoWeekday, lockStamp, mondayOf } from './time.js';

export function esc(v) {
  return String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

const CSS = `
:root{--bg:#f6f7f9;--card:#fff;--text:#1d2330;--muted:#6b7280;--line:#e5e7eb;--accent:#0f766e;--accent-soft:#ccfbf1;--warn:#b45309;--warn-soft:#fef3c7;--bad:#b91c1c;--bad-soft:#fee2e2}
@media (prefers-color-scheme:dark){:root{--bg:#111418;--card:#1b2027;--text:#e6e8eb;--muted:#9aa3af;--line:#2b323c;--accent:#2dd4bf;--accent-soft:#123c38;--warn:#fbbf24;--warn-soft:#3a2e10;--bad:#f87171;--bad-soft:#3b1717}}
*{box-sizing:border-box}
body{margin:0;font:16px/1.45 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;background:var(--bg);color:var(--text)}
a{color:var(--accent)}
header{background:var(--card);border-bottom:1px solid var(--line)}
.wrap{max-width:860px;margin:0 auto;padding:0 16px}
header .wrap{display:flex;gap:16px;align-items:center;justify-content:space-between;min-height:56px;flex-wrap:wrap}
header a{color:inherit;text-decoration:none}
.brand{font-weight:700}
nav a{margin-left:14px;color:var(--muted)} nav a.on{color:var(--text);font-weight:600}
main{padding:20px 0 48px}
h1{font-size:1.4rem;margin:0 0 4px} h2{font-size:1.1rem;margin:28px 0 10px}
.muted{color:var(--muted)} .small{font-size:.875rem}
.weeknav{display:flex;align-items:center;justify-content:space-between;gap:8px;margin:12px 0 16px}
.card{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:14px 16px;margin-bottom:12px}
.card.mine{border-color:var(--accent)}
.card.off{opacity:.65}
.row{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;flex-wrap:wrap}
.when{font-weight:700} .cname{color:var(--muted)}
.badge{display:inline-block;padding:2px 8px;border-radius:999px;font-size:.8rem;font-weight:600;background:var(--line)}
.badge.free{background:var(--accent-soft);color:var(--accent)} .badge.full{background:var(--warn-soft);color:var(--warn)} .badge.bad{background:var(--bad-soft);color:var(--bad)}
.people{display:flex;flex-wrap:wrap;gap:6px;margin:10px 0 0;padding:0;list-style:none}
.people li{background:var(--bg);border:1px solid var(--line);border-radius:999px;padding:3px 11px;font-size:1rem;display:flex;align-items:center;gap:4px}
.people li.in{background:var(--accent-soft);border-color:var(--accent)} /* coming */
.people li.me{font-weight:600}
.people li.slot{border-style:dashed;color:var(--muted);font-size:.9rem}
.people li.gone{background:var(--warn-soft);border-color:var(--warn);color:var(--warn)} /* not coming */
.people li.gone .nm{text-decoration:line-through}
.people form{display:inline;margin:0}
.x{border:0;background:none;color:var(--muted);cursor:pointer;padding:0 0 0 2px;font-size:1rem;line-height:1}
.mini{font-size:.75rem;padding:1px 8px;border-radius:999px;margin-left:4px}
.modal{border:1px solid var(--line);border-radius:14px;background:var(--card);color:var(--text);padding:20px;width:min(360px,calc(100vw - 32px));font-size:1rem;font-weight:400;box-shadow:0 12px 40px rgba(0,0,0,.35)}
.modal::backdrop{background:rgba(0,0,0,.5)}
.modal h3{margin:0 0 6px;font-size:1.2rem}
.modal p{margin:0 0 16px}
.modal .actions{justify-content:flex-end;margin:0}
.modal form{display:inline}
.sheet{max-height:min(80vh,560px);overflow:auto}
.sheet .names{display:flex;flex-direction:column;gap:8px;margin:0 0 16px}
.sheet .names button{width:100%;text-align:left;font-size:1.1rem;padding:14px 16px}
.sheet .names form{display:block}
@media (max-width:700px){.sheet{width:100vw;max-width:100vw;max-height:85vh;margin:auto 0 0;border-radius:16px 16px 0 0;border-bottom:0}}
.navform{display:inline;margin-left:14px} .linkbtn{border:0;background:none;padding:0;color:var(--muted);font:inherit;cursor:pointer}
.admintools{margin-top:14px;padding-top:12px;border-top:1px dashed var(--line)}
.actions{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:12px}
button,.btn{font:inherit;border:1px solid var(--line);background:var(--card);color:var(--text);border-radius:8px;padding:7px 14px;cursor:pointer;text-decoration:none;display:inline-block}
button.primary{background:var(--accent);border-color:var(--accent);color:#fff}
@media (prefers-color-scheme:dark){button.primary{color:#062b27}}
button.danger{color:var(--bad);border-color:var(--bad)}
input,select{font:inherit;padding:7px 10px;border:1px solid var(--line);border-radius:8px;background:var(--card);color:var(--text);max-width:100%}
form.inline{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:0}
table{width:100%;border-collapse:collapse;background:var(--card);border:1px solid var(--line);border-radius:12px;overflow:hidden}
th,td{text-align:left;padding:8px 10px;border-bottom:1px solid var(--line);vertical-align:top}
th{font-size:.85rem;color:var(--muted);font-weight:600}
.tablewrap{overflow-x:auto}
.flash{padding:10px 14px;border-radius:8px;margin-bottom:14px}
.flash.err{background:var(--bad-soft);color:var(--bad)} .flash.ok{background:var(--accent-soft);color:var(--accent)}
code.link{word-break:break-all;font-size:.8rem}
.stats{display:flex;gap:12px;flex-wrap:wrap;margin:12px 0}
.stat{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:12px 16px;min-width:120px}
.stat b{display:block;font-size:1.6rem}
.wrap.wide{max-width:1180px}
.calwrap{overflow-x:auto;overflow-y:hidden;margin:0 0 12px;border:1px solid var(--line);border-radius:12px;background:var(--card)}
.cal{display:grid;--tc:52px;--full:minmax(84px,1fr);--empty:minmax(84px,1fr)}
@media (max-width:700px){.cal{--tc:36px;--full:minmax(68px,1fr);--empty:minmax(22px,.3fr)} .dh span{display:block} .dh{padding:8px 2px;font-size:.72rem} .dh.empty span{display:none} .ev{padding:3px 4px} .ev i{display:none}}
.ev i{font-style:normal}
.dh{padding:10px 4px;text-align:center;font-size:.85rem;font-weight:600;color:var(--muted);border-bottom:1px solid var(--line);text-transform:capitalize}
.dh span{color:var(--text)}
.dh.today span{background:var(--accent);color:var(--card);border-radius:999px;padding:1px 7px}
.hours{position:relative;box-sizing:content-box;padding-bottom:14px}
.hr{position:absolute;right:6px;transform:translateY(-50%);font-size:.8rem;color:var(--muted)}
.hr:first-child{transform:none}
.dc{position:relative;border-left:1px solid var(--line);background-image:repeating-linear-gradient(to bottom,var(--line) 0 1px,transparent 1px var(--hour))}
.dc.we{background-color:var(--bg)}
.ev{position:absolute;display:flex;flex-direction:column;gap:3px;overflow:hidden;padding:6px 8px;border-radius:8px;border-left:3px solid var(--accent);background:var(--accent-soft);color:var(--text);text-decoration:none;font-size:.85rem;line-height:1.3}
.ev b{font-size:.95rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ev span{color:var(--muted);white-space:nowrap}
.ev:hover{filter:brightness(1.08);box-shadow:0 2px 8px rgba(0,0,0,.18)}
.ev .cnt{display:inline-block;font-style:normal;font-weight:700;font-size:.75rem;line-height:1.35;padding:0 7px;border-radius:999px;background:var(--accent);color:var(--card);margin-top:1px}
.ev.full{border-color:var(--warn);background:var(--warn-soft)} .ev.full .cnt{background:var(--warn)}
.ev.off{border-color:var(--bad);background:var(--bad-soft)} .ev.off b{text-decoration:line-through} .ev.off .cnt{background:var(--bad)}
.ev.past{opacity:.5}
.ev.mine{box-shadow:inset 0 0 0 1.5px var(--accent)}
.nowline{position:absolute;left:0;right:0;border-top:2px solid var(--bad);z-index:2;pointer-events:none}
.nowline::before{content:"";position:absolute;left:-4px;top:-5px;width:8px;height:8px;border-radius:50%;background:var(--bad)}
@media (max-width:700px){.ev b{font-size:.8rem} .hr{font-size:.66rem;right:3px}}
`;

// The only script in the app: turns "Uložiť" green while a form has unsaved changes.
const DIRTY_SCRIPT = `<script>
for (const f of document.querySelectorAll('form[data-dirty]')) {
  const btn = f.querySelector('button');
  const dirty = () => [...f.elements].some((el) => (el.tagName === 'SELECT'
    ? [...el.options].some((o) => o.selected !== o.defaultSelected)
    : el.tagName === 'INPUT' && el.value !== el.defaultValue));
  const update = () => btn.classList.toggle('primary', dirty());
  f.addEventListener('input', update);
  f.addEventListener('change', update);
}
</script>`;

export function layout({ title, user, shared = false, active = '', flash, body, wide = false }) {
  const link = (href, key, text) => `<a href="${href}" class="${active === key ? 'on' : ''}">${text}</a>`;
  let nav = '';
  if (user) {
    nav = user.is_admin
      ? `<nav>${link('/', 'week', 'Rozvrh')}${link('/dochadzka', 'summary', 'Dochádzka')}${link('/admin', 'admin', 'Admin')}<form method="post" action="/logout" class="navform"><button class="linkbtn">Odhlásiť</button></form></nav>`
      : `<nav>${link('/', 'week', 'Rozvrh')}${link('/me', 'me', 'Moja účasť')}</nav>`;
  } else if (shared) {
    nav = `<nav>${link('/', 'week', 'Rozvrh')}${link('/dochadzka', 'summary', 'Dochádzka')}${link('/admin', 'admin', 'Admin')}</nav>`;
  }
  const flashHtml = flash ? `<div class="flash ${flash.type === 'error' ? 'err' : 'ok'}">${esc(flash.text)}</div>` : '';
  return `<!doctype html><html lang="sk"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow">
<title>${esc(title)} · Cvičenia</title><style>${CSS}</style></head><body>
<header><div class="wrap${wide ? ' wide' : ''}"><a class="brand" href="/">Cvičenia</a>${nav}</div></header>
<main><div class="wrap${wide ? ' wide' : ''}">${flashHtml}${body}</div></main></body></html>`;
}

function lockText(date) {
  const [d, t] = lockStamp(date).split(' ');
  return `${WEEKDAYS_SHORT[isoWeekday(d)]} ${formatDate(d)} ${t}`;
}

function hidden(fields) {
  return Object.entries(fields).map(([k, v]) => `<input type="hidden" name="${esc(k)}" value="${esc(v)}">`).join('');
}

// Shared-link view: everyone is listed and each person changes their own line.
function sharedSessionCard(s, users, back) {
  const key = { course: s.course.id, date: s.date, back };
  const open = !s.cancelled && !s.past && !s.locked;
  // The page is public, so each change asks "Si {meno}?" first. Uses the
  // popover attribute (no JavaScript): the button opens it, "Áno" submits.
  const when = `${WEEKDAYS[isoWeekday(s.date)]} ${formatDate(s.date)} o ${esc(s.time)}`;
  const confirmBtn = (path, person, cls, text, yes, explain) => {
    if (!open) return '';
    const id = `c-${s.course.id}-${s.date}-${person.id}`;
    return `<button type="button" class="mini ${cls}" popovertarget="${id}">${text}</button>
<div popover id="${id}" class="modal"><h3>Si ${esc(person.name)}?</h3><p class="muted">${explain}</p>
<div class="actions"><button type="button" popovertarget="${id}" popovertargetaction="hide">Nie, späť</button>
<form method="post" action="${path}">${hidden({ ...key, user: person.id })}<button class="${cls}">${yes}</button></form></div></div>`;
  };

  const people = s.attendees.map((a) => `<li class="in">${esc(a.name)}${a.guest ? ' <span class="muted small">(náhrada)</span>' : ''}${
    confirmBtn('/session/cancel', a, 'danger', 'neprídem', 'Áno, neprídem', `Odhlásiš sa z termínu ${when} a uvoľníš miesto.`)}</li>`);
  for (let i = 0; i < s.free && !s.cancelled; i++) people.push('<li class="slot">voľné miesto</li>');
  const excused = s.excused.map((a) => `<li class="gone"><span class="nm">${esc(a.name)}</span>${
    s.free > 0 ? confirmBtn('/session/join', a, 'primary', 'predsa prídem', 'Áno, prídem', `Znova sa prihlásiš na termín ${when}.`) : ''}</li>`).join('');

  let status;
  let join = '';
  if (s.cancelled) status = s.cancelNote ? esc(s.cancelNote) : 'Tento termín sa nekoná.';
  else if (s.past) status = 'Termín už prebehol.';
  else if (s.locked) status = 'Zmeny sú uzavreté.';
  else {
    status = `Zmeny do ${lockText(s.date)}`;
    const taken = new Set([...s.attendees, ...s.excused].map((a) => a.id));
    const outside = users.filter((u) => !u.is_admin && !taken.has(u.id));
    if (s.free > 0 && outside.length) {
      // A list of big name buttons in a popover (no JavaScript; a bottom sheet on phones).
      // Picking a name submits it; the server matches the exact name.
      const sheetId = `pick-${s.course.id}-${s.date}`;
      join = `<button type="button" class="primary" popovertarget="${sheetId}">Prídem na voľné miesto</button>
<div popover id="${sheetId}" class="modal sheet"><h3>Kto príde?</h3><p class="muted">Vyber svoje meno, prihlásiš sa na termín ${when}.</p>
<div class="names">${outside.map((u) => `<form method="post" action="/session/join">${hidden(key)}<button name="name" value="${esc(u.name)}">${esc(u.name)}</button></form>`).join('')}</div>
<div class="actions"><button type="button" popovertarget="${sheetId}" popovertargetaction="hide">Zrušiť</button></div></div>`;
    }
  }

  return `<section class="card ${s.cancelled || s.past ? 'off' : ''}" id="s-${s.course.id}-${s.date}">
  <div class="row"><div><div class="when">${WEEKDAYS[isoWeekday(s.date)]} ${formatDate(s.date)} · ${esc(s.time)}</div><div class="cname">${esc(s.course.name)}</div></div>
  <div>${cardBadge(s)} <span class="muted small">${s.attendees.length}/${s.capacity}</span></div></div>
  <ul class="people">${people.join('')}</ul>
  ${excused ? `<div class="small muted" style="margin-top:8px">Neprídu:</div><ul class="people">${excused}</ul>` : ''}
  <div class="actions">${join}<span class="muted small">${status}</span></div>
</section>`;
}

function cardBadge(s) {
  if (s.cancelled) return '<span class="badge bad">Zrušené</span>';
  if (s.free > 0) return `<span class="badge free">Voľné: ${s.free}</span>`;
  return '<span class="badge full">Plné</span>';
}

function sessionCard(s, user, users, back) {
  const meIn = s.attendees.some((a) => a.id === user.id);
  const meExcused = s.excused.some((a) => a.id === user.id);
  const isAdmin = Boolean(user.is_admin);
  const key = { course: s.course.id, date: s.date, back };

  const badge = cardBadge(s);

  const removeBtn = (a) => (isAdmin && !s.cancelled
    ? `<form method="post" action="/session/cancel">${hidden({ ...key, user: a.id })}<button class="x" title="Odhlásiť">×</button></form>` : '');
  const people = s.attendees.map((a) => `<li class="in${a.id === user.id ? ' me' : ''}">${esc(a.name)}${a.guest ? ' <span class="muted small">(náhrada)</span>' : ''}${removeBtn(a)}</li>`);
  for (let i = 0; i < s.free && !s.cancelled; i++) people.push('<li class="slot">voľné miesto</li>');
  const excused = s.excused.map((a) => `<li class="gone ${a.id === user.id ? 'me' : ''}"><span class="nm">${esc(a.name)}</span></li>`).join('');

  let action = '';
  let status = '';
  if (s.cancelled) {
    status = s.cancelNote ? esc(s.cancelNote) : 'Tento termín sa nekoná.';
  } else if (s.past) {
    status = 'Termín už prebehol.';
  } else if (s.locked) {
    status = 'Zmeny sú uzavreté.';
  } else {
    status = `Zmeny do ${lockText(s.date)}`;
    if (isAdmin) action = ''; // the admin is the instructor, not a participant
    else if (meIn) action = `<form method="post" action="/session/cancel">${hidden(key)}<button class="danger">Neprídem</button></form>`;
    else if (s.free > 0) action = `<form method="post" action="/session/join">${hidden(key)}<button class="primary">${meExcused ? 'Predsa prídem' : 'Prídem'}</button></form>`;
  }

  let adminTools = '';
  if (isAdmin && !s.past) {
    const outside = users.filter((u) => !u.is_admin && !s.attendees.some((a) => a.id === u.id));
    const addForm = !s.cancelled && outside.length
      ? `<form method="post" action="/session/join" class="inline">${hidden(key)}<select name="user" aria-label="Pridať osobu">${
        outside.map((u) => `<option value="${u.id}">${esc(u.name)}</option>`).join('')}</select><button>Pridať</button></form>`
      : '';
    const day = `${WEEKDAYS[isoWeekday(s.date)].toLowerCase()} ${formatDate(s.date)}`;
    const toggle = `<form method="post" action="/admin/session" class="inline">${hidden({ ...key, cancelled: s.cancelled ? '0' : '1' })}${
      s.cancelled ? '<button class="primary">Obnoviť termín</button>'
        : `<input name="note" placeholder="Dôvod (nepovinné)" size="22"><button class="danger">Zrušiť len ${esc(day)}</button>`}</form>`;
    adminTools = `<div class="admintools"><b class="small">Admin</b>
<div class="small muted">${s.cancelled ? 'Termín je zrušený. Obnovením sa vráti do rozvrhu.' : `Zrušíš iba tento jeden termín (${esc(day)}). Ostatné týždne zostanú. Členovia uvidia v rozvrhu „zrušené“ aj s dôvodom.`}</div>
<div class="actions">${toggle}</div>${addForm ? `<div class="actions">${addForm}</div>` : ''}</div>`;
  }

  return `<section class="card ${meIn && !s.cancelled ? 'mine' : ''} ${s.cancelled || s.past ? 'off' : ''}" id="s-${s.course.id}-${s.date}">
  <div class="row"><div><div class="when">${WEEKDAYS[isoWeekday(s.date)]} ${formatDate(s.date)} · ${esc(s.time)}</div><div class="cname">${esc(s.course.name)}</div></div>
  <div>${badge} <span class="muted small">${s.attendees.length}/${s.capacity}</span></div></div>
  <ul class="people">${people.join('')}</ul>
  ${excused ? `<div class="small muted" style="margin-top:8px">Neprídu:</div><ul class="people">${excused}</ul>` : ''}
  <div class="actions">${action}<span class="muted small">${status}</span></div>
  ${adminTools}
</section>`;
}

// ---------- week calendar ----------

const SESSION_MINUTES = 60; // courses have no length in the DB; used for drawing only
const HOUR_PX = 76;
const MIN_HOURS = 4; // grid always shows at least this many hours, so a lone session isn't squeezed
const toMin = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
const hhmm = (m) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

export function sessionUrl(s) {
  return `/termin/${s.course.id}/${s.date}`;
}

function calendarEvent(s, user, lane, lanes, startMin) {
  const top = ((toMin(s.time) - startMin) / 60) * HOUR_PX;
  const height = (SESSION_MINUTES / 60) * HOUR_PX - 2;
  const mine = user && s.attendees.some((a) => a.id === user.id);
  let cls = s.free > 0 ? 'open' : 'full';
  // <i> parts are hidden on phones to save width.
  let info = `<i>${s.attendees.length}/${s.capacity} </i><em class="cnt">${s.free > 0 ? `voľné ${s.free}` : 'plné'}</em>`;
  if (s.cancelled) { cls = 'off'; info = '<em class="cnt">zrušené</em>'; }
  const style = `top:${top}px;height:${height}px;left:calc(${(100 / lanes) * lane}% + 3px);width:calc(${100 / lanes}% - 6px)`;
  return `<a class="ev ${cls}${s.past ? ' past' : ''}${mine && !s.cancelled ? ' mine' : ''}" href="${sessionUrl(s)}" style="${style}">
<b>${esc(s.course.name)}</b><span>${esc(s.time)}<i> – ${hhmm(toMin(s.time) + SESSION_MINUTES)}</i></span><span>${info}</span></a>`;
}

function weekCalendar({ sessions, monday, today, now, user }) {
  const starts = sessions.map((s) => toMin(s.time));
  // One spare hour before the first and after the last session, at least MIN_HOURS in total.
  let startHour = starts.length ? Math.max(0, Math.floor(Math.min(...starts) / 60) - 1) : 8;
  let endHour = starts.length ? Math.min(24, Math.ceil((Math.max(...starts) + SESSION_MINUTES) / 60) + 1) : 16;
  while (endHour - startHour < MIN_HOURS) {
    if (endHour < 24) endHour++;
    if (endHour - startHour < MIN_HOURS && startHour > 0) startHour--;
  }
  const startMin = startHour * 60;
  const bodyPx = (endHour - startHour) * HOUR_PX;

  const hours = [];
  for (let h = startHour; h <= endHour; h++) {
    hours.push(`<div class="hr" style="top:${(h - startHour) * HOUR_PX}px">${String(h).padStart(2, '0')}:00</div>`);
  }

  // Mon–Fri; a weekend day only shows up when a session falls on it.
  const weekdays = [1, 2, 3, 4, 5, 6, 7].filter((wd) => wd <= 5 || sessions.some((s) => s.date === addDays(monday, wd - 1)));
  const days = weekdays.map((wd) => {
    const date = addDays(monday, wd - 1);
    const daySessions = sessions.filter((s) => s.date === date).sort((a, b) => a.time.localeCompare(b.time));
    // Side-by-side lanes for sessions that overlap in time.
    const laneEnds = [];
    const placed = daySessions.map((s) => {
      const start = toMin(s.time);
      let lane = laneEnds.findIndex((end) => end <= start);
      if (lane < 0) lane = laneEnds.length;
      laneEnds[lane] = start + SESSION_MINUTES;
      return { s, lane };
    });
    const lanes = Math.max(1, laneEnds.length);
    const nowMin = now ? toMin(now.time) : -1;
    const nowLine = date === today && nowMin >= startMin && nowMin <= endHour * 60
      ? `<div class="nowline" style="top:${((nowMin - startMin) / 60) * HOUR_PX}px"></div>` : '';
    return {
      width: daySessions.length ? 'var(--full)' : 'var(--empty)', // empty days shrink on phones
      head: `<div class="dh${date === today ? ' today' : ''}${wd >= 6 ? ' we' : ''}${daySessions.length ? '' : ' empty'}">${WEEKDAYS_SHORT[wd]} <span>${formatDate(date)}</span></div>`,
      col: `<div class="dc${wd >= 6 ? ' we' : ''}">${placed.map(({ s, lane }) => calendarEvent(s, user, lane, lanes, startMin)).join('')}${nowLine}</div>`,
    };
  });

  return `<div class="calwrap"><div class="cal" style="--hour:${HOUR_PX}px;grid-template-columns:var(--tc) ${days.map((d) => d.width).join(' ')}">
<div class="dh corner"></div>${days.map((d) => d.head).join('')}
<div class="hours" style="height:${bodyPx}px">${hours.join('')}</div>${days.map((d) => d.col).join('')}
</div></div>`;
}

export function weekPage({ user, shared = false, monday, sessions, today, now, flash }) {
  const sunday = addDays(monday, 6);
  const thisWeek = monday <= today && today <= sunday;
  const lastDay = addDays(monday, Math.max(5, ...sessions.map((s) => isoWeekday(s.date))) - 1);
  const hint = user?.is_admin
    ? 'Klikni na termín: uvidíš, kto príde, môžeš ľudí odhlásiť alebo pridať a termín zrušiť.'
    : 'Klikni na termín: uvidíš, kto príde. Ak neprídeš, daj pri svojom mene <b>neprídem</b> (do 20:00 deň vopred). Na voľné miesto sa prihlásiš výberom mena.';
  return layout({
    title: 'Rozvrh', user, shared, active: 'week', flash, wide: true,
    body: `<div class="weeknav"><a class="btn" href="/?week=${addDays(monday, -7)}">←</a>
<div style="text-align:center"><b>${formatDate(monday)} – ${formatDateLong(lastDay)}</b>${thisWeek ? '' : `<br><a class="small" href="/">tento týždeň</a>`}</div>
<a class="btn" href="/?week=${addDays(monday, 7)}">→</a></div>
${sessions.length ? weekCalendar({ sessions, monday, today, now, user }) : `<div class="card muted">Tento týždeň nie sú žiadne cvičenia.${user?.is_admin ? ' Kurzy pridáš v <a href="/admin">Admin</a>.' : ''}</div>`}
<p class="muted small">${hint}</p>`,
  });
}

/** One session with everyone's names and the actions. */
export function sessionPage({ user, shared = false, users, s, flash }) {
  const back = sessionUrl(s);
  const card = user ? sessionCard(s, user, users, back) : sharedSessionCard(s, users, back);
  return layout({
    title: `${s.course.name} ${formatDate(s.date)}`, user, shared, active: 'week', flash,
    body: `<p class="small"><a href="/?week=${mondayOf(s.date)}">← Späť na týždeň</a></p>${card}`,
  });
}

export function summaryPage({ user, shared, summary }) {
  const rows = summary
    .sort((a, b) => b.attended - a.attended || a.user.name.localeCompare(b.user.name, 'sk'))
    .map((s) => `<tr><td><a href="/dochadzka/${s.user.id}">${esc(s.user.name)}</a></td><td>${s.attended}</td><td>${s.guest}</td><td>${s.excused}</td></tr>`).join('');
  return layout({
    title: 'Dochádzka', user, shared, active: 'summary',
    body: `<h1>Dochádzka</h1>
<p class="muted small">Klikni na meno pre podrobnosti.</p>
${rows ? `<div class="tablewrap"><table><thead><tr><th>Meno</th><th>Účasti</th><th>Z toho náhrady</th><th>Ospravedlnení</th></tr></thead><tbody>${rows}</tbody></table></div>` : '<p class="muted">Zatiaľ nikto.</p>'}`,
  });
}

export function mePage({ user, shared = false, person, history, flash }) {
  const rows = history.sessions.map((s) => `<tr><td>${formatDateLong(s.date)}</td><td>${esc(s.time)}</td><td>${esc(s.course.name)}</td><td>${
    s.attended ? (s.guest ? 'prišiel/a (náhrada)' : 'prišiel/a') : '<span class="muted">ospravedlnený/á</span>'}</td></tr>`).join('');
  const title = person ? `Dochádzka: ${person.name}` : 'Moja účasť';
  return layout({
    title, user, shared, active: person ? 'summary' : 'me', flash,
    body: `${person ? '<p class="small"><a href="/dochadzka">← Dochádzka</a></p>' : ''}<h1>${esc(title)}</h1>
<div class="stats"><div class="stat"><b>${history.attended}</b><span class="muted small">účastí spolu</span></div>
<div class="stat"><b>${history.guest}</b><span class="muted small">z toho náhrady</span></div>
<div class="stat"><b>${history.excused}</b><span class="muted small">ospravedlnení</span></div></div>
<p class="muted small">Ráta sa každý odcvičený termín: ak si stály člen a neodhlásil/a si sa, počíta sa ti účasť.</p>
${rows ? `<div class="tablewrap"><table><thead><tr><th>Dátum</th><th>Čas</th><th>Kurz</th><th>Stav</th></tr></thead><tbody>${rows}</tbody></table></div>` : '<p class="muted">Zatiaľ žiadna história.</p>'}`,
  });
}

export function adminPage({ user, users, courses, members, summary, baseUrl, flash }) {
  const dayOptions = (sel) => WEEKDAYS.slice(1).map((d, i) => `<option value="${i + 1}" ${sel === i + 1 ? 'selected' : ''}>${d}</option>`).join('');

  const courseCards = courses.map((c) => {
    const m = members.get(c.id) || [];
    const others = users.filter((u) => !u.is_admin && !m.some((x) => x.id === u.id));
    return `<section class="card ${c.archived_on ? 'off' : ''}">
<form method="post" action="/admin/courses/${c.id}" class="inline" data-dirty>
  <input name="name" value="${esc(c.name)}" required size="16" aria-label="Názov">
  <select name="weekday" aria-label="Deň">${dayOptions(c.weekday)}</select>
  <input name="time" type="time" value="${esc(c.time)}" required aria-label="Čas">
  <label class="small">kapacita <input name="capacity" type="number" min="1" max="50" value="${c.capacity}" style="width:64px"></label>
  <button>Uložiť</button>
</form>
<div class="small muted" style="margin-top:8px">Stáli členovia (${m.length}) · kapacita ${c.capacity} · voľné ${Math.max(0, c.capacity - m.length)}</div>
<ul class="people">${m.map((u) => `<li>${esc(u.name)}<form method="post" action="/admin/courses/${c.id}/members/${u.id}/remove"><button class="x" title="Odobrať z kurzu">×</button></form></li>`).join('') || '<li class="slot">zatiaľ nikto</li>'}</ul>
<div class="actions">
${others.length && !c.archived_on ? `<form method="post" action="/admin/courses/${c.id}/members" class="inline"><select name="user" aria-label="Člen">${others.map((u) => `<option value="${u.id}">${esc(u.name)}</option>`).join('')}</select><button>Pridať člena</button></form>` : ''}
<form method="post" action="/admin/courses/${c.id}/${c.archived_on ? 'restore' : 'archive'}">${c.archived_on
    ? `<span class="small muted">Archivovaný od ${formatDateLong(c.archived_on)} </span><button>Obnoviť</button>`
    : '<button class="danger" title="Kurz zmizne z rozvrhu, história zostane">Ukončiť kurz</button>'}</form>
</div></section>`;
  }).join('');

  const userRows = users.filter((u) => !u.is_admin).map((u) => `<tr>
<td><form method="post" action="/admin/users/${u.id}" class="inline" data-dirty><input name="name" value="${esc(u.name)}" size="18" aria-label="Meno"><button>Uložiť</button></form></td>
<td><form method="post" action="/admin/users/${u.id}/delete"><button class="danger" title="Zmaže osobu aj jej históriu">Zmazať</button></form></td></tr>`).join('');

  const summaryRows = summary
    .filter((s) => !s.user.is_admin)
    .sort((a, b) => b.attended - a.attended || a.user.name.localeCompare(b.user.name, 'sk'))
    .map((s) => `<tr><td>${esc(s.user.name)}</td><td>${s.attended}</td><td>${s.guest}</td><td>${s.excused}</td></tr>`).join('');

  return layout({
    title: 'Admin', user, active: 'admin', flash,
    body: `<h1>Admin</h1>
<h2>Kurzy</h2>
${courseCards || '<p class="muted">Zatiaľ žiadne kurzy.</p>'}
<section class="card"><b>Nový týždenný kurz</b>
<form method="post" action="/admin/courses" class="inline" style="margin-top:10px">
<input name="name" placeholder="Názov, napr. Štvrtok 16:00" required size="20">
<select name="weekday" required><option value="" selected disabled>Deň v týždni</option>${dayOptions(0)}</select>
<input name="time" type="time" value="16:00" required>
<label class="small">kapacita <input name="capacity" type="number" min="1" max="50" value="6" style="width:64px"></label>
<button class="primary">Pridať kurz</button></form></section>

<h2>Adresa pre členov</h2>
<section class="card">
<p class="muted small" style="margin-top:0">Rozvrh je verejný, prihlasovať sa netreba. Pošli členom túto adresu (napr. do skupiny na WhatsApp); kto ju otvorí, vidí všetky mená a pri mene môže dať „neprídem“ alebo sa prihlásiť na voľné miesto.</p>
<code class="link">${esc(`${baseUrl}/`)}</code>
</section>

<h2>Ľudia</h2>
<form method="post" action="/admin/users" class="inline" style="margin-bottom:12px"><input name="name" placeholder="Meno a priezvisko" required><button class="primary">Pridať osobu</button></form>
<div class="tablewrap"><table><thead><tr><th>Meno</th><th></th></tr></thead><tbody>${userRows}</tbody></table></div>

<h2>Prihlásenie</h2>
<section class="card"><p class="muted small" style="margin-top:0">Admin sa prihlasuje heslom na <code>${esc(`${baseUrl}/admin`)}</code>. Ak si sa prihlásila na cudzom zariadení, odhlás všetky zariadenia naraz.</p>
<form method="post" action="/admin/logout-everywhere"><button class="danger">Odhlásiť všetky zariadenia</button></form></section>

<h2>Dochádzka spolu</h2>
<div class="tablewrap"><table><thead><tr><th>Meno</th><th>Účasti</th><th>Z toho náhrady</th><th>Ospravedlnení</th></tr></thead><tbody>${summaryRows}</tbody></table></div>
${DIRTY_SCRIPT}`,
  });
}

export function loginPage({ flash }) {
  return layout({
    title: 'Prihlásenie admina', flash,
    body: `<section class="card" style="max-width:360px;margin:24px auto">
<h1>Prihlásenie admina</h1>
<form method="post" action="/admin/login" style="display:flex;flex-direction:column;gap:12px;margin-top:12px">
<input type="password" name="password" placeholder="Heslo" aria-label="Heslo" autocomplete="current-password" required autofocus>
<button class="primary">Prihlásiť</button></form>
<p class="small" style="margin-bottom:0"><a href="/">← Späť na rozvrh</a></p></section>`,
  });
}

export function messagePage({ title, text, user }) {
  return layout({ title, user, body: `<h1>${esc(title)}</h1><p>${text}</p>` });
}
