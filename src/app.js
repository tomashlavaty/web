import express from 'express';
import * as L from './logic.js';
import { mondayOf, isValidDate, nowLocal } from './time.js';
import * as V from './views.js';
import { ADMIN_PASSWORD_HASH, checkPassword, createLoginLimiter } from './auth.js';

const COOKIE = 'sid';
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
 * @param {string} [opts.baseUrl]  public URL shown to the admin as the members' address
 * @param {string} [opts.adminPasswordHash]  scrypt hash of the admin password (injectable for tests)
 */
export function createApp({ db, now = () => nowLocal(), baseUrl = '', adminPasswordHash = ADMIN_PASSWORD_HASH }) {
  const app = express();
  const limiter = createLoginLimiter();
  app.disable('x-powered-by');
  app.set('trust proxy', true);
  app.use(express.urlencoded({ extended: false }));

  app.use((req, res, next) => {
    req.cookies = parseCookies(req.headers.cookie);
    req.user = L.userByToken(db, req.cookies[COOKIE]);
    // The schedule is public: anyone not logged in personally sees everyone and
    // can change attendance for any non-admin person (small, trusted group).
    req.shared = !req.user;
    res.flash = (type, text) => cookie(res, 'flash', JSON.stringify({ type, text }), 60, req.secure);
    if (req.cookies.flash) {
      try { req.flash = JSON.parse(req.cookies.flash); } catch { /* ignore */ }
      cookie(res, 'flash', '', 0, req.secure);
    }
    res.set('Cache-Control', 'no-store');
    next();
  });

  const publicBase = (req) => baseUrl || `${req.protocol}://${req.get('host')}`;

  // Admin login: password only. The session cookie holds the admin's token.
  app.get('/admin/login', (req, res) => {
    if (req.user?.is_admin) return res.redirect('/admin');
    res.send(V.loginPage({ flash: req.flash }));
  });

  app.post('/admin/login', (req, res) => {
    const key = req.ip || 'unknown';
    if (limiter.blocked(key)) {
      res.flash('error', 'Príliš veľa nesprávnych pokusov. Skús to znova o 15 minút.');
      return res.redirect(303, '/admin/login');
    }
    if (!checkPassword(req.body.password, adminPasswordHash)) {
      limiter.fail(key);
      res.flash('error', 'Nesprávne heslo.');
      return res.redirect(303, '/admin/login');
    }
    limiter.reset(key);
    const admin = L.listUsers(db).find((u) => u.is_admin);
    if (!admin) throw new Error('No admin user exists');
    cookie(res, COOKIE, admin.token, YEAR, req.secure);
    res.redirect(303, '/admin');
  });

  app.post('/logout', (req, res) => {
    cookie(res, COOKIE, '', 0, req.secure);
    res.redirect('/');
  });

  app.get('/healthz', (req, res) => res.send('ok'));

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
    res.send(V.weekPage({ user: req.user, shared: req.shared, monday, sessions, today: n.date, now: n, flash: req.flash }));
  });

  // One session: everyone's names and the buttons.
  app.get('/termin/:course/:date', (req, res) => {
    const course = L.getCourse(db, Number(req.params.course));
    if (!course || !L.hasSessionOn(course, req.params.date)) {
      return res.status(404).send(V.messagePage({ title: 'Termín neexistuje', text: '<a href="/">Späť na rozvrh</a>', user: req.user }));
    }
    const s = L.sessionInfo(db, course, req.params.date, now());
    res.send(V.sessionPage({ user: req.user, shared: req.shared, users: L.listUsers(db), s, flash: req.flash }));
  });

  // Who the change is for: admin and shared-link visitors pick a person, a personal link acts on itself.
  function target(req) {
    let userId;
    if (req.shared) {
      // Buttons next to a name send its id; the "free slot" field sends a typed name.
      const u = req.body.name !== undefined ? L.findParticipantByName(db, req.body.name) : L.getUser(db, Number(req.body.user));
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
    if (!req.user || req.user.is_admin) return res.redirect('/dochadzka');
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
  admin.use((req, res, next) => {
    if (req.user?.is_admin) return next();
    if (!req.user && req.method === 'GET') return res.redirect('/admin/login');
    res.status(403).send(V.messagePage({ title: 'Prístup zamietnutý', text: 'Táto časť je len pre admina.', user: req.user }));
  });

  admin.get('/', (req, res) => {
    const courses = L.listCourses(db, { includeArchived: true });
    const members = new Map(courses.map((c) => [c.id, L.currentMembers(db, c.id)]));
    res.send(V.adminPage({
      user: req.user, users: L.listUsers(db), courses, members,
      summary: L.attendanceSummary(db, now()), baseUrl: publicBase(req), flash: req.flash,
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
  // E.g. after logging in on someone else's phone: every device must log in again.
  admin.post('/logout-everywhere', (req, res) => {
    L.regenerateToken(db, req.user.id);
    cookie(res, COOKIE, '', 0, req.secure);
    res.redirect(303, '/');
  });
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
