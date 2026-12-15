/* What every page shares: the data, the pictures, the 3D frames (the app's own frame maths, frame3d.js) and the close-up viewer.
   Pages draw from content.js at once, then ask the server for what staff chose in the Atelier and draw again. No prices anywhere. */
(function () {
  'use strict';
  var API = 'https://api.uncollos.site';
  var $ = function (id) { return document.getElementById(id); };
  var still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };
  var el = function (tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; };
  var svg = function (tag, attrs) { var n = document.createElementNS('http://www.w3.org/2000/svg', tag); for (var k in attrs) n.setAttribute(k, attrs[k]); return n; };
  var pointer = { x: 0, y: 0, moved: false };
  var U = { API: API, $: $, still: still, clamp: clamp, el: el, svg: svg, pointer: pointer, data: window.SITE, draws: [] };
  window.U = U;

  /* ---------- pictures are for looking at: no save menu, no dragging ---------- */
  ['contextmenu', 'dragstart'].forEach(function (type) {
    document.addEventListener(type, function (e) {
      if (e.target.closest && e.target.closest('img, svg, .stage, .panel, .ledge, .strip, .viewer, .cert, .ring, .ribbon')) e.preventDefault();
    });
  });

  // Calls back with whether the element is on screen, so nothing animates out of sight.
  U.watch = function (node, say) {
    if ('IntersectionObserver' in window) new IntersectionObserver(function (es) { say(es[0].isIntersecting); }, { rootMargin: '80px' }).observe(node);
    else say(true);
  };

  /* ---------- pictures ---------- */
  function load(src, done) {
    var img = new Image();
    img.onload = function () { done(img); };
    img.onerror = function () {
      if (!img.crossOrigin) return;
      var again = new Image(); again.onload = function () { done(again); }; again.src = src;
    };
    if (/^https:/.test(src)) img.crossOrigin = 'anonymous';
    img.src = src;
  }

  // Where the frame sits inside the photo (some have a pale margin round them). A picture we may not read is taken whole.
  function outerBox(img) {
    var whole = { x: 0, y: 0, w: img.naturalWidth, h: img.naturalHeight };
    try {
      var k = 200 / img.naturalWidth, c = document.createElement('canvas');
      c.width = 200; c.height = Math.round(img.naturalHeight * k);
      var g = c.getContext('2d'); g.drawImage(img, 0, 0, c.width, c.height);
      var p = g.getImageData(0, 0, c.width, c.height).data;
      var dark = function (x, y) { var i = (y * c.width + x) * 4; return p[i] * 0.3 + p[i + 1] * 0.59 + p[i + 2] * 0.11 < 140; };
      var cols = [], rows = [], x, y, n;
      for (x = 0; x < c.width; x++) { n = 0; for (y = 0; y < c.height; y += 2) n += dark(x, y); if (n > c.height / 2 * 0.6) cols.push(x); }
      for (y = 0; y < c.height; y++) { n = 0; for (x = 0; x < c.width; x += 2) n += dark(x, y); if (n > c.width / 2 * 0.6) rows.push(y); }
      if (!cols.length || !rows.length) return whole;
      var wide = cols[cols.length - 1] - cols[0] + 1, high = rows[rows.length - 1] - rows[0] + 1;
      // a dark frame fills nearly the whole photo. Anything much smaller is dark art inside a pale frame, so leave it whole.
      if (wide < c.width * 0.82 || high < c.height * 0.82) return whole;
      return { x: cols[0] / k, y: rows[0] / k, w: wide / k, h: high / k };
    } catch (e) { return whole; }
  }

  var cuts = {};
  function trimmed(src, done) {
    cuts[src] = cuts[src] || new Promise(function (answer) {
      load(src, function (img) {
        var b = outerBox(img);
        if (b.w >= img.naturalWidth - 2 && b.h >= img.naturalHeight - 2) return answer(src);
        try {
          var c = document.createElement('canvas'); c.width = Math.round(b.w); c.height = Math.round(b.h);
          c.getContext('2d').drawImage(img, b.x, b.y, b.w, b.h, 0, 0, c.width, c.height);
          answer(c.toDataURL('image/jpeg', 0.88));
        } catch (e) { answer(src); }
      });
    });
    cuts[src].then(done);
  }

  U.picture = function (p, alt, eager) {
    var i = el('img'); i.alt = alt || ''; i.draggable = false; if (!eager) i.loading = 'lazy';
    if (p.framed && /^https:/.test(p.image)) trimmed(p.image, function (cut) { i.src = cut; }); else i.src = p.image;
    return i;
  };

  /* ---------- a framed piece in 3D ---------- */
  // How much of a framed picture is frame and mount, as a share of the frame's own width and height.
  var INSIDE = { l: 0.105, r: 0.116, t: 0.082, b: 0.09 };
  var frames = [];

  U.Frame = function (stage) {
    if (!stage) return null;
    var self = { stage: stage, look: { yaw: -0.32, pitch: 0.08 }, visible: true, dragging: null };
    var all = svg('svg', {}), mat = svg('g', {}), art = svg('g', {}), inner = svg('svg', { x: 0, y: 0, preserveAspectRatio: 'none' }), image = svg('image', {}), shade = svg('polygon', { fill: '#000' }), faces = svg('g', {});
    inner.appendChild(image); art.appendChild(inner);
    [mat, art, shade, faces].forEach(function (n) { all.appendChild(n); });
    stage.textContent = ''; stage.appendChild(all);
    var model = null, ratio = 1, job = 0;

    self.set = function (o) {   // o: { src, framed, lift: take the art out of the photographed frame, frame: {style, hex} or null }
      var mine = ++job;
      load(o.src, function (img) {
        if (mine !== job) return;
        var box = o.framed ? outerBox(img) : { x: 0, y: 0, w: img.naturalWidth, h: img.naturalHeight };
        if (o.framed && o.lift) box = { x: box.x + box.w * INSIDE.l, y: box.y + box.h * INSIDE.t, w: box.w * (1 - INSIDE.l - INSIDE.r), h: box.h * (1 - INSIDE.t - INSIDE.b) };
        ratio = box.w / box.h;
        var units = window.Frame3D.PICTURE_UNITS;
        image.setAttribute('href', o.src); image.setAttribute('width', img.naturalWidth); image.setAttribute('height', img.naturalHeight);
        inner.setAttribute('viewBox', box.x + ' ' + box.y + ' ' + box.w + ' ' + box.h);
        inner.setAttribute('width', units); inner.setAttribute('height', units / ratio);
        model = window.Frame3D.buildModel({ ratio: ratio, longCm: 50, frame: o.frame || null });
        self.draw();
      });
    };
    var polygons = function (group, list) {
      while (group.childNodes.length < list.length) group.appendChild(svg('polygon', { 'stroke-width': 0.7, 'stroke-linejoin': 'round' }));
      while (group.childNodes.length > list.length) group.removeChild(group.lastChild);
      list.forEach(function (s, i) { var n = group.childNodes[i]; n.setAttribute('points', s.points); n.setAttribute('fill', s.fill); n.setAttribute('stroke', s.fill); });
    };
    self.draw = function () {
      var w = stage.clientWidth, h = stage.clientHeight;
      if (!model || !w || !h) return;
      var d = window.Frame3D.draw(model, { yaw: self.look.yaw, pitch: self.look.pitch, zoom: 1.08 }, w, h, ratio);
      all.setAttribute('width', w); all.setAttribute('height', h);
      polygons(mat, d.mat); polygons(faces, d.faces);
      art.setAttribute('transform', 'matrix(' + d.picture.join(' ') + ')');
      art.style.display = d.facing ? '' : 'none';
      shade.setAttribute('points', d.outline); shade.setAttribute('opacity', d.shade || 0);
    };

    // a finger (or a held mouse button) turns it further
    stage.addEventListener('pointerdown', function (e) { self.dragging = { x: e.clientX, y: e.clientY, yaw: self.look.yaw, pitch: self.look.pitch }; try { stage.setPointerCapture(e.pointerId); } catch (x) {} });
    stage.addEventListener('pointermove', function (e) {
      var d = self.dragging; if (!d) return;
      self.look = { yaw: d.yaw + (e.clientX - d.x) / 160, pitch: clamp(d.pitch + (e.clientY - d.y) / 220, -0.5, 0.5) };
      self.draw();
    });
    ['pointerup', 'pointercancel'].forEach(function (t) { stage.addEventListener(t, function () { self.dragging = null; }); });
    U.watch(stage, function (v) { self.visible = v; });
    if ('ResizeObserver' in window) new ResizeObserver(function () { self.draw(); }).observe(stage);
    frames.push(self);
    return self;
  };

  // every frame turns towards the mouse; with no mouse it sways slowly
  addEventListener('pointermove', function (e) { if (e.pointerType === 'mouse') { pointer.x = e.clientX; pointer.y = e.clientY; pointer.moved = true; } }, { passive: true });
  function turn(time) {
    frames.forEach(function (f) {
      if (!f.visible || f.dragging || !f.stage.clientWidth) return;
      var yaw, pitch;
      if (pointer.moved) {
        var r = f.stage.getBoundingClientRect();
        yaw = clamp((pointer.x - (r.left + r.width / 2)) / innerWidth * 1.5, -0.75, 0.75);
        pitch = clamp((pointer.y - (r.top + r.height / 2)) / innerHeight * 0.7, -0.3, 0.3);
      } else {
        yaw = Math.sin(time / 2400) * 0.45; pitch = Math.sin(time / 3700) * 0.08;
      }
      var dy = yaw - f.look.yaw, dp = pitch - f.look.pitch;
      if (Math.abs(dy) < 0.001 && Math.abs(dp) < 0.001) return;
      f.look = { yaw: f.look.yaw + dy * 0.09, pitch: f.look.pitch + dp * 0.09 };
      f.draw();
    });
    requestAnimationFrame(turn);
  }
  if (!still) requestAnimationFrame(turn);

  U.hex = function (key) { var c = (U.data.colours || []).filter(function (x) { return x.key === key; })[0]; return c ? c.hex : '#1B1B1D'; };

  /* ---------- one piece held up close ---------- */
  var viewer = $('viewer'), held = null, list = [], at = 0;
  function show(n) {
    at = (n + list.length) % list.length;
    var p = list[at];
    $('viewer-title').textContent = p.title; $('viewer-album').textContent = p.album;
    if (!viewer.open) viewer.showModal();
    held = held || U.Frame($('viewer-stage'));
    held.visible = true;
    held.set({ src: p.large, framed: p.framed, lift: false, frame: p.framed ? null : { style: U.data.words.heroStyle, hex: U.hex(U.data.words.heroColour) } });
  }
  U.hold = function (pieces, n) { list = pieces; show(n); };
  $('v-close').addEventListener('click', function () { viewer.close(); });
  $('v-prev').addEventListener('click', function () { show(at - 1); });
  $('v-next').addEventListener('click', function () { show(at + 1); });
  viewer.addEventListener('keydown', function (e) { if (e.key === 'ArrowLeft') show(at - 1); if (e.key === 'ArrowRight') show(at + 1); });
  viewer.addEventListener('click', function (e) { if (e.target === viewer) viewer.close(); });

  /* ---------- light or dark ---------- */
  var root = document.documentElement;
  $('theme').addEventListener('click', function () {
    var dark = root.dataset.theme ? root.dataset.theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
    root.dataset.theme = dark ? 'light' : 'dark';
    try { localStorage.setItem('theme', root.dataset.theme); } catch (e) {}
  });

  /* ---------- draw now, then again with what the server says ---------- */
  U.start = function () {
    var run = function () { U.draws.forEach(function (d) { d(U.data); }); };
    run();
    fetch(API + '/v1/site').then(function (r) { if (!r.ok) throw new Error(String(r.status)); return r.json(); }).then(function (live) {
      if (!live || !live.words || !live.albums) return;
      var words = {}, k;
      for (k in U.data.words) words[k] = U.data.words[k];
      for (k in live.words) words[k] = live.words[k];
      live.words = words;
      if (!live.areas) live.areas = U.data.areas;
      U.data = live; run();
    }).catch(function () { /* the page already shows content.js */ });
  };
})();
