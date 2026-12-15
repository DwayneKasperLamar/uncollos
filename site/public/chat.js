/* The chat. Common questions are answered at once from the list staff keep. Anything else is sent to the team, who answer
   from the Atelier; their answer appears here. The conversation is held by a secret key kept in this browser. */
(function () {
  'use strict';
  var U = window.U, el = U.el, KEY = 'uncollos.chat';
  var home = U.$('contact-chat'), panel, log, form, box, who, name, email, trap, chips, token = '', timer = 0, server = [], local = [], greeted = false;
  try { token = localStorage.getItem(KEY) || ''; } catch (e) {}

  function call(path, body) {
    // plain text, so the browser sends it from the website without asking the server's permission first
    return fetch(U.API + path, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(body) }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (!r.ok) throw new Error(typeof j.detail === 'string' && r.status !== 404 ? j.detail : 'The chat is not switched on yet. Write to reachus@uncollos.site.');
        return j;
      });
    });
  }

  function keep(t) { token = t; try { if (t) localStorage.setItem(KEY, t); else localStorage.removeItem(KEY); } catch (e) {} }

  function bubble(cls, text) { var b = el('p', 'bubble ' + cls, text); log.appendChild(b); return b; }
  function draw() {
    log.textContent = '';
    bubble('them', U.data.words.chatHello);
    server.forEach(function (m) { bubble(m.fromStaff ? 'them' : 'me', m.body); });
    local.forEach(function (m) {
      bubble(m.cls, m.text);
      if (m.send) {
        var b = el('button', 'to-team', 'Send my message to the team'); b.type = 'button';
        b.addEventListener('click', function () { var text = m.send; m.send = ''; post(text); });
        log.appendChild(b);
      }
    });
    who.hidden = !!token;
    log.scrollTop = log.scrollHeight;
  }

  // The closest ready answer, when the message is plainly about it.
  var SKIP = /^(the|a|an|i|is|it|do|does|can|my|me|you|your|to|of|and|or|in|on|for|how|what|are|we|be|will|with|have|has|get)$/;
  function words(s) { return s.toLowerCase().split(/[^a-z0-9]+/).filter(function (w) { return w && !SKIP.test(w); }).map(function (w) { return w.replace(/(ing|ed|es|s)$/, ''); }); }
  function ready(text) {
    var mine = words(text), best = null, score = 0;
    if (!mine.length || mine.length > 9) return null;
    U.data.words.faq.forEach(function (x) {
      var theirs = words(x.question), shared = theirs.filter(function (w) { return mine.indexOf(w) >= 0; }).length;
      // both ways round: most of the question's words are there, and they are most of what was written
      var s = theirs.length && shared / mine.length >= 0.5 ? shared / theirs.length : 0;
      if (s > score) { score = s; best = x; }
    });
    return score >= 0.5 ? best : null;
  }

  function post(text) {
    var waiting = { cls: 'me', text: text };
    local.push(waiting); draw();
    call('/v1/site/chat', { token: token, name: name.value, email: email.value, body: text, website: trap.value }).then(function (t) {
      keep(t.token); server = t.messages || [];
      local = [{ cls: 'note', text: 'Sent. The team answers here, so look back soon.' + (email.value ? ' We will email it too.' : '') }];
      draw(); poll();
    }).catch(function (e) {
      local.splice(local.indexOf(waiting), 1);
      local.push({ cls: 'note', text: e instanceof TypeError ? 'We could not be reached. Check your connection, or write to reachus@uncollos.site.' : e.message });
      box.value = text; draw();
    });
  }

  function poll() {
    clearTimeout(timer);
    if (panel.hidden || !token) return;
    call('/v1/site/chat/read', { token: token }).then(function (t) {
      if (!t.token) { keep(''); server = []; draw(); return; }
      var news = (t.messages || []).length !== server.length;
      server = t.messages || [];
      if (news) draw();
    }).catch(function () {}).then(function () { timer = setTimeout(poll, 6000); });
  }

  function build() {
    panel = el('section', home ? 'chat inline' : 'chat'); panel.hidden = true; panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-label', 'Chat with Uncollos');
    var head = el('header'); var logo = new Image(); logo.src = 'logo.png'; logo.alt = ''; head.appendChild(logo); head.appendChild(el('b', '', 'Uncollos'));
    var mail = el('a', '', 'Email us'); mail.href = 'mailto:reachus@uncollos.site'; head.appendChild(mail);
    var close = el('button', '', '✕'); close.type = 'button'; close.setAttribute('aria-label', 'Close the chat'); close.addEventListener('click', shut); head.appendChild(close);
    log = el('div', 'chat-log'); log.setAttribute('aria-live', 'polite');
    chips = el('div', 'chat-chips');
    who = el('div', 'chat-who');
    name = el('input'); name.placeholder = 'Your name (if you like)'; name.maxLength = 60; name.setAttribute('aria-label', 'Your name'); name.autocomplete = 'name';
    email = el('input'); email.type = 'email'; email.placeholder = 'Email, to get the answer there too'; email.maxLength = 120; email.setAttribute('aria-label', 'Your email'); email.autocomplete = 'email';
    who.appendChild(name); who.appendChild(email);
    form = el('form');
    box = el('input'); box.placeholder = 'Write a message'; box.maxLength = 1000; box.setAttribute('aria-label', 'Message');
    trap = el('input', 'trap'); trap.name = 'website'; trap.tabIndex = -1; trap.autocomplete = 'off'; trap.setAttribute('aria-hidden', 'true');
    var go = el('button', '', 'Send'); go.type = 'submit';
    form.appendChild(box); form.appendChild(trap); form.appendChild(go);
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var text = box.value.trim(); if (!text) return;
      box.value = '';
      var hit = server.length ? null : ready(text);
      if (hit) { local.push({ cls: 'me', text: text }); local.push({ cls: 'them', text: hit.answer, send: text }); draw(); } else post(text);
    });
    [head, log, chips, who, form].forEach(function (n) { panel.appendChild(n); });
    if (home) { close.hidden = true; home.appendChild(panel); } else document.body.appendChild(panel);
    panel.addEventListener('keydown', function (e) { if (e.key === 'Escape') shut(); });
  }

  function open() {
    if (!panel) build();
    else if (!panel.hidden && home) return;
    chips.textContent = '';
    U.data.words.faq.forEach(function (x) {
      var b = el('button', '', x.question); b.type = 'button';
      b.addEventListener('click', function () { local.push({ cls: 'me', text: x.question }); local.push({ cls: 'them', text: x.answer }); draw(); });
      chips.appendChild(b);
    });
    panel.hidden = false;
    draw(); poll();
    if (matchMedia('(pointer: fine)').matches) box.focus({ preventScroll: true });
  }
  function shut() { if (home) return; panel.hidden = true; clearTimeout(timer); }

  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-chat]');
    if (!b) return;
    if (home) { panel.scrollIntoView({ block: 'center', behavior: U.still ? 'auto' : 'smooth' }); box.focus({ preventScroll: true }); return; }
    if (panel && !panel.hidden && b.classList.contains('dock-chat')) shut(); else open();
  });
  if (home) open();   // the contact page is the chat
})();
