/* DEMO MODE only (used while API_URL is empty). Runs the real rules from backend.js
   on fake data kept in this browser. It is never used once you connect the backend. */
window.ClubDemo = (function () {
  if ((window.CLUB_CONFIG || {}).API_URL) return null;
  var STORE = 'club.demo.v2', DEMO_KEY = 'DEMKEY2345';
  var data;
  try { data = JSON.parse(localStorage.getItem(STORE)); } catch (e) {}
  function persist() { try { localStorage.setItem(STORE, JSON.stringify(data)); } catch (e) {} }
  var store = {
    getAll: function () { return Object.assign({}, data); },
    set: function (k, v) { data[k] = v; persist(); },
    del: function (k) { delete data[k]; persist(); }
  };
  function today() {
    var p = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Riyadh', year: 'numeric', month: '2-digit', day: '2-digit' });
    return p.format(new Date(Date.now() - 3 * 3600000));
  }
  var env = {
    today: today,
    nowIso: function () { return new Date().toISOString(); },
    hash: function (s) { return 'demo:' + s; },
    newKey: function () { var a = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', o = ''; for (var i = 0; i < 10; i++) o += a[Math.random() * a.length | 0]; return o; },
    newId: function () { return Math.random().toString(36).slice(2, 10); },
    adminPassword: function () { return 'demo-admin'; },
    blocked: function () { return false; },
    strike: function () {}
  };

  function seed(mode) {
    var offset = mode === 'prep' ? 0 : mode === 'end' ? 16 : 8;   // days since first prep day
    var start = Club.addDays(today(), -offset);
    data = { cfg: JSON.stringify({ name: 'Demo cohort', startDate: start, cohortId: 'demo' + mode + Date.now(), open: true }) };
    var people = [
      ['me', 'سارة', [['أمشي كل يوم', 'أبي أحس بنشاط أكثر', '30 دقيقة مشي', '06:30'], ['أقرأ قبل النوم', 'أبي أقلل الجوال', '10 صفحات', '22:30']], 'ddpddd', DEMO_KEY],
      ['b', 'خالد', [['أقرأ كتاب كامل', 'x', '20 صفحة', '22:00'], ['أشرب ماء', 'x', '8 أكواب', '09:00']], 'ddddddd'],
      ['c', 'نورة', [['أنام بدري', 'x', 'الجوال بعيد الساعة 11', '23:00'], ['أتمرن', 'x', '20 دقيقة', '17:00']], 'dmpmdd'],
      ['d', 'Omar', [['Practice English', 'x', '15 minutes speaking', '20:00'], ['Morning walk', 'x', '2 km', '07:00']], 'mdpddm']
    ];
    var past = mode === 'prep' ? 0 : mode === 'end' ? 14 : 6;
    var mix = { d: ['done', 'done'], p: ['done', 'missed'], m: ['missed', 'missed'] };
    people.forEach(function (p, n) {
      var goals = p[2].map(function (g) { return { goal: g[0], why: g[1], commitment: g[2], time: g[3] }; });
      data['p:' + p[0]] = JSON.stringify({ id: p[0], keyHash: env.hash(p[4] || 'X' + p[0]), name: p[1], goals: goals, joined: '2026-01-0' + (n + 1) });
      for (var d = 1; d <= past; d++) {
        data['c:' + p[0] + ':' + d] = JSON.stringify({ g: mix[p[3][(d - 1) % p[3].length]], r: p[0] === 'me' && d === 4 ? 'مشيت وقت الغروب، كان رايق.' : '', at: Club.addDays(start, d + 1) + 'T15:00:00Z' });
      }
    });
    persist();
  }
  if (!data || !data.cfg) seed('day');

  return {
    api: function (body) {
      return new Promise(function (resolve, reject) {
        setTimeout(function () {
          var r = Club.handle(JSON.parse(JSON.stringify(body)), store, env);
          r.ok ? resolve(r) : reject(r.error);
        }, 180);
      });
    },
    signIn: function () { if (!data['p:me']) seed('day'); try { localStorage.setItem('club.key', DEMO_KEY); } catch (e) {} },
    jump: function (mode) { seed(mode); this.signIn(); },
    reset: function () { seed('day'); }
  };
})();
