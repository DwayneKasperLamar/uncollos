// The staff page. All text from the server is put on the page with textContent, never as HTML.
(() => {
  'use strict';
  const body = document.body;
  const SUPABASE = body.dataset.supabaseUrl, ANON = body.dataset.supabaseKey;
  const SESSION_KEY = 'uncollos.atelier.session';
  const $ = (id) => document.getElementById(id);
  const el = (tag, props = {}, ...kids) => {
    const n = Object.assign(document.createElement(tag), props);
    kids.forEach((k) => n.append(k));
    return n;
  };

  let session = null;
  try { session = JSON.parse(sessionStorage.getItem(SESSION_KEY) || 'null'); } catch { session = null; }
  let categories = [];
  let queue = []; // { file, card, title, tags, status }

  // ---- signing in -------------------------------------------------------------------------
  function keep(j) {
    session = { access: j.access_token, refresh: j.refresh_token, exp: Date.now() + Math.max(60, (j.expires_in || 3600) - 60) * 1000, email: j.user && j.user.email ? j.user.email : (session && session.email) || '' };
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
  }
  async function token(grant, payload) {
    const r = await fetch(`${SUPABASE}/auth/v1/token?grant_type=${grant}`, { method: 'POST', headers: { apikey: ANON, 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error_description || j.msg || 'Sign-in failed.');
    keep(j);
  }
  function signOut(message) {
    session = null; sessionStorage.removeItem(SESSION_KEY);
    $('app').hidden = true; $('signin').hidden = false; $('signin-msg').textContent = message || '';
  }

  // ---- talking to the Uncollos server --------------------------------------------------------
  async function api(path, options = {}) {
    if (!session) throw new Error('Sign in first.');
    if (Date.now() > session.exp) {
      try { await token('refresh_token', { refresh_token: session.refresh }); } catch { signOut('Your session ended. Sign in again.'); throw new Error('Session ended.'); }
    }
    const headers = Object.assign({ Authorization: `Bearer ${session.access}` }, options.headers || {});
    const r = await fetch(path, Object.assign({}, options, { headers }));
    if (r.status === 404 && path.startsWith('/v1/atelier')) { signOut('This account is not set up as staff, or the session ended.'); throw new Error('Not staff.'); }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(typeof j.detail === 'string' ? j.detail : (Array.isArray(j.detail) && j.detail[0] && j.detail[0].msg) || `Something went wrong (${r.status}).`);
    return j;
  }
  const json = (method, data) => ({ method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });

  // ---- categories -----------------------------------------------------------------------------
  function fillCategorySelect(select, selected) {
    select.replaceChildren(...categories.map((c) => el('option', { value: c.id, textContent: c.name, selected: c.id === selected })));
  }
  async function loadCategories() {
    categories = await api('/v1/atelier/categories');
    fillCategorySelect($('cat'), $('cat').value);
    updateUploadButton();
  }
  $('addcat').addEventListener('click', async () => {
    const name = $('newcat').value.trim();
    if (!name) return;
    try {
      const made = await api('/v1/atelier/categories', json('POST', { name }));
      $('newcat').value = '';
      await loadCategories();
      $('cat').value = made.id;
    } catch (e) { $('upload-msg').className = 'bad'; $('upload-msg').textContent = e.message; }
  });

  // ---- upload queue -----------------------------------------------------------------------------
  const drop = $('drop'), fileInput = $('files');
  drop.addEventListener('click', () => fileInput.click());
  drop.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fileInput.click(); } });
  ['dragenter', 'dragover'].forEach((t) => drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.add('over'); }));
  ['dragleave', 'drop'].forEach((t) => drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.remove('over'); }));
  drop.addEventListener('drop', (e) => addFiles(e.dataTransfer.files));
  fileInput.addEventListener('change', () => { addFiles(fileInput.files); fileInput.value = ''; });

  const niceTitle = (name) => name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/\b\w/g, (c) => c.toUpperCase()).slice(0, 80);

  function addFiles(list) {
    for (const file of list) {
      if (!/^image\/(jpeg|png|webp)$/.test(file.type)) continue;
      const url = URL.createObjectURL(file);
      const img = el('img', { className: 'thumb', src: url, alt: '' });
      const title = el('input', { type: 'text', value: niceTitle(file.name), maxLength: 80, ariaLabel: 'Title' });
      const tags = el('input', { type: 'text', placeholder: 'tags, separated by commas', ariaLabel: 'Tags' });
      const status = el('div', { className: 'muted', textContent: `${(file.size / 1048576).toFixed(1)} MB` });
      const remove = el('button', { textContent: 'Remove' });
      const card = el('div', { className: 'card' }, img, el('label', { textContent: 'Title' }), title, el('label', { textContent: 'Tags' }), tags, status, remove);
      const entry = { file, card, title, tags, status, done: false };
      img.addEventListener('load', () => { status.textContent = `${img.naturalWidth} x ${img.naturalHeight} px, ${(file.size / 1048576).toFixed(1)} MB`; });
      remove.addEventListener('click', () => { URL.revokeObjectURL(url); card.remove(); queue = queue.filter((q) => q !== entry); updateUploadButton(); });
      queue.push(entry); $('queue').append(card);
    }
    updateUploadButton();
  }
  function updateUploadButton() { $('upload').disabled = !(queue.some((q) => !q.done) && categories.length); }

  $('upload').addEventListener('click', async () => {
    const button = $('upload'); button.disabled = true;
    const msg = $('upload-msg'); msg.className = 'muted'; msg.textContent = 'Uploading…';
    let ok = 0, failed = 0;
    for (const q of queue.filter((x) => !x.done)) {
      q.status.className = 'muted'; q.status.textContent = 'Uploading…';
      const form = new FormData();
      form.append('file', q.file); form.append('title', q.title.value); form.append('category_id', $('cat').value);
      form.append('tags', q.tags.value); form.append('creator_name', $('creator').value); form.append('publish', $('publish').checked ? 'true' : 'false');
      try {
        const a = await api('/v1/atelier/artworks', { method: 'POST', body: form });
        q.done = true; ok++;
        const sharp = a.sizesTotal ? ` Sharp at ${a.sizesSharp} of ${a.sizesTotal} sizes (up to ${a.maxSharpCm[0]} x ${a.maxSharpCm[1]} cm).` : '';
        q.status.className = 'good'; q.status.textContent = `Saved as ${a.status === 'live' ? 'live' : 'draft'}, shape ${a.ratio[0]}:${a.ratio[1]}.${sharp}`;
        q.title.disabled = q.tags.disabled = true;
      } catch (e) {
        failed++; q.status.className = 'bad'; q.status.textContent = e.message;
      }
    }
    msg.className = failed ? 'bad' : 'good';
    msg.textContent = `${ok} uploaded${failed ? `, ${failed} need attention (see the red notes)` : ''}.`;
    updateUploadButton();
    if (ok) loadLibrary();
  });

  // ---- library ------------------------------------------------------------------------------------
  async function loadLibrary() {
    const lib = $('library'), note = $('lib-msg');
    try {
      const items = await api('/v1/atelier/artworks');
      $('count').textContent = `(${items.length})`;
      note.textContent = items.length ? '' : 'Nothing here yet.';
      lib.replaceChildren(...items.map(renderItem));
    } catch (e) { note.className = 'bad'; note.textContent = e.message; }
  }
  function renderItem(a) {
    const thumb = a.imageUrl ? el('img', { className: 'thumb', src: a.imageUrl, alt: a.title, loading: 'lazy' })
      : el('div', { className: 'thumb muted', textContent: 'Sample picture drawn on the phone', style: 'display:flex;align-items:center;justify-content:center;text-align:center;padding:8px' });
    const badge = el('span', { className: `badge ${a.status === 'live' ? 'live' : ''}`, textContent: a.status === 'live' ? 'Live' : 'Draft' });
    const title = el('input', { type: 'text', value: a.title, maxLength: 80, ariaLabel: 'Title' });
    const cat = el('select', { ariaLabel: 'Category' }); fillCategorySelect(cat, a.categoryId);
    const tags = el('input', { type: 'text', value: a.tags.join(', '), ariaLabel: 'Tags' });
    const info = el('div', { className: 'muted', textContent: `${a.ratio[0]}:${a.ratio[1]}${a.widthPx ? `, ${a.widthPx} x ${a.heightPx} px` : ''}, ${a.creatorName}` });
    const msg = el('div', { className: 'muted', role: 'status' });
    const save = el('button', { textContent: 'Save' });
    const toggle = el('button', { className: a.status === 'live' ? '' : 'primary', textContent: a.status === 'live' ? 'Hide from app' : 'Show in app' });
    const run = async (change, doneText) => {
      save.disabled = toggle.disabled = true; msg.className = 'muted'; msg.textContent = 'Saving…';
      try { await api(`/v1/atelier/artworks/${a.id}`, json('PATCH', change)); msg.className = 'good'; msg.textContent = doneText; if (change.status) loadLibrary(); }
      catch (e) { msg.className = 'bad'; msg.textContent = e.message; }
      save.disabled = toggle.disabled = false;
    };
    save.addEventListener('click', () => run({ title: title.value, category_id: cat.value, tags: tags.value.split(',') }, 'Saved.'));
    toggle.addEventListener('click', () => run({ status: a.status === 'live' ? 'draft' : 'live' }, 'Done.'));
    return el('div', { className: 'card' }, thumb, el('div', {}, badge), title, cat, tags, info, el('div', { className: 'row' }, save, toggle), msg);
  }

  // ---- start ---------------------------------------------------------------------------------------
  $('signin-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = $('signin-btn'); btn.disabled = true; $('signin-msg').textContent = '';
    try { await token('password', { email: $('email').value.trim(), password: $('password').value }); $('password').value = ''; await enter(); }
    catch (err) { $('signin-msg').textContent = err.message; }
    btn.disabled = false;
  });
  $('signout').addEventListener('click', () => signOut(''));

  async function enter() {
    $('signin').hidden = true; $('app').hidden = false; $('who').textContent = session && session.email ? session.email : '';
    // loadLibrary() reports its own problems. If categories fail, say so where the upload form is.
    loadLibrary();
    try { await loadCategories(); } catch (e) { if (!$('app').hidden) { $('upload-msg').className = 'bad'; $('upload-msg').textContent = `Could not load categories: ${e.message}`; } }
  }
  if (session) enter(); else $('signin').hidden = false;
})();
