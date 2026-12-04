/* Uncollos Frame3D: the 3D scene behind the frame studio drawing (three.js r149).
   Scene units are metres. The config is in centimetres, so a 4 cm moulding really is 4 cm wide.
   Pieces: a mitred moulding swept round the opening, glass, mat, print, backing board, a studio and a room. */
(function (global) {
  'use strict';
  var THREE = global.THREE;
  var CM = 0.01;

  function rng(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* ---------- moulding profiles: cross-sections in cm, r = outward from the opening edge, z = back (0) to front ---------- */
  var RAB = 0.6; /* the rabbet wall sits 0.6 cm outside the opening edge, so the lip hides 0.5 cm of the glass */
  function mk(label, mw, md, t, path, tip) {
    return { label: label, mw: mw, md: md, t: t, pts: [[RAB, 0]].concat(path, [tip, [0, md - t], [RAB, md - t]]) };
  }
  var coveScoop = [], k;
  for (k = 1; k <= 6; k++) { coveScoop.push([4.2 - 0.5 * k, 2.8 - 1.0 * Math.sin(Math.PI * k / 7)]); }
  var ornate = [[7, 0], [7, 3.0], [6.7, 3.4]], rr;
  for (rr = 6.2; rr >= 1.0; rr -= 0.3) { ornate.push([rr, 3.1 + 0.45 * Math.sin(rr * 2.4) + (rr < 2 ? (2 - rr) * 0.3 : 0)]); }
  ornate.push([0.4, 3.9]);

  var PROFILES = {
    slim: mk('Slim', 2.0, 2.6, 1.1, [[2.0, 0], [2.0, 2.45], [1.85, 2.6], [0.15, 2.6]], [0, 2.45]),
    classic: mk('Classic', 4.0, 3.4, 1.2, [[4.0, 0], [4.0, 2.5], [3.7, 2.8], [3.3, 2.8], [3.0, 2.4], [2.2, 2.4], [1.9, 2.9], [1.5, 3.4], [0.6, 3.4]], [0, 3.0]),
    gallery: mk('Gallery', 3.0, 5.0, 0.9, [[3.0, 0], [3.0, 4.85], [2.85, 5.0], [0.15, 5.0]], [0, 4.85]),
    cove: mk('Cove', 5.0, 3.2, 1.0, [[5, 0], [5, 2.4], [4.7, 2.8], [4.2, 2.8]].concat(coveScoop, [[0.9, 3.2], [0.15, 3.2]]), [0, 3.05]),
    ornate: mk('Ornate', 7.0, 3.9, 1.7, ornate, [0, 3.7])
  };
  var PROFILE_ORDER = ['slim', 'classic', 'gallery', 'cove', 'ornate'];

  var FINISHES = {
    oak: { label: 'Oak', base: '#b98a52', dark: '90,58,24', light: '255,232,190', lines: 70, contrast: 0.12, noise: 5, rough: 0.6, metal: 0, seed: 11, mult: 1, css: 'linear-gradient(100deg,#c79a60,#a97b45 40%,#c28f55 70%,#a47440)' },
    walnut: { label: 'Walnut', base: '#5a3b27', dark: '25,12,6', light: '170,120,80', lines: 70, contrast: 0.14, noise: 4, rough: 0.55, metal: 0, seed: 23, mult: 1.25, css: 'linear-gradient(100deg,#6a4631,#4a2f1e 45%,#62402b 75%,#3f281a)' },
    ash: { label: 'Natural ash', base: '#dcc7a2', dark: '150,118,76', light: '255,248,230', lines: 60, contrast: 0.09, noise: 4, rough: 0.65, metal: 0, seed: 5, mult: 0.9, css: 'linear-gradient(100deg,#e6d4b2,#d2bb93 50%,#e0cca6)' },
    black: { label: 'Matte black', base: '#1b1b1d', dark: '0,0,0', light: '95,95,100', lines: 30, contrast: 0.05, noise: 2, rough: 0.5, metal: 0, seed: 31, mult: 1, css: 'linear-gradient(100deg,#2a2a2d,#141416 50%,#262629)' },
    white: { label: 'Chalk white', base: '#ece8e0', dark: '165,155,140', light: '255,255,255', lines: 20, contrast: 0.04, noise: 2, rough: 0.7, metal: 0, seed: 41, mult: 1, css: 'linear-gradient(100deg,#f6f2ea,#e4dfd5 50%,#f1ede4)' },
    gold: { label: 'Antique gold', base: '#c8a04a', dark: '110,72,18', light: '255,235,160', lines: 90, contrast: 0.4, noise: 16, rough: 0.3, metal: 0.85, seed: 53, mult: 1.35, css: 'linear-gradient(100deg,#e2bf63,#b88b32 45%,#d9b457 75%,#a67a28)' }
  };
  var FINISH_ORDER = ['oak', 'walnut', 'ash', 'black', 'white', 'gold'];

  var MATS = { ivory: { label: 'Ivory', hex: '#f1ece0' }, white: { label: 'White', hex: '#fbfaf7' }, charcoal: { label: 'Charcoal', hex: '#34343a' }, sage: { label: 'Sage', hex: '#a9b79f' }, blush: { label: 'Blush', hex: '#e6c8be' } };
  var MAT_ORDER = ['ivory', 'white', 'charcoal', 'sage', 'blush'];
  var WALLS = { warm: { label: 'Warm white', hex: '#e9e2d6' }, sand: { label: 'Sand', hex: '#c9b79c' }, sage: { label: 'Sage', hex: '#8da08f' }, navy: { label: 'Navy', hex: '#2f3a4a' }, clay: { label: 'Clay', hex: '#b5523b' } };
  var WALL_ORDER = ['warm', 'sand', 'sage', 'navy', 'clay'];
  var ARTS = { golden: { label: 'Golden hour' }, contours: { label: 'Contours' }, arches: { label: 'Arches' } };
  var ART_ORDER = ['golden', 'contours', 'arches'];

  /* ---------- sample price: the server decides real prices; this only shows how a recipe turns into a price ---------- */
  var RATE = { slim: 12000, classic: 18000, gallery: 22000, cove: 20000, ornate: 42000 };
  var GLASS_RATE = { none: 0, clear: 15000, museum: 38000 };
  function r100(n) { return Math.round(n / 100) * 100; }
  function price(c) {
    var P = PROFILES[c.profile], F = FINISHES[c.finish];
    var gw = c.pw + 2 * c.mat, gh = c.ph + 2 * c.mat;
    var ow = (gw - 1 + 2 * P.mw) / 100, oh = (gh - 1 + 2 * P.mw) / 100;
    var lines = [
      { label: 'Print', amount: r100(c.pw * c.ph / 10000 * 30000) },
      { label: 'Mat', amount: c.mat > 0 ? r100(gw * gh / 10000 * 12000) : 0 },
      { label: 'Frame', amount: r100(2 * (ow + oh) * RATE[c.profile] * F.mult) },
      { label: 'Glass', amount: r100(gw * gh / 10000 * GLASS_RATE[c.glass]) },
      { label: '3D depth', amount: c.art3d ? r100(c.pw * c.ph / 10000 * 20000) : 0 }
    ];
    var total = 0, i;
    for (i = 0; i < lines.length; i++) { total += lines[i].amount; }
    return { lines: lines, total: total, outCm: [Math.round((ow * 100) * 10) / 10, Math.round((oh * 100) * 10) / 10] };
  }

  function profileIcon(id) {
    var P = PROFILES[id], s = 6.2, d = '', i;
    for (i = 0; i < P.pts.length; i++) {
      d += (i ? 'L' : 'M') + (3 + P.pts[i][0] * s).toFixed(1) + ' ' + (3 + (5.2 - P.pts[i][1]) * s).toFixed(1);
    }
    return d + 'Z';
  }

  /* ---------- drawn textures ---------- */
  function newCanvas(w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

  function woodCanvas(f) {
    var c = newCanvas(1024, 256), g = c.getContext('2d'), r = rng(f.seed), i, x;
    g.fillStyle = f.base; g.fillRect(0, 0, 1024, 256);
    function lines(color, n, alphaMin, alphaSpan) {
      for (i = 0; i < n; i++) {
        var y0 = r() * 256, amp = 1 + r() * 5, kk = 3 + Math.floor(r() * 10), ph = r() * 6.28;
        var fr = 2 * Math.PI * kk / 1024;
        g.strokeStyle = 'rgba(' + color + ',' + (alphaMin + r() * alphaSpan).toFixed(3) + ')';
        g.lineWidth = 0.5 + r() * 2.2;
        g.beginPath();
        for (x = 0; x <= 1024; x += 16) {
          var y = y0 + Math.sin(x * fr + ph) * amp + Math.sin(x * fr * 3 + ph * 2) * amp * 0.3;
          if (x === 0) { g.moveTo(x, y); } else { g.lineTo(x, y); }
        }
        g.stroke();
      }
    }
    lines(f.dark, f.lines, 0.04, f.contrast);
    lines(f.light, Math.round(f.lines * 0.5), 0.03, f.contrast * 0.5);
    var id = g.getImageData(0, 0, 1024, 256), d = id.data;
    for (i = 0; i < d.length; i += 4) { var n = (r() - 0.5) * f.noise; d[i] += n; d[i + 1] += n; d[i + 2] += n; }
    g.putImageData(id, 0, 0);
    return c;
  }

  function grain(g, w, h, r) {
    var i;
    for (i = 0; i < 2200; i++) { g.fillStyle = 'rgba(0,0,0,' + (r() * 0.05).toFixed(3) + ')'; g.fillRect(r() * w, r() * h, 1.4, 1.4); }
    for (i = 0; i < 1400; i++) { g.fillStyle = 'rgba(255,255,255,' + (r() * 0.05).toFixed(3) + ')'; g.fillRect(r() * w, r() * h, 1.4, 1.4); }
  }

  function drawGolden(g, w, h, r) {
    var sky = g.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#26324f'); sky.addColorStop(0.45, '#d9706a'); sky.addColorStop(0.72, '#f4b46b'); sky.addColorStop(1, '#f8d99a');
    g.fillStyle = sky; g.fillRect(0, 0, w, h);
    g.fillStyle = '#fbe7b0'; g.beginPath(); g.arc(w * 0.5, h * 0.52, Math.min(w, h) * 0.2, 0, 6.2832); g.fill();
    var cols = ['#7b4b5e', '#4e3a58', '#2f2c4a', '#171a33'], L, x;
    for (L = 0; L < 4; L++) {
      var base = h * (0.62 + 0.09 * L), amp = h * (0.05 + 0.01 * L), f = 0.004 + L * 0.0015, ph = r() * 6, ph2 = r() * 6;
      g.fillStyle = cols[L]; g.beginPath(); g.moveTo(0, h);
      for (x = 0; x <= w; x += 6) { g.lineTo(x, base + Math.sin(x * f + ph) * amp + Math.sin(x * f * 2.3 + ph2) * amp * 0.4); }
      g.lineTo(w, h); g.closePath(); g.fill();
    }
  }

  function drawContours(g, w, h, r) {
    g.fillStyle = '#efe6d6'; g.fillRect(0, 0, w, h);
    var ph1 = r() * 6, ph2 = r() * 6, S = Math.min(w, h), j, a, cx = w * 0.45, cy = h * 0.5;
    for (j = 30; j >= 1; j--) {
      var base = j * S * 0.027;
      g.beginPath();
      for (a = 0; a <= 160; a++) {
        var th = a / 160 * 6.2832;
        var rad = base * (1 + 0.18 * Math.sin(3 * th + ph1) + 0.1 * Math.sin(5 * th + ph2) + 0.06 * Math.sin(9 * th));
        var px = cx + Math.cos(th) * rad, py = cy + Math.sin(th) * rad;
        if (a === 0) { g.moveTo(px, py); } else { g.lineTo(px, py); }
      }
      g.closePath();
      g.fillStyle = j % 2 ? '#efe6d6' : '#e6d8c0'; g.fill();
      g.strokeStyle = j % 5 === 0 ? '#2a2a30' : '#b5523b'; g.lineWidth = j % 5 === 0 ? 2.4 : 1.5; g.stroke();
    }
  }

  function drawArches(g, w, h) {
    g.fillStyle = '#f0e8da'; g.fillRect(0, 0, w, h);
    var cols = ['#c4572f', '#e0a43a', '#6f8a6a', '#2e3b4e'], i, bottom = h * 0.84, cx = w / 2, cy = h * 0.52;
    for (i = 0; i < 4; i++) {
      var rad = w * (0.42 - i * 0.085);
      g.fillStyle = cols[i]; g.beginPath(); g.moveTo(cx - rad, bottom); g.lineTo(cx - rad, cy); g.arc(cx, cy, rad, Math.PI, 0, false); g.lineTo(cx + rad, bottom); g.closePath(); g.fill();
    }
    g.fillStyle = '#e0a43a'; g.beginPath(); g.arc(w * 0.8, h * 0.14, w * 0.07, 0, 6.2832); g.fill();
  }

  function artCanvas(id, aw, ah, img) {
    var c = newCanvas(aw, ah), g = c.getContext('2d'), r = rng(id === 'golden' ? 7 : id === 'contours' ? 19 : 29);
    if (id === 'upload' && img) {
      var s = Math.max(aw / img.width, ah / img.height), dw = img.width * s, dh = img.height * s;
      g.drawImage(img, (aw - dw) / 2, (ah - dh) / 2, dw, dh);
      return c;
    }
    if (id === 'contours') { drawContours(g, aw, ah, r); } else if (id === 'arches') { drawArches(g, aw, ah); } else { drawGolden(g, aw, ah, r); }
    grain(g, aw, ah, r);
    return c;
  }

  /* ---------- photo to 3D: a depth value (1 = nearest, 0 = furthest) for every vertex of the print ---------- */
  var DEPTH = {};
  function blur(a, gx, gy) {
    var out = new Float32Array(a.length), x, y, dx, dy, s, n;
    for (y = 0; y < gy; y++) { for (x = 0; x < gx; x++) {
      s = 0; n = 0;
      for (dy = -1; dy <= 1; dy++) { for (dx = -1; dx <= 1; dx++) { var xx = x + dx, yy = y + dy; if (xx >= 0 && yy >= 0 && xx < gx && yy < gy) { s += a[yy * gx + xx]; n++; } } }
      out[y * gx + x] = s / n;
    } }
    return out;
  }
  function depthFor(id, gx, gy, img, stamp) {
    var key = id + '|' + gx + 'x' + gy + '|' + stamp;
    if (DEPTH[key]) { return DEPTH[key]; }
    var c = newCanvas(gx, gy), g = c.getContext('2d'), w = gx, h = gy, i, j, L;
    var S = (gx >= gy ? 1024 : 1024 * gx / gy) / gx;
    g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
    if (id === 'golden') {
      var r = rng(7), grays = ['#6a6a6a', '#9a9a9a', '#cacaca', '#ffffff'], x;
      g.fillStyle = '#1c1c1c'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#383838'; g.beginPath(); g.arc(w * 0.5, h * 0.52, Math.min(w, h) * 0.2, 0, 6.2832); g.fill();
      for (L = 0; L < 4; L++) {
        var base = h * (0.62 + 0.09 * L), amp = h * (0.05 + 0.01 * L), f = 0.004 + L * 0.0015, ph = r() * 6, ph2 = r() * 6;
        g.fillStyle = grays[L]; g.beginPath(); g.moveTo(0, h);
        for (x = 0; x <= w; x += 1) { var X = x * S; g.lineTo(x, base + Math.sin(X * f + ph) * amp + Math.sin(X * f * 2.3 + ph2) * amp * 0.4); }
        g.lineTo(w, h); g.closePath(); g.fill();
      }
    } else if (id === 'contours') {
      var rr = rng(19), ph1 = rr() * 6, ph3 = rr() * 6, a, SS = Math.min(w, h), cx = w * 0.45, cy = h * 0.5;
      g.fillStyle = '#101010'; g.fillRect(0, 0, w, h);
      for (j = 30; j >= 1; j--) {
        var bs = j * SS * 0.027, gv = Math.round(255 * (1 - j / 31));
        g.beginPath();
        for (a = 0; a <= 120; a++) {
          var th = a / 120 * 6.2832, rad = bs * (1 + 0.18 * Math.sin(3 * th + ph1) + 0.1 * Math.sin(5 * th + ph3) + 0.06 * Math.sin(9 * th));
          if (a === 0) { g.moveTo(cx + Math.cos(th) * rad, cy + Math.sin(th) * rad); } else { g.lineTo(cx + Math.cos(th) * rad, cy + Math.sin(th) * rad); }
        }
        g.closePath(); g.fillStyle = 'rgb(' + gv + ',' + gv + ',' + gv + ')'; g.fill();
      }
    } else if (id === 'arches') {
      var ag = ['#505050', '#808080', '#b0b0b0', '#ffffff'], bottom = h * 0.84, acx = w / 2, acy = h * 0.52;
      g.fillStyle = '#101010'; g.fillRect(0, 0, w, h);
      for (i = 0; i < 4; i++) {
        var ra = w * (0.42 - i * 0.085);
        g.fillStyle = ag[i]; g.beginPath(); g.moveTo(acx - ra, bottom); g.lineTo(acx - ra, acy); g.arc(acx, acy, ra, Math.PI, 0, false); g.lineTo(acx + ra, bottom); g.closePath(); g.fill();
      }
    } else if (img) {
      var s2 = Math.max(w / img.width, h / img.height), dw = img.width * s2, dh = img.height * s2;
      g.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh);
    }
    var px = g.getImageData(0, 0, w, h).data, d = new Float32Array(w * h);
    for (j = 0; j < h; j++) { for (i = 0; i < w; i++) {
      var o = (j * w + i) * 4, v;
      if (id === 'upload' || !(id in { golden: 1, contours: 1, arches: 1 })) {
        var lum = (0.3 * px[o] + 0.59 * px[o + 1] + 0.11 * px[o + 2]) / 255, dx = (i / w - 0.5) * 2, dy = (j / h - 0.5) * 2;
        v = 0.4 * lum + 0.6 * Math.max(0, 1 - Math.sqrt(dx * dx + dy * dy) * 0.8);
      } else { v = px[o] / 255; }
      d[j * w + i] = v;
    } }
    d = blur(blur(d, w, h), w, h);
    DEPTH[key] = d; return d;
  }
  function reliefFor(P, m) {
    var zLip = (P.md - P.t) * CM, lastTop = zLip - 0.0016, artZ = m > 0 ? lastTop - 0.0018 - 0.0004 : zLip - 0.0014;
    return Math.max(0.003, Math.min(0.03, artZ - 0.0075));
  }
  function reliefCm(c) { return Math.round(reliefFor(PROFILES[c.profile], c.mat) * 1000) / 10; }

  function gradientCanvas(top, bottom) {
    var c = newCanvas(4, 256), g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 256);
    gr.addColorStop(0, top); gr.addColorStop(1, bottom); g.fillStyle = gr; g.fillRect(0, 0, 4, 256);
    return c;
  }

  function shadowCanvas() {
    var c = newCanvas(128, 128), g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 4, 64, 64, 62);
    gr.addColorStop(0, 'rgba(0,0,0,0.55)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    return c;
  }

  /* ---------- geometry: a profile swept round a rectangular opening with 45 degree mitres ---------- */
  function buildRing(hx, hy, pts, texU, texV, seedOff) {
    var n = pts.length, i, s, kk;
    var arc = [0], nrm = [];
    for (i = 0; i < n; i++) {
      var a = pts[i], b = pts[(i + 1) % n];
      var dr = b[0] - a[0], dz = b[1] - a[1], len = Math.sqrt(dr * dr + dz * dz) || 1e-9;
      arc.push(arc[i] + len);
      nrm.push([dz / len, -dr / len]);
    }
    function smooth(e1, e2) {
      var A = nrm[(e1 + n) % n], B = nrm[(e2 + n) % n], d = A[0] * B[0] + A[1] * B[1];
      if (d > 0.82) { var x = A[0] + B[0], y = A[1] + B[1], l = Math.sqrt(x * x + y * y) || 1; return [x / l, y / l]; }
      return null;
    }
    var outs = [[0, 1], [1, 0], [0, -1], [-1, 0]], alongs = [[1, 0], [0, 1], [1, 0], [0, 1]];
    var hOut = [hy, hx, hy, hx], hAlong = [hx, hy, hx, hy];
    var pos = [], nor = [], uv = [], idx = [];
    for (s = 0; s < 4; s++) {
      var o = outs[s], al = alongs[s];
      for (i = 0; i < n; i++) {
        var pa = pts[i], pb = pts[(i + 1) % n];
        if (arc[i + 1] - arc[i] < 1e-8) { continue; }
        var na = smooth(i - 1, i) || nrm[i], nb = smooth(i, i + 1) || nrm[i];
        var base = pos.length / 3;
        var ends = [[pa, na, arc[i], -1], [pa, na, arc[i], 1], [pb, nb, arc[i + 1], 1], [pb, nb, arc[i + 1], -1]];
        for (kk = 0; kk < 4; kk++) {
          var e = ends[kk], r = e[0][0], z = e[0][1], t = e[3];
          var out = hOut[s] + r, along = t * (hAlong[s] + r);
          pos.push(o[0] * out + al[0] * along, o[1] * out + al[1] * along, z);
          nor.push(o[0] * e[1][0], o[1] * e[1][0], e[1][1]);
          uv.push(along / texU + s * 0.37 + seedOff, e[2] / texV);
        }
        var ax = pos[(base + 1) * 3] - pos[base * 3], ay = pos[(base + 1) * 3 + 1] - pos[base * 3 + 1], az = pos[(base + 1) * 3 + 2] - pos[base * 3 + 2];
        var bx = pos[(base + 2) * 3] - pos[base * 3], by = pos[(base + 2) * 3 + 1] - pos[base * 3 + 1], bz = pos[(base + 2) * 3 + 2] - pos[base * 3 + 2];
        var dot = (ay * bz - az * by) * nor[base * 3] + (az * bx - ax * bz) * nor[base * 3 + 1] + (ax * by - ay * bx) * nor[base * 3 + 2];
        if (dot >= 0) { idx.push(base, base + 1, base + 2, base, base + 2, base + 3); } else { idx.push(base, base + 2, base + 1, base, base + 3, base + 2); }
      }
    }
    var geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    return geo;
  }

  function envScene() {
    var sc = new THREE.Scene();
    sc.add(new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), new THREE.MeshBasicMaterial({ color: 0x2b2623, side: THREE.BackSide })));
    function box(w, h, x, y, z, v, tint) {
      var m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(tint || 0xffffff).multiplyScalar(v), side: THREE.DoubleSide }));
      m.position.set(x, y, z); m.lookAt(0, 0, 0); sc.add(m);
    }
    box(6, 6, 0, 6, 0, 5);
    box(3, 4.5, -6, 2, 3, 9);
    box(1.2, 5, 6, 1, 2, 6);
    box(5, 2, 0, -0.5, 7, 2.5, 0xffe9cc);
    return sc;
  }

  /* ---------- the room for the on-your-wall view ---------- */
  function std(color, rough, env) { return new THREE.MeshStandardMaterial({ color: color, roughness: rough, metalness: 0, envMapIntensity: env === undefined ? 0.2 : env }); }
  function bx(w, h, d, mat, x, y, z, parent) {
    var m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; parent.add(m); return m;
  }
  function makeRoom() {
    var group = new THREE.Group(), i;
    var wallMat = std('#e9e2d6', 0.95);
    var wall = new THREE.Mesh(new THREE.PlaneGeometry(9, 3.2), wallMat);
    wall.position.set(0, 1.6, -0.003); wall.receiveShadow = true; group.add(wall);
    var floor = new THREE.Mesh(new THREE.PlaneGeometry(9, 7), std('#8d7960', 0.75, 0.25));
    floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0, 3.5); floor.receiveShadow = true; group.add(floor);
    bx(9, 0.1, 0.02, std('#f3efe8', 0.7), 0, 0.05, 0.007, group);
    bx(2.7, 0.012, 1.7, std('#d9cdb8', 1), 0, 0.006, 1.4, group);
    var sofa = new THREE.Group(), fab = std('#6d7d70', 0.95, 0.1);
    bx(2.1, 0.38, 0.92, fab, 0, 0.19, 0.62, sofa);
    bx(2.1, 0.5, 0.22, fab, 0, 0.63, 0.27, sofa);
    bx(0.2, 0.55, 0.92, fab, -1.0, 0.3, 0.62, sofa);
    bx(0.2, 0.55, 0.92, fab, 1.0, 0.3, 0.62, sofa);
    bx(0.92, 0.14, 0.7, std('#7a8b7d', 0.95, 0.1), -0.47, 0.45, 0.7, sofa);
    bx(0.92, 0.14, 0.7, std('#7a8b7d', 0.95, 0.1), 0.47, 0.45, 0.7, sofa);
    group.add(sofa);
    var lampMat = new THREE.MeshStandardMaterial({ color: '#f4e3c1', emissive: 0xffcf8a, emissiveIntensity: 0.15, side: THREE.DoubleSide, roughness: 0.9 });
    var lamp = new THREE.Group();
    var pole = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1.35, 8), std('#222', 0.5)); pole.position.set(-1.6, 0.7, 0.4); lamp.add(pole);
    var lbase = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.02, 20), std('#222', 0.5)); lbase.position.set(-1.6, 0.01, 0.4); lamp.add(lbase);
    var shade = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, 0.26, 24, 1, true), lampMat); shade.position.set(-1.6, 1.42, 0.4); lamp.add(shade);
    var lampLight = new THREE.PointLight(0xffc27a, 0, 4.5); lampLight.position.set(-1.6, 1.4, 0.55); lamp.add(lampLight);
    group.add(lamp);
    var plant = new THREE.Group();
    var pot = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.11, 0.28, 18), std('#b5876a', 0.8)); pot.position.set(1.75, 0.14, 0.45); pot.castShadow = true; plant.add(pot);
    var leaf = std('#4f7a4a', 0.9, 0.1);
    for (i = 0; i < 6; i++) {
      var lf = new THREE.Mesh(new THREE.SphereGeometry(0.12 + (i % 3) * 0.02, 12, 10), leaf);
      lf.position.set(1.75 + Math.cos(i * 1.1) * 0.1, 0.42 + i * 0.07, 0.45 + Math.sin(i * 1.1) * 0.1); lf.castShadow = true; plant.add(lf);
    }
    group.add(plant);
    var person = new THREE.Group(), pm = std('#4b4b55', 1, 0.05);
    var legs = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.085, 0.85, 14), pm); legs.position.y = 0.425; person.add(legs);
    var torso = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.15, 0.6, 14), pm); torso.position.y = 1.15; person.add(torso);
    var head = new THREE.Mesh(new THREE.SphereGeometry(0.11, 16, 12), pm); head.position.y = 1.62; person.add(head);
    person.position.set(1.3, 0, 1.0); person.visible = false;
    person.traverse(function (o) { if (o.isMesh) { o.castShadow = true; } });
    group.add(person);
    return { group: group, wallMat: wallMat, lampLight: lampLight, lampMat: lampMat, person: person };
  }

  /* ---------- the rig ---------- */
  function create(canvas, opts) {
    opts = opts || {};
    var pad = opts.pad || 0; /* fraction of the view covered by a bottom sheet: the frame is framed in the part above it */
    if (!THREE) { return null; }
    var renderer;
    try { renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true }); } catch (e) { return null; }
    if (!renderer || !renderer.getContext()) { return null; }
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setPixelRatio(Math.min(global.devicePixelRatio || 1, 2));
    var anis = renderer.capabilities.getMaxAnisotropy();

    var scene = new THREE.Scene();
    var camera = new THREE.PerspectiveCamera(35, 1, 0.05, 60);
    var pm = new THREE.PMREMGenerator(renderer), es = envScene();
    var envRT = pm.fromScene(es, 0.03); scene.environment = envRT.texture; pm.dispose();
    es.traverse(function (o) { if (o.geometry) { o.geometry.dispose(); } if (o.material) { o.material.dispose(); } });

    var sun = new THREE.DirectionalLight(0xffffff, 1.0);
    sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = -2.5; sun.shadow.camera.right = 2.5; sun.shadow.camera.top = 2.5; sun.shadow.camera.bottom = -2.5; sun.shadow.camera.near = 0.5; sun.shadow.camera.far = 14;
    sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.015;
    scene.add(sun); scene.add(sun.target);
    var hemi = new THREE.HemisphereLight(0xffffff, 0x998f84, 0.35); scene.add(hemi);

    var room = makeRoom(); room.group.visible = false; scene.add(room.group);
    var ground = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(shadowCanvas()), transparent: true, depthWrite: false, opacity: 0.55 }));
    ground.rotation.x = -Math.PI / 2; scene.add(ground);

    var bgTex = null;
    function setTheme(top, bottom) {
      if (bgTex) { bgTex.dispose(); }
      bgTex = new THREE.CanvasTexture(gradientCanvas(top, bottom)); bgTex.encoding = THREE.sRGBEncoding;
      if (mode === 'studio') { scene.background = bgTex; }
      dirty = true; start();
    }

    var cfg = { pw: 45, ph: 60, mat: 5, matColor: 'ivory', profile: 'classic', finish: 'oak', glass: 'museum', art: 'golden', artImage: null, artStamp: 0 };
    var mode = 'studio', frameObj = null, explode = 0, explodeGoal = 0;
    var wallOpts = { color: 'warm', light: 'day', person: false };
    var texCache = {}, matCache = {}, artCache = {};

    function tex(canvasEl, color) {
      var t = new THREE.CanvasTexture(canvasEl);
      t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = anis;
      if (color) { t.encoding = THREE.sRGBEncoding; }
      return t;
    }
    function frameMat(id) {
      if (matCache[id]) { return matCache[id]; }
      var f = FINISHES[id], c = woodCanvas(f);
      var m = new THREE.MeshStandardMaterial({ map: tex(c, true), bumpMap: tex(c, false), bumpScale: 0.12, roughness: f.rough, metalness: f.metal });
      matCache[id] = m; return m;
    }
    function artTexture(id, aw, ah, img, stamp) {
      var key = id + '|' + aw + 'x' + ah + '|' + stamp;
      if (artCache[key]) { return artCache[key]; }
      var t = new THREE.CanvasTexture(artCanvas(id, aw, ah, img));
      t.encoding = THREE.sRGBEncoding; t.anisotropy = anis;
      artCache[key] = t; return t;
    }
    function applyEnvIntensity() {
      var v = mode === 'studio' ? 0.9 : 0.45, k2;
      for (k2 in matCache) { matCache[k2].envMapIntensity = v; }
    }

    function disposeGroup(g) {
      g.traverse(function (o) { if (o.geometry) { o.geometry.dispose(); } if (o.isMesh && o.userData.own && o.material) { o.material.dispose(); } });
    }

    function build() {
      var g = new THREE.Group(), P = PROFILES[cfg.profile];
      var pw = cfg.pw, ph = cfg.ph, m = cfg.mat, gw = pw + 2 * m, gh = ph + 2 * m;
      var hx = (gw - 1) / 2 * CM, hy = (gh - 1) / 2 * CM;
      var pts = P.pts.map(function (p) { return [p[0] * CM, p[1] * CM]; });
      var ring = new THREE.Mesh(buildRing(hx, hy, pts, 0.6, 0.12, 0.1), frameMat(cfg.finish));
      ring.castShadow = true; ring.receiveShadow = true; g.add(ring);

      var zLip = (P.md - P.t) * CM, layers = {};
      var lastTop = zLip - 0.0016;
      if (cfg.glass !== 'none') {
        var gm = new THREE.MeshStandardMaterial({ color: 0x000000, roughness: 0.04, metalness: 0, transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false, envMapIntensity: cfg.glass === 'museum' ? 0.3 : 0.6 });
        var glass = new THREE.Mesh(new THREE.PlaneGeometry(gw * CM, gh * CM), gm);
        glass.position.z = zLip - 0.0008; glass.userData.own = true; g.add(glass);
        layers.glass = { obj: glass, z: glass.position.z, lift: 0.11 };
      }
      var artZ;
      if (m > 0) {
        var th = 0.0018, bw = (m + 0.5) * CM;
        var mpts = [[0, 0], [bw, 0], [bw, th], [th, th]];
        var matMat = new THREE.MeshStandardMaterial({ color: MATS[cfg.matColor].hex, roughness: 1, metalness: 0, envMapIntensity: 0.15 });
        var matMesh = new THREE.Mesh(buildRing((pw - 1) / 2 * CM, (ph - 1) / 2 * CM, mpts, 1, 1, 0), matMat);
        matMesh.position.z = lastTop - th; matMesh.userData.own = true; matMesh.receiveShadow = true; g.add(matMesh);
        layers.mat = { obj: matMesh, z: matMesh.position.z, lift: 0.06 };
        artZ = lastTop - th - 0.0004;
      } else {
        artZ = zLip - 0.0014;
      }
      var long = 1024, aspect = pw / ph, aw = aspect >= 1 ? long : Math.round(long * aspect), ah = aspect >= 1 ? Math.round(long / aspect) : long;
      var aMat = new THREE.MeshStandardMaterial({ color: 0xb8b8b8, map: artTexture(cfg.art, aw, ah, cfg.artImage, cfg.artStamp), roughness: 0.9, metalness: 0, envMapIntensity: 0.1 });
      var artGeo;
      if (cfg.art3d) {
        var gx = aspect >= 1 ? 120 : Math.max(8, Math.round(120 * aspect)), gy = aspect >= 1 ? Math.max(8, Math.round(120 / aspect)) : 120;
        artGeo = new THREE.PlaneGeometry(pw * CM, ph * CM, gx, gy);
        var dd = depthFor(cfg.art, gx + 1, gy + 1, cfg.artImage, cfg.artStamp), rel = reliefFor(P, m), pa = artGeo.attributes.position, q;
        for (q = 0; q < pa.count; q++) { pa.setZ(q, -(1 - dd[q]) * rel); }
        artGeo.computeVertexNormals();
      } else { artGeo = new THREE.PlaneGeometry(pw * CM, ph * CM); }
      var art = new THREE.Mesh(artGeo, aMat);
      art.position.z = artZ; art.userData.own = true; art.castShadow = !!cfg.art3d; art.receiveShadow = !!cfg.art3d; g.add(art);
      layers.art = { obj: art, z: artZ, lift: 0 };

      var back = new THREE.Mesh(new THREE.BoxGeometry((gw + 0.1) * CM, (gh + 0.1) * CM, 0.003), new THREE.MeshStandardMaterial({ color: '#3b2f26', roughness: 1, envMapIntensity: 0.1 }));
      back.position.z = 0.0035; back.userData.own = true; g.add(back);
      layers.back = { obj: back, z: 0.0035, lift: -0.07 };
      var wireMat = new THREE.LineBasicMaterial({ color: 0x9a9a9a });
      var ry = gh * CM * 0.2, rx = gw * CM * 0.36;
      var wire = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-rx, ry, 0.0003), new THREE.Vector3(0, ry + 0.045, 0.0003), new THREE.Vector3(rx, ry, 0.0003)]), wireMat);
      back.userData.wire = wire; g.add(wire);
      layers.wire = { obj: wire, z: 0.0003, lift: -0.07 };
      var ringMat = new THREE.MeshStandardMaterial({ color: 0xaaaaaa, metalness: 0.9, roughness: 0.35 });
      [-rx, rx].forEach(function (x, n) {
        var r2 = new THREE.Mesh(new THREE.TorusGeometry(0.007, 0.0016, 8, 16), ringMat); r2.position.set(x, ry, 0.0004); g.add(r2);
        layers['ring' + n] = { obj: r2, z: 0.0004, lift: -0.07 };
      });

      return { group: g, layers: layers, ringMat: ringMat, wireMat: wireMat, out: { w: (gw - 1 + 2 * P.mw) * CM, h: (gh - 1 + 2 * P.mw) * CM, d: P.md * CM } };
    }

    function applyExplode() {
      if (!frameObj) { return; }
      var k2;
      for (k2 in frameObj.layers) { var L = frameObj.layers[k2]; L.obj.position.z = L.z + L.lift * explode; }
    }

    function hangY() { return Math.max(1.45, 1.05 + frameObj.out.h / 2 + 0.2); }

    function place() {
      if (!frameObj) { return; }
      var o = frameObj.out;
      if (mode === 'studio') {
        frameObj.group.position.set(0, 0, -o.d / 2);
        ground.visible = true; ground.scale.set(o.w * 1.5, o.w * 0.5 + o.d * 4, 1);
        ground.position.set(0, -o.h / 2 - 0.1, 0);
      } else {
        frameObj.group.position.set(0, hangY(), 0);
        ground.visible = false;
      }
    }

    function rebuild() {
      if (frameObj) {
        scene.remove(frameObj.group); disposeGroup(frameObj.group);
        frameObj.ringMat.dispose(); frameObj.wireMat.dispose();
      }
      frameObj = build(); scene.add(frameObj.group);
      applyExplode(); applyEnvIntensity(); place();
      dirty = true; start();
    }

    /* ----- camera ----- */
    var cur = { yaw: 0, pitch: 0.06, radius: 2, tx: 0, ty: 0, tz: 0 };
    var goal = { yaw: 0, pitch: 0.06, radius: 2, tx: 0, ty: 0, tz: 0 };
    var interacted = false, userZoomed = false, dirty = true, visible = true, disposed = false, running = false, last = 0, raf = 0;
    var lw = 0, lh = 0;

    function fitRadius() {
      var o = frameObj.out, t = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2), asp = camera.aspect || 1;
      return Math.max((o.h * 0.5 * 1.4) / (t * (1 - pad)), (o.w * 0.5 * 1.4) / (t * asp)) + o.d;
    }
    function setGoal(v) {
      var key;
      for (key in v) { goal[key] = v[key]; }
      if (v.yaw !== undefined) { var d = goal.yaw - cur.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); goal.yaw = cur.yaw + d; }
      clampGoal(); dirty = true; start();
    }
    function clampGoal() {
      if (mode === 'studio') {
        goal.pitch = Math.max(-1.2, Math.min(1.2, goal.pitch)); goal.radius = Math.max(0.22, Math.min(6, goal.radius));
      } else {
        goal.yaw = Math.max(-1.1, Math.min(1.1, goal.yaw)); goal.pitch = Math.max(-0.05, Math.min(0.55, goal.pitch)); goal.radius = Math.max(1.2, Math.min(6.5, goal.radius));
      }
    }
    function homeView(snap) {
      if (!frameObj) { return; }
      var v;
      if (mode === 'studio') { v = { yaw: 0, pitch: 0.06, radius: fitRadius(), tx: 0, ty: 0, tz: 0 }; }
      else { v = { yaw: 0, pitch: 0.08, radius: Math.max(3.3, frameObj.out.h * 2.6), tx: 0, ty: Math.min(1.35, hangY() - 0.1), tz: 0 }; }
      setGoal(v);
      if (snap) { var key; for (key in v) { cur[key] = goal[key]; } }
    }

    function resize() {
      var w = canvas.clientWidth || 300, h = canvas.clientHeight || 300;
      if (w !== lw || h !== lh) {
        lw = w; lh = h; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); dirty = true;
        if (pad > 0) { camera.setViewOffset(w, h, 0, Math.round(pad * h / 2), w, h); } else { camera.clearViewOffset(); }
        if (!userZoomed && frameObj) { homeView(false); }
      }
    }

    function tick(now) {
      if (disposed) { return; }
      var dt = Math.min(0.05, (now - last) / 1000); last = now;
      if (!visible) { running = false; return; }
      resize();
      if (Math.abs(explodeGoal - explode) > 0.001) { explode += (explodeGoal - explode) * (1 - Math.exp(-dt * 7)); if (Math.abs(explodeGoal - explode) < 0.002) { explode = explodeGoal; } applyExplode(); dirty = true; }
      var k2 = 1 - Math.exp(-dt * 9), moving = false, key;
      for (key in cur) { var dv = goal[key] - cur[key]; if (Math.abs(dv) > 1e-4) { cur[key] += dv * k2; moving = true; } }
      var calm = global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches;
      var sway = (mode === 'studio' && !interacted && !calm) ? (opts.spin ? now * 0.00045 : Math.sin(now * 0.0006) * 0.35) : 0;
      var yaw = cur.yaw + sway, cp = Math.cos(cur.pitch);
      camera.position.set(cur.tx + cur.radius * Math.sin(yaw) * cp, cur.ty + cur.radius * Math.sin(cur.pitch), cur.tz + cur.radius * Math.cos(yaw) * cp);
      camera.lookAt(cur.tx, cur.ty, cur.tz);
      renderer.render(scene, camera);
      var again = moving || dirty || sway !== 0 || Math.abs(explodeGoal - explode) > 0.001;
      dirty = false;
      if (again) { raf = global.requestAnimationFrame(tick); } else { running = false; }
    }
    function start() {
      if (running || disposed) { return; }
      running = true; last = global.performance.now(); raf = global.requestAnimationFrame(tick);
    }

    /* ----- pointer: one finger turns, two fingers zoom, ctrl + wheel zooms ----- */
    var pointers = {}, lastPinch = 0;
    canvas.addEventListener('pointerdown', function (e) {
      if (canvas.setPointerCapture) { try { canvas.setPointerCapture(e.pointerId); } catch (x) { /* ignore */ } }
      pointers[e.pointerId] = { x: e.clientX, y: e.clientY }; interacted = true; lastPinch = 0;
    });
    canvas.addEventListener('pointermove', function (e) {
      var p = pointers[e.pointerId]; if (!p) { return; }
      var ids = Object.keys(pointers);
      if (ids.length === 1) {
        goal.yaw -= (e.clientX - p.x) * 0.009; goal.pitch += (e.clientY - p.y) * 0.006; p.x = e.clientX; p.y = e.clientY;
      } else if (ids.length === 2) {
        p.x = e.clientX; p.y = e.clientY;
        var a = pointers[ids[0]], b = pointers[ids[1]], d = Math.hypot(a.x - b.x, a.y - b.y);
        if (lastPinch) { goal.radius *= lastPinch / d; userZoomed = true; }
        lastPinch = d;
      }
      clampGoal(); start();
    });
    function up(e) { delete pointers[e.pointerId]; lastPinch = 0; }
    canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
    canvas.addEventListener('wheel', function (e) {
      if (!(e.ctrlKey || e.metaKey)) { return; }
      e.preventDefault(); goal.radius *= 1 + e.deltaY * 0.0015; interacted = true; userZoomed = true; clampGoal(); start();
    }, { passive: false });

    var io = null, ro = null;
    if (global.IntersectionObserver) {
      io = new global.IntersectionObserver(function (en) { visible = en[0].isIntersecting; if (visible) { dirty = true; start(); } });
      io.observe(canvas);
    }
    if (global.ResizeObserver) { ro = new global.ResizeObserver(function () { dirty = true; start(); }); ro.observe(canvas); }

    function applyWall() {
      var w = WALLS[wallOpts.color] || WALLS.warm;
      room.wallMat.color.set(w.hex);
      var evening = wallOpts.light === 'evening';
      if (mode === 'wall') {
        sun.position.set(-2.2, 3.2, 3.2); sun.target.position.set(0, 1.4, 0);
        sun.color.set(evening ? 0xffb36b : 0xfff3e0); sun.intensity = evening ? 0.45 : 1.7;
        hemi.intensity = evening ? 0.18 : 0.55;
        room.lampLight.intensity = evening ? 1.4 : 0; room.lampMat.emissiveIntensity = evening ? 1.2 : 0.15;
        renderer.toneMappingExposure = evening ? 1.1 : 1.0;
      }
      room.person.visible = !!wallOpts.person && mode === 'wall';
      dirty = true; start();
    }
    function applyMode() {
      var wall = mode === 'wall';
      room.group.visible = wall;
      if (wall) { scene.background = new THREE.Color(0x1b1816); }
      else { scene.background = bgTex; sun.position.set(2.5, 3, 4); sun.target.position.set(0, 0, 0); sun.color.set(0xffffff); sun.intensity = 1.0; hemi.intensity = 0.35; room.lampLight.intensity = 0; renderer.toneMappingExposure = 1.0; }
      applyEnvIntensity(); place(); applyWall();
    }

    setTheme('#efe9df', '#d6ccbd');
    applyMode();
    rebuild();
    homeView(true);

    return {
      set: function (patch) { var k3, newImg = !!patch.artImage && patch.artImage !== cfg.artImage; for (k3 in patch) { cfg[k3] = patch[k3]; } if (newImg) { cfg.artStamp = (cfg.artStamp || 0) + 1; } rebuild(); if (patch.pw !== undefined || patch.ph !== undefined || patch.profile !== undefined || patch.mat !== undefined) { if (!userZoomed) { homeView(false); } } },
      setMode: function (m) { mode = m; interacted = false; userZoomed = false; applyMode(); clampGoal(); homeView(true); },
      setWall: function (o) { var k3; for (k3 in o) { wallOpts[k3] = o[k3]; } applyWall(); },
      setTheme: setTheme,
      setExplode: function (on) {
        explodeGoal = on ? 1 : 0; interacted = true; start();
        if (mode === 'studio') { if (on) { setGoal({ yaw: 0.7, pitch: 0.2, radius: fitRadius() * 1.3, tx: 0, ty: 0, tz: 0 }); } else { userZoomed = false; homeView(false); } }
      },
      view: function (name) {
        if (!frameObj) { return; }
        interacted = true; userZoomed = true; var o = frameObj.out;
        if (name === 'front') { userZoomed = false; homeView(false); return; }
        if (mode === 'studio') {
          if (name === 'side') { setGoal({ yaw: 1.35, pitch: 0.08, radius: fitRadius() * 0.95, tx: 0, ty: 0, tz: 0 }); }
          if (name === 'corner') { setGoal({ yaw: 0.6, pitch: 0.3, radius: 0.34, tx: o.w / 2 * 0.85, ty: o.h / 2 * 0.85, tz: 0 }); }
        } else {
          if (name === 'side') { setGoal({ yaw: 0.85, pitch: 0.12, radius: Math.max(3.3, o.h * 2.6) * 0.8, tx: 0, ty: Math.min(1.35, hangY() - 0.1), tz: 0 }); }
          if (name === 'corner') { setGoal({ yaw: 0.5, pitch: 0.2, radius: 0.5, tx: o.w / 2 * 0.85, ty: hangY() + o.h / 2 * 0.85, tz: 0 }); }
        }
      },
      dispose: function () {
        disposed = true; if (io) { io.disconnect(); } if (ro) { ro.disconnect(); }
        global.cancelAnimationFrame(raf); if (frameObj) { disposeGroup(frameObj.group); } renderer.dispose();
      }
    };
  }

  global.Frame3D = {
    ready: !!THREE, create: create, price: price, profileIcon: profileIcon, reliefCm: reliefCm,
    PROFILES: PROFILES, PROFILE_ORDER: PROFILE_ORDER, FINISHES: FINISHES, FINISH_ORDER: FINISH_ORDER,
    MATS: MATS, MAT_ORDER: MAT_ORDER, WALLS: WALLS, WALL_ORDER: WALL_ORDER, ARTS: ARTS, ART_ORDER: ART_ORDER
  };
})(window);
