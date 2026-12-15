/* The sections. Each one looks for its own element, so a page only runs what it holds. */
(function () {
  'use strict';
  var U = window.U, $ = U.$, el = U.el, clamp = U.clamp, still = U.still;
  var scrolls = [], waiting = false;
  function ask() { if (!waiting) { waiting = true; requestAnimationFrame(function () { waiting = false; scrolls.forEach(function (f) { f(); }); }); } }
  addEventListener('scroll', ask, { passive: true });
  addEventListener('resize', ask);

  /* ---------- words ---------- */
  U.draws.push(function (data) {
    var w = data.words;
    document.querySelectorAll('[data-word]').forEach(function (n) { n.textContent = w[n.dataset.word] || ''; });
    document.querySelectorAll('[data-step]').forEach(function (n) { var s = w.steps[+n.dataset.step]; n.textContent = s ? s[n.dataset.part] : ''; });
    /* The fixed wording staff may change in the Atelier: the page already says the default, so only a change is written in. */
    var texts = w.texts || {};
    document.querySelectorAll('[data-text]').forEach(function (n) {
      var v = texts[n.dataset.text];
      if (typeof v !== 'string' || !v) return;
      n.textContent = v;
      if (/Address$/.test(n.dataset.text)) { var link = n.closest('a[href^="mailto:"]'); if (link) link.setAttribute('href', 'mailto:' + v); }
    });
  });

  /* ---------- the big frame and the shelves that fill it ---------- */
  var hero = U.Frame($('hero-stage')), up = '';
  if (hero) {
    var put = function (p) {
      var w = U.data.words;
      up = p.id;
      hero.set({ src: p.large, framed: p.framed, lift: w.heroMoulding, frame: (w.heroMoulding || !p.framed) ? { style: w.heroStyle, hex: U.hex(w.heroColour) } : null });
      Array.prototype.forEach.call(document.querySelectorAll('#ledges button'), function (b) { b.setAttribute('aria-pressed', String(b.dataset.id === up)); });
    };
    U.draws.push(function (data) {
      $('hero-line').textContent = data.words.heroLine;
      var ledges = $('ledges'), shelf = data.shelf;
      ledges.textContent = '';
      for (var i = 0; i < shelf.length; i += 3) {
        var ledge = el('div', 'ledge');
        shelf.slice(i, i + 3).forEach(function (p, n) {
          var b = el('button'); b.type = 'button'; b.dataset.id = p.id; b.setAttribute('aria-label', 'Put up ' + p.title);
          b.style.setProperty('--d', (i + n) * 0.06 + 's');
          b.appendChild(U.picture(p, '', true));
          b.addEventListener('click', function () {
            put(p);
            var r = $('hero-stage').getBoundingClientRect();
            if (r.bottom < innerHeight * 0.35 || r.top < -r.height * 0.5) $('hero-stage').scrollIntoView({ behavior: still ? 'auto' : 'smooth', block: 'center' });
          });
          ledge.appendChild(b);
        });
        ledges.appendChild(ledge);
      }
      var first = shelf.filter(function (p) { return p.id === up; })[0] || data.hero;
      if (first) put(first);
    });
  }

  /* ---------- the yellow ribbon ---------- */
  var ticker = $('ticker');
  if (ticker) U.draws.push(function (data) {
    ticker.textContent = '';
    for (var t = 0; t < 4; t++) data.words.ticker.forEach(function (x) { ticker.appendChild(el('span', '', x)); ticker.appendChild(el('span', '', '✦')); });
    ticker.parentNode.hidden = !data.words.ticker.length;
  });

  /* ---------- one big sentence that slides past as you scroll ---------- */
  var say = $('say');
  if (say) {
    var row = $('say-row'), stick = say.firstElementChild, over = 0;
    var measure = function () {
      over = Math.max(0, row.scrollWidth - stick.clientWidth);
      say.style.height = still ? '' : (stick.clientHeight + over) + 'px';
      move();
    };
    var move = function () {
      if (still) return;
      var box = say.getBoundingClientRect();
      var p = clamp(-box.top / Math.max(1, box.height - stick.clientHeight), 0, 1);
      row.style.transform = 'translateX(' + -p * over + 'px)';
    };
    if (!still) say.classList.add('live');
    scrolls.push(move);
    addEventListener('resize', measure);
    U.draws.push(function (data) {
      row.textContent = '';
      data.words.sentence.forEach(function (part, i) {
        var box = el('div', 'say-part c' + (i % 4));
        box.appendChild(el('b', '', part.title));
        if (part.text) { var note = el('p'); note.appendChild(el('span', '', '0' + (i + 1))); note.appendChild(document.createTextNode(part.text)); box.appendChild(note); }
        row.appendChild(box);
      });
      say.hidden = !data.words.sentence.length;
      requestAnimationFrame(measure);
      if (document.fonts) document.fonts.ready.then(measure);
    });
  }

  /* ---------- what we do: two rows of pills going opposite ways ---------- */
  if ($('pills-a')) U.draws.push(function (data) {
    var does = data.words.does, half = Math.ceil(does.length / 2);
    [['pills-a', does.slice(0, half)], ['pills-b', does.slice(half)]].forEach(function (pair, r) {
      var box = $(pair[0]), line = el('div');
      for (var t = 0; t < 6; t++) pair[1].forEach(function (x, i) { line.appendChild(el('span', 'c' + ((i + r * 2) % 5), x)); });
      box.textContent = ''; box.appendChild(line);
    });
  });

  /* ---------- walk round an album: pictures standing in a circle ---------- */
  var ring = $('ring');
  if (ring) {
    var spin = el('div', 'ring-spin'), pieces = [], cards = [], turnBy = 0, drag = null, moved = 0, seen = true, name = '';
    ring.appendChild(spin);
    U.watch(ring, function (v) { seen = v; });
    var place = function () {
      var w = ring.clientWidth, n = cards.length;
      if (!n) return;
      var perRow = Math.ceil(n / 2), cw = clamp(w * 0.17, 84, 170), radius = Math.max(cw * perRow / 5.4, w * 0.36);
      spin.style.transform = 'translateZ(' + -radius + 'px)';
      cards.forEach(function (c, i) {
        var r = i < perRow ? 0 : 1, angle = (i % perRow) * 360 / perRow + r * 180 / perRow + turnBy;
        var facing = Math.cos(angle * Math.PI / 180);
        c.style.width = cw + 'px';
        c.style.transform = 'translate(-50%,-50%) translateY(' + (r ? 0.66 : -0.66) * cw * 1.25 + 'px) rotateY(' + angle + 'deg) translateZ(' + radius + 'px)';
        c.style.filter = 'brightness(' + (0.28 + 0.72 * (facing + 1) / 2).toFixed(2) + ')';
        c.style.pointerEvents = facing > 0.2 ? '' : 'none';
      });
    };
    var round = function () {
      if (seen && !drag && !still) { turnBy += 0.09; place(); }
      requestAnimationFrame(round);
    };
    ring.addEventListener('pointerdown', function (e) { drag = { x: e.clientX, from: turnBy }; moved = 0; });
    addEventListener('pointermove', function (e) { if (!drag) return; moved = Math.max(moved, Math.abs(e.clientX - drag.x)); turnBy = drag.from + (e.clientX - drag.x) * 0.28; place(); }, { passive: true });
    addEventListener('pointerup', function () { drag = null; });
    addEventListener('pointercancel', function () { drag = null; });
    addEventListener('resize', place);
    var fillRing = function () {
      var a = U.data.albums.filter(function (x) { return x.name === name; })[0];
      pieces = a ? a.pieces : [];
      $('ring-name').textContent = a ? a.name : '';
      Array.prototype.forEach.call($('ring-tabs').children, function (b) { b.setAttribute('aria-pressed', String(b.textContent === name)); });
      spin.textContent = ''; cards = [];
      var want = pieces.length ? Math.max(pieces.length, 16) : 0;
      for (var i = 0; i < want; i++) (function (n) {
        var p = pieces[n % pieces.length], b = el('button'); b.type = 'button'; b.setAttribute('aria-label', 'Hold ' + p.title);
        if (n >= pieces.length) { b.tabIndex = -1; b.setAttribute('aria-hidden', 'true'); }
        b.appendChild(U.picture(p, '', true));
        b.addEventListener('click', function () { if (moved < 6) U.hold(pieces, n % pieces.length); });
        spin.appendChild(b); cards.push(b);
      })(i);
      place();
    };
    U.draws.push(function (data) {
      var tabs = $('ring-tabs'); tabs.textContent = '';
      data.albums.forEach(function (a) { var b = el('button', '', a.name); b.type = 'button'; b.addEventListener('click', function () { name = a.name; fillRing(); }); tabs.appendChild(b); });
      tabs.hidden = data.albums.length < 2;
      var names = data.albums.map(function (a) { return a.name; });
      if (names.indexOf(name) < 0) name = names.indexOf(data.words.ringAlbum) >= 0 ? data.words.ringAlbum : names[names.length - 1] || '';
      ring.closest('.ring-cell').hidden = !names.length;
      fillRing();
    });
    requestAnimationFrame(round);
  }

  /* ---------- the ribbon: an endless loop of pieces you can pull ---------- */
  var ribbon = $('ribbon');
  if (ribbon) {
    var items = [], all = [], phase = 0, grab = null, pulled = 0, onScreen = true, speed = 0.0009;
    U.watch(ribbon, function (v) { onScreen = v; });
    var lay = function () {
      var w = ribbon.clientWidth, h = ribbon.clientHeight, a = w * 0.44, size = clamp(w * 0.066, 40, 92);
      items.forEach(function (b, i) {
        var t = (i / items.length) * Math.PI * 2 + phase;
        var at = function (u) { var d = 1 + Math.sin(u) * Math.sin(u); return [a * Math.cos(u) / d, a * 1.12 * Math.sin(u) * Math.cos(u) / d]; };
        var p = at(t), q = at(t + 0.02), tilt = Math.atan2(q[1] - p[1], q[0] - p[0]), depth = Math.sin(t);
        b.style.width = size + 'px';
        b.style.transform = 'translate(' + (w / 2 + p[0]) + 'px,' + (h / 2 + p[1]) + 'px) translate(-50%,-50%) rotate(' + tilt + 'rad) scale(' + (1 + depth * 0.22).toFixed(3) + ')';
        b.style.zIndex = String(10 + Math.round(depth * 9));
      });
    };
    var flow = function () {
      if (onScreen && !grab && !still) { phase += speed; speed += (0.0009 - speed) * 0.03; lay(); }
      requestAnimationFrame(flow);
    };
    ribbon.addEventListener('pointerdown', function (e) { grab = { x: e.clientX, last: e.clientX, from: phase }; pulled = 0; });
    addEventListener('pointermove', function (e) {
      if (!grab) return;
      pulled = Math.max(pulled, Math.abs(e.clientX - grab.x));
      speed = clamp((e.clientX - grab.last) * 0.0016, -0.05, 0.05); grab.last = e.clientX;
      phase = grab.from + (e.clientX - grab.x) * 0.004; lay();
    }, { passive: true });
    addEventListener('pointerup', function () { grab = null; });
    addEventListener('pointercancel', function () { grab = null; });
    addEventListener('resize', lay);
    U.draws.push(function (data) {
      ribbon.textContent = ''; items = []; all = [];
      data.albums.forEach(function (a) { all = all.concat(a.pieces); });
      if (!all.length) return;
      var count = Math.min(34, Math.max(26, all.length));
      for (var i = 0; i < count; i++) (function (n) {
        var p = all[n % all.length], b = el('button'); b.type = 'button'; b.setAttribute('aria-label', 'Hold ' + p.title);
        if (n >= all.length) { b.tabIndex = -1; b.setAttribute('aria-hidden', 'true'); }
        b.appendChild(U.picture(p, '', true));
        b.addEventListener('click', function () { if (pulled < 6) U.hold(all, n % all.length); });
        ribbon.appendChild(b); items.push(b);
      })(i);
      lay();
    });
    requestAnimationFrame(flow);
  }

  /* ---------- the album that unfolds ---------- */
  var fold = document.querySelector('.fold'), folds = $('fold-row'), album = 0, chosenByVisitor = false;
  if (fold) {
    if (!still) fold.classList.add('live');
    var unfold = function () {
      if (still || fold.hidden || !folds.children.length) return;
      var box = fold.getBoundingClientRect(), p = clamp(-box.top / Math.max(1, box.height - innerHeight), 0, 1);
      var open = clamp(p / 0.35, 0, 1), angle = 52 - 45 * open * open * (3 - 2 * open);
      var panels = folds.children, width = panels[0].offsetWidth, flat = Math.cos(angle * Math.PI / 180);
      var pull = -(width * (1 - flat)) / 2;   // turned panels look narrower: pull them together so the edges still meet
      for (var i = 0; i < panels.length; i++) { panels[i].style.transform = 'rotateY(' + (i % 2 ? -angle : angle) + 'deg)'; panels[i].style.margin = '0 ' + pull + 'px'; }
      var wide = Math.max(0, panels.length * width * flat - document.documentElement.clientWidth + 48);
      var lean = U.pointer.moved ? ' rotateY(' + (U.pointer.x / innerWidth - 0.5) * 7 + 'deg) rotateX(' + (U.pointer.y / innerHeight - 0.5) * -5 + 'deg)' : '';
      folds.style.transform = 'translateX(' + (wide / 2 - clamp((p - 0.35) / 0.6, 0, 1) * wide) + 'px)' + lean;
    };
    scrolls.push(unfold);
    addEventListener('pointermove', ask, { passive: true });
    var showAlbum = function (i) {
      album = i;
      var a = U.data.albums[i];
      fold.hidden = !a;
      if (!a) return;
      $('album-name').textContent = a.name;
      Array.prototype.forEach.call($('album-tabs').children, function (b, n) { b.setAttribute('aria-pressed', String(n === i)); });
      folds.textContent = '';
      a.pieces.forEach(function (p, n) {
        var b = el('button', 'panel'); b.type = 'button'; b.setAttribute('aria-label', 'Hold ' + p.title);
        var pic = el('span', 'pic'); pic.appendChild(U.picture(p, ''));
        var cap = el('span', 'cap'); cap.appendChild(el('b', '', p.title)); cap.appendChild(document.createTextNode(a.name));
        b.appendChild(pic); b.appendChild(cap);
        b.addEventListener('click', function () { U.hold(a.pieces, n); });
        b.addEventListener('pointermove', function (e) {
          if (e.pointerType !== 'mouse' || still) return;
          var r = b.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
          pic.firstChild.style.transform = 'rotateY(' + x * 34 + 'deg) rotateX(' + y * -24 + 'deg) scale(1.06)';
        });
        b.addEventListener('pointerleave', function () { pic.firstChild.style.transform = ''; });
        folds.appendChild(b);
      });
      folds.parentNode.scrollLeft = 0;
      unfold();
    };
    U.draws.push(function (data) {
      var tabs = $('album-tabs'); tabs.textContent = '';
      data.albums.forEach(function (a, n) { var b = el('button', '', a.name); b.type = 'button'; b.addEventListener('click', function () { chosenByVisitor = true; showAlbum(n); }); tabs.appendChild(b); });
      tabs.hidden = data.albums.length < 2;
      /* It opens on the album staff chose, until the visitor picks another. */
      var first = data.albums.map(function (x) { return x.name; }).indexOf(data.words.foldAlbum);
      showAlbum(Math.min(chosenByVisitor || first < 0 ? album : first, Math.max(0, data.albums.length - 1)));
    });
  }

  /* ---------- the strip: pictures and very large words that keep passing ---------- */
  var strip = $('strip'), line = $('strip-row');
  if (strip) {
    var run = 0, last = 0, passing = true;
    U.watch(strip, function (v) { passing = v; });
    var slide = function (time) {
      var half = line.scrollWidth / 2;
      if (passing && half) {
        run += Math.min(50, time - (last || time)) * 0.06;
        line.style.transform = 'translateX(' + -((run + scrollY * 0.6) % half) + 'px)';
      }
      last = time;
      requestAnimationFrame(slide);
    };
    if (!still) requestAnimationFrame(slide);
    U.draws.push(function (data) {
      line.textContent = '';
      var words = data.words.stripWords, pics = data.strip, each = Math.max(1, Math.ceil(pics.length / Math.max(1, words.length)));
      for (var copy = 0; copy < 2; copy++) words.forEach(function (word, n) {
        pics.slice(n * each, n * each + each).forEach(function (p) { line.appendChild(U.picture(p, '', true)); });
        line.appendChild(el('b', '', word));
      });
      strip.setAttribute('aria-label', words.join(' '));
    });
  }

  /* ---------- a paragraph that lights up word by word ---------- */
  var reveal = $('reveal');
  if (reveal) {
    var light = function () {
      var r = reveal.getBoundingClientRect(), p = clamp((innerHeight * 0.88 - r.top) / (innerHeight * 0.45 + r.height), 0, 1);
      var spans = reveal.children, upTo = still ? spans.length : Math.round(p * spans.length);
      for (var i = 0; i < spans.length; i++) spans[i].classList.toggle('lit', i < upTo);
    };
    scrolls.push(light);
    U.draws.push(function (data) {
      reveal.textContent = '';
      data.words.howIntro.split(/\s+/).forEach(function (word) { reveal.appendChild(el('span', '', word + ' ')); });
      light();
    });
  }

  /* ---------- how it works ---------- */
  var print = U.Frame($('print-stage'));
  if (print) {
    var chosen = { style: '', colour: '' };
    var drawPrint = function () { var p = U.data.printPiece; if (p) print.set({ src: p.large, framed: p.framed, lift: true, frame: { style: chosen.style, hex: U.hex(chosen.colour) } }); };
    var chips = function (box, list, key) {
      box.textContent = '';
      list.forEach(function (x) {
        var b = el('button'); b.type = 'button';
        if (x.hex) { var dot = el('i'); dot.style.background = x.hex; b.appendChild(dot); }
        b.appendChild(document.createTextNode(x.label));
        b.setAttribute('aria-pressed', String(x.key === chosen[key]));
        b.addEventListener('click', function () { chosen[key] = x.key; chips(box, list, key); drawPrint(); });
        box.appendChild(b);
      });
    };
    U.draws.push(function (data) {
      var w = data.words;
      var fan = $('fan'); fan.textContent = ''; data.shelf.slice(3, 6).forEach(function (p) { fan.appendChild(U.picture(p, '')); });
      if (!data.colours.some(function (c) { return c.key === chosen.colour; })) chosen.colour = w.heroColour;
      if (!data.styles.some(function (s) { return s.key === chosen.style; })) chosen.style = w.heroStyle;
      chips($('style-chips'), data.styles, 'style');
      chips($('colour-chips'), data.colours, 'colour');
      drawPrint();
      var areas = $('areas'); areas.textContent = '';
      (data.areas || []).forEach(function (a) { var li = el('li'); li.appendChild(el('span', '', a.name)); li.appendChild(el('b', '', a.howLong)); areas.appendChild(li); });
      var cert = $('cert-art'); cert.textContent = ''; if (data.printPiece) cert.appendChild(U.picture(data.printPiece, ''));
    });
  }

  /* ---------- questions ---------- */
  if ($('faq')) U.draws.push(function (data) {
    var box = $('faq'); box.textContent = '';
    data.words.faq.forEach(function (x) {
      var d = el('details'), s = el('summary', '', x.question);
      d.appendChild(s); d.appendChild(el('p', '', x.answer)); box.appendChild(d);
    });
  });

  /* ---------- events: the nearest date takes the biggest tile, each with its month beside it ---------- */
  var ZONE = 'Africa/Lagos';
  var fmt = function (date, how) { how.timeZone = ZONE; return new Intl.DateTimeFormat('en-GB', how).format(date); };
  function parts(date) {
    var o = {};
    new Intl.DateTimeFormat('en-GB', { timeZone: ZONE, year: 'numeric', month: 'numeric', day: 'numeric' }).formatToParts(date).forEach(function (x) { o[x.type] = +x.value; });
    return o;
  }
  function calendar(date, marked) {
    var d = parts(date), box = el('div', 'cal');
    box.appendChild(el('b', '', fmt(date, { month: 'long', year: 'numeric' })));
    var grid = el('div', 'cal-grid');
    ['M', 'T', 'W', 'T', 'F', 'S', 'S'].forEach(function (x) { grid.appendChild(el('i', '', x)); });
    var first = (new Date(Date.UTC(d.year, d.month - 1, 1)).getUTCDay() + 6) % 7, days = new Date(Date.UTC(d.year, d.month, 0)).getUTCDate();
    for (var k = 0; k < first; k++) grid.appendChild(el('span'));
    for (var n = 1; n <= days; n++) grid.appendChild(el('span', marked && n === d.day ? 'on' : '', String(n)));
    box.appendChild(grid);
    return box;
  }
  // Opened from a file on this computer there are no real events, so six examples show how the grid looks.
  function examples() {
    var soon = function (days, hour) { var d = new Date(); d.setDate(d.getDate() + days); d.setHours(hour, 0, 0, 0); return d.toISOString(); };
    return [[9, 17, 'Port Harcourt'], [31, 16, 'Lagos'], [58, 14, 'Abuja'], [76, 15, 'Port Harcourt'], [97, 18, 'Lagos'], [120, 12, 'Enugu']].map(function (x, i) {
      var pic = U.data.strip[i % Math.max(1, U.data.strip.length)];
      return { title: '[Event ' + (i + 1) + ']', venue: '[Venue]', city: x[2], startsAt: soon(x[0], x[1]), about: '[A line about the night.]', example: true, image: pic ? pic.image : null };
    });
  }
  if ($('ev-grid')) U.draws.push(function (data) {
    var grid = $('ev-grid'); grid.textContent = '';
    var real = data.events && data.events.length ? data.events : (location.protocol === 'file:' ? examples() : []);
    var list = real.slice().sort(function (a, b) { return new Date(a.startsAt) - new Date(b.startsAt); }).slice(0, 6);
    grid.dataset.count = list.length;
    if (!list.length) {
      var none = el('article', 'ev first'), words = el('div', 'ev-words');
      words.appendChild(el('h3', '', 'No dates announced yet')); words.appendChild(el('p', 'muted', 'New events appear here and in the app.'));
      var both = el('div', 'ev-body'); both.appendChild(words); both.appendChild(calendar(new Date(), false)); none.appendChild(both); grid.appendChild(none);
      return;
    }
    list.forEach(function (e, i) {
      var date = new Date(e.startsAt), card = el('article', 'ev' + (i === 0 ? ' first' : ''));
      // the banner staff attached in the Atelier; without one, the event's own colour stands in
      var banner = el('div', 'ev-banner');
      if (e.image) { var shot = el('img'); shot.src = e.image; shot.alt = ''; shot.draggable = false; shot.loading = 'lazy'; banner.appendChild(shot); } else banner.style.background = e.colour || '';
      var body = el('div', 'ev-body'), words = el('div', 'ev-words');
      var day = el('div', 'ev-date'); day.appendChild(el('strong', '', String(parts(date).day))); day.appendChild(el('span', '', fmt(date, { month: 'short' })));
      words.appendChild(day);
      words.appendChild(el('h3', '', e.title));
      words.appendChild(el('p', '', [fmt(date, { weekday: 'long', hour: 'numeric', minute: '2-digit' }), e.venue, e.city].filter(Boolean).join(' · ')));
      if (i === 0 && e.about) words.appendChild(el('p', 'muted', e.about));
      if (e.example) words.appendChild(el('small', 'soon', 'Example'));
      body.appendChild(words); body.appendChild(calendar(date, true));
      card.appendChild(banner); card.appendChild(body);
      grid.appendChild(card);
    });
  });

  U.draws.push(function () { ask(); });
  U.start();
})();
