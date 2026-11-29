import { WEEKDAYS, WEEKDAYS_SHORT, addDays, formatDate, formatDateLong, isoWeekday, lockStamp } from './time.js';

export function esc(v) {
  return String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

const CSS = `
:root{--bg:#f6f7f9;--card:#fff;--text:#1d2330;--muted:#6b7280;--line:#e5e7eb;--accent:#0f766e;--accent-soft:#ccfbf1;--warn:#b45309;--warn-soft:#fef3c7;--bad:#b91c1c;--bad-soft:#fee2e2}
@media (prefers-color-scheme:dark){:root{--bg:#111418;--card:#1b2027;--text:#e6e8eb;--muted:#9aa3af;--line:#2b323c;--accent:#2dd4bf;--accent-soft:#123c38;--warn:#fbbf24;--warn-soft:#3a2e10;--bad:#f87171;--bad-soft:#3b1717}}
*{box-sizing:border-box}
body{margin:0;font:16px/1.45 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;background:var(--bg);color:var(--text)}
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
.people li{background:var(--bg);border:1px solid var(--line);border-radius:999px;padding:2px 10px;font-size:.9rem;display:flex;align-items:center;gap:4px}
.people li.me{border-color:var(--accent);font-weight:600}
.people li.slot{border-style:dashed;color:var(--muted)}
.people li.gone{color:var(--muted)} .people li.gone .nm{text-decoration:line-through}
.people form{display:inline;margin:0}
.x{border:0;background:none;color:var(--muted);cursor:pointer;padding:0 0 0 2px;font-size:1rem;line-height:1}
.mini{font-size:.75rem;padding:1px 8px;border-radius:999px;margin-left:4px}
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
`;

export function layout({ title, user, shared = false, active = '', flash, body }) {
  const link = (href, key, text) => `<a href="${href}" class="${active === key ? 'on' : ''}">${text}</a>`;
  let nav = '';
  if (user) {
    nav = `<nav>${link('/', 'week', 'Rozvrh')}${link('/me', 'me', 'Moja účasť')}${user.is_admin ? link('/admin', 'admin', 'Admin') : ''}</nav>`;
  } else if (shared) {
    nav = `<nav>${link('/', 'week', 'Rozvrh')}${link('/dochadzka', 'summary', 'Dochádzka')}</nav>`;
  }
  const flashHtml = flash ? `<div class="flash ${flash.type === 'error' ? 'err' : 'ok'}">${esc(flash.text)}</div>` : '';
  return `<!doctype html><html lang="sk"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)} · Cvičenia</title><style>${CSS}</style></head><body>
<header><div class="wrap"><a class="brand" href="/">Cvičenia</a>${nav}</div></header>
<main><div class="wrap">${flashHtml}${body}</div></main></body></html>`;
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
  const btn = (path, userId, cls, text) => (open
    ? `<form method="post" action="${path}">${hidden({ ...key, user: userId })}<button class="mini ${cls}">${text}</button></form>` : '');

  const people = s.attendees.map((a) => `<li>${esc(a.name)}${a.guest ? ' <span class="muted small">(náhrada)</span>' : ''}${
    btn('/session/cancel', a.id, 'danger', 'neprídem')}</li>`);
  for (let i = 0; i < s.free && !s.cancelled; i++) people.push('<li class="slot">voľné miesto</li>');
  const excused = s.excused.map((a) => `<li class="gone"><span class="nm">${esc(a.name)}</span>${
    s.free > 0 ? btn('/session/join', a.id, 'primary', 'predsa prídem') : ''}</li>`).join('');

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
      join = `<form method="post" action="/session/join" class="inline">${hidden(key)}<select name="user" aria-label="Meno" required><option value="">Vyber meno…</option>${
        outside.map((u) => `<option value="${u.id}">${esc(u.name)}</option>`).join('')}</select><button class="primary">Prídem na voľné miesto</button></form>`;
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
  const people = s.attendees.map((a) => `<li class="${a.id === user.id ? 'me' : ''}">${esc(a.name)}${a.guest ? ' <span class="muted small">(náhrada)</span>' : ''}${removeBtn(a)}</li>`);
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
    if (meIn) action = `<form method="post" action="/session/cancel">${hidden(key)}<button class="danger">Neprídem</button></form>`;
    else if (s.free > 0) action = `<form method="post" action="/session/join">${hidden(key)}<button class="primary">${meExcused ? 'Predsa prídem' : 'Prídem'}</button></form>`;
  }

  let adminTools = '';
  if (isAdmin && !s.past) {
    const outside = users.filter((u) => !s.attendees.some((a) => a.id === u.id));
    const addForm = !s.cancelled && outside.length
      ? `<form method="post" action="/session/join" class="inline">${hidden(key)}<select name="user" aria-label="Pridať osobu">${
        outside.map((u) => `<option value="${u.id}">${esc(u.name)}</option>`).join('')}</select><button>Pridať</button></form>`
      : '';
    const toggle = `<form method="post" action="/admin/session" class="inline">${hidden({ ...key, cancelled: s.cancelled ? '0' : '1' })}${
      s.cancelled ? '<button>Obnoviť termín</button>' : '<input name="note" placeholder="Dôvod (nepovinné)" size="14"><button class="danger">Zrušiť termín</button>'}</form>`;
    adminTools = `<details class="small" style="margin-top:10px"><summary class="muted">Admin</summary><div class="actions">${addForm}${toggle}</div></details>`;
  }

  return `<section class="card ${meIn && !s.cancelled ? 'mine' : ''} ${s.cancelled || s.past ? 'off' : ''}" id="s-${s.course.id}-${s.date}">
  <div class="row"><div><div class="when">${WEEKDAYS[isoWeekday(s.date)]} ${formatDate(s.date)} · ${esc(s.time)}</div><div class="cname">${esc(s.course.name)}</div></div>
  <div>${badge} <span class="muted small">${s.attendees.length}/${s.capacity}</span></div></div>
  <ul class="people">${people.join('')}</ul>
  ${excused ? `<div class="small muted" style="margin-top:8px">Ospravedlnení:</div><ul class="people">${excused}</ul>` : ''}
  <div class="actions">${action}<span class="muted small">${status}</span></div>
  ${adminTools}
</section>`;
}

export function weekPage({ user, shared = false, users, monday, sessions, today, flash }) {
  const sunday = addDays(monday, 6);
  const back = `/?week=${monday}`;
  const card = (s) => (user ? sessionCard(s, user, users, back) : sharedSessionCard(s, users, back));
  const cards = sessions.length
    ? sessions.map(card).join('')
    : `<div class="card muted">Tento týždeň nie sú žiadne cvičenia.${user?.is_admin ? ' Kurzy pridáš v <a href="/admin">Admin</a>.' : ''}</div>`;
  const thisWeek = monday <= today && today <= sunday;
  const intro = user
    ? `<h1>Ahoj, ${esc(user.name)}</h1>
<p class="muted">Štandardne si prihlásený/á na svoj kurz. Ak neprídeš, odhlás sa do 20:00 deň vopred a uvoľníš miesto. Na voľné miesto na inom kurze sa môžeš prihlásiť.</p>`
    : `<h1>Rozvrh</h1>
<p class="muted">Stáli členovia sú prihlásení automaticky. Ak neprídeš, klikni pri svojom mene na <b>neprídem</b> (do 20:00 deň vopred) a uvoľníš miesto. Na voľné miesto sa prihlásiš výberom svojho mena.</p>`;
  return layout({
    title: 'Rozvrh', user, shared, active: 'week', flash,
    body: `${intro}
<div class="weeknav"><a class="btn" href="/?week=${addDays(monday, -7)}">← Predch.</a>
<div style="text-align:center"><b>${formatDate(monday)} – ${formatDateLong(sunday)}</b>${thisWeek ? '' : `<br><a class="small" href="/">tento týždeň</a>`}</div>
<a class="btn" href="/?week=${addDays(monday, 7)}">Ďalší →</a></div>
${cards}`,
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

export function adminPage({ user, users, courses, members, summary, baseUrl, sharedToken, flash }) {
  const dayOptions = (sel) => WEEKDAYS.slice(1).map((d, i) => `<option value="${i + 1}" ${sel === i + 1 ? 'selected' : ''}>${d}</option>`).join('');

  const courseCards = courses.map((c) => {
    const m = members.get(c.id) || [];
    const others = users.filter((u) => !m.some((x) => x.id === u.id));
    return `<section class="card ${c.archived_on ? 'off' : ''}">
<form method="post" action="/admin/courses/${c.id}" class="inline">
  <input name="name" value="${esc(c.name)}" required size="16" aria-label="Názov">
  <select name="weekday" aria-label="Deň">${dayOptions(c.weekday)}</select>
  <input name="time" type="time" value="${esc(c.time)}" required aria-label="Čas">
  <label class="small">voľné miesta <input name="extraSlots" type="number" min="0" max="50" value="${c.extra_slots}" style="width:64px"></label>
  <button>Uložiť</button>
</form>
<div class="small muted" style="margin-top:8px">Stáli členovia (${m.length}) · kapacita ${m.length + c.extra_slots}</div>
<ul class="people">${m.map((u) => `<li>${esc(u.name)}<form method="post" action="/admin/courses/${c.id}/members/${u.id}/remove"><button class="x" title="Odobrať z kurzu">×</button></form></li>`).join('') || '<li class="slot">zatiaľ nikto</li>'}</ul>
<div class="actions">
${others.length && !c.archived_on ? `<form method="post" action="/admin/courses/${c.id}/members" class="inline"><select name="user" aria-label="Člen">${others.map((u) => `<option value="${u.id}">${esc(u.name)}</option>`).join('')}</select><button>Pridať člena</button></form>` : ''}
<form method="post" action="/admin/courses/${c.id}/${c.archived_on ? 'restore' : 'archive'}">${c.archived_on
    ? `<span class="small muted">Archivovaný od ${formatDateLong(c.archived_on)} </span><button>Obnoviť</button>`
    : '<button class="danger" title="Kurz zmizne z rozvrhu, história zostane">Ukončiť kurz</button>'}</form>
</div></section>`;
  }).join('');

  const userRows = users.map((u) => `<tr>
<td><form method="post" action="/admin/users/${u.id}" class="inline"><input name="name" value="${esc(u.name)}" size="14" aria-label="Meno"><button>Uložiť</button></form></td>
<td><code class="link">${esc(`${baseUrl}/login/${u.token}`)}</code></td>
<td><form method="post" action="/admin/users/${u.id}/admin" class="inline"><input type="hidden" name="value" value="${u.is_admin ? 0 : 1}"><button>${u.is_admin ? 'Admin ✓' : 'Spraviť adminom'}</button></form></td>
<td><div class="actions" style="margin:0"><form method="post" action="/admin/users/${u.id}/token"><button title="Starý odkaz prestane fungovať">Nový odkaz</button></form>
${u.id === user.id ? '' : `<form method="post" action="/admin/users/${u.id}/delete"><button class="danger" title="Zmaže osobu aj jej históriu">Zmazať</button></form>`}</div></td></tr>`).join('');

  const summaryRows = summary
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
<select name="weekday">${dayOptions(4)}</select>
<input name="time" type="time" value="16:00" required>
<label class="small">voľné miesta <input name="extraSlots" type="number" min="0" max="50" value="2" style="width:64px"></label>
<button class="primary">Pridať kurz</button></form></section>

<h2>Spoločný odkaz pre členov</h2>
<section class="card">
<p class="muted small" style="margin-top:0">Pošli tento jeden odkaz všetkým (napr. do skupiny na WhatsApp). Kto ho otvorí, vidí rozvrh so všetkými menami a pri mene môže dať „neprídem“ alebo sa prihlásiť na voľné miesto.</p>
<code class="link">${esc(`${baseUrl}/k/${sharedToken}`)}</code>
<form method="post" action="/admin/shared-token" style="margin-top:10px"><button title="Starý spoločný odkaz prestane fungovať">Nový spoločný odkaz</button></form>
</section>

<h2>Ľudia</h2>
<p class="muted small">Osobný odkaz netreba posielať – stačí spoločný. Osobný odkaz slúži hlavne adminovi (kto ho má, vystupuje ako táto osoba).</p>
<form method="post" action="/admin/users" class="inline" style="margin-bottom:12px"><input name="name" placeholder="Meno a priezvisko" required><button class="primary">Pridať osobu</button></form>
<div class="tablewrap"><table><thead><tr><th>Meno</th><th>Prihlasovací odkaz</th><th>Rola</th><th></th></tr></thead><tbody>${userRows}</tbody></table></div>

<h2>Dochádzka spolu</h2>
<div class="tablewrap"><table><thead><tr><th>Meno</th><th>Účasti</th><th>Z toho náhrady</th><th>Ospravedlnení</th></tr></thead><tbody>${summaryRows}</tbody></table></div>`,
  });
}

export function messagePage({ title, text, user }) {
  return layout({ title, user, body: `<h1>${esc(title)}</h1><p>${text}</p>` });
}
