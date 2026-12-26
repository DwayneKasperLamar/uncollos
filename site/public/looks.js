/* The whole site's look, chosen in the Atelier › Website (drawing 2026-12-26): Classic, Gallery night, Loud studio, Desktop,
   Editorial or Bento. Every look shows the same words, pieces, albums and events; only the way they are laid out changes.
   looks.css carries each look's colours and type; this file gives the front page the top part each look draws for itself. */
(function () {
  'use strict';
  var U = window.U, $ = U.$, el = U.el;
  var LOOKS = ['classic', 'night', 'loud', 'desktop', 'editorial', 'bento'];
  var PLAY = 'https://play.google.com/store/apps/details?id=com.blaxksheep.uncollos';
  var root = document.documentElement;

  function link(cls, href, text, out) {
    var a = el('a', cls, text); a.href = href;
    if (out) { a.target = '_blank'; a.rel = 'noopener'; }
    return a;
  }
  function piece(p, list, n, cls) {
    var b = el('button', 'lk-piece' + (cls ? ' ' + cls : ''));
    b.type = 'button'; b.setAttribute('aria-label', 'Hold ' + p.title + ' up close');
    b.appendChild(U.picture(p, p.title));
    b.addEventListener('click', function () { U.hold(list, n); });
    return b;
  }
  function pieces(data) {
    var out = (data.hero ? [data.hero] : []).concat(data.shelf || []);
    var seen = {};
    return out.filter(function (p) { if (!p || seen[p.id]) return false; seen[p.id] = 1; return true; });
  }
  function appButtons() {
    var row = el('div', 'actions');
    row.appendChild(link('btn', PLAY, 'Get it on Google Play', true));
    var off = el('span', 'btn off', 'iPhone '); off.appendChild(el('span', 'soon', 'Soon')); row.appendChild(off);
    return row;
  }
  function month() { return new Date().toLocaleDateString('en-GB', { month: 'long' }); }

  /* ---------- each look's top part ---------- */
  var TOPS = {
    night: function (data) {
      var list = pieces(data).slice(0, 3), box = el('section', 'wrap lk-top lk-night');
      box.appendChild(el('p', 'lk-kicker', 'Uncollos · ' + month()));
      box.appendChild(el('h2', '', data.words.heroLine || 'Framed art, delivered across Nigeria'));
      var wall = el('div', 'lk-wall');
      list.forEach(function (p, n) { wall.appendChild(piece(p, list, n, n === 0 ? 'big' : '')); });
      box.appendChild(wall); box.appendChild(appButtons());
      return box;
    },
    loud: function (data) {
      var list = pieces(data).slice(0, 3), box = el('section', 'lk-top lk-loud');
      var inner = el('div', 'wrap');
      inner.appendChild(el('h2', '', data.words.endTitle || 'Art that shushes the room.'));
      var pile = el('div', 'lk-pile');
      list.forEach(function (p, n) { pile.appendChild(piece(p, list, n, 'p' + n)); });
      inner.appendChild(pile);
      inner.appendChild(el('p', 'lk-line', data.words.heroLine || ''));
      inner.appendChild(appButtons());
      box.appendChild(inner);
      return box;
    },
    desktop: function (data) {
      var box = el('section', 'lk-top lk-desk'), album = (data.albums || [])[0], ev = (data.events || [])[0];
      var icons = el('nav', 'lk-icons'); icons.setAttribute('aria-label', 'Desktop');
      [['albums.html', 'Albums', 'y'], ['events.html', 'Events', 'g'], ['how.html', 'How it works', 'c'], [PLAY, 'Get the app', 'b']].forEach(function (x) {
        var a = link('lk-icon', x[0], '', x[0] === PLAY); var i = el('i', x[2]); a.appendChild(i); a.appendChild(el('span', '', x[1])); icons.appendChild(a);
      });
      box.appendChild(icons);
      var win = function (title, cls, body) {
        var w = el('div', 'lk-win ' + cls), bar = el('b', 'lk-bar', title);
        w.appendChild(bar); w.appendChild(body); drag(w, bar); return w;
      };
      if (album) {
        var grid = el('div', 'lk-grid'), list = album.pieces.slice(0, 6);
        list.forEach(function (p, n) { grid.appendChild(piece(p, list, n)); });
        box.appendChild(win('Album: ' + album.name, 'w1', grid));
      }
      var app = el('div', 'lk-winbody');
      app.appendChild(el('p', '', data.words.heroLine || 'Numbered, framed art.')); app.appendChild(appButtons());
      box.appendChild(win('Get the app', 'w2', app));
      if (ev) { var e = el('div', 'lk-winbody'); e.appendChild(el('p', '', ev.title + ' · ' + [ev.venue, ev.city].filter(Boolean).join(', '))); e.appendChild(link('btn quiet', 'events.html', 'All events')); box.appendChild(win('Event', 'w3', e)); }
      var dockbar = el('div', 'lk-taskbar'), clock = el('span', 'lk-clock');
      dockbar.appendChild(el('b', '', '● uncollos')); dockbar.appendChild(el('span', '', 'Now: ' + (album ? album.name : 'new art')));
      dockbar.appendChild(clock); box.appendChild(dockbar);
      var tick = function () { clock.textContent = new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }); };
      tick(); setInterval(tick, 30000);
      return box;
    },
    editorial: function (data) {
      var list = pieces(data).slice(0, 3), box = el('section', 'wrap lk-top lk-edit');
      var head = el('div', 'lk-mast'); head.appendChild(el('b', '', 'Uncollos')); head.appendChild(el('span', '', 'Issue ' + (new Date().getMonth() + 1) + ' · ' + month()));
      box.appendChild(head);
      box.appendChild(el('h2', '', data.words.endTitle && data.words.endTitle.length > 12 ? data.words.endTitle : 'Rooms that remember you'));
      box.appendChild(el('p', 'lk-dek', data.words.heroLine || ''));
      var cols = el('div', 'lk-cols');
      list.forEach(function (p, n) { var f = el('figure'); f.appendChild(piece(p, list, n)); f.appendChild(el('figcaption', '', p.title + ' · ' + p.album)); cols.appendChild(f); });
      box.appendChild(cols); box.appendChild(appButtons());
      return box;
    },
    bento: function (data) {
      var list = pieces(data), lead = list[0], album = (data.albums || [])[0], ev = (data.events || [])[0], box = el('section', 'wrap lk-top lk-bento');
      if (lead) { var t = el('div', 'lk-t big'); t.appendChild(piece(lead, list, 0)); t.appendChild(el('b', 'lk-cap', lead.title)); box.appendChild(t); }
      var yellow = link('lk-t yellow', PLAY, '', true); yellow.appendChild(el('b', '', 'Framed art, delivered')); yellow.appendChild(el('span', '', 'Get the app ↗')); box.appendChild(yellow);
      var blue = link('lk-t blue', 'albums.html', ''); blue.appendChild(el('b', '', album ? album.name : 'Albums')); blue.appendChild(el('span', '', album ? album.count + ' pieces' : 'Every album')); box.appendChild(blue);
      var coral = link('lk-t coral', ev ? 'events.html' : 'how.html', ''); coral.appendChild(el('b', '', ev ? ev.title : 'How it works')); coral.appendChild(el('span', '', ev ? [ev.venue, ev.city].filter(Boolean).join(', ') : 'Pick, frame, deliver')); box.appendChild(coral);
      var green = link('lk-t green', PLAY, '', true); green.appendChild(el('b', '', 'Memes from ₦100')); green.appendChild(el('span', '', 'In the app')); box.appendChild(green);
      var lilac = link('lk-t lilac', PLAY, '', true); lilac.appendChild(el('b', '', 'Furniture, made to order')); lilac.appendChild(el('span', '', 'Ask in the app')); box.appendChild(lilac);
      var ink = link('lk-t ink', 'how.html', ''); ink.appendChild(el('b', '', data.words.endTitle || 'Shh. It\'s here.')); ink.appendChild(el('span', '', 'How it works →')); box.appendChild(ink);
      return box;
    },
  };

  /* A window on the Desktop look can be dragged by its title bar (on a wide screen). */
  function drag(win, bar) {
    var start = null;
    bar.addEventListener('pointerdown', function (e) {
      if (innerWidth < 760) return;
      start = { x: e.clientX, y: e.clientY, l: win.offsetLeft, t: win.offsetTop };
      try { bar.setPointerCapture(e.pointerId); } catch (x) {}
    });
    bar.addEventListener('pointermove', function (e) {
      if (!start) return;
      win.style.left = (start.l + e.clientX - start.x) + 'px'; win.style.top = (start.t + e.clientY - start.y) + 'px'; win.style.right = 'auto';
    });
    ['pointerup', 'pointercancel'].forEach(function (t) { bar.addEventListener(t, function () { start = null; }); });
  }

  var drawn = '';
  U.draws.push(function (data) {
    // Before the server answers, the look last seen on this browser (so the page does not flash Classic first).
    var stored = ''; try { stored = localStorage.getItem('look') || ''; } catch (e) {}
    var look = (data.words && data.words.template) || stored || 'classic';
    if (LOOKS.indexOf(look) < 0) look = 'classic';
    root.dataset.look = look;
    try { localStorage.setItem('look', look); } catch (e) {}
    var hero = $('hero'); if (!hero) return; // only the front page has a top part of its own
    var old = $('look-top'), key = look + ':' + JSON.stringify([data.hero && data.hero.id, (data.shelf || []).length, (data.albums || []).length, (data.events || []).length]);
    if (key === drawn) return;
    drawn = key;
    if (old) old.remove();
    if (!TOPS[look]) return;
    var top = TOPS[look](data);
    top.id = 'look-top';
    hero.parentNode.insertBefore(top, hero);
  });
})();
