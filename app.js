(function () {
  'use strict';
  var CFG = window.CLUB_CONFIG || {};
  var DEMO = !CFG.API_URL;
  var app = document.getElementById('app');

  /* ---------- small helpers ---------- */
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return mem[k] || null; } }
  function lsSet(k, v) { mem[k] = v; try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e) {} }
  var mem = {};
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  var lang = lsGet('club.lang') || CFG.DEFAULT_LANG || 'ar';
  function t(k, vars) {
    var s = STRINGS[lang][k];
    if (vars) for (var v in vars) s = s.replace('{' + v + '}', vars[v]);
    return s;
  }
  function fdate(ymd) {
    if (!ymd) return '';
    return new Date(ymd + 'T12:00:00Z').toLocaleDateString(lang === 'ar' ? 'ar-SA-u-ca-gregory-nu-latn' : 'en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' });
  }

  /* ---------- API ---------- */
  var api;
  if (!DEMO) {
    api = function (body) {
      var ctl = new AbortController(), timer = setTimeout(function () { ctl.abort(); }, 30000);
      // text/plain keeps this a "simple" request, which Apps Script accepts cross-origin
      return fetch(CFG.API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body), signal: ctl.signal, redirect: 'follow' })
        .then(function (r) { return r.json(); })
        .catch(function () { return { ok: false, error: 'network' }; })
        .then(function (d) { clearTimeout(timer); if (!d.ok) throw d.error; return d; });
    };
  }

  /* ---------- session ---------- */
  var session = {
    get key() { return lsGet('club.key'); },
    set key(v) { lsSet('club.key', v); }
  };
  var adminPw = null;   // kept in memory only
  var cache = { status: null, me: null, club: null };

  function toast(msg, bad) {
    var el = document.createElement('div');
    el.className = 'toast' + (bad ? ' bad' : '');
    el.setAttribute('role', 'status');
    el.textContent = msg;
    document.body.appendChild(el);
    setTimeout(function () { el.remove(); }, 3600);
  }
  function errText(code) { return t('err')[code] || t('err').server; }
  function oops(code) { toast(errText(code), true); }

  function sheet(html) {
    closeSheet();
    var el = document.createElement('div');
    el.className = 'sheet-wrap';
    el.innerHTML = '<div class="sheet" role="dialog" aria-modal="true">' + html + '</div>';
    document.body.appendChild(el);
    el.addEventListener('click', function (e) { if (e.target === el || e.target.closest('[data-close]')) closeSheet(); });
    return el;
  }
  function closeSheet() { var s = document.querySelector('.sheet-wrap'); if (s) s.remove(); }

  function busy(btn, on) { if (btn) { btn.disabled = on; btn.classList.toggle('busy', on); } }

  /* ---------- shared pieces ---------- */
  function topbar(small) {
    return '<header class="top">' +
      (small ? '<a class="logo small" href="#/" dir="ltr">21 days club</a>' : '<span></span>') +
      '<button class="lang" data-act="lang">' + t('lang') + '</button></header>';
  }
  function nav(active) {
    var items = [['me', 'me', t('myJourney')], ['club', 'club', t('club')], ['results', 'flag', t('results')]];
    return '<nav class="tabs">' + items.map(function (i) {
      return '<a href="#/' + i[0] + '"' + (active === i[0] ? ' class="on" aria-current="page"' : '') + '>' + Art.icon(i[1]) + '<span>' + i[2] + '</span></a>';
    }).join('') + '</nav>';
  }
  function folder(tab, body, tone, offset) {
    return '<section class="folder ' + (tone || '') + '"><div class="tab" style="margin-inline-start:' + (offset || 16) + 'px">' + tab + '</div><div class="paper">' + body + '</div></section>';
  }
  function bar(pct, cls) { return '<div class="bar ' + (cls || '') + '"><i style="width:' + Math.min(100, pct) + '%"></i></div>'; }
  function dots(days) {
    return '<div class="dots" style="--n:' + Math.min(14, days.length) + '">' + days.map(function (d) {
      return '<i class="' + (d.status || 'open') + '" title="' + d.day + '"></i>';
    }).join('') + '</div>';
  }
  function loading() { return '<div class="loading">' + Art.sprout() + '<p>' + t('loading') + '</p></div>'; }
  function failed(code, again) {
    return '<div class="loading"><p>' + errText(code) + '</p><button class="btn" data-act="' + again + '">' + t('retry') + '</button></div>';
  }

  /* ---------- pages ---------- */
  var pages = {};

  pages.home = function () {
    var c = cache.status;
    var left = c ? c.max - c.count : 0;
    var seats = '';
    for (var i = 0; i < (c ? c.max : 6); i++) {
      var taken = c && i < c.count;
      seats += '<li class="seat ' + (taken ? 'taken' : '') + '" style="--i:' + i + '">' + (taken ? Art.sprout('seat-art') : '<b>+</b>') + '<small>' + (taken ? t('taken') : t('free')) + '</small></li>';
    }
    var cta = session.key ? '<a class="btn big" href="#/me">' + t('myJourney') + '</a>'
      : !c ? '<button class="btn big busy" disabled>' + t('loading') + '</button>'
      : !c.open ? '<button class="btn big" disabled>' + t('closed') + '</button>'
      : left <= 0 ? '<button class="btn big" disabled>' + t('seatsFull') + '</button>'
      : '<a class="btn big pulse" href="#/join">' + t('join') + '</a>';
    var prep = c ? c.prepDays : 2, exec = c ? c.execDays : 14;

    app.innerHTML = topbar(false) +
      '<main class="home">' +
      '<div class="hero">' + Art.seal() +
      '<h1 class="logo" dir="ltr"><span>21 days</span><span class="club">club</span></h1>' +
      '<p class="kicker">' + t('tagline') + '</p>' +
      '<p class="hand">' + t('note1') + '<br>' + t('note2') + '<br><u>' + t('note3') + '</u></p>' +
      Art.mountains() + '</div>' +
      '<p class="lead">' + t('intro') + '</p>' + cta +
      (session.key ? '' : '<a class="link" href="#/enter">' + t('haveCode') + '</a>') +
      (c && /upcoming|unscheduled/.test(c.phase) ? '<p class="when">' + (c.startDate ? t('startsOn', { date: fdate(c.startDate) }) : t('soonDate')) + '</p>' : '') +
      folder(t('seats'), '<h2>' + (c ? (left > 0 ? t('seatsLeft', { n: left, max: c.max }) : t('seatsFull')) : '…') + '</h2><ul class="seats">' + seats + '</ul><p class="muted">' + t('small') + '</p>', 'blush', 20) +
      folder(t('how'), '<ol class="steps">' + [1, 2, 3].map(function (n) { return '<li><b>' + n + '</b><div><h3>' + t('how' + n + 't') + '</h3><p>' + t('how' + n) + '</p></div></li>'; }).join('') + '</ol>', '', 110) +
      '<div class="phases">' +
      '<article class="phase kraft"><span class="num">' + prep + '</span><h3>' + t('phasePrep') + '</h3><p>' + t('prepText') + '</p></article>' +
      '<article class="phase green"><span class="num">' + exec + '</span><h3>' + t('phaseExec') + '</h3><p>' + t('execText') + '</p></article>' +
      '</div>' +
      '<footer><a href="#/admin">' + t('admin') + '</a></footer></main>';

    if (!c) loadStatus();
  };

  function loadStatus() {
    api({ action: 'status' }).then(function (d) {
      cache.status = d.cohort;
      if (route() === 'home' || route() === 'join') render();
    }).catch(function (code) {
      if (route() === 'home' || route() === 'join') app.innerHTML = topbar(true) + failed(code, 'reload');
    });
  }

  pages.join = function () {
    if (session.key) return go('me');
    var c = cache.status;
    if (!c) { app.innerHTML = topbar(true) + loading(); return loadStatus(); }
    if (!c.open || c.count >= c.max) return go('');
    function field(name, label, ph, max, area) {
      return '<label><span>' + label + '</span>' + (area
        ? '<textarea name="' + name + '" rows="2" maxlength="' + max + '" placeholder="' + ph + '" required></textarea>'
        : '<input name="' + name + '" maxlength="' + max + '" placeholder="' + ph + '" required autocomplete="off">') + '</label>';
    }
    function goalFields(n) {
      return '<h2 class="goalhead">' + t('goal' + n) + '</h2>' +
        field('goal' + n, t('fGoal'), t('fGoalPh' + n), 80) + field('why' + n, t('fWhy'), t('fWhyPh'), 200, true) +
        field('commitment' + n, t('fCommit'), t('fCommitPh' + n), 120) +
        '<label><span>' + t('fTime') + '</span><input type="time" name="time' + n + '" value="' + (n === 1 ? '07:00' : '20:00') + '" required></label>';
    }
    app.innerHTML = topbar(true) + '<main><h1 class="title">' + t('regTitle') + '</h1><form data-form="register">' +
      folder('№ ' + (c.count + 1) + ' / ' + c.max, field('name', t('fName'), t('fNamePh'), 30), '', 20) +
      folder('1 / 2', goalFields(1), 'blush', 90) +
      folder('2 / 2', goalFields(2), 'sage', 160) +
      (c.needsCode ? '<label class="codefield"><span>' + t('fCode') + '</span><input name="code" maxlength="20" required autocomplete="off" autocapitalize="off"></label>' : '') +
      '<p class="muted">' + t('privacy') + '</p><button class="btn big">' + t('regBtn') + '</button></form></main>';
  };

  pages.welcome = function () {
    var d = cache.me;
    if (!d || !session.key) return go('me');
    app.innerHTML = topbar(true) + '<main class="center welcome">' + Art.sprout('grow') +
      '<h1 class="title">' + t('welcome', { name: esc(d.me.name) }) + '</h1><p class="lead">' + t('welcomeSub') + '</p>' +
      folder(t('yourCode'), '<p class="code" dir="ltr">' + esc(session.key) + '</p><p class="muted">' + t('codeHint') + '</p>' +
        '<div class="row"><button class="btn ghost" data-act="copy-code">' + t('copyCode') + '</button><button class="btn ghost" data-act="copy-link">' + t('copyLink') + '</button></div><p class="muted small">' + t('linkHint') + '</p>', 'blush', 24) +
      '<a class="btn big" href="#/me">' + t('goJourney') + '</a></main>';
  };

  pages.enter = function () {
    app.innerHTML = topbar(true) + '<main><h1 class="title">' + t('enterTitle') + '</h1>' +
      folder(t('yourCode'), '<form data-form="enter"><label><span>' + t('yourCode') + '</span><input name="key" dir="ltr" class="code-input" maxlength="14" required autocomplete="off" autocapitalize="characters" spellcheck="false"></label><button class="btn big">' + t('enterBtn') + '</button></form>', '', 30) + '</main>';
  };

  /* participant pages share one loader: show what we have, then refresh */
  function withData(name, action, draw) {
    if (!session.key) return go('enter');
    var asked = session.key;
    if (cache[name]) draw(cache[name]); else app.innerHTML = topbar(true) + loading() + nav(name === 'me' ? route() : name);
    var before = JSON.stringify(cache[name]), here = route();
    api({ action: action, key: asked }).then(function (d) {
      if (session.key !== asked) return;
      var changed = JSON.stringify(d) !== before;
      cache[name] = d;
      // don't repaint under someone who is typing
      var typing = /^(INPUT|TEXTAREA)$/.test((document.activeElement || {}).tagName);
      if (route() === here && changed && !typing) draw(d);
    }).catch(function (code) {
      if (session.key !== asked) return;
      if (code === 'bad_key') { session.key = null; cache.me = cache.club = null; oops(code); return go('enter'); }
      if (cache[name]) oops(code); else app.innerHTML = topbar(true) + failed(code, 'reload');
    });
  }

  function commitLine(g) {
    return '<p class="commit"><bdi>' + esc(g.commitment) + '</bdi> <span class="time">' + t('at', { time: '<bdi>' + esc(g.time) + '</bdi>' }) + '</span></p>';
  }
  function goalBlock(g, i, status, open) {
    var head = '<h3 dir="auto">' + esc(g.goal) + '</h3>' + commitLine(g);
    if (!open) return '<div class="task">' + head + '</div>';
    var act = status === 'done'
      ? '<div class="row"><span class="stamp">' + t('doneToday') + '</span><button class="link" data-act="undo" data-goal="' + i + '">' + t('undo') + '</button></div>'
      : status === 'missed'
        ? '<p class="soft">' + t('missedToday') + '</p><button class="btn big" data-act="done" data-goal="' + i + '">' + t('didAfter') + '</button><button class="link" data-act="undo" data-goal="' + i + '">' + t('undo') + '</button>'
        : '<button class="btn big did" data-act="done" data-goal="' + i + '">' + t('did') + '</button><button class="link" data-act="missed" data-goal="' + i + '">' + t('missedBtn') + '</button>';
    return '<div class="task ' + status + '">' + head + act + '</div>';
  }
  function todayCard(d) {
    var c = d.cohort, me = d.me;
    function blocks(entry) { return me.goals.map(function (g, i) { return goalBlock(g, i, entry ? entry.goals[i] : '', !!entry); }).join(''); }
    if (c.phase === 'active') {
      var entry = me.days[c.day - 1];
      var any = entry.goals.join('');
      var back = c.day > 1 && me.stats.streak === 0 && !any ? '<p class="soft">' + t('comeBack') + '</p>' : '';
      var note = any ? '<form data-form="note"><label><span>' + t('refl') + '</span><textarea name="reflection" rows="2" maxlength="280" placeholder="' + t('reflPh') + '">' + esc(entry.reflection) + '</textarea></label><div class="row"><button class="btn ghost">' + t('save') + '</button></div></form>' : '';
      return folder(t('dayOf', { d: c.day, n: c.execDays }), '<h2>' + t('today') + '</h2>' + back + blocks(entry) + note, 'today', 18);
    }
    if (c.phase === 'ended') return folder(t('results'), '<h2>' + t('resTitle') + '</h2><a class="btn big" href="#/results">' + t('celebrate') + '</a>', 'today', 18);
    var title = c.phase === 'prep' ? t('prepDay', { d: c.prepDay, n: c.prepDays }) : c.phase === 'upcoming' ? t('upcoming', { n: c.daysToStart }) : t('unscheduled');
    return folder(t('prepTips'), '<h2>' + title + '</h2>' + blocks(null) + '<ul class="tips">' + [1, 2, 3].map(function (n) { return '<li><label class="check"><input type="checkbox" data-tip="' + n + '"' + (lsGet('club.tip.' + c.id + n) ? ' checked' : '') + '><span>' + t('tip' + n) + '</span></label></li>'; }).join('') + '</ul>', 'today', 18);
  }

  function drawMe(d) {
    var c = d.cohort, me = d.me, s = me.stats;
    function badge(need, have, label, n) {
      return '<li class="' + (have >= need ? 'got' : '') + '"><b>' + n + '</b><span>' + label + '</span></li>';
    }
    var notes = me.days.filter(function (x) { return x.reflection; }).reverse();
    app.innerHTML = topbar(true) + '<main class="with-nav">' +
      '<h1 class="title">' + t('hi', { name: esc(me.name) }) + '</h1>' +
      me.goals.map(function (g, i) { return '<div class="goal"><small>' + t('goal' + (i + 1)) + '</small><strong dir="auto">' + esc(g.goal) + '</strong><details><summary>' + t('why') + '</summary><p dir="auto">' + esc(g.why) + '</p></details></div>'; }).join('') +
      todayCard(d) +
      '<div class="stats"><div class="pink"><b>' + s.streak + '</b><span>' + t('streak') + '</span></div><div><b>' + s.done + '<em>/' + c.execDays + '</em></b><span>' + t('completed') + '</span></div><div class="green"><b>' + s.percent + '<em>%</em></b><span>' + t('percent') + '</span></div></div>' +
      folder(t('myBranch'), Art.branch(me.days) + bar(s.percent) + '<p class="legend"><i class="done"></i>' + t('legendDone') + ' <i class="partial"></i>' + t('legendPartial') + ' <i class="missed"></i>' + t('legendMissed') + ' <i class="open"></i>' + t('legendOpen') + '</p><p class="muted">' + t('branchHint') + '</p>', '', 100) +
      folder(t('badges'), '<ul class="badges">' + badge(3, s.longest, t('b3'), 3) + badge(7, s.longest, t('b7'), 7) + badge(c.execDays, s.done, t('bAll'), c.execDays) + '</ul>', 'kraft', 24) +
      (notes.length ? folder(t('notes'), '<ul class="notes">' + notes.map(function (x) { return '<li><b>' + x.day + '</b><p dir="auto">' + esc(x.reflection) + '</p></li>'; }).join('') + '</ul>', 'blush', 80) : '') +
      (CFG.TELEGRAM_URL && /^https:\/\/t\.me\//.test(CFG.TELEGRAM_URL) ? '<a class="btn ghost big" href="' + esc(CFG.TELEGRAM_URL) + '" target="_blank" rel="noopener">' + t('telegram') + '</a>' : '') +
      '<div class="account"><button class="link" data-act="copy-link">' + t('copyLink') + '</button><button class="link" data-act="logout">' + t('logout') + '</button><button class="link danger" data-act="leave">' + t('leave') + '</button></div>' +
      '</main>' + nav('me');
  }
  pages.me = function () { withData('me', 'me', drawMe); };

  function drawClub(d) {
    var c = d.cohort, list = d.members;
    var total = Math.max(1, list.length * c.execDays * 2);
    var done = list.reduce(function (n, m) { return n + m.stats.checks; }, 0);
    var pct = Math.round(done * 100 / total);
    var todayDone = c.phase === 'active' ? list.filter(function (m) { return m.days[c.day - 1].status === 'done'; }).length : 0;
    var level = [100, 75, 50, 25].filter(function (x) { return pct >= x; })[0];
    var tones = ['', 'blush', 'kraft', 'sage', '', 'blush'];
    var cards = list.map(function (m, i) {
      var today = c.phase === 'active' ? m.days[c.day - 1].status : '';
      return folder(esc(m.name) + (m.id === d.meId ? ' · ' + t('you') : ''),
        '<div class="member"><div class="avatar a' + i + (today === 'done' ? ' lit' : '') + '">' + esc(Array.from(m.name)[0]) + (today === 'done' ? '<i>✓</i>' : '') + '</div><div class="grow1">' + m.goals.map(function (g) { return '<p class="mgoal" dir="auto">• ' + esc(g) + '</p>'; }).join('') + '' + bar(m.stats.percent) + '</div><strong class="pct">' + m.stats.percent + '%</strong></div>' +
        dots(m.days) + '<p class="mline"><span>' + t('completed') + ' <b>' + m.stats.done + '/' + c.execDays + '</b></span><span>' + t('streak') + ' <b>' + m.stats.streak + '</b></span></p>',
        tones[i], 16 + (i % 3) * 70);
    }).join('');
    for (var i = list.length; i < c.max; i++) cards += '<div class="empty-seat">' + t('emptySeat') + '</div>';
    var cheers = [];
    list.forEach(function (m) {
      var n = m.stats.longest >= 7 ? 7 : m.stats.longest >= 3 ? 3 : 0;
      if (n) cheers.push('<li>' + t('hit', { name: '<b>' + esc(m.name) + '</b>', n: n }) + '</li>');
    });
    app.innerHTML = topbar(true) + '<main class="with-nav"><h1 class="title">' + t('clubTitle') + '</h1>' +
      '<section class="groupcard"><div class="ring" style="--p:' + pct + '"><b>' + pct + '%</b></div><div><h2>' + t('group') + '</h2><p>' + t('groupLine', { done: done, total: total }) + '</p>' +
      (c.phase === 'active' ? '<p class="todayline">' + (todayDone === list.length && list.length > 1 ? t('allToday') : t('todayCount', { n: todayDone, max: list.length })) + '</p>' : '') +
      (level ? '<p class="cheer">' + t('g' + level) + '</p>' : '') + '</div></section>' +
      (cheers.length ? '<ul class="cheers" aria-label="' + t('cheers') + '">' + cheers.join('') + '</ul>' : '') +
      cards + '</main>' + nav('club');
    // celebrate each group milestone once per device
    var mark = c.id + ':' + (level || 0) + ':' + (todayDone === list.length && list.length > 1 ? c.day : 0);
    if ((level || (todayDone === list.length && list.length > 1)) && lsGet('club.seen') !== mark) { lsSet('club.seen', mark); Art.confetti(.8); }
  }
  pages.club = function () { withData('club', 'club', drawClub); };

  function drawResults(d) {
    var c = d.cohort, me = d.me, s = me.stats;
    var unlocked = c.phase === 'ended' || (c.phase === 'active' && c.day === c.execDays && me.days[c.day - 1].status);
    if (!unlocked) {
      app.innerHTML = topbar(true) + '<main class="with-nav center">' + Art.mountains() + '<h1 class="title">' + t('resTitle') + '</h1><p class="lead">' + t('resLocked') + '</p>' + bar(s.percent) + '<p class="muted">' + t('doneOf', { d: s.done, n: c.execDays }) + '</p></main>' + nav('results');
      return;
    }
    var notes = me.days.filter(function (x) { return x.reflection; });
    app.innerHTML = topbar(true) + '<main class="with-nav"><div class="center">' + Art.mountains() +
      '<h1 class="title">' + t('resTitle') + '</h1><p class="lead">' + t('resCheer', { name: esc(me.name) }) + '</p><button class="btn" data-act="party">' + t('celebrate') + '</button></div>' +
      folder(t('initialGoal'), me.goals.map(function (g, i) { return '<h3 dir="auto">' + esc(g.goal) + '</h3><p class="commit">' + t('doneOf', { d: s.byGoal[i], n: c.execDays }) + '</p>'; }).join('') + Art.branch(me.days), '', 18) +
      '<div class="stats"><div class="pink"><b>' + s.done + '<em>/' + c.execDays + '</em></b><span>' + t('completed') + '</span></div><div><b>' + s.percent + '<em>%</em></b><span>' + t('percent') + '</span></div><div class="green"><b>' + s.longest + '</b><span>' + t('longest') + '</span></div></div>' +
      folder(t('notes'), notes.length ? '<ul class="notes">' + notes.map(function (x) { return '<li><b>' + x.day + '</b><p dir="auto">' + esc(x.reflection) + '</p></li>'; }).join('') + '</ul>' : '<p class="muted">' + t('noNotes') + '</p>', 'blush', 90) +
      folder('✎', '<form data-form="final"><label><span>' + t('learned') + '</span><textarea name="learned" rows="3" maxlength="400">' + esc(me.learned) + '</textarea></label><label><span>' + t('nextStep') + '</span><textarea name="next" rows="3" maxlength="400">' + esc(me.next) + '</textarea></label><button class="btn big">' + t('save') + '</button></form>', 'kraft', 30) +
      '<p class="muted center">' + t('keepCopy', { date: fdate(c.deleteDate) }) + '</p></main>' + nav('results');
    if (lsGet('club.party') !== c.id + me.id) { lsSet('club.party', c.id + me.id); Art.confetti(1.6); }
  }
  pages.results = function () { withData('me', 'me', drawResults); };

  /* ---------- organizer ---------- */
  var adminData = null;
  pages.admin = function () {
    if (!adminPw || !adminData) {
      app.innerHTML = topbar(true) + '<main><h1 class="title">' + t('admin') + '</h1>' +
        folder(t('admin'), '<form data-form="admin-login"><label><span>' + t('adminPw') + '</span><input type="password" name="password" required autocomplete="current-password"></label><button class="btn big">' + t('enter') + '</button></form>' + (DEMO ? '<p class="muted">' + t('demoAdmin') + '</p>' : ''), '', 20) + '</main>';
      return;
    }
    var d = adminData, c = d.cohort;
    var people = d.people.map(function (p) {
      return '<details class="person"><summary><span><b>' + esc(p.name) + '</b>' + p.goals.map(function (g) { return '<small dir="auto">• ' + esc(g) + '</small>'; }).join('') + '</span><strong>' + p.stats.percent + '%</strong></summary>' +
        dots(p.days) + '<p class="mline"><span>' + t('completed') + ' <b>' + p.stats.done + '</b></span><span>' + t('streak') + ' <b>' + p.stats.streak + '</b></span><span><bdi>' + esc(p.times.join(' / ')) + '</bdi></span></p>' +
        '<ul class="log">' + p.days.filter(function (x) { return x.status; }).map(function (x) { return '<li><b>' + x.day + '</b><span>' + t(x.status === 'done' ? 'legendDone' : x.status === 'partial' ? 'legendPartial' : 'legendMissed') + '</span><bdi>' + esc(new Date(x.at).toLocaleString('en-GB', { timeZone: c.tz, dateStyle: 'short', timeStyle: 'short' })) + '</bdi></li>'; }).join('') + '</ul>' +
        '<div class="row"><button class="btn ghost" data-act="a-key" data-id="' + p.id + '">' + t('newKey') + '</button><button class="link danger" data-act="a-remove" data-id="' + p.id + '">' + t('remove') + '</button></div></details>';
    }).join('');
    function num(name, label, v, min, max) { return '<label><span>' + label + '</span><input type="number" name="' + name + '" value="' + v + '" min="' + min + '" max="' + max + '" required></label>'; }
    app.innerHTML = topbar(true) + '<main><h1 class="title">' + t('admin') + '</h1>' +
      '<div class="stats"><div class="pink"><b>' + d.people.length + '<em>/' + c.max + '</em></b><span>' + t('participants') + '</span></div><div class="green"><b>' + d.total + '</b><span>' + t('totalCheckins') + '</span></div><div><b>' + c.day + '<em>/' + c.execDays + '</em></b><span>' + (c.phase === 'prep' ? t('phasePrep') : t('phaseExec')) + '</span></div></div>' +
      folder(t('participants'), (people || '<p class="muted">' + t('noPeople') + '</p>') + (d.people.length ? '<button class="btn ghost big" data-act="a-export">' + t('export') + '</button>' : ''), '', 20) +
      folder(t('cohortSettings'), '<form data-form="admin-save"><label><span>' + t('cName') + '</span><input name="name" maxlength="40" value="' + esc(c.name) + '" required></label>' +
        '<label><span>' + t('cStart') + '</span><input type="date" name="startDate" value="' + esc(c.startDate) + '"></label><div class="two">' + num('prepDays', t('cPrep'), c.prepDays, 0, 14) + num('execDays', t('cExec'), c.execDays, 3, 60) + '</div>' +
        '<label><span>' + t('cCode') + '</span><input name="code" maxlength="20" value="' + esc(c.code) + '" autocapitalize="off" autocomplete="off"></label>' +
        '<label class="check"><input type="checkbox" name="open"' + (c.openSetting ? ' checked' : '') + '><span>' + t('cOpen') + '</span></label>' +
        (c.deleteDate ? '<p class="muted">' + t('delOn', { date: fdate(c.deleteDate) }) + '</p>' : '') +
        '<button class="btn big">' + t('saveSettings') + '</button></form>', 'kraft', 90) +
      folder(t('danger'), '<p class="muted">' + t('dangerText') + '</p><form data-form="admin-wipe"><label><span>' + t('wipeType') + '</span><input name="confirm" dir="ltr" autocomplete="off" autocapitalize="characters" required pattern="DELETE"></label><button class="btn warn big">' + t('wipe') + '</button></form>', 'blush', 20) +
      '<button class="link" data-act="a-out">' + t('signOut') + '</button></main>';
  };

  function adminCall(body) {
    body.password = adminPw;
    return api(body).then(function (d) { adminData = d; cache.status = null; cache.me = cache.club = null; render(); return d; });
  }

  function exportCsv() {
    var d = adminData, c = d.cohort;
    function cell(v) {
      v = String(v == null ? '' : v);
      if (/^[=+\-@\t\r]/.test(v)) v = "'" + v;   // stop spreadsheet formula injection
      return '"' + v.replace(/"/g, '""') + '"';
    }
    var head = ['name', 'goal1', 'goal2', 'goal1_done', 'goal2_done', 'full_days', 'percent', 'current_streak', 'longest_streak'];
    for (var i = 1; i <= c.execDays; i++) head.push('day' + i + '_goal1', 'day' + i + '_goal2', 'day' + i + '_time');
    var rows = [head].concat(d.people.map(function (p) {
      var r = [p.name, p.goals[0], p.goals[1], p.stats.byGoal[0], p.stats.byGoal[1], p.stats.done, p.stats.percent, p.stats.streak, p.stats.longest];
      p.days.forEach(function (x) { r.push(x.goals[0], x.goals[1], x.at || ''); });
      return r;
    }));
    var blob = new Blob(['\ufeff' + rows.map(function (r) { return r.map(cell).join(','); }).join('\r\n')], { type: 'text/csv;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = '21-days-club.csv';
    document.body.appendChild(a); a.click(); a.remove();
  }

  /* ---------- actions ---------- */
  function celebrate(d) {
    var s = d.me.stats, n = d.cohort.execDays;
    var msg = s.done >= n ? t('mAll') : s.streak === 7 ? t('m7') : s.streak === 3 ? t('m3') : t('m')[(s.done - 1) % t('m').length];
    var big = s.done >= n || s.streak === 7 || s.streak === 3;
    Art.confetti(big ? 1.8 : 1);
    var el = sheet('<div class="center">' + Art.sprout('grow') + '<h2 class="wintitle">' + t('winT') + '</h2><p class="lead">' + msg + '</p></div>' +
      '<form data-form="note" data-sheet="1"><label><span>' + t('refl') + '</span><textarea name="reflection" rows="2" maxlength="280" placeholder="' + t('reflPh') + '">' + esc(d.me.days[d.cohort.day - 1].reflection) + '</textarea></label><button class="btn big">' + t('save') + '</button></form><button class="link" data-close>' + t('later') + '</button>');
    el.querySelector('.sheet').classList.add('win');
  }

  function checkin(status, btn) {
    var d = cache.me;
    if (!d) return;
    var goal = Number(btn.dataset.goal);
    busy(btn, true);
    api({ action: 'checkin', key: session.key, goal: goal, status: status, day: d.cohort.day }).then(function (fresh) {
      cache.me = fresh; cache.club = null;
      if (navigator.vibrate && status === 'done') navigator.vibrate([20, 40, 60]);
      drawMe(fresh);
      if (status !== 'done') return;
      if (fresh.me.days[fresh.cohort.day - 1].status === 'done') celebrate(fresh);
      else { Art.confetti(.5); toast(t('halfway')); }
    }).catch(function (code) {
      busy(btn, false); oops(code);
      if (code === 'already' || code === 'day_changed') { cache.me = null; render(); }
    });
  }

  function copy(text) {
    var done = function () { toast(t('copied')); };
    var fallback = function () { sheet('<p class="code small" dir="ltr">' + esc(text) + '</p><button class="btn big" data-close>OK</button>'); };
    navigator.clipboard ? navigator.clipboard.writeText(text).then(done, fallback) : fallback();
  }

  function confirmSheet(question, yes) {
    var el = sheet('<p class="lead">' + question + '</p><div class="row"><button class="btn warn" data-yes>' + (lang === 'ar' ? 'أكيد' : 'Yes') + '</button><button class="btn ghost" data-close>' + (lang === 'ar' ? 'إلغاء' : 'Cancel') + '</button></div>');
    el.querySelector('[data-yes]').onclick = function () { closeSheet(); yes(); };
  }

  var acts = {
    lang: function () { lang = lang === 'ar' ? 'en' : 'ar'; lsSet('club.lang', lang); render(); },
    reload: function () { render(); },
    done: function (b) { checkin('done', b); },
    missed: function (b) { checkin('missed', b); },
    undo: function (b) {
      busy(b, true);
      api({ action: 'undo', key: session.key, goal: Number(b.dataset.goal) }).then(function (d) { cache.me = d; cache.club = null; drawMe(d); }).catch(function (c) { busy(b, false); oops(c); });
    },
    party: function () { Art.confetti(1.8); },
    'copy-code': function () { copy(session.key); },
    'copy-link': function () { copy(location.href.split('#')[0] + '#/k/' + session.key); },
    logout: function () {
      confirmSheet(t('codeHint') + '<br><bdi class="code small">' + esc(session.key) + '</bdi>', function () { session.key = null; cache.me = cache.club = null; go(''); });
    },
    leave: function () {
      confirmSheet(t('leaveQ'), function () {
        api({ action: 'leave', key: session.key }).then(function () { session.key = null; cache.me = cache.club = cache.status = null; go(''); }).catch(oops);
      });
    },
    'a-export': exportCsv,
    'a-out': function () { adminPw = adminData = null; go(''); },
    'a-remove': function (b) {
      var p = adminData.people.filter(function (x) { return x.id === b.dataset.id; })[0];
      confirmSheet(t('removeQ', { name: esc(p.name) }), function () { adminCall({ action: 'admin.remove', id: p.id }).catch(oops); });
    },
    'a-key': function (b) {
      var p = adminData.people.filter(function (x) { return x.id === b.dataset.id; })[0];
      confirmSheet(t('newKeyQ', { name: esc(p.name) }), function () {
        adminCall({ action: 'admin.newkey', id: p.id }).then(function (d) {
          sheet('<p class="lead">' + t('newKeyIs', { name: esc(d.newKey.name) }) + '</p><p class="code" dir="ltr">' + d.newKey.key + '</p><button class="btn big" data-close>OK</button>');
          delete adminData.newKey;
        }).catch(oops);
      });
    },
    'demo-as': function () { window.ClubDemo.signIn(); cache.me = cache.club = null; go('me'); render(); },
    'demo-jump': function (b) { window.ClubDemo.jump(b.dataset.to); cache.status = cache.me = cache.club = null; adminData = null; render(); },
    'demo-reset': function () { window.ClubDemo.reset(); session.key = null; adminPw = adminData = null; cache.status = cache.me = cache.club = null; go(''); render(); }
  };

  var forms = {
    register: function (v) {
      var goals = [1, 2].map(function (n) { return { goal: v['goal' + n], why: v['why' + n], commitment: v['commitment' + n], time: v['time' + n] }; });
      return api({ action: 'register', name: v.name, code: v.code, goals: goals }).then(function (d) {
        session.key = d.key; delete d.key; cache.me = d; cache.status = d.cohort; cache.club = null;
        go('welcome'); setTimeout(function () { Art.confetti(1.2); }, 200);
      });
    },
    enter: function (v) {
      var key = v.key.toUpperCase().replace(/[^A-Z0-9]/g, '');
      return api({ action: 'me', key: key }).then(function (d) { session.key = key; cache.me = d; cache.club = null; go('me'); });
    },
    note: function (v, form) {
      var d = cache.me;
      return api({ action: 'note', key: session.key, day: d.cohort.day, reflection: v.reflection }).then(function (fresh) {
        cache.me = fresh; if (form.dataset.sheet) closeSheet(); drawMe(fresh); toast(t('saved'));
      });
    },
    final: function (v) {
      return api({ action: 'final', key: session.key, learned: v.learned, next: v.next }).then(function (d) { cache.me = d; toast(t('saved')); Art.confetti(.7); });
    },
    'admin-login': function (v) {
      return api({ action: 'admin.get', password: v.password }).then(function (d) { adminPw = v.password; adminData = d; render(); });
    },
    'admin-save': function (v, form) {
      v.action = 'admin.save'; v.open = form.elements.open.checked;
      return adminCall(v).then(function () { toast(t('saved')); });
    },
    'admin-wipe': function (v) {
      return adminCall({ action: 'admin.wipe', confirm: v.confirm }).then(function () { toast(t('saved')); });
    }
  };

  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-act]');
    if (b && acts[b.dataset.act]) acts[b.dataset.act](b);
  });
  document.addEventListener('submit', function (e) {
    e.preventDefault();
    var form = e.target, handler = forms[form.dataset.form];
    if (!handler) return;
    var btn = form.querySelector('button:not([type=button])');
    if (btn.disabled) return;
    var values = {};
    new FormData(form).forEach(function (val, k) { values[k] = val; });
    busy(btn, true);
    handler(values, form).catch(function (code) {
      oops(typeof code === 'string' ? code : 'server');
      if (code === 'full' || code === 'closed') { cache.status = null; go(''); }
    }).then(function () { busy(btn, false); });
  });
  document.addEventListener('change', function (e) {
    if (e.target.dataset.tip && cache.me) lsSet('club.tip.' + cache.me.cohort.id + e.target.dataset.tip, e.target.checked ? '1' : null);
  });

  /* ---------- router ---------- */
  function route() { return (location.hash.replace(/^#\/?/, '').split('/')[0]) || 'home'; }
  function go(to) { var h = '#/' + to; if (location.hash === h) render(); else location.hash = h; }

  function render() {
    closeSheet();
    // private link: #/k/CODE  (the part after # is never sent to a web server)
    var m = location.hash.match(/^#\/k\/([A-Za-z0-9]+)/);
    if (m) {
      session.key = m[1].toUpperCase(); cache.me = cache.club = null;
      history.replaceState(null, '', '#/me');
    }
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    var page = route();
    (pages[page] || pages.home)();
    var demo = document.getElementById('demo');
    if (DEMO) {
      demo.hidden = false;
      var wasOpen = demo.querySelector('details[open]') ? ' open' : '';
      demo.innerHTML = '<details' + wasOpen + '><summary>' + t('demo') + '</summary><div class="row"><button data-act="demo-as">' + t('demoAs') + '</button><span>' + t('demoJump') + ':</span><button data-act="demo-jump" data-to="prep">' + t('demoPrep') + '</button><button data-act="demo-jump" data-to="day">' + t('demoDay') + '</button><button data-act="demo-jump" data-to="end">' + t('demoEnd') + '</button><button data-act="demo-reset">' + t('demoReset') + '</button></div></details>';
    }
  }

  var lastRoute = '';
  window.addEventListener('hashchange', function () {
    if (route() !== lastRoute) { window.scrollTo(0, 0); cache.status = route() === 'home' ? null : cache.status; }
    lastRoute = route(); render();
  });
  // coming back to the app the next morning should show the new day
  document.addEventListener('visibilitychange', function () {
    var typing = /^(INPUT|TEXTAREA)$/.test((document.activeElement || {}).tagName);
    if (!document.hidden && !typing && !document.querySelector('.sheet-wrap') && /^(me|club|home)$/.test(route())) { cache.status = null; render(); }
  });

  document.body.insertAdjacentHTML('afterbegin', Art.defs);
  if (DEMO) api = window.ClubDemo.api;
  render();
})();
