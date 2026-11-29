import express from 'express';
import * as L from './logic.js';
import { mondayOf, isValidDate, nowLocal } from './time.js';
import * as V from './views.js';

const COOKIE = 'sid';
const SHARED_COOKIE = 'club';
const YEAR = 365 * 24 * 3600;

function parseCookies(header = '') {
  const out = {};
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

function cookie(res, name, value, maxAge, secure) {
  res.append('Set-Cookie', `${name}=${encodeURIComponent(value)}; Path=/; Max-Age=${maxAge}; HttpOnly; SameSite=Lax${secure ? '; Secure' : ''}`);
}

function safeBack(v, fallback = '/') {
  return typeof v === 'string' && v.startsWith('/') && !v.startsWith('//') ? v : fallback;
}

/**
 * @param {object} opts
 * @param {import('node:sqlite').DatabaseSync} opts.db
 * @param {() => {date: string, time: string}} [opts.now]  current studio-local time (injectable for tests)
 * @param {string} [opts.baseUrl]  public URL used in login links
 */
export function createApp({ db, now = () => nowLocal(), baseUrl = '' }) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', true);
  app.use(express.urlencoded({ extended: false }));

  app.use((req, res, next) => {
    req.cookies = parseCookies(req.headers.cookie);
    req.user = L.userByToken(db, req.cookies[COOKIE]);
    // Shared member link: only used when nobody is logged in personally.
    req.shared = !req.user && L.isSharedToken(db, req.cookies[SHARED_COOKIE]);
    res.flash = (type, text) => cookie(res, 'flash', JSON.stringify({ type, text }), 60, req.secure);
    if (req.cookies.flash) {
      try { req.flash = JSON.parse(req.cookies.flash); } catch { /* ignore */ }
      cookie(res, 'flash', '', 0, req.secure);
    }
    res.set('Cache-Control', 'no-store');
    next();
  });

  const publicBase = (req) => baseUrl || `${req.protocol}://${req.get('host')}`;

  app.get('/login/:token', (req, res) => {
    const u = L.userByToken(db, req.params.token);
    if (!u) {
      return res.status(404).send(V.messagePage({ title: 'Neplatný odkaz', text: 'Tento prihlasovací odkaz neplatí. Požiadaj o nový.' }));
    }
    cookie(res, COOKIE, u.token, YEAR, req.secure);
    res.redirect('/');
  });

  // The one link shared by all regular members.
  app.get('/k/:token', (req, res) => {
    if (!L.isSharedToken(db, req.params.token)) {
      return res.status(404).send(V.messagePage({ title: 'Neplatný odkaz', text: 'Tento odkaz už neplatí. Požiadaj cvičiteľku o nový.' }));
    }
    cookie(res, SHARED_COOKIE, req.params.token, YEAR, req.secure);
    res.redirect('/');
  });

  app.post('/logout', (req, res) => {
    cookie(res, COOKIE, '', 0, req.secure);
    cookie(res, SHARED_COOKIE, '', 0, req.secure);
    res.redirect('/');
  });

  app.get('/healthz', (req, res) => res.send('ok'));

  // Everything below requires a logged-in user or the shared link.
  app.use((req, res, next) => {
    if (req.user || req.shared) return next();
    res.status(401).send(V.messagePage({ title: 'Prihlásenie', text: 'Otvor odkaz, ktorý ti poslala cvičiteľka.' }));
  });

  // Turns UserError into a flash message and a redirect back.
  const action = (fn) => (req, res) => {
    const back = safeBack(req.body.back, '/admin');
    try {
      const msg = fn(req, res);
      if (msg) res.flash('ok', msg);
    } catch (e) {
      if (!(e instanceof L.UserError)) throw e;
      res.flash('error', e.message);
    }
    res.redirect(303, back);
  };

  app.get('/', (req, res) => {
    const n = now();
    const monday = mondayOf(isValidDate(req.query.week) ? req.query.week : n.date);
    const sessions = L.weekSessions(db, monday, n);
    res.send(V.weekPage({ user: req.user, shared: req.shared, users: L.listUsers(db), monday, sessions, today: n.date, flash: req.flash }));
  });

  // Who the change is for: admin and shared-link visitors pick a person, a personal link acts on itself.
  function target(req) {
    let userId;
    if (req.shared) {
      const u = L.getUser(db, Number(req.body.user));
      if (!u || u.is_admin) throw new L.UserError('Vyber meno.');
      userId = u.id;
    } else {
      userId = req.user.is_admin && req.body.user ? Number(req.body.user) : req.user.id;
    }
    return { courseId: Number(req.body.course), date: String(req.body.date || ''), userId, now: now(), asAdmin: Boolean(req.user?.is_admin) };
  }
  const nameOf = (id) => L.getUser(db, id)?.name || 'Osoba';

  app.post('/session/cancel', action((req) => {
    const t = target(req);
    L.cancelAttendance(db, t);
    return t.userId === req.user?.id ? 'Odhlásené. Miesto sa uvoľnilo pre ostatných.' : `${nameOf(t.userId)}: odhlásené, miesto sa uvoľnilo.`;
  }));

  app.post('/session/join', action((req) => {
    const t = target(req);
    L.joinSession(db, t);
    return t.userId === req.user?.id ? 'Si prihlásený/á. Tešíme sa!' : `${nameOf(t.userId)}: prihlásené.`;
  }));

  app.get('/me', (req, res) => {
    if (!req.user) return res.redirect('/dochadzka');
    res.send(V.mePage({ user: req.user, history: L.userHistory(db, req.user.id, now()), flash: req.flash }));
  });

  // Attendance of everyone (shared-link visitors have no "my" page).
  app.get('/dochadzka', (req, res) => {
    const summary = L.attendanceSummary(db, now()).filter((s) => !s.user.is_admin);
    res.send(V.summaryPage({ user: req.user, shared: req.shared, summary }));
  });

  app.get('/dochadzka/:id', (req, res) => {
    const person = L.getUser(db, Number(req.params.id));
    if (!person || person.is_admin) return res.redirect('/dochadzka');
    res.send(V.mePage({ user: req.user, shared: req.shared, person, history: L.userHistory(db, person.id, now()) }));
  });

  // ---------- admin ----------
  const admin = express.Router();
  admin.use((req, res, next) => (req.user?.is_admin ? next() : res.status(403).send(V.messagePage({ title: 'Prístup zamietnutý', text: 'Táto časť je len pre admina.', user: req.user }))));

  admin.get('/', (req, res) => {
    const courses = L.listCourses(db, { includeArchived: true });
    const members = new Map(courses.map((c) => [c.id, L.currentMembers(db, c.id)]));
    res.send(V.adminPage({
      user: req.user, users: L.listUsers(db), courses, members,
      summary: L.attendanceSummary(db, now()), baseUrl: publicBase(req), sharedToken: L.sharedToken(db), flash: req.flash,
    }));
  });

  const id = (req, k = 'id') => Number(req.params[k]);

  admin.post('/courses', action((req) => { L.createCourse(db, req.body, now().date); return 'Kurz pridaný.'; }));
  admin.post('/courses/:id', action((req) => { L.updateCourse(db, id(req), req.body); return 'Kurz uložený.'; }));
  admin.post('/courses/:id/archive', action((req) => { L.archiveCourse(db, id(req), now().date); return 'Kurz ukončený.'; }));
  admin.post('/courses/:id/restore', action((req) => { L.restoreCourse(db, id(req)); return 'Kurz obnovený.'; }));
  admin.post('/courses/:id/members', action((req) => { L.addMember(db, id(req), Number(req.body.user), now().date); return 'Člen pridaný.'; }));
  admin.post('/courses/:id/members/:uid/remove', action((req) => { L.removeMember(db, id(req), id(req, 'uid'), now().date); return 'Člen odobratý.'; }));

  admin.post('/users', action((req) => { const u = L.createUser(db, req.body.name); return `${u.name} pridaný/á. Pošli mu/jej prihlasovací odkaz.`; }));
  admin.post('/users/:id', action((req) => { L.renameUser(db, id(req), req.body.name); return 'Uložené.'; }));
  admin.post('/users/:id/admin', action((req) => { L.setAdmin(db, id(req), req.body.value === '1'); return 'Uložené.'; }));
  admin.post('/shared-token', action(() => { L.regenerateSharedToken(db); return 'Vytvorený nový spoločný odkaz, starý už neplatí.'; }));
  admin.post('/users/:id/token', action((req) => { L.regenerateToken(db, id(req)); return 'Vytvorený nový odkaz, starý už neplatí.'; }));
  admin.post('/users/:id/delete', action((req) => {
    if (id(req) === req.user.id) throw new L.UserError('Nemôžeš zmazať sám/sama seba.');
    L.deleteUser(db, id(req));
    return 'Osoba zmazaná.';
  }));

  admin.post('/session', action((req) => {
    const cancel = req.body.cancelled === '1';
    L.setSessionCancelled(db, Number(req.body.course), String(req.body.date || ''), cancel, req.body.note);
    return cancel ? 'Termín zrušený.' : 'Termín obnovený.';
  }));

  app.use('/admin', admin);

  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    console.error(err);
    res.status(500).send(V.messagePage({ title: 'Chyba', text: 'Niečo sa pokazilo. Skús to znova.', user: req.user }));
  });

  return app;
}
