// The Atelier (staff page). Anything that came from the server or from a file name is put on the page with
// textContent, never as HTML.
(() => {
  'use strict';
  const body = document.body;
  const SUPABASE = body.dataset.supabaseUrl, ANON = body.dataset.supabaseKey;
  const SESSION_KEY = 'uncollos.atelier.session';
  const VIEWS = ['overview', 'upload', 'library', 'categories', 'ai'];
  const PAGE = 200, SHOW_STEP = 120;
  const $ = (id) => document.getElementById(id);
  const el = (tag, props = {}, ...kids) => {
    const n = Object.assign(document.createElement(tag), props);
    kids.forEach((k) => n.append(k));
    return n;
  };
  const json = (method, data) => ({ method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

  let session = null;
  try { session = JSON.parse(sessionStorage.getItem(SESSION_KEY) || 'null'); } catch { session = null; }
  let categories = [];   // { id, name, sortOrder, isPublished }
  const newPublish = new Map();  // lower-case folder name -> publish the new category? (the switch in the upload review)
  let items = [];        // everything in the library, newest first
  const selected = new Set();
  let libShown = SHOW_STEP;
  let queue = [];        // pictures waiting to upload
  let running = false, stopRequested = false, nextId = 1, ignored = 0;

  // ================= signing in =================
  function keep(j) {
    session = { access: j.access_token, refresh: j.refresh_token, exp: Date.now() + Math.max(60, (j.expires_in || 3600) - 60) * 1000, email: (j.user && j.user.email) || (session && session.email) || '' };
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
  }
  async function token(grant, payload) {
    const r = await fetch(`${SUPABASE}/auth/v1/token?grant_type=${grant}`, { method: 'POST', headers: { apikey: ANON, 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error_description || j.msg || 'Sign-in failed.');
    keep(j);
  }
  function showSignIn(message) {
    session = null; sessionStorage.removeItem(SESSION_KEY);
    $('app').hidden = true; $('signin').hidden = false; $('signin-msg').textContent = message || '';
  }
  $('showpw').addEventListener('change', (e) => { $('password').type = e.target.checked ? 'text' : 'password'; });
  ['email', 'password'].forEach((id) => $(id).addEventListener('input', () => { $('signin-msg').textContent = ''; }));
  $('signin-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = $('email').value.trim(), password = $('password').value, msg = $('signin-msg');
    if (!email || !password) { msg.textContent = 'Enter your email and password.'; return; }
    const btn = $('signin-btn'); btn.disabled = true; msg.textContent = '';
    try { await token('password', { email, password }); $('password').value = ''; $('showpw').checked = false; $('password').type = 'password'; await enter(); }
    catch (err) { msg.textContent = err.message; }
    btn.disabled = false;
  });
  $('signout').addEventListener('click', () => showSignIn(''));

  // ================= talking to the server =================
  async function api(path, options = {}) {
    if (!session) throw new Error('Sign in first.');
    if (Date.now() > session.exp) {
      try { await token('refresh_token', { refresh_token: session.refresh }); } catch { showSignIn('Your session ended. Sign in again.'); throw new Error('Session ended.'); }
    }
    const headers = Object.assign({ Authorization: `Bearer ${session.access}` }, options.headers || {});
    const r = await fetch(path, Object.assign({}, options, { headers }));
    if (r.status === 404 && path.startsWith('/v1/atelier')) {
      showSignIn('Signed in, but this account is not on the staff list, or the session ended. If it is new, check STAFF_EMAILS in Railway and that the email is confirmed in Supabase.');
      throw new Error('Not staff.');
    }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(typeof j.detail === 'string' ? j.detail : (Array.isArray(j.detail) && j.detail[0] && j.detail[0].msg) || `Something went wrong (${r.status}).`);
    return j;
  }
  async function loadCategories() { categories = await api('/v1/atelier/categories'); }
  async function loadItems() {
    const all = [];
    for (let offset = 0; ; offset += PAGE) {
      const page = await api(`/v1/atelier/artworks?limit=${PAGE}&offset=${offset}`);
      all.push(...page);
      if (page.length < PAGE) break;
    }
    items = all;
  }
  async function refresh() { await Promise.all([loadCategories(), loadItems()]); renderAll(); }

  // ================= sections and routing =================
  function currentView() { const v = location.hash.slice(1); return VIEWS.includes(v) ? v : 'overview'; }
  function route() {
    const v = currentView();
    VIEWS.forEach((n) => { $(`view-${n}`).hidden = n !== v; });
    closeMore();
    document.querySelectorAll('#nav a').forEach((a) => { if (a.dataset.view === v) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    if (v === 'ai') moreBtn.setAttribute('aria-current', 'page'); else moreBtn.removeAttribute('aria-current');
    if (v === 'ai') showAi();
    window.scrollTo(0, 0);
  }
  window.addEventListener('hashchange', route);
  // "More" holds AI naming, and the pages that are not built yet (greyed, marked Soon).
  const more = $('more'), moreBtn = $('more-btn');
  function closeMore() { more.hidden = true; moreBtn.setAttribute('aria-expanded', 'false'); }
  moreBtn.addEventListener('click', (e) => { e.stopPropagation(); const open = more.hidden; more.hidden = !open; moreBtn.setAttribute('aria-expanded', String(open)); });
  document.addEventListener('click', (e) => { if (!more.hidden && !more.contains(e.target)) closeMore(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeMore(); });
  document.addEventListener('click', (e) => { const g = e.target.closest('[data-go]'); if (g) location.hash = g.dataset.go; });

  function fillCategorySelect(select, selectedId, first) {
    const opts = categories.map((c) => el('option', { value: c.id, textContent: c.name, selected: c.id === selectedId }));
    if (first) opts.unshift(el('option', { value: '', textContent: first }));
    select.replaceChildren(...opts);
  }
  function renderAll() {
    $('nav-count').textContent = items.length ? String(items.length) : '';
    renderStats(); renderLatest(); renderLibraryFilters(); renderLibrary(); renderCategories(); renderUploadSettings(); renderQueue();
  }

  // ================= overview =================
  function renderStats() {
    const live = items.filter((a) => a.status === 'live').length;
    const off = categories.filter((c) => c.isPublished === false).length;
    const cards = [['Pictures', items.length], ['Live in the app', live], ['Drafts', items.length - live], [off ? `Categories published · ${off} not published` : 'Categories published', categories.length - off]];
    const flagged = items.filter((a) => a.warnings && a.warnings.length).length;
    $('warnline').hidden = flagged === 0;
    $('warntext').textContent = `${plural(flagged, 'picture has', 'pictures have')} a warning (no print size, or too small).`;
    $('stats').replaceChildren(...cards.map(([label, n]) => el('div', { className: 'stat' }, el('b', { textContent: String(n) }), el('span', { className: 'muted', textContent: label }))));
  }
  $('warnshow').addEventListener('click', () => { $('f-cat').value = ''; $('q').value = ''; $('f-status').value = 'warn'; libShown = SHOW_STEP; renderLibrary(); location.hash = 'library'; });
  function tileThumb(a) {
    return a.imageUrl ? el('img', { className: 'thumb', src: a.imageUrl, alt: a.title, loading: 'lazy', decoding: 'async' })
      : el('div', { className: 'thumb muted', textContent: 'Sample drawn on the phone', style: 'display:flex;align-items:center;justify-content:center;text-align:center;padding:8px' });
  }
  function renderLatest() {
    const latest = items.slice(0, 6);
    $('latest').replaceChildren(...latest.map((a) => el('div', { className: 'tile' }, tileThumb(a), el('div', { textContent: a.title, style: 'font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap' }), el('span', { className: 'muted', textContent: a.category }))));
    $('latest-empty').hidden = latest.length > 0;
  }

  // ================= library =================
  function renderLibraryFilters() {
    const cat = $('f-cat').value;
    fillCategorySelect($('f-cat'), cat, 'All categories');
    fillCategorySelect($('bulk-cat'), '', null);
  }
  function filtered() {
    const q = $('q').value.trim().toLowerCase(), c = $('f-cat').value, s = $('f-status').value;
    return items.filter((a) => (!c || a.categoryId === c) && (!s || (s === 'warn' ? !!(a.warnings && a.warnings.length) : s === 'example' ? a.kind === 'example' : s === 'needsname' ? !!a.needsName : a.status === s)) && (!q || `${a.title} ${a.tags.join(' ')}`.toLowerCase().includes(q)));
  }
  ['q', 'f-cat', 'f-status'].forEach((id) => $(id).addEventListener('input', () => { libShown = SHOW_STEP; renderLibrary(); }));

  function updateBulk() {
    $('bulk').hidden = selected.size === 0;
    $('bulk-count').textContent = `${selected.size} selected`;
  }
  function renderLibrary() {
    const list = filtered(), shown = list.slice(0, libShown);
    $('lib-count').textContent = `${plural(list.length, 'picture', 'pictures')}${list.length !== items.length ? ` of ${items.length}` : ''}`;
    $('lib-empty').hidden = list.length > 0;
    const tiles = shown.map(renderTile);
    if (list.length > shown.length) {
      const more = el('button', { textContent: `Show ${Math.min(SHOW_STEP, list.length - shown.length)} more (${list.length - shown.length} hidden)` });
      more.addEventListener('click', () => { libShown += SHOW_STEP; renderLibrary(); });
      tiles.push(el('div', { style: 'display:flex;align-items:center;justify-content:center;min-height:120px' }, more));
    }
    $('library').replaceChildren(...tiles);
    updateBulk();
  }
  const catOff = (a) => { const c = categories.find((x) => x.id === a.categoryId); return !!c && c.isPublished === false; };
  function renderTile(a) {
    const pick = el('input', { type: 'checkbox', className: 'pickbox', checked: selected.has(a.id), ariaLabel: `Select ${a.title}` });
    const title = el('input', { type: 'text', value: a.title, maxLength: 80, ariaLabel: 'Title' });
    const cat = el('select', { ariaLabel: 'Category' }); fillCategorySelect(cat, a.categoryId);
    const tags = el('input', { type: 'text', value: a.tags.join(', '), placeholder: 'tags', ariaLabel: 'Tags' });
    const msg = el('div', { className: 'status muted', role: 'status' });
    const save = el('button', { className: 'small', textContent: 'Save' });
    const toggle = el('button', { className: `small ${a.status === 'live' ? '' : 'primary'}`, textContent: a.status === 'live' ? 'Hide from app' : 'Show in app' });
    const tile = el('div', { className: `tile${selected.has(a.id) ? ' pick' : ''}` }, pick, tileThumb(a),
      el('div', { className: 'row' }, el('span', { className: `badge ${a.status === 'live' ? 'live' : ''}`, textContent: a.status === 'live' ? 'Live' : 'Draft' }),
        a.kind === 'example' ? el('span', { className: 'badge', textContent: 'Example' }) : '',
        a.titleBy === 'ai' ? el('span', { className: 'badge new', textContent: 'AI named' }) : '',
        a.needsName ? el('span', { className: 'badge', textContent: 'Needs a name' }) : '',
        catOff(a) ? el('span', { className: 'badge', textContent: 'Category not published' }) : '',
        el('span', { className: 'muted', textContent: `${a.ratio[0]}:${a.ratio[1]}${a.widthPx ? ` · ${a.widthPx}×${a.heightPx}px` : ''}${a.code ? ` · ${a.code}` : ''}` })),
      ...(a.warnings || []).map((w) => el('div', { className: 'status warn', textContent: w })), ...(a.note ? [el('div', { className: 'status muted', textContent: a.note })] : []),
      title, cat, tags, el('div', { className: 'row' }, save, toggle), msg);
    pick.addEventListener('change', () => { if (pick.checked) selected.add(a.id); else selected.delete(a.id); tile.classList.toggle('pick', pick.checked); updateBulk(); });
    const run = async (change, done) => {
      save.disabled = toggle.disabled = true; msg.className = 'status muted'; msg.textContent = 'Saving…';
      try {
        Object.assign(a, await api(`/v1/atelier/artworks/${a.id}`, json('PATCH', change)));
        renderStats(); renderCategories(); renderLatest();
        if (change.status) renderLibrary(); else { msg.className = 'status good'; msg.textContent = done; save.disabled = toggle.disabled = false; }
      } catch (e) { msg.className = 'status bad'; msg.textContent = e.message; save.disabled = toggle.disabled = false; }
    };
    save.addEventListener('click', () => run({ title: title.value, category_id: cat.value, tags: tags.value.split(',') }, 'Saved.'));
    toggle.addEventListener('click', () => run({ status: a.status === 'live' ? 'draft' : 'live' }, 'Done.'));
    return tile;
  }
  async function bulk(change, label) {
    const ids = [...selected], note = $('bulk-msg');
    document.querySelectorAll('#bulk button').forEach((b) => { b.disabled = true; });
    let failed = 0;
    for (let i = 0; i < ids.length; i++) {
      note.className = 'muted'; note.textContent = `${label} ${i + 1} of ${ids.length}…`;
      const a = items.find((x) => x.id === ids[i]);
      try { Object.assign(a, await api(`/v1/atelier/artworks/${ids[i]}`, json('PATCH', change))); } catch (e) { failed++; if (e.message === 'Not staff.' || e.message === 'Session ended.') return; }
    }
    document.querySelectorAll('#bulk button').forEach((b) => { b.disabled = false; });
    selected.clear(); note.className = failed ? 'bad' : 'good'; note.textContent = failed ? `${failed} could not be changed.` : 'Done.';
    renderStats(); renderCategories(); renderLatest(); renderLibrary();
  }
  $('bulk-live').addEventListener('click', () => bulk({ status: 'live' }, 'Showing'));
  $('bulk-draft').addEventListener('click', () => bulk({ status: 'draft' }, 'Hiding'));
  $('bulk-example').addEventListener('click', () => bulk({ kind: 'example' }, 'Marking as example'));
  $('bulk-print').addEventListener('click', () => bulk({ kind: 'print' }, 'Marking as a print'));
  $('bulk-move').addEventListener('click', () => bulk({ category_id: $('bulk-cat').value }, 'Moving'));
  $('bulk-none').addEventListener('click', () => { selected.clear(); $('bulk-msg').textContent = ''; renderLibrary(); });

  // ================= naming with AI =================
  // Uploading never waits for this. Each artwork is named by its own request, several at a time, and saved as it arrives,
  // so stopping, or one failure, loses nothing. The server looks at a small copy and never overwrites a name a person typed.
  let ai = { keyFound: true, model: 'unknown', perBatch: 8, auto: false };
  async function loadAi() { try { ai = await api('/v1/atelier/ai'); } catch { /* keep the defaults; naming then explains itself when used */ } }
  let naming = false, nameStop = false;
  const setupProblem = (m) => /not set up|Choose a model|refused the key|does not know the model/i.test(m);
  const worthRetry = (m) => /busy|too long|Try again|Could not reach/i.test(m);
  async function nameOne(id) {
    try { return await api(`/v1/atelier/artworks/${id}/ai-name`, json('POST', {})); }
    catch (e) {
      if (!worthRetry(e.message) || setupProblem(e.message)) throw e;
      await new Promise((r) => setTimeout(r, 1500));
      return api(`/v1/atelier/artworks/${id}/ai-name`, json('POST', {}));
    }
  }
  async function nameWithAI(ids) {
    if (naming || !ids.length) return;
    naming = true; nameStop = false;
    const total = ids.length, todo = [...ids], bar = $('ai-bar'), note = $('ai-note');
    let done = 0, named = 0, skipped = 0, failed = 0, fatal = '', lastError = '';
    selected.clear(); renderLibrary();
    $('ai-run').hidden = false; $('ai-stop').disabled = false; $('ai-stop').hidden = false; bar.hidden = false; bar.max = total; bar.value = 0;
    const width = Math.max(1, Math.min(ai.perBatch || 8, total));
    const paint = () => { $('ai-title').textContent = `Naming with AI: ${done} of ${total}`; bar.value = done; };
    note.className = 'muted'; note.textContent = `${width} at a time. Artworks you named yourself are left alone. Each name is saved the moment it arrives, so Stop loses nothing.`; paint();
    const worker = async () => {
      while (todo.length && !nameStop) {
        const id = todo.shift();
        try {
          const r = await nameOne(id);
          const a = items.find((x) => x.id === id);
          if (r.named) { if (a) Object.assign(a, r.artwork); named++; } else skipped++;
        } catch (e) {
          if (e.message === 'Not staff.' || e.message === 'Session ended.') { nameStop = true; return; }
          if (setupProblem(e.message)) { fatal = e.message; nameStop = true; return; }
          failed++; lastError = e.message;
        }
        done++; paint();
        if (done % 6 === 0) { renderLibraryKeepScroll(); }
      }
    };
    try { await Promise.all(Array.from({ length: width }, worker)); } finally { naming = false; }
    $('ai-stop').hidden = true;
    const notStarted = todo.length;
    const parts = [`${named} named`, skipped ? `${skipped} left alone (you named them)` : '', failed ? `${failed} could not be named${lastError ? ` (${lastError})` : ''}` : '', notStarted && !fatal ? `${notStarted} not started (stopped)` : ''].filter(Boolean);
    note.className = fatal || failed ? 'bad' : 'good';
    note.textContent = fatal ? `${fatal}${named ? ` ${named} were named before this.` : ''}` : `${parts.join(', ')}.`;
    $('ai-title').textContent = fatal || (nameStop && notStarted) ? 'Naming stopped' : 'Naming finished';
    renderStats(); renderLatest(); renderLibraryKeepScroll();
  }
  function renderLibraryKeepScroll() { const y = window.scrollY; renderLibrary(); window.scrollTo(0, y); }
  $('ai-stop').addEventListener('click', () => { nameStop = true; $('ai-stop').disabled = true; });
  $('bulk-ai').addEventListener('click', () => nameWithAI([...selected]));
  /** After an upload: offer to name what still looks like a file code (or just do it, if the Atelier setting says so). */
  function offerNaming(ids) {
    const offer = $('ai-offer'), need = ids.filter((id) => { const a = items.find((x) => x.id === id); return a && a.needsName; });
    offer.hidden = true;
    if (!need.length) return;
    const ready = ai.keyFound !== false && !!ai.model;
    if (ai.auto && ready) { nameWithAI(need); location.hash = 'library'; return; }
    $('ai-offer-title').textContent = `${need.length} ${need.length === 1 ? 'name looks' : 'names look'} like file codes`;
    const go = $('ai-offer-go'); go.textContent = `Name ${need.length} with AI`; go.disabled = !ready;
    $('ai-offer-note').textContent = ready ? 'Only a small copy of each artwork and its category name are sent to the AI service.'
      : (ai.keyFound === false ? 'Naming is off: FAL_KEY is not set in Railway Variables.' : 'Naming is off: no model is chosen yet (choose one under More > AI naming).');
    go.onclick = () => { offer.hidden = true; nameWithAI(need); location.hash = 'library'; };
    $('ai-offer-no').onclick = () => { offer.hidden = true; };
    offer.hidden = false;
  }

  // ---- the AI naming settings page (More > AI naming) ----
  const aiMsg = (text, cls = 'muted') => { $('ai-msg').className = cls; $('ai-msg').textContent = text; };
  let aiDirty = false;
  function renderAi() {
    const key = $('ai-key');
    key.className = ai.keyFound === false ? 'bad' : 'good';
    key.textContent = ai.keyFound === false ? 'No key yet. Naming is off.' : 'Key found. Naming is on.';
    $('ai-key-note').textContent = ai.keyFound === false
      ? 'FAL_KEY is not set in Railway Variables. Add it there (the key is never typed into this page) and this turns green.'
      : 'The key itself is never shown here. It lives only in Railway.';
    $('ai-model').value = ai.model || ''; $('ai-batch').value = ai.perBatch || 8; $('ai-auto').checked = !!ai.auto; $('ai-rules').value = ai.rules || ai.defaultRules || '';
    const canSave = ai.canSave !== false;
    ['ai-model', 'ai-batch', 'ai-auto', 'ai-rules', 'ai-save', 'ai-reset'].forEach((id) => { $(id).disabled = !canSave; });
    $('ai-test').disabled = ai.keyFound === false || !ai.model;
    $('ai-test-out').className = 'muted';
    $('ai-test-out').textContent = ai.keyFound === false ? 'Needs the key first.' : (!ai.model ? 'Choose a model first.' : '');
    aiDirty = false;
    aiMsg(canSave ? '' : 'These cannot be saved yet: run migration 0006 in Supabase (SQL Editor), then reload this page. Until then naming uses the model from Railway.', canSave ? 'muted' : 'bad');
  }
  async function showAi() { await loadAi(); renderAi(); }
  ['ai-model', 'ai-batch', 'ai-rules'].forEach((id) => $(id).addEventListener('input', () => { aiDirty = true; }));
  $('ai-auto').addEventListener('change', () => { aiDirty = true; });
  $('ai-reset').addEventListener('click', () => { $('ai-rules').value = ai.defaultRules || ''; aiDirty = true; aiMsg('The original rules are back in the box. Press Save to keep them.'); });
  $('ai-save').addEventListener('click', async () => {
    const model = $('ai-model').value.trim(), rules = $('ai-rules').value.trim(), perBatch = Number($('ai-batch').value);
    if (!model) return aiMsg('Type the model name first.', 'bad');
    if (!Number.isInteger(perBatch) || perBatch < 1 || perBatch > 16) return aiMsg('How many at a time must be a whole number from 1 to 16.', 'bad');
    if (!rules) return aiMsg('The rules cannot be empty. Press Put the rules back for the original ones.', 'bad');
    $('ai-save').disabled = true; aiMsg('Saving…');
    try { ai = await api('/v1/atelier/ai', json('PATCH', { model, rules, per_batch: perBatch, auto: $('ai-auto').checked })); renderAi(); aiMsg('Saved.', 'good'); }
    catch (e) { aiMsg(e.message, 'bad'); }
    $('ai-save').disabled = ai.canSave === false;
  });
  $('ai-test').addEventListener('click', async () => {
    const out = $('ai-test-out');
    if (aiDirty) { out.className = 'bad'; out.textContent = 'You changed something. Press Save first: the test uses what is saved.'; return; }
    $('ai-test').disabled = true; out.className = 'muted'; out.textContent = 'Asking the AI…';
    try {
      const r = await api('/v1/atelier/ai/test', { method: 'POST' });
      const bits = [r.title, r.tags.join(', '), `${r.seconds} s`, r.tokens != null ? `${r.tokens} tokens` : '', r.cost != null ? `about $${Number(r.cost).toFixed(4)}` : '', r.model].filter(Boolean);
      out.className = 'good'; out.textContent = bits.join(' · ');
    } catch (e) { out.className = 'bad'; out.textContent = e.message; }
    $('ai-test').disabled = ai.keyFound === false || !ai.model;
  });

  // ================= categories =================
  function renderCategories() {
    const stats = new Map(categories.map((c) => [c.id, { all: 0, live: 0 }]));
    items.forEach((a) => { const s = stats.get(a.categoryId); if (s) { s.all++; if (a.status === 'live') s.live++; } });
    $('catgrid').replaceChildren(...categories.map((c) => {
      const s = stats.get(c.id), name = el('input', { type: 'text', value: c.name, maxLength: 80, ariaLabel: `Name of ${c.name}` });
      const rename = el('button', { className: 'small', textContent: 'Rename' });
      const view = el('button', { className: 'small', textContent: 'View pictures' });
      const msg = el('div', { className: 'muted', role: 'status' });
      const on = c.isPublished !== false;
      const flip = el('input', { type: 'checkbox', checked: on, role: 'switch', ariaLabel: `Published: ${c.name}` });
      const word = el('span', { textContent: on ? 'Published' : 'Not published' });
      const note = el('div', { className: 'muted', style: 'margin-top:4px;min-height:16px', textContent: on ? '' : `Its ${plural(s.all, 'picture', 'pictures')} ${s.all === 1 ? 'is' : 'are'} not in the app while this is off.` });
      flip.addEventListener('change', async () => {
        const want = flip.checked; flip.disabled = true; msg.className = 'muted'; msg.textContent = 'Saving…';
        try { Object.assign(c, await api(`/v1/atelier/categories/${c.id}`, json('PATCH', { is_published: want }))); renderStats(); renderCategories(); renderLibrary(); renderQueue(); }
        catch (e) { flip.checked = !want; flip.disabled = false; msg.className = 'bad'; msg.textContent = e.message; }
      });
      rename.addEventListener('click', async () => {
        rename.disabled = true; msg.className = 'muted'; msg.textContent = 'Saving…';
        try { Object.assign(c, await api(`/v1/atelier/categories/${c.id}`, json('PATCH', { name: name.value }))); await refresh(); }
        catch (e) { msg.className = 'bad'; msg.textContent = e.message; rename.disabled = false; }
      });
      view.addEventListener('click', () => { $('f-cat').value = c.id; $('q').value = ''; $('f-status').value = ''; libShown = SHOW_STEP; renderLibrary(); location.hash = 'library'; });
      return el('div', { className: `card${on ? '' : ' off'}` }, name, el('div', { className: 'muted', style: 'margin:8px 0', textContent: `${plural(s.all, 'picture', 'pictures')} · ${s.live} live · ${s.all - s.live} draft` }),
        el('label', { className: 'switch' }, flip, word), note, el('div', { className: 'row', style: 'margin-top:8px' }, rename, view), msg);
    }));
  }
  $('addcat').addEventListener('click', async () => {
    const name = $('newcat').value.trim(), msg = $('cat-msg');
    if (!name) return;
    msg.className = 'muted'; msg.textContent = 'Adding…';
    try { await api('/v1/atelier/categories', json('POST', { name })); $('newcat').value = ''; await refresh(); msg.className = 'good'; msg.textContent = `Added "${name}".`; }
    catch (e) { msg.className = 'bad'; msg.textContent = e.message; }
  });

  // ================= upload (files and folders) =================
  function renderUploadSettings() { fillCategorySelect($('cat'), $('cat').value || (categories[0] && categories[0].id)); }
  const tidy = (s) => s.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/\b[a-z]/g, (c) => c.toUpperCase()).slice(0, 80);
  const niceTitle = (fileName) => tidy(fileName.replace(/\.[^.]+$/, ''));
  /** The folder a picture sits in, as a category name; null for a picture that was not in a folder. */
  function folderCategory(rel) {
    const parts = rel.split('/');
    if (parts.length < 2) return null;
    const name = parts[parts.length - 2];
    return name.startsWith('.') ? null : tidy(name) || null;
  }
  const categoryNameOf = (e) => e.cat || ($('cat').selectedOptions[0] ? $('cat').selectedOptions[0].textContent : '');
  const existingCategory = (name) => categories.find((c) => c.name.toLowerCase() === name.toLowerCase());
  const isDuplicate = (e) => { const n = categoryNameOf(e).toLowerCase(), t = e.title.trim().toLowerCase(); return items.some((a) => a.title.toLowerCase() === t && a.category.toLowerCase() === n); };

  function addEntries(list) {
    for (const { file, rel } of list) {
      if (!/^image\/(jpeg|png|webp)$/.test(file.type)) { ignored++; continue; }
      const e = { id: nextId++, file, rel, cat: folderCategory(rel), title: niceTitle(file.name), url: URL.createObjectURL(file), state: 'ready', msg: '', note: '' };
      const probe = new Image();
      probe.onload = () => {
        e.note = `${probe.naturalWidth}×${probe.naturalHeight}px`;
        if (Math.max(probe.naturalWidth, probe.naturalHeight) < 1200) e.warn = `Small: ${probe.naturalWidth} x ${probe.naturalHeight} px, prints would look soft. It uploads anyway.`;
        if (file.size > 15 * 1048576) { e.state = 'error'; e.msg = 'Larger than 15 MB.'; }
        if (e.statusEl) paintStatus(e);
        updateQueueButtons();
      };
      probe.src = e.url;
      queue.push(e);
    }
    renderQueue();
  }
  function paintStatus(e) {
    e.statusEl.className = `status ${e.state === 'done' ? 'good' : e.state === 'error' ? 'bad' : 'muted'}`;
    e.statusEl.textContent = e.state === 'uploading' ? 'Uploading…' : e.msg || e.note;
    e.warnEl.textContent = e.state === 'error' ? '' : (e.warns && e.warns.length ? e.warns.join(' ') : e.warn || '');
    e.tile.style.opacity = e.state === 'done' || e.state === 'skip' ? '.6' : '1';
  }
  function renderQueue() {
    $('review').hidden = queue.length === 0;
    if (!queue.length) { $('groups').replaceChildren(); return; }
    const groups = new Map();
    queue.forEach((e) => { const n = categoryNameOf(e); if (!groups.has(n)) groups.set(n, []); groups.get(n).push(e); });
    const fresh = [...groups.keys()].filter((n) => n && !existingCategory(n)).length;
    $('review-title').textContent = `${plural(queue.length, 'picture', 'pictures')} in ${plural(groups.size, 'category', 'categories')}`;
    $('review-sub').textContent = `${fresh ? `${fresh} new ${fresh === 1 ? 'category' : 'categories'} will be created. ` : ''}${ignored ? `${plural(ignored, 'file', 'files')} ignored (not JPEG, PNG or WebP).` : ''}`;
    $('groups').replaceChildren(...[...groups].flatMap(([name, entries]) => {
      const isNew = name && !existingCategory(name);
      const key = name.toLowerCase(), have = existingCategory(name);
      const head = el('div', { className: 'group-head' }, el('h3', { textContent: name || 'No category' }), el('span', { className: 'muted', textContent: plural(entries.length, 'picture', 'pictures') }), isNew ? el('span', { className: 'badge new', textContent: 'New category' }) : '');
      if (isNew) {
        const box = el('input', { type: 'checkbox', checked: newPublish.get(key) !== false, role: 'switch', disabled: running, ariaLabel: `Publish ${name}` });
        box.addEventListener('change', () => { newPublish.set(key, box.checked); renderQueue(); });
        head.append(el('label', { className: 'switch', style: 'margin-left:auto' }, box, el('span', { textContent: box.checked ? 'Publish this category' : 'Do not publish yet' })));
      } else if (have && have.isPublished === false) {
        head.append(el('span', { className: 'muted', style: 'margin-left:auto', textContent: 'Not published: these pictures stay out of the app until you publish it.' }));
      }
      const grid = el('div', { className: 'grid tight' }, ...entries.map(renderQueued));
      return [head, grid];
    }));
    updateQueueButtons();
  }
  function renderQueued(e) {
    const title = el('input', { type: 'text', value: e.title, maxLength: 80, ariaLabel: 'Title', disabled: e.state === 'done' });
    title.addEventListener('input', () => { e.title = title.value; });
    const status = el('div', { className: 'status muted' });
    const warnEl = el('div', { className: 'status warn' });
    const remove = el('button', { className: 'small', textContent: 'Remove', disabled: running });
    const tile = el('div', { className: 'tile' }, el('img', { className: 'thumb', src: e.url, alt: '', loading: 'lazy', decoding: 'async' }), title, status, warnEl, remove);
    remove.addEventListener('click', () => { URL.revokeObjectURL(e.url); queue = queue.filter((q) => q !== e); renderQueue(); });
    e.tile = tile; e.statusEl = status; e.warnEl = warnEl; paintStatus(e);
    return tile;
  }
  function updateQueueButtons() {
    const ready = queue.filter((e) => e.state === 'ready').length, failed = queue.filter((e) => e.state === 'error' && e.tried).length;
    $('upload').disabled = running || !ready || !categories.length;
    $('upload').textContent = ready ? `Upload ${ready}` : 'Upload';
    $('retry').hidden = running || !failed; $('retry').textContent = `Retry the ${failed} that failed`;
    $('stop').hidden = !running; $('clear').disabled = running;
  }

  // choosing and dropping
  const drop = $('drop');
  $('pick-files').addEventListener('click', () => $('files').click());
  $('pick-folder').addEventListener('click', () => $('folder').click());
  $('files').addEventListener('change', (ev) => { addEntries([...ev.target.files].map((f) => ({ file: f, rel: f.webkitRelativePath || f.name }))); ev.target.value = ''; });
  $('folder').addEventListener('change', (ev) => { addEntries([...ev.target.files].map((f) => ({ file: f, rel: f.webkitRelativePath || f.name }))); ev.target.value = ''; });
  ['dragenter', 'dragover'].forEach((t) => drop.addEventListener(t, (ev) => { ev.preventDefault(); drop.classList.add('over'); }));
  ['dragleave', 'drop'].forEach((t) => drop.addEventListener(t, (ev) => { ev.preventDefault(); drop.classList.remove('over'); }));
  drop.addEventListener('drop', async (ev) => {
    // The browser only lets us see dropped folders during this event, so take the entries before waiting for anything.
    const entries = [...ev.dataTransfer.items].map((i) => (i.webkitGetAsEntry ? i.webkitGetAsEntry() : null)).filter(Boolean);
    const loose = [...ev.dataTransfer.files];
    const found = [];
    const walk = async (entry, path) => {
      if (entry.isFile) { const file = await new Promise((res, rej) => entry.file(res, rej)); found.push({ file, rel: path + entry.name }); }
      else if (entry.isDirectory) {
        const reader = entry.createReader();
        for (;;) { const batch = await new Promise((res, rej) => reader.readEntries(res, rej)); if (!batch.length) break; for (const child of batch) await walk(child, `${path}${entry.name}/`); }
      }
    };
    try { for (const entry of entries) await walk(entry, ''); } catch { /* fall back to the plain file list */ }
    addEntries(found.length ? found : loose.map((f) => ({ file: f, rel: f.name })));
  });
  $('cat').addEventListener('change', renderQueue);
  $('clear').addEventListener('click', () => { queue.forEach((e) => URL.revokeObjectURL(e.url)); queue = []; ignored = 0; $('upload-msg').textContent = ''; $('progress').hidden = true; renderQueue(); });
  $('stop').addEventListener('click', () => { stopRequested = true; $('stop').disabled = true; });
  $('upload').addEventListener('click', () => runUpload(false));
  $('retry').addEventListener('click', () => { queue.forEach((e) => { if (e.state === 'error' && e.tried) { e.state = 'ready'; e.msg = ''; e.tried = false; } }); renderQueue(); runUpload(true); });

  /** Make sure every folder name has a category, matching existing ones without regard to capital letters. */
  async function ensureCategories(names) {
    const ids = new Map(categories.map((c) => [c.name.toLowerCase(), c.id]));
    for (const name of names) {
      const key = name.toLowerCase();
      if (ids.has(key)) continue;
      try { ids.set(key, (await api('/v1/atelier/categories', json('POST', { name, is_published: newPublish.get(key) !== false }))).id); }
      catch (err) {
        if (!/already exists/i.test(err.message)) throw err;
        await loadCategories();
        const found = existingCategory(name); if (!found) throw err; ids.set(key, found.id);
      }
    }
    await loadCategories();
    return ids;
  }
  async function runUpload() {
    const msg = $('upload-msg'), bar = $('progress');
    running = true; stopRequested = false; $('stop').disabled = false; renderQueue();
    try {
      if ($('skipdupes').checked) queue.forEach((e) => { if (e.state === 'ready' && isDuplicate(e)) { e.state = 'skip'; e.msg = 'Already in the library, skipped.'; } });
      const work = queue.filter((e) => e.state === 'ready');
      msg.className = 'muted'; msg.textContent = 'Preparing categories…';
      const ids = await ensureCategories([...new Set(work.map(categoryNameOf))]);
      bar.hidden = false; bar.max = Math.max(1, work.length); bar.value = 0;
      let ok = 0, failed = 0;
      const uploadedIds = [];
      for (const [i, e] of work.entries()) {
        if (stopRequested) break;
        msg.textContent = `Uploading ${i + 1} of ${work.length}…`;
        e.state = 'uploading'; paintStatus(e);
        const form = new FormData();
        form.append('file', e.file); form.append('title', e.title); form.append('category_id', ids.get(categoryNameOf(e).toLowerCase()));
        form.append('tags', $('tags').value); form.append('creator_name', $('creator').value); form.append('publish', $('publish').checked ? 'true' : 'false'); form.append('kind', $('asexample').checked ? 'example' : 'print');
        try {
          const a = await api('/v1/atelier/artworks', { method: 'POST', body: form });
          e.state = 'done'; ok++; uploadedIds.push(a.id);
          e.warns = a.warnings || [];
          e.msg = `Saved as ${a.status === 'live' ? 'live' : 'draft'}${a.kind === 'example' ? ' example' : ''}, ${e.warns.length && !a.sizesTotal ? 'about ' : ''}${a.ratio[0]}:${a.ratio[1]}.${a.note ? ` ${a.note}` : ''}`;
        } catch (err) {
          if (err.message === 'Not staff.' || err.message === 'Session ended.') return;
          e.state = 'error'; e.tried = true; e.msg = err.message; failed++;
        }
        paintStatus(e); bar.value = i + 1;
      }
      const skipped = queue.filter((e) => e.state === 'skip').length, left = work.length - ok - failed, warned = queue.filter((e) => e.state === 'done' && e.warns && e.warns.length).length;
      msg.className = failed ? 'bad' : 'good';
      msg.textContent = `${ok} uploaded${warned ? ` (${warned} with a ▲ warning, saved anyway)` : ''}${skipped ? `, ${skipped} skipped` : ''}${failed ? `, ${failed} failed (red notes)` : ''}${left > 0 ? `, ${left} not started (stopped)` : ''}.`;
      await refresh();
      offerNaming(uploadedIds);
    } catch (err) { msg.className = 'bad'; msg.textContent = err.message; }
    finally { running = false; renderQueue(); }
  }

  // ================= start =================
  async function enter() {
    $('signin').hidden = true; $('app').hidden = false; $('who').textContent = session && session.email ? session.email : '';
    route();
    loadAi();
    try { await refresh(); } catch (e) { if (!$('app').hidden) { $('lib-msg').className = 'bad'; $('lib-msg').textContent = `Could not load: ${e.message}`; } }
  }
  if (session) enter(); else $('signin').hidden = false;
})();
