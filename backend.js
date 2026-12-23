/**
 * 21 DAYS CLUB — backend.
 * Paste this whole file into Google Apps Script (script.google.com).
 * No secrets live in this file: the admin password is a Script Property (ADMIN_PASSWORD).
 *
 * The same rules run in the website's "demo mode", so the file is split in two:
 *   1) Club.handle(...)  pure rules, works anywhere
 *   2) Google adapter    doPost / doGet / setup / dailyCleanup
 */
var Club = (function () {
  var MAX = 6;                 // cohort size
  var GOALS = 2;               // goals per participant
  var ROLLOVER_HOURS = 3;      // a "day" ends at 3:00 AM, for night owls
  var RETENTION_DAYS = 30;     // data is deleted this many days after the last day
  var LIMITS = { name: 30, goal: 80, why: 200, commitment: 120, reflection: 280, final: 400, cohort: 40, code: 20 };

  function fail(code) { var e = new Error(code); e.club = code; throw e; }

  function text(value, max, required) {
    var s = String(value == null ? '' : value)
      .replace(/[\u0000-\u0009\u000B-\u001F\u007F\u202A-\u202E\u2066-\u2069]/g, '')
      .trim();
    if (required && !s) fail('missing');
    if (s.length > max) fail('too_long');
    return s;
  }

  function addDays(ymd, n) {
    var d = new Date(ymd + 'T00:00:00Z');
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
  }
  function diffDays(a, b) {
    return Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000);
  }
  function validDate(s) {
    return /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s + 'T00:00:00Z')) && addDays(s, 0) === s;
  }

  function defaults() {
    return { name: '21 DAYS CLUB', startDate: '', prepDays: 2, execDays: 14, open: true, code: '', tz: 'Asia/Riyadh', cohortId: 'c1' };
  }

  function calendar(cfg, env) {
    var today = env.today(cfg.tz, ROLLOVER_HOURS);
    var out = { today: today, phase: 'unscheduled', day: 0, prepDay: 0, daysToStart: null, endDate: '', deleteDate: '' };
    if (!cfg.startDate) return out;
    var i = diffDays(cfg.startDate, today);
    out.endDate = addDays(cfg.startDate, cfg.prepDays + cfg.execDays - 1);
    out.deleteDate = addDays(out.endDate, RETENTION_DAYS);
    if (i < 0) { out.phase = 'upcoming'; out.daysToStart = -i; }
    else if (i < cfg.prepDays) { out.phase = 'prep'; out.prepDay = i + 1; }
    else if (i < cfg.prepDays + cfg.execDays) { out.phase = 'active'; out.day = i - cfg.prepDays + 1; }
    else { out.phase = 'ended'; out.day = cfg.execDays; }
    return out;
  }

  /* ---------- storage helpers: a flat key/value map ---------- */
  function load(store) {
    var all = store.getAll();
    var cfg = defaults();
    if (all.cfg) { var saved = JSON.parse(all.cfg); for (var k in saved) cfg[k] = saved[k]; }
    var people = [];
    Object.keys(all).forEach(function (key) {
      if (key.indexOf('p:') === 0) people.push(JSON.parse(all[key]));
    });
    people.sort(function (a, b) { return a.joined < b.joined ? -1 : a.joined > b.joined ? 1 : 0; });
    people.forEach(function (p) {
      p.days = {};
      var prefix = 'c:' + p.id + ':';
      Object.keys(all).forEach(function (key) {
        if (key.indexOf(prefix) === 0) p.days[key.slice(prefix.length)] = JSON.parse(all[key]);
      });
    });
    return { cfg: cfg, people: people, keys: Object.keys(all) };
  }
  function saveCfg(store, cfg) { store.set('cfg', JSON.stringify(cfg)); }
  function savePerson(store, p) {
    var copy = {};
    for (var k in p) if (k !== 'days') copy[k] = p[k];
    store.set('p:' + p.id, JSON.stringify(copy));
  }
  function removePerson(store, db, id) {
    db.keys.forEach(function (k) {
      if (k === 'p:' + id || k.indexOf('c:' + id + ':') === 0) store.del(k);
    });
  }
  function wipePeople(store, db) {
    db.keys.forEach(function (k) {
      if (k.indexOf('p:') === 0 || k.indexOf('c:') === 0) store.del(k);
    });
    db.people = [];
  }

  /* Automatic deletion, 30 days after the last day. */
  function purgeIfExpired(store, env) {
    var db = load(store);
    var cal = calendar(db.cfg, env);
    if (!cal.deleteDate || cal.today < cal.deleteDate || !db.people.length) return db;
    wipePeople(store, db);
    db.cfg.open = false;
    db.cfg.startDate = '';
    db.cfg.code = '';
    saveCfg(store, db.cfg);
    return load(store);
  }

  /* ---------- stats ---------- */
  function count(e, s) { return e ? e.g.filter(function (x) { return x === s; }).length : 0; }
  // a day is "done" only when both goals are done; "partial" when one is
  function dayStatus(e) {
    var n = count(e, 'done');
    return n === GOALS ? 'done' : n ? 'partial' : count(e, 'missed') ? 'missed' : '';
  }
  function stats(p, cfg, cal) {
    var done = 0, missed = 0, checks = 0, longest = 0, run = 0, d, byGoal = [0, 0];
    for (d = 1; d <= cfg.execDays; d++) {
      var e = p.days[d], s = dayStatus(e);
      if (e) e.g.forEach(function (x, i) { if (x === 'done') { byGoal[i]++; checks++; } });
      if (s === 'done') { done++; run++; if (run > longest) longest = run; }
      else { run = 0; if (s === 'missed') missed++; }
    }
    var streak = 0;
    d = cal.day;
    // today is still open until it is complete or something is marked missed
    if (d && cal.phase === 'active' && dayStatus(p.days[d]) !== 'done' && !count(p.days[d], 'missed')) d--;
    for (; d >= 1 && dayStatus(p.days[d]) === 'done'; d--) streak++;
    return { done: done, missed: missed, checks: checks, byGoal: byGoal, streak: streak, longest: longest, percent: Math.round(checks * 100 / (cfg.execDays * GOALS)) };
  }

  function cohortView(db, cal) {
    var c = db.cfg;
    return {
      id: c.cohortId, name: c.name, startDate: c.startDate, prepDays: c.prepDays, execDays: c.execDays,
      max: MAX, count: db.people.length, open: c.open && cal.phase !== 'ended', needsCode: !!c.code,
      phase: cal.phase, day: cal.day, prepDay: cal.prepDay, daysToStart: cal.daysToStart,
      today: cal.today, endDate: cal.endDate, deleteDate: cal.deleteDate
    };
  }

  function dayList(p, cfg, withNotes) {
    var list = [];
    for (var d = 1; d <= cfg.execDays; d++) {
      var e = p.days[d];
      var item = { day: d, status: dayStatus(e), goals: e ? e.g.slice() : ['', ''] };
      if (e && withNotes) item.reflection = e.r || '';
      list.push(item);
    }
    return list;
  }

  /* Everything the participant may see about themself. */
  function mine(db, p, cal) {
    return {
      cohort: cohortView(db, cal),
      me: {
        id: p.id, name: p.name, goals: p.goals,
        learned: p.learned || '', next: p.next || '',
        days: dayList(p, db.cfg, true), stats: stats(p, db.cfg, cal)
      }
    };
  }

  /* What others may see: never why, commitment, reflections or final notes. */
  function publicMember(p, db, cal) {
    return { id: p.id, name: p.name, goals: p.goals.map(function (g) { return g.goal; }), days: dayList(p, db.cfg, false), stats: stats(p, db.cfg, cal) };
  }

  function findByKey(db, key, env) {
    var h = env.hash(String(key || '').toUpperCase().replace(/[^A-Z0-9]/g, ''));
    for (var i = 0; i < db.people.length; i++) if (db.people[i].keyHash === h) return db.people[i];
    fail('bad_key');
  }

  function requireAdmin(req, env) {
    var real = env.adminPassword();
    if (!real || real.length < 8) fail('admin_not_set');
    if (env.blocked()) fail('slow_down');
    if (env.hash(String(req.password || '')) !== env.hash(real)) { env.strike(); fail('bad_password'); }
  }

  function adminView(db, cal) {
    var view = cohortView(db, cal);
    view.code = db.cfg.code;
    view.tz = db.cfg.tz;
    view.openSetting = db.cfg.open;
    return {
      cohort: view,
      people: db.people.map(function (p) {
        var m = publicMember(p, db, cal);
        m.times = p.goals.map(function (g) { return g.time; });
        m.days.forEach(function (d) { if (p.days[d.day]) d.at = p.days[d.day].at; });
        return m;
      }),
      total: db.people.reduce(function (n, p) { return n + stats(p, db.cfg, cal).checks; }, 0)
    };
  }

  var actions = {
    status: function (req, db, cal) { return { cohort: cohortView(db, cal) }; },

    register: function (req, db, cal, store, env) {
      var cfg = db.cfg;
      if (!cfg.open || cal.phase === 'ended') fail('closed');
      if (db.people.length >= MAX) fail('full');
      if (cfg.code) {
        if (env.blocked()) fail('slow_down');
        if (String(req.code || '').trim().toLowerCase() !== cfg.code.toLowerCase()) { env.strike(); fail('bad_code'); }
      }
      var name = text(req.name, LIMITS.name, true);
      var clash = db.people.some(function (p) { return p.name.toLowerCase() === name.toLowerCase(); });
      if (clash) fail('name_taken');
      if (!Array.isArray(req.goals) || req.goals.length !== GOALS) fail('missing');
      var goals = req.goals.map(function (g) {
        g = g || {};
        var time = String(g.time || '');
        if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) fail('bad_time');
        return {
          goal: text(g.goal, LIMITS.goal, true), why: text(g.why, LIMITS.why, true),
          commitment: text(g.commitment, LIMITS.commitment, true), time: time
        };
      });
      var key = env.newKey();
      var p = {
        id: env.newId(), keyHash: env.hash(key), name: name, goals: goals,
        learned: '', next: '', joined: env.nowIso()
      };
      savePerson(store, p);
      p.days = {};
      db.people.push(p);
      var out = mine(db, p, cal);
      out.key = key;
      return out;
    },

    me: function (req, db, cal, store, env) { return mine(db, findByKey(db, req.key, env), cal); },

    checkin: function (req, db, cal, store, env) {
      var p = findByKey(db, req.key, env);
      if (cal.phase !== 'active') fail('not_active');
      if (req.status !== 'done' && req.status !== 'missed') fail('missing');
      if (req.goal !== 0 && req.goal !== 1) fail('missing');
      if (req.day && Number(req.day) !== cal.day) fail('day_changed');
      var entry = p.days[cal.day] || { g: ['', ''], r: '', at: '' };
      var old = entry.g[req.goal];
      // one entry per goal per day. "missed" may be upgraded to "done" the same day.
      if (old && !(old === 'missed' && req.status === 'done')) fail('already');
      entry.g[req.goal] = req.status;
      entry.at = env.nowIso();
      p.days[cal.day] = entry;
      store.set('c:' + p.id + ':' + cal.day, JSON.stringify(entry));
      return mine(db, p, cal);
    },

    note: function (req, db, cal, store, env) {
      var p = findByKey(db, req.key, env);
      var day = Number(req.day);
      if (cal.phase !== 'active' || day !== cal.day || !p.days[day]) fail('day_changed');
      p.days[day].r = text(req.reflection, LIMITS.reflection);
      store.set('c:' + p.id + ':' + day, JSON.stringify(p.days[day]));
      return mine(db, p, cal);
    },

    undo: function (req, db, cal, store, env) {
      var p = findByKey(db, req.key, env);
      var entry = p.days[cal.day];
      if (cal.phase !== 'active' || !entry || (req.goal !== 0 && req.goal !== 1)) fail('day_changed');
      entry.g[req.goal] = '';
      if (entry.g.join('')) store.set('c:' + p.id + ':' + cal.day, JSON.stringify(entry));
      else { delete p.days[cal.day]; store.del('c:' + p.id + ':' + cal.day); }
      return mine(db, p, cal);
    },

    final: function (req, db, cal, store, env) {
      var p = findByKey(db, req.key, env);
      var lastDayRecorded = cal.phase === 'active' && cal.day === db.cfg.execDays && p.days[cal.day];
      if (cal.phase !== 'ended' && !lastDayRecorded) fail('not_ended');
      p.learned = text(req.learned, LIMITS.final);
      p.next = text(req.next, LIMITS.final);
      savePerson(store, p);
      return mine(db, p, cal);
    },

    leave: function (req, db, cal, store, env) {
      var p = findByKey(db, req.key, env);
      removePerson(store, db, p.id);
      return { ok: true };
    },

    club: function (req, db, cal, store, env) {
      var viewer = findByKey(db, req.key, env);
      return {
        cohort: cohortView(db, cal),
        meId: viewer.id,
        members: db.people.map(function (p) { return publicMember(p, db, cal); })
      };
    },

    'admin.get': function (req, db, cal, store, env) { requireAdmin(req, env); return adminView(db, cal); },

    'admin.save': function (req, db, cal, store, env) {
      requireAdmin(req, env);
      var cfg = db.cfg;
      var next = {};
      for (var k in cfg) next[k] = cfg[k];
      next.name = text(req.name, LIMITS.cohort, true);
      next.startDate = String(req.startDate || '');
      if (next.startDate && !validDate(next.startDate)) fail('bad_date');
      next.prepDays = Math.floor(Number(req.prepDays));
      next.execDays = Math.floor(Number(req.execDays));
      if (!(next.prepDays >= 0 && next.prepDays <= 14)) fail('bad_duration');
      if (!(next.execDays >= 3 && next.execDays <= 60)) fail('bad_duration');
      next.code = text(req.code, LIMITS.code);
      next.open = !!req.open;
      var scheduleChanged = next.startDate !== cfg.startDate || next.prepDays !== cfg.prepDays || next.execDays !== cfg.execDays;
      if (scheduleChanged && db.people.length) {
        // never let a schedule edit silently delete data, or keep old data alive longer
        if (cal.phase === 'ended') fail('delete_first');
        var after = calendar(next, env);
        if (after.deleteDate && after.today >= after.deleteDate) fail('bad_date');
        var recorded = db.people.some(function (p) { return Object.keys(p.days).length > 0; });
        if (recorded) fail('has_checkins');
      }
      saveCfg(store, next);
      db.cfg = next;
      return adminView(db, calendar(next, env));
    },

    'admin.remove': function (req, db, cal, store, env) {
      requireAdmin(req, env);
      removePerson(store, db, String(req.id));
      return adminView(load(store), cal);
    },

    'admin.newkey': function (req, db, cal, store, env) {
      requireAdmin(req, env);
      var p = db.people.filter(function (x) { return x.id === req.id; })[0];
      if (!p) fail('missing');
      var key = env.newKey();
      p.keyHash = env.hash(key);
      savePerson(store, p);
      var out = adminView(db, cal);
      out.newKey = { name: p.name, key: key };
      return out;
    },

    'admin.wipe': function (req, db, cal, store, env) {
      requireAdmin(req, env);
      if (req.confirm !== 'DELETE') fail('missing');
      wipePeople(store, db);
      var cfg = defaults();
      cfg.tz = db.cfg.tz;
      cfg.execDays = db.cfg.execDays;
      cfg.prepDays = db.cfg.prepDays;
      cfg.open = false;
      cfg.cohortId = 'c' + env.newId();
      saveCfg(store, cfg);
      db.cfg = cfg;
      return adminView(db, calendar(cfg, env));
    }
  };

  var READ_ONLY = { status: 1, me: 1, club: 1, 'admin.get': 1 };

  function handle(req, store, env) {
    try {
      var action = String(req && req.action);
      if (!Object.prototype.hasOwnProperty.call(actions, action)) fail('unknown');
      var db = purgeIfExpired(store, env);
      var cal = calendar(db.cfg, env);
      var data = actions[action](req, db, cal, store, env);
      data.ok = true;
      return data;
    } catch (err) {
      return { ok: false, error: err.club || 'server' };
    }
  }

  return { handle: handle, purge: purgeIfExpired, readOnly: READ_ONLY, addDays: addDays };
})();

/* =================== Google Apps Script adapter =================== */

function clubStore_() {
  var props = PropertiesService.getScriptProperties();
  return {
    getAll: function () { return props.getProperties(); },
    set: function (k, v) { props.setProperty(k, v); },
    del: function (k) { props.deleteProperty(k); }
  };
}

function clubEnv_() {
  var cache = CacheService.getScriptCache();
  return {
    today: function (tz, rollover) {
      return Utilities.formatDate(new Date(Date.now() - rollover * 3600000), tz, 'yyyy-MM-dd');
    },
    nowIso: function () { return new Date().toISOString(); },
    hash: function (s) {
      return Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, s, Utilities.Charset.UTF_8));
    },
    newKey: function () {
      var abc = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
      var bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, Utilities.getUuid() + Utilities.getUuid());
      var out = '';
      for (var i = 0; i < 10; i++) out += abc.charAt((bytes[i] + 256) % abc.length);
      return out;
    },
    newId: function () { return Utilities.getUuid().replace(/-/g, '').slice(0, 10); },
    adminPassword: function () { return PropertiesService.getScriptProperties().getProperty('ADMIN_PASSWORD') || ''; },
    // 20 wrong passwords / invite codes in 10 minutes locks further attempts
    blocked: function () { return Number(cache.get('strikes') || 0) >= 20; },
    strike: function () { cache.put('strikes', String(Number(cache.get('strikes') || 0) + 1), 600); }
  };
}

function clubReply_(data) {
  return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  var req;
  try {
    if (e.postData.contents.length > 5000) return clubReply_({ ok: false, error: 'too_long' });
    req = JSON.parse(e.postData.contents);
  } catch (err) {
    return clubReply_({ ok: false, error: 'unknown' });
  }
  var lock = LockService.getScriptLock();
  // one request at a time, so two people can never take the same seat
  if (!lock.tryLock(20000)) return clubReply_({ ok: false, error: 'busy' });
  try {
    return clubReply_(Club.handle(req, clubStore_(), clubEnv_()));
  } finally {
    lock.releaseLock();
  }
}

function doGet() {
  return clubReply_({ ok: true, app: '21 DAYS CLUB' });
}

/** Run this ONCE from the editor: installs the daily auto-delete check. */
function setup() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'dailyCleanup') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('dailyCleanup').timeBased().everyDays(1).atHour(4).create();
  var pw = PropertiesService.getScriptProperties().getProperty('ADMIN_PASSWORD');
  Logger.log(pw && pw.length >= 8 ? 'Setup complete.' : 'Trigger installed. Now add ADMIN_PASSWORD (8+ characters) in Project Settings > Script properties.');
}

function dailyCleanup() {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try { Club.purge(clubStore_(), clubEnv_()); } finally { lock.releaseLock(); }
}
