/* Hand-drawn style illustrations, all inline SVG (no image downloads). */
window.Art = (function () {
  var INK = '#211d1e', PINK = '#ff5a9d', GREEN = '#4a7c59', CREAM = '#f7f1e5';

  // riso-style hatching + speckle, defined once and reused by every drawing
  var defs = '<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>' +
    '<pattern id="hatch" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(35)"><rect width="4" height="4" fill="#e3e8d8"/><line x1="0" y1="0" x2="0" y2="4" stroke="' + GREEN + '" stroke-width="2.1"/></pattern>' +
    '<pattern id="hatch2" width="3" height="3" patternUnits="userSpaceOnUse" patternTransform="rotate(-40)"><rect width="3" height="3" fill="#a9bfa4"/><line x1="0" y1="0" x2="0" y2="3" stroke="#35603f" stroke-width="1.7"/></pattern>' +
    '<pattern id="dotsP" width="3.5" height="3.5" patternUnits="userSpaceOnUse"><rect width="3.5" height="3.5" fill="' + PINK + '"/><circle cx="1" cy="1" r=".8" fill="#c52d6c"/><circle cx="2.8" cy="2.6" r=".55" fill="#ffb3d0"/></pattern>' +
    '<pattern id="dotsG" width="3.5" height="3.5" patternUnits="userSpaceOnUse"><rect width="3.5" height="3.5" fill="#7fa384"/><circle cx="1" cy="1" r=".8" fill="#3e6a4a"/></pattern>' +
    '</defs></svg>';

  function mountains() {
    return '<svg class="mountains" viewBox="0 0 360 170" aria-hidden="true">' +
      '<circle class="sun" cx="196" cy="36" r="22" fill="url(#dotsP)"/>' +
      '<path d="M0 150 L70 74 L104 108 L168 48 L232 118 L280 14 L360 112 L360 170 L0 170Z" fill="url(#hatch)" stroke="' + INK + '" stroke-width="1.6" stroke-linejoin="round"/>' +
      '<path d="M70 74 L92 128 L104 108Z M168 48 L196 130 L232 118Z M280 14 L312 118 L360 112Z" fill="url(#hatch2)"/>' +
      '<path d="M280 14 v-12 l22 6 -22 7" fill="' + PINK + '" stroke="' + INK + '" stroke-width="1.4" stroke-linejoin="round"/>' +
      '<path class="trail" d="M8 166 C70 150 60 138 118 132 S170 108 168 92 S240 110 252 82 S274 40 280 20" fill="none" stroke="' + PINK + '" stroke-width="3" stroke-dasharray="2 8" stroke-linecap="round"/>' +
      '<path d="M0 170 L0 156 Q60 136 128 154 T260 150 T360 146 L360 170Z" fill="url(#dotsG)" stroke="' + INK + '" stroke-width="1.4"/>' +
      '</svg>';
  }

  function seal() {
    return '<svg class="seal" viewBox="0 0 100 100" aria-hidden="true">' +
      '<circle cx="50" cy="50" r="47" fill="none" stroke="' + INK + '" stroke-width="1.6"/>' +
      '<circle cx="50" cy="50" r="31" fill="none" stroke="' + INK + '" stroke-width="1.2"/>' +
      '<path id="ring" d="M50 50 m-38.5 0 a38.5 38.5 0 1 1 77 0 a38.5 38.5 0 1 1 -77 0" fill="none"/>' +
      '<text font-family="PlexMono, monospace" font-weight="700" font-size="8.4" fill="' + INK + '"><textPath href="#ring" textLength="236">SMALL CIRCLE · 6 SEATS · DAY BY DAY ·</textPath></text>' +
      sprout(50, 52, 1.15) + '</svg>';
  }

  function sprout(x, y, k) {
    return '<g transform="translate(' + x + ' ' + y + ') scale(' + k + ')">' +
      '<path d="M0 16 C0 6 0 2 0 -4" stroke="' + INK + '" stroke-width="2" fill="none" stroke-linecap="round"/>' +
      '<path d="M0 0 C-14 2 -18 -8 -17 -13 C-6 -14 0 -8 0 0Z" fill="url(#dotsG)" stroke="' + INK + '" stroke-width="1.3"/>' +
      '<path d="M0 -4 C12 -2 18 -12 17 -18 C6 -18 0 -12 0 -4Z" fill="url(#dotsP)" stroke="' + INK + '" stroke-width="1.3"/></g>';
  }

  /* The journey branch: one berry per execution day. Done = ripe pink. */
  function branch(days) {
    var n = days.length, W = 340, rows = Math.ceil(n / 7), H = 30 + rows * 70;
    var out = '<svg class="branch" viewBox="-8 -8 ' + (W + 30) + ' ' + (H + 8) + '" aria-hidden="true">';
    for (var r = 0; r < rows; r++) {
      var y = 22 + r * 70;
      out += '<path d="M2 ' + (y - 6) + ' C90 ' + (y + 12) + ' 220 ' + (y - 16) + ' 338 ' + (y + 4) + '" fill="none" stroke="' + INK + '" stroke-width="2.6" stroke-linecap="round"/>';
      out += leaf(14, y - 4, -35) + leaf(322, y + 2, 30) + leaf(170, y - 2, r % 2 ? 140 : -140);
    }
    for (var i = 0; i < n; i++) {
      var row = Math.floor(i / 7), col = i % 7;
      var x = 34 + col * 45.5, t = (x - 2) / 336;
      var by = 22 + row * 70 + 3 * t * (1 - t) * (1 - t) * 18 - 3 * t * t * (1 - t) * 10;
      var cy = by + 26 + (col % 2 ? 9 : 0);
      var s = days[i].status;
      var half = s === 'partial' ? '<path d="M' + (x - 14) + ' ' + cy + ' a14 15.5 0 0 0 28 0Z" fill="url(#dotsP)" stroke="' + INK + '" stroke-width="1.5"/>' : '';
      var fill = s === 'done' ? 'url(#dotsP)' : s === 'missed' ? '#e3d5ba' : CREAM;
      out += '<g class="berry ' + (s || 'open') + '" style="--i:' + i + '">' +
        '<path d="M' + x + ' ' + by + ' L' + x + ' ' + (cy - 14) + '" stroke="' + INK + '" stroke-width="1.5"/>' +
        '<ellipse cx="' + x + '" cy="' + cy + '" rx="14" ry="15.5" fill="' + fill + '" stroke="' + INK + '" stroke-width="1.5"' + (s ? '' : ' stroke-dasharray="3 3"') + '/>' +
        half +
        (s === 'done' ? '<path d="M' + (x - 8) + ' ' + (cy - 3) + ' q1 -7 8 -9" stroke="#fff" stroke-width="2" fill="none" stroke-linecap="round"/>' : '') +
        '<text x="' + x + '" y="' + (cy + 4.5) + '" text-anchor="middle" font-family="PlexMono, monospace" font-weight="700" font-size="11.5" fill="' + (s === 'done' ? '#fff' : INK) + '">' + (i + 1) + '</text></g>';
    }
    return out + '</svg>';
  }

  function leaf(x, y, rot) {
    return '<g transform="translate(' + x + ' ' + y + ') rotate(' + rot + ')"><path d="M0 0 C10 -11 28 -10 38 0 C28 10 10 11 0 0Z" fill="url(#dotsG)" stroke="' + INK + '" stroke-width="1.2"/><path d="M2 0 H34" stroke="' + INK + '" stroke-width=".8"/></g>';
  }

  function bigSprout(cls) {
    return '<svg class="' + (cls || 'big-sprout') + '" viewBox="-24 -24 48 48" aria-hidden="true">' + sprout(0, 2, 1.1) + '</svg>';
  }

  var icons = {
    me: '<path d="M12 21v-9M12 12C6 13 3 9 3.5 5 9 4.5 12 7 12 12zM12 10c5 1 9-2 8.500-7C15 3 12 5.500 12 10z"/>',
    club: '<circle cx="9" cy="8" r="3.5"/><path d="M3 20c0-4 2.500-6 6-6s6 2 6 6"/><circle cx="17" cy="9" r="2.5"/><path d="M16 14c3 0 5 2 5 5"/>',
    flag: '<path d="M6 21V4M6 5h12l-3 4 3 4H6"/>',
    home: '<path d="M4 11l8-7 8 7M6 10v10h12V10"/>'
  };
  function icon(n) { return '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + icons[n] + '</svg>'; }

  /* confetti made of berries, leaves and dots */
  function confetti(power) {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    var c = document.createElement('canvas'), g = c.getContext('2d'), dpr = Math.min(2, devicePixelRatio || 1);
    c.className = 'confetti';
    c.width = innerWidth * dpr; c.height = innerHeight * dpr;
    document.body.appendChild(c);
    g.scale(dpr, dpr);
    var colors = [PINK, GREEN, '#ffb3d0', '#e9a23b', INK], parts = [], n = Math.round(110 * (power || 1));
    for (var i = 0; i < n; i++) {
      parts.push({
        x: innerWidth / 2 + (Math.random() - .5) * 80, y: innerHeight * .62,
        vx: (Math.random() - .5) * 13, vy: -Math.random() * 15 - 4, r: Math.random() * 5 + 4,
        a: Math.random() * 6, va: (Math.random() - .5) * .3, c: colors[i % colors.length], k: i % 3
      });
    }
    var start = performance.now(), last = start;
    (function frame(now) {
      var dt = Math.min(3, (now - last) / 16.7); last = now;
      g.clearRect(0, 0, innerWidth, innerHeight);
      parts.forEach(function (p) {
        p.vy += .36 * dt; p.vx *= Math.pow(.985, dt); p.vy *= Math.pow(.985, dt);
        p.x += p.vx * dt; p.y += p.vy * dt; p.a += p.va * dt;
        g.save(); g.translate(p.x, p.y); g.rotate(p.a); g.fillStyle = p.c; g.beginPath();
        if (p.k === 0) g.arc(0, 0, p.r * .8, 0, 7);
        else if (p.k === 1) g.ellipse(0, 0, p.r * 1.6, p.r * .65, 0, 0, 7);
        else g.rect(-p.r * .6, -p.r * .6, p.r * 1.2, p.r * 1.2);
        g.fill(); g.restore();
      });
      if (now - start < 2600) requestAnimationFrame(frame); else c.remove();
    })(start);
  }

  return { defs: defs, mountains: mountains, seal: seal, branch: branch, sprout: bigSprout, icon: icon, confetti: confetti };
})();
