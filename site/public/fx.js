/* The playful parts: the logo that trails the mouse, stickers you can push about, and the endless loop of words at the foot. */
(function () {
  'use strict';
  var U = window.U, el = U.el, still = U.still;

  /* ---------- little logos following the mouse (or a finger) ---------- */
  if (!still) {
    var dots = [], to = { x: -100, y: -100 }, stirred = 0, running = false;
    [26, 21, 17, 13, 10, 8].forEach(function (size, i) {
      var img = new Image(); img.src = 'logo.png'; img.alt = ''; img.className = 'trail'; img.style.width = size + 'px';
      img.setAttribute('aria-hidden', 'true');
      document.body.appendChild(img);
      dots.push({ node: img, x: -100, y: -100, size: size, fade: 1 - i * 0.13 });
    });
    var follow = function () {
      var lead = to, idle = performance.now() - stirred;
      dots.forEach(function (d, i) {
        d.x += (lead.x - d.x) * (i ? 0.34 : 0.42); d.y += (lead.y - d.y) * (i ? 0.34 : 0.42);
        d.node.style.transform = 'translate(' + (d.x - d.size / 2) + 'px,' + (d.y - d.size / 2) + 'px)';
        d.node.style.opacity = idle > 900 ? 0 : d.fade;
        lead = d;
      });
      if (idle < 1400) requestAnimationFrame(follow); else running = false;
    };
    var stir = function (x, y) {
      to = { x: x + 20, y: y + 22 };  // beside the pointer, never on top of what is being clicked
      if (performance.now() - stirred > 1400) dots.forEach(function (d) { d.x = to.x; d.y = to.y; });
      stirred = performance.now();
      if (!running) { running = true; requestAnimationFrame(follow); }
    };
    addEventListener('pointermove', function (e) { if (e.pointerType === 'mouse') stir(e.clientX, e.clientY); }, { passive: true });
    addEventListener('touchmove', function (e) { stir(e.touches[0].clientX, e.touches[0].clientY - 56); }, { passive: true });
  }

  /* ---------- stickers: our own drawings, loose on the page ---------- */
  var edge = 'stroke="#fff" stroke-width="7" paint-order="stroke" stroke-linejoin="round"';
  var art = {
    frame: '<rect x="16" y="10" width="68" height="80" rx="4" fill="#0B0B0C" ' + edge + '/><rect x="26" y="20" width="48" height="60" fill="#FFC107"/><circle cx="50" cy="42" r="10" fill="#E6007E"/><path d="M28 78l18-22 12 14 8-8 6 16z" fill="#2436C9"/>',
    heart: '<path d="M50 86C20 66 10 50 10 34c0-13 10-22 22-22 8 0 15 4 18 11 3-7 10-11 18-11 12 0 22 9 22 22 0 16-10 32-40 52z" fill="#E6007E" ' + edge + '/><path d="M24 34c0-6 4-10 9-10" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round"/>',
    thumb: '<path d="M14 46h16v40H14zM36 84V46l16-32c8-2 13 4 11 14l-3 14h21c7 0 10 6 8 12l-9 27c-2 4-5 5-10 5H46z" fill="#B6F000" ' + edge + '/>',
    ticket: '<path d="M8 30h84v13a9 9 0 0 0 0 18v13H8V61a9 9 0 0 0 0-18z" fill="#E8442E" ' + edge + '/><path d="M66 34v36" stroke="#fff" stroke-width="3" stroke-dasharray="4 5"/><text x="37" y="57" font-size="17" font-weight="900" text-anchor="middle" fill="#fff" font-family="Epilogue,sans-serif">SHH</text>',
    burst: '<path d="M50 4l9 12 14-6 2 15 15 3-7 13 12 9-12 9 7 13-15 3-2 15-14-6-9 12-9-12-14 6-2-15-15-3 7-13L5 50l12-9-7-13 15-3 2-15 14 6z" fill="#FFC107" ' + edge + '/><text x="50" y="47" font-size="14" font-weight="900" text-anchor="middle" fill="#0B0B0C" font-family="Epilogue,sans-serif">ONE</text><text x="50" y="63" font-size="14" font-weight="900" text-anchor="middle" fill="#0B0B0C" font-family="Epilogue,sans-serif">OF FEW</text>'
  };
  document.querySelectorAll('[data-sticker]').forEach(function (n, i) {
    var kind = n.dataset.sticker;
    n.setAttribute('aria-hidden', 'true');
    n.innerHTML = kind === 'face' ? '<img src="logo.png" alt="">' : '<svg viewBox="0 0 100 100">' + art[kind] + '</svg>';
    n.style.setProperty('--tilt', (i % 2 ? 9 : -11) + 'deg');
    var grab = null, at = { x: 0, y: 0 };
    n.addEventListener('pointerdown', function (e) { grab = { x: e.clientX - at.x, y: e.clientY - at.y }; n.classList.add('held'); try { n.setPointerCapture(e.pointerId); } catch (x) {} });
    n.addEventListener('pointermove', function (e) { if (!grab) return; at = { x: e.clientX - grab.x, y: e.clientY - grab.y }; n.style.translate = at.x + 'px ' + at.y + 'px'; });
    ['pointerup', 'pointercancel'].forEach(function (t) { n.addEventListener(t, function () { grab = null; n.classList.remove('held'); }); });
  });

  /* ---------- the loop at the foot: words running round a figure of eight ---------- */
  var loop = U.$('loop');
  if (loop) {
    var path = '', i;
    for (i = 0; i <= 120; i++) {
      var t = i / 120 * Math.PI * 2, d = 1 + Math.sin(t) * Math.sin(t);
      path += (i ? 'L' : 'M') + (500 + 440 * Math.cos(t) / d).toFixed(1) + ' ' + (200 + 440 * 1.05 * Math.sin(t) * Math.cos(t) / d).toFixed(1);
    }
    path += 'Z';
    var s = U.svg('svg', { viewBox: '0 0 1000 400', 'aria-hidden': 'true' });
    s.appendChild(U.svg('path', { d: path, id: 'loop-path', class: 'loop-band' }));
    var text = U.svg('text', { class: 'loop-words', dy: '10' }), tp = U.svg('textPath', { href: '#loop-path' });
    text.appendChild(tp); s.appendChild(text); loop.insertBefore(s, loop.firstChild);
    var unit = 0, offset = 0, seen = false, length = 0;
    var fill = function () {
      var words = ((U.data.words.endTitle || '') + '  ✦  reachus@uncollos.site  ✦  On Google Play  ✦  iPhone soon  ✦  ');
      tp.textContent = words;
      unit = text.getComputedTextLength();
      length = s.querySelector('path').getTotalLength();
      if (unit) tp.textContent = new Array(Math.ceil(length / unit) + 3).join(words);
      tp.setAttribute('startOffset', 0);
    };
    U.draws.push(function () { if (document.fonts) document.fonts.ready.then(fill); else fill(); });
    U.watch(loop, function (v) { seen = v; });
    var go = function () {
      if (seen && unit) { offset = (offset + 0.7) % unit; tp.setAttribute('startOffset', (-offset).toFixed(1)); }
      requestAnimationFrame(go);
    };
    if (!still) requestAnimationFrame(go);
    // the first draw has already happened by the time this file runs
    if (document.fonts) document.fonts.ready.then(fill); else fill();
  }
})();
