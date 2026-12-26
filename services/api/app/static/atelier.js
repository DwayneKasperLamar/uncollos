// The Atelier (staff page). Anything that came from the server or from a file name is put on the page with
// textContent, never as HTML.
(() => {
  'use strict';
  const body = document.body;
  const SUPABASE = body.dataset.supabaseUrl, ANON = body.dataset.supabaseKey;
  const SESSION_KEY = 'uncollos.atelier.session';
  let drawProducts = () => {};  // set by the Products page, redrawn when the art finishes loading
  const VIEWS = ['overview', 'homepage', 'website', 'messages', 'upload', 'library', 'categories', 'prices', 'unpriced', 'frames', 'shipping', 'events', 'videos', 'furniture', '3d', 'orders', 'users', 'email', 'notifications', 'stores', 'creators', 'claims', 'memes', 'albumsales', 'logs', 'studio', 'products'];
  const PAGE = 200, SHOW_STEP = 120;
  const $ = (id) => document.getElementById(id);
  const el = (tag, props = {}, ...kids) => {
    const n = Object.assign(document.createElement(tag), props);
    kids.forEach((k) => n.append(k));
    return n;
  };
  const json = (method, data) => ({ method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;


  // ================= the menu: one list, drawn as the sidebar (computer) and the More menu (phone) =================
  // Icons are fixed drawings written here (never text from the server), so they are put in as SVG markup.
  const ICONS = {
    grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
    folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
    box: '<path d="M21 8l-9-5-9 5 9 5 9-5z"/><path d="M3 8v8l9 5 9-5V8"/><path d="M12 13v8"/>',
    window: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18"/><path d="M9 20V9"/>',
    cart: '<circle cx="9" cy="20" r="1.4"/><circle cx="18" cy="20" r="1.4"/><path d="M2 3h3l2.6 12.4a2 2 0 0 0 2 1.6h8.8a2 2 0 0 0 2-1.6L22 7H6"/>',
    megaphone: '<path d="M3 11v2a1 1 0 0 0 1 1h2l5 4V6L6 10H4a1 1 0 0 0-1 1z"/><path d="M15 9a4 4 0 0 1 0 6"/><path d="M18 6a8 8 0 0 1 0 12"/>',
    users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7"/><path d="M21.5 20a6.5 6.5 0 0 0-4-6"/>',
    cog: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9 7 7M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1"/>',
    image: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-9 9"/>',
    chair: '<path d="M6 10V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v5"/><path d="M4 10h16v5H4z"/><path d="M6 15v5M18 15v5"/>',
    smile: '<circle cx="12" cy="12" r="9"/><path d="M8 14a5 5 0 0 0 8 0"/><path d="M9 9.5h.01M15 9.5h.01"/>',
    film: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 4v16M17 4v16M3 9h4M3 15h4M17 9h4M17 15h4"/>',
    frame: '<rect x="3" y="3" width="18" height="18" rx="1"/><rect x="7" y="7" width="10" height="10"/>',
    spark: '<path d="M10 3.5l1.9 5.1L17 10.5l-5.1 1.9L10 17.5l-1.9-5.1L3 10.5l5.1-1.9z"/><path d="M18.5 14v6M15.5 17h6"/>',
    flask: '<path d="M9 3h6M10 3v6L4.5 18.5A1.6 1.6 0 0 0 5.9 21h12.2a1.6 1.6 0 0 0 1.4-2.5L14 9V3"/><path d="M7.5 15h9"/>',
    tag: '<path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z"/><circle cx="7.5" cy="7.5" r="1.5"/>',
  };
  function icon(name, size = 20) {
    const box = el('span', { className: 'ico', style: `width:${size}px;height:${size}px` });
    box.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ''}</svg>`;
    return box;
  }
  const NAV = [
    { label: 'Overview', icon: 'grid', view: 'overview' },
    { label: 'Products', icon: 'box', links: [['products', 'All products'], ['upload', 'Upload'], ['library', 'Art pieces', 'side-count'], ['categories', 'Art folders'], ['furniture', 'Furniture'], ['frames', 'Frames'], ['memes', 'Memes'], ['prices', 'Prices and sizes'], ['unpriced', 'Unpriced', 'side-unpriced']] },
    { label: 'Content', icon: 'window', links: [['homepage', 'App Home page'], ['website', 'Website'], ['events', 'Events'], ['videos', 'Videos']] },
    { label: 'Sales', icon: 'cart', links: [['orders', 'Orders'], ['shipping', 'Shipping'], ['stores', 'Partner stores', 'side-stores'], ['albumsales', 'Album sales', 'side-albums']] },
    { label: 'Marketing', icon: 'megaphone', links: [['messages', 'Messages', 'side-messages'], ['email', 'Email'], ['notifications', 'Notifications']] },
    { label: 'People', icon: 'users', links: [['users', 'Users'], ['creators', 'Creators', 'side-creators'], ['claims', 'Claims', 'side-claims'], ['logs', 'Logs']] },
    { label: 'Studio', icon: 'spark', links: [['studio', 'AI studio'], ['3d', 'Lab: 3D frame']] },
  ];
  const navLink = ([view, label, count]) => el('a', { href: `#${view}` }, el('span', { textContent: label }), ...(count ? [el('em', { className: count })] : []));
  (function drawMenus() {
    const side = $('side-nav'), phone = $('more');
    NAV.forEach((g) => {
      if (g.view) {
        const a = el('a', { className: 'ng-head', href: `#${g.view}` }, icon(g.icon), el('span', { textContent: g.label }));
        a.dataset.view = g.view; side.append(a); return;
      }
      const head = el('button', { type: 'button', className: 'ng-head', ariaExpanded: 'false' }, icon(g.icon), el('span', { textContent: g.label }), el('i', { className: 'flag' }), el('span', { className: 'chev', textContent: '›' }));
      const links = el('div', { className: 'ng-links' }, ...g.links.map((l) => { const a = navLink(l); a.dataset.view = l[0]; return a; }));
      const group = el('div', { className: 'ng' }, head, links);
      head.addEventListener('click', () => { const open = !group.classList.contains('open'); group.classList.toggle('open', open); head.setAttribute('aria-expanded', String(open)); });
      side.append(group);
      phone.append(el('h4', { textContent: g.label }), ...g.links.filter(([v]) => !['upload', 'products', 'orders'].includes(v)).map((l) => { const a = navLink(l); a.dataset.view = l[0]; return a; }));
    });
  })();
  /** Opens the group the page belongs to (and closes the others), so the menu stays short. */
  function markNav(view) {
    document.querySelectorAll('#side-nav .ng').forEach((g) => {
      const here = !!g.querySelector(`[data-view="${view}"]`);
      g.classList.toggle('here', here); g.classList.toggle('open', here);
      g.querySelector('.ng-head').setAttribute('aria-expanded', String(here));
    });
    if ($('side').contains(document.activeElement)) document.activeElement.blur();  // let the sidebar fold away once the mouse leaves
  }

  // Light or dark: follows the computer until someone presses the Theme button; the choice is kept in this browser.
  const THEME_KEY = 'uncollos.atelier.theme', THEMES = ['auto', 'light', 'dark'];
  function applyTheme(t) {
    if (t === 'auto') delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = t;
    document.querySelectorAll('.theme-btn').forEach((b) => { b.textContent = `Theme: ${t[0].toUpperCase()}${t.slice(1)}`; });
  }
  let theme = 'auto';
  try { const kept = localStorage.getItem(THEME_KEY); if (THEMES.includes(kept)) theme = kept; } catch { /* storage blocked: follow the computer */ }
  applyTheme(theme);
  document.querySelectorAll('.theme-btn').forEach((b) => b.addEventListener('click', () => {
    theme = THEMES[(THEMES.indexOf(theme) + 1) % THEMES.length];
    try { localStorage.setItem(THEME_KEY, theme); } catch { /* not kept, still applied */ }
    applyTheme(theme);
  }));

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
  // Google: the sign-in service sends the browser to Google and back to this page with the keys after the "#".
  $('google-btn').addEventListener('click', () => {
    location.href = `${SUPABASE}/auth/v1/authorize?provider=google&redirect_to=${encodeURIComponent(location.origin + location.pathname)}`;
  });
  async function finishGoogle() {
    const back = new URLSearchParams(location.hash.replace(/^#/, '')), asked = new URLSearchParams(location.search);
    const problem = back.get('error_description') || asked.get('error_description');
    if (!back.get('access_token') && !problem) return false;
    history.replaceState(null, '', location.pathname);  // the keys must not stay in the address bar
    if (problem) { $('signin').hidden = false; $('signin-msg').textContent = problem.replace(/\+/g, ' '); return true; }
    try {
      const who = await fetch(`${SUPABASE}/auth/v1/user`, { headers: { apikey: ANON, Authorization: `Bearer ${back.get('access_token')}` } });
      const user = await who.json().catch(() => ({}));
      keep({ access_token: back.get('access_token'), refresh_token: back.get('refresh_token'), expires_in: Number(back.get('expires_in')) || 3600, user });
      await enter();
    } catch { showSignIn('Google sign-in did not finish. Try again.'); }
    return true;
  }
  $('signout').addEventListener('click', () => showSignIn(''));
  $('signout-side').addEventListener('click', () => showSignIn(''));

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
  function currentView() { const v = location.hash.slice(1); return v === 'ai' ? 'upload' : VIEWS.includes(v) ? v : 'overview'; }  // #ai was the old settings page: it now lives in Upload
  function route() {
    const v = currentView();
    VIEWS.forEach((n) => { $(`view-${n}`).hidden = n !== v; });
    closeMore(); if (typeof closePanel === 'function') closePanel();
    document.querySelectorAll('[data-view]').forEach((a) => { if (a.dataset.view === v) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    markNav(v);
    if (v === 'products') showProducts();
    if (v === 'upload') showAi();
    if (v === 'homepage') showHome();
    if (v === 'website') showWebsite();
    if (v === 'messages') showMessages();
    if (v === 'prices') showPrices();
    if (v === 'unpriced') showUnpriced();
    if (v === 'frames') showFrames();
    if (v === 'shipping') { showShipping(); showPickup(); }
    if (v === 'notifications') showNotifications();
    if (v === 'events') showEvents();
    if (v === 'videos') showVideos();
    if (v === 'users') showUsers();
    if (v === 'orders') showOrders();
    if (v === 'stores') showStores();
    if (v === 'creators') showCreators();
    if (v === 'claims') showClaims();
    if (v === 'memes') showMemes();
    if (v === 'email') showEmail();
    if (v === 'studio') showStudio();
    if (v === 'albumsales') showAlbumSales();
    if (v === 'logs') showLogs();
    if (v === 'furniture') showFurniture();
    if (v === '3d') show3d();
    if (v === 'overview') renderReport();
    window.scrollTo(0, 0);
  }
  window.addEventListener('hashchange', route);
  // "More" holds the pages that are not built yet (greyed, marked Soon).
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
    document.querySelectorAll('.side-count').forEach((n) => { n.textContent = items.length ? String(items.length) : ''; });
    renderStats(); renderLatest(); renderLibraryFilters(); renderLibrary(); renderCategories(); renderUploadSettings(); renderQueue(); renderReport(); if (!$('view-videos').hidden && videoList.length) renderVideos(); if (!$('view-3d').hidden && d3.frames) fillPictures(); if (openId) refreshPanelRow(); if (!$('view-products').hidden) drawProducts();
  }

  // ================= overview =================
  const inApp = (a) => a.kind === 'print' && a.status === 'live' && a.priced !== false && !catOff(a);
  const unpricedItems = () => items.filter((a) => a.kind === 'print' && a.priced === false);
  function renderStats() {
    const prints = items.filter((a) => a.kind === 'print'), draftN = items.filter((a) => a.status !== 'live').length, noPrice = unpricedItems().length, needs = items.filter((a) => a.needsName).length;
    const cards = [['Pictures', items.length], ['In the app', items.filter(inApp).length], ['Drafts (hidden)', draftN], ['Without a price', noPrice], ['Need a name', needs]];
    $('stats').replaceChildren(...cards.map(([label, n], i) => el('div', { className: 'stat' }, el('b', { textContent: String(n), style: i === 3 && n ? 'color:var(--accent)' : '' }), el('span', { className: 'muted', textContent: label }))));
    document.querySelectorAll('.side-unpriced').forEach((n) => { n.textContent = noPrice ? String(noPrice) : ''; });
    const todo = [];
    const add = (text, label, go) => todo.push(el('div', { className: 'todo' }, el('span', { textContent: text }), (() => { const b = el('button', { className: 'small', textContent: label }); b.addEventListener('click', go); return b; })()));
    if (noPrice) add(`${plural(noPrice, 'picture has', 'pictures have')} no price yet, so the app does not show ${noPrice === 1 ? 'it' : 'them'}.`, 'Set prices', () => { location.hash = 'prices'; });
    if (needs) add(`${plural(needs, 'picture still has', 'pictures still have')} a file name as its title.`, 'Name with AI', () => openFolderView('', 'needsname'));
    if (draftN) add(`${plural(draftN, 'draft is', 'drafts are')} switched off, so not in the app.`, 'Review', () => openFolderView('', 'draft'));
    const flagged = items.filter((a) => a.warnings && a.warnings.length).length;
    if (flagged) add(`${plural(flagged, 'picture has', 'pictures have')} a print warning (too small to print sharply at some size).`, 'Show them', () => openFolderView('', 'warn'));
    if (!todo.length) todo.push(el('div', { className: 'todo muted', textContent: items.length ? 'Nothing needs you right now.' : 'Nothing uploaded yet. Start with Upload.' }));
    $('todo').replaceChildren(...todo);
  }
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
    const byStatus = (a) => (s === 'warn' ? !!(a.warnings && a.warnings.length) : s === 'example' ? a.kind === 'example' : s === 'needsname' ? !!a.needsName : s === 'nopriced' ? a.kind === 'print' && a.priced === false : s === 'framed' ? a.kind === 'print' && !!a.framed : s === 'unframed' ? a.kind === 'print' && !a.framed : s === 'noplain' ? a.kind === 'print' && !!a.framed && !a.plainUrl : a.status === s);
    return items.filter((a) => (!c || a.categoryId === c) && (!s || byStatus(a)) && (!q || `${a.title} ${a.tags.join(' ')}`.toLowerCase().includes(q)));
  }
  ['q', 'f-cat', 'f-status'].forEach((id) => $(id).addEventListener('input', () => { libShown = SHOW_STEP; renderLibrary(); }));

  function updateBulk() {
    if (selected.size === 0) $('price-bulk').hidden = true;
    $('bulk').hidden = selected.size === 0;
    $('bulk-count').textContent = `${selected.size} selected`;
  }
  // The Library opens on folders (one per category). Opening a folder, or following a link such as "Show them", shows pictures.
  // Levels: root (Art pieces, Furniture, Memes) > art (one folder per category) > inside a category; root > furniture (one folder per kind) > fkind.
  let libInside = false, libLevel = 'art', libKind = '';  // the top level is the Products page
  function openFolderView(catId, status) {
    $('f-cat').value = catId || ''; $('q').value = ''; $('f-status').value = status || ''; libShown = SHOW_STEP; libInside = true; libLevel = 'art'; renderLibrary(); location.hash = 'library';
  }
  function goLib(level, kind) { if (level === 'root') { location.hash = 'products'; return; } libInside = false; libLevel = level; libKind = kind || ''; selected.clear(); closePanel(); renderLibrary(); location.hash = 'library'; window.scrollTo(0, 0); }
  function closeFolders() {
    libInside = false; libLevel = 'art'; selected.clear(); $('f-cat').value = ''; $('q').value = ''; $('f-status').value = ''; libShown = SHOW_STEP; closePanel(); renderLibrary();
  }
  document.querySelectorAll('[data-view="library"]').forEach((a) => a.addEventListener('click', closeFolders));
  $('lib-back').addEventListener('click', closeFolders);
  $('lib-add').addEventListener('click', () => { if ($('f-cat').value) $('cat').value = $('f-cat').value; location.hash = 'upload'; });
  const small = (url) => (/res\.cloudinary\.com\/.+\/upload\//.test(url) ? url.replace('/upload/', '/upload/w_240,c_limit,q_auto,f_auto/') : url);
  function renderFolders() {
    const by = new Map(categories.map((c) => [c.id, { all: 0, unpriced: 0, needs: 0, covers: [] }]));
    items.forEach((a) => { const f = by.get(a.categoryId); if (!f) return; f.all++; if (a.kind === 'print' && a.priced === false) f.unpriced++; if (a.needsName) f.needs++; if (a.imageUrl && f.covers.length < 4) f.covers.push(a.imageUrl); });
    $('lib-title').textContent = 'Art pieces';
    $('lib-count').textContent = `${plural(categories.length, 'folder', 'folders')} · ${plural(items.length, 'picture', 'pictures')}`;
    const cards = categories.map((c, i) => {
      const f = by.get(c.id), on = c.isPublished !== false;
      const flip = el('input', { type: 'checkbox', checked: on, role: 'switch', ariaLabel: `Published: ${c.name}` });
      flip.addEventListener('change', async () => {
        const want = flip.checked; flip.disabled = true;
        try { Object.assign(c, await api(`/v1/atelier/categories/${c.id}`, json('PATCH', { is_published: want }))); renderStats(); renderCategories(); renderLibrary(); renderQueue(); }
        catch (e) { flip.checked = !want; flip.disabled = false; $('lib-msg').className = 'bad'; $('lib-msg').textContent = e.message; }
      });
      const del = el('button', { type: 'button', className: 'small', textContent: 'Delete', style: 'color:var(--bad)' });
      del.addEventListener('click', () => deleteFolder(c, (t, k) => { $('lib-msg').className = k; $('lib-msg').textContent = t; }));
      const notes = [on ? '' : 'not published', f.unpriced ? (f.unpriced === f.all ? 'all unpriced' : `${f.unpriced} unpriced`) : '', f.needs ? `${f.needs} to name` : ''].filter(Boolean).join(' · ');
      return el('div', { className: 'fwrap' },
        folderEl({ title: c.name, sub: plural(f.all, 'picture', 'pictures'), covers: f.covers.map(small), index: i, off: !on, tag: f.unpriced ? `${f.unpriced} no price` : '', onOpen: () => openFolderView(c.id, '') }),
        el('div', { className: 'factions' }, el('label', { className: 'switch', title: on ? 'In the app' : 'Not in the app' }, flip, el('span', { className: 'muted', textContent: notes || 'In the app' })), del));
    });
    const add = el('button', { type: 'button', className: 'folder new' }, el('b', { className: 'plus', textContent: '+' }), el('b', { textContent: 'New art folder' }), el('span', { className: 'muted', textContent: 'Opens Upload' }));
    add.addEventListener('click', () => { setUpKind('art'); location.hash = 'upload'; });
    $('foldergrid').replaceChildren(...cards, el('div', { className: 'fwrap' }, add));
  }
  function renderLibrary() {
    $('folders').hidden = libInside || libLevel === 'fkind'; $('lib-inside').hidden = !libInside; $('lib-furn').hidden = libInside || libLevel !== 'fkind';
    $('lib-back').hidden = true; $('lib-seg').hidden = !libInside; $('plain-open').hidden = !(libInside || libLevel === 'art');
    drawCrumbs();
    if (!libInside) {
      $('lib-add').hidden = true;
      if (libLevel === 'art') renderFolders(); else if (libLevel === 'furniture') renderFurnKinds(); else if (libLevel === 'fkind') renderFurnPieces(); else renderLibRoot();
      return;
    }
    const folder = categories.find((c) => c.id === $('f-cat').value);
    $('lib-title').textContent = folder ? folder.name : 'Library'; $('lib-add').hidden = !folder;
    const list = filtered(), shown = list.slice(0, libShown);
    $('lib-count').textContent = `${plural(list.length, 'picture', 'pictures')}${list.length !== items.length ? ` of ${items.length}` : ''}`;
    $('lib-empty').hidden = list.length > 0;
    $('library-list').hidden = libMode !== 'list'; $('library').hidden = libMode !== 'grid';
    const tiles = libMode === 'grid' ? shown.map(renderTile) : renderRows(shown);
    if (list.length > shown.length) {
      const more = el('button', { textContent: `Show ${Math.min(SHOW_STEP, list.length - shown.length)} more (${list.length - shown.length} hidden)` });
      more.addEventListener('click', () => { libShown += SHOW_STEP; renderLibrary(); });
      tiles.push(el('div', { style: 'display:flex;align-items:center;justify-content:center;min-height:80px' }, more));
    }
    (libMode === 'grid' ? $('library') : $('library-list')).replaceChildren(...tiles);
    updateBulk();
  }
  // ---- list view: one row per picture; click a title to rename it, click the rest of the row to open its panel ----
  let libMode = 'list', openId = null;
  const money = (n) => `₦${Number(n).toLocaleString('en-NG')}`;
  $('mode-list').addEventListener('click', () => setMode('list'));
  $('mode-grid').addEventListener('click', () => setMode('grid'));
  function setMode(m) { libMode = m; $('mode-list').setAttribute('aria-pressed', String(m === 'list')); $('mode-grid').setAttribute('aria-pressed', String(m === 'grid')); renderLibrary(); }
  const priceCell = (a) => (a.kind === 'example' ? el('span', { className: 'cell-muted hide-small', textContent: 'example' }) : a.priced === false ? el('span', { className: 'warn hide-small', style: 'font-size:12px', textContent: 'no price' }) : el('span', { className: 'cell-muted hide-small', textContent: a.fromPrice != null ? `from ${money(a.fromPrice)}` : '' }));
  function renderRow(a) {
    const pick = el('input', { type: 'checkbox', checked: selected.has(a.id), ariaLabel: `Select ${a.title}`, style: 'width:18px;height:18px;accent-color:var(--accent)' });
    const thumb = a.imageUrl ? el('img', { className: 'thumb2', src: a.imageUrl, alt: '', loading: 'lazy', decoding: 'async' }) : el('div', { className: 'thumb2' });
    const title = el('input', { type: 'text', value: a.title, maxLength: 80, ariaLabel: 'Title (press Enter to save)' });
    const cat = el('select', { ariaLabel: 'Category', className: 'hide-small' }); fillCategorySelect(cat, a.categoryId);
    const live = el('input', { type: 'checkbox', checked: a.status === 'live', role: 'switch', ariaLabel: a.status === 'live' ? `${a.title} is in the app (press to hide)` : `${a.title} is hidden (press to show)` });
    const sw = el('label', { className: 'switch', title: a.status === 'live' ? 'In the app' : 'Hidden' }, live);
    const row = el('div', { className: `lrow${selected.has(a.id) ? ' pick' : ''}${openId === a.id ? ' open' : ''}` }, pick, thumb, title, cat,
      el('span', { className: 'hide-narrow' }, a.kind === 'example' ? el('span', { className: 'badge', textContent: 'Example' }) : el('span', { className: 'badge', textContent: a.framed ? (a.plainUrl ? 'Framed + plain' : 'Framed') : 'Unframed' })),
      priceCell(a), el('span', { className: 'cell-muted hide-narrow', textContent: a.code || '' }), sw);
    row.dataset.id = a.id;
    const save = async (change) => {
      row.classList.add('pending'); $('lib-msg').className = 'muted'; $('lib-msg').textContent = 'Saving…';
      try { Object.assign(a, await api(`/v1/atelier/artworks/${a.id}`, json('PATCH', change))); $('lib-msg').className = 'good'; $('lib-msg').textContent = 'Saved.'; renderStats(); renderCategories(); renderLatest(); }
      catch (e) { $('lib-msg').className = 'bad'; $('lib-msg').textContent = e.message; title.value = a.title; fillCategorySelect(cat, a.categoryId); live.checked = a.status === 'live'; }
      row.classList.remove('pending');
    };
    title.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); title.blur(); } if (ev.key === 'Escape') { title.value = a.title; title.blur(); } });
    title.addEventListener('blur', () => { const t = title.value.trim(); if (t && t !== a.title) save({ title: t }); else title.value = a.title; });
    cat.addEventListener('change', () => save({ category_id: cat.value }));
    live.addEventListener('change', async () => { await save({ status: live.checked ? 'live' : 'draft' }); });
    pick.addEventListener('change', () => { if (pick.checked) selected.add(a.id); else selected.delete(a.id); row.classList.toggle('pick', pick.checked); updateBulk(); });
    row.addEventListener('click', (ev) => { if (ev.target.closest('input, select, label, button')) return; openPanel(a.id); });
    return row;
  }
  function renderRows(shown) {
    const head = el('div', { className: 'lhead' }, el('span'), el('span'), el('span', { textContent: 'Title' }), el('span', { className: 'hide-small', textContent: 'Category' }), el('span', { className: 'hide-narrow', textContent: 'Kind' }), el('span', { className: 'hide-small', textContent: 'Price' }), el('span', { className: 'hide-narrow', textContent: 'Code' }), el('span', { textContent: 'In app' }));
    return [head, ...shown.map(renderRow)];
  }

  // ---- the side panel for one picture ----
  // ---- deleting for good (asks first; switching a picture off is the gentler way) ----
  async function deletePictures(ids, note) {
    let gone = 0, reason = '';
    for (const id of ids) {
      note(`Deleting ${gone + 1} of ${ids.length}…`, 'muted');
      try { await api(`/v1/atelier/artworks/${id}`, { method: 'DELETE' }); gone++; items = items.filter((x) => x.id !== id); selected.delete(id); if (openId === id) closePanel(); }
      catch (e) { reason = e.message; if (e.message === 'Not staff.' || e.message === 'Session ended.') break; }
    }
    renderAll();
    return { gone, failed: ids.length - gone, reason };
  }
  async function deleteFolder(c, note) {
    const n = items.filter((a) => a.categoryId === c.id).length;
    const ask = n ? `Delete the folder "${c.name}" AND its ${plural(n, 'picture', 'pictures')} for good? The pictures leave the app and their files are removed. This cannot be undone.` : `Delete the empty folder "${c.name}"?`;
    if (!confirm(ask)) return;
    note('Deleting…', 'muted');
    try { await api(`/v1/atelier/categories/${c.id}${n ? '?with_pictures=true' : ''}`, { method: 'DELETE' }); await refresh(); note(`Deleted "${c.name}".`, 'good'); }
    catch (e) { note(e.message, 'bad'); }
  }
  const panel = $('panel');
  function closePanel() { openId = null; panel.hidden = true; document.querySelectorAll('.lrow.open').forEach((r) => r.classList.remove('open')); }
  function refreshPanelRow() { if (!openId) return; const a = items.find((x) => x.id === openId); if (!a) closePanel(); }
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && openId && !e.target.closest('input')) closePanel(); });
  async function openPanel(id) {
    const a = items.find((x) => x.id === id); if (!a) return;
    openId = id; panel.hidden = false;
    document.querySelectorAll('.lrow').forEach((r) => r.classList.toggle('open', r.dataset.id === id));
    const close = el('button', { className: 'small', textContent: 'Close' }); close.addEventListener('click', closePanel);
    const framed = el('input', { type: 'checkbox', checked: !!a.framed, role: 'switch', disabled: a.kind === 'example' });
    const live = el('input', { type: 'checkbox', checked: a.status === 'live', role: 'switch' });
    const tags = el('input', { type: 'text', value: a.tags.join(', '), placeholder: 'tags, separated by commas', ariaLabel: 'Tags' });
    const msg = el('div', { className: 'muted', role: 'status', style: 'min-height:18px' });
    const prices = el('div', { style: 'display:grid;gap:8px' }, el('span', { className: 'muted', textContent: 'Loading prices…' }));
    const patch = async (change, note) => {
      msg.className = 'muted'; msg.textContent = 'Saving…';
      try { Object.assign(a, await api(`/v1/atelier/artworks/${a.id}`, json('PATCH', change))); msg.className = 'good'; msg.textContent = note; renderStats(); renderLibraryKeepScroll(); if ('framed' in change) loadPicturePrices(a, prices, msg); }
      catch (e) { msg.className = 'bad'; msg.textContent = e.message; framed.checked = !!a.framed; live.checked = a.status === 'live'; }
    };
    framed.addEventListener('change', () => patch({ framed: framed.checked }, framed.checked ? 'Marked as already framed. It now uses the framed price list.' : 'Marked as unframed. It now uses the unframed price list.'));
    live.addEventListener('change', () => patch({ status: live.checked ? 'live' : 'draft' }, live.checked ? 'In the app (if it has a price).' : 'Hidden from the app.'));
    tags.addEventListener('change', () => patch({ tags: tags.value.split(',') }, 'Tags saved.'));
    const del = el('button', { className: 'small', textContent: 'Delete this picture', style: 'justify-self:start;color:var(--bad)' });
    del.addEventListener('click', async () => {
      if (!confirm(`Delete "${a.title}" for good? Its file, prices and extra pictures go too. To keep it, switch it off (In the app) instead.`)) return;
      del.disabled = true; const r = await deletePictures([a.id], (t, k) => { msg.className = k; msg.textContent = t; });
      if (r.failed) { del.disabled = false; msg.className = 'bad'; msg.textContent = r.reason || 'Could not delete.'; }
    });
    panel.replaceChildren(
      el('div', { className: 'row', style: 'justify-content:space-between' }, el('h2', { style: 'margin:0;overflow:hidden;text-overflow:ellipsis', textContent: a.title }), close),
      el('div', { className: 'muted', textContent: `${a.code || 'no code'} · ${a.category} · ${a.ratio[0]}:${a.ratio[1]}${a.widthPx ? ` · ${a.widthPx}×${a.heightPx}px` : ''}` }),
      a.imageUrl ? el('img', { className: 'thumb', src: a.imageUrl, alt: a.title, style: 'aspect-ratio:4/3' }) : '',
      a.kind === 'example' ? '' : plainBox(a, () => loadPicturePrices(a, prices, msg)),
      a.kind === 'example' ? '' : pictureBox(a),
      el('label', { className: 'switch' }, framed, el('span', { textContent: 'Already framed (the frame is in the picture)' })),
      el('label', { className: 'switch' }, live, el('span', { textContent: 'In the app (it also needs a price)' })),
      el('div', {}, el('label', { textContent: 'Tags' }), tags),
      el('h2', { style: 'margin:6px 0 0', textContent: 'Price of this picture' }),
      el('p', { className: 'muted', style: 'margin:0', textContent: 'Leave a box empty to use its category price, then the starting price. Type a price to give this picture its own.' }),
      prices, msg,
      el('p', { className: 'muted', style: 'margin:0', textContent: '3D view is on for every artwork and costs nothing.' }),
      del);
    if (a.kind === 'example') prices.replaceChildren(el('span', { className: 'muted', textContent: 'An example is never sold, so it has no price.' }));
    else loadPicturePrices(a, prices, msg);
  }
  // ---- the art with no frame around it: what people see and get when they buy with no frame ----
  function plainBox(a, changed) {
    const msg = el('div', { className: 'muted', role: 'status', style: 'min-height:18px' });
    const holder = el('div', { style: 'display:grid;gap:8px' });
    const run = async (promise, done) => {
      msg.className = 'muted'; msg.textContent = 'Saving…';
      try { Object.assign(a, await promise); draw(); msg.className = 'good'; msg.textContent = done; renderLibraryKeepScroll(); changed(); }
      catch (e) { msg.className = 'bad'; msg.textContent = e.message; }
    };
    function draw() {
      const file = el('input', { type: 'file', accept: 'image/jpeg,image/png,image/webp', ariaLabel: 'Choose the art with no frame' });
      file.addEventListener('change', () => { if (!file.files[0]) return; const form = new FormData(); form.append('file', file.files[0]); run(api(`/v1/atelier/artworks/${a.id}/plain`, { method: 'POST', body: form }), 'Plain art saved.'); });
      const remove = el('button', { className: 'small', textContent: 'Remove plain art', style: 'justify-self:start' });
      remove.addEventListener('click', () => { if (confirm('Remove the plain art?')) run(api(`/v1/atelier/artworks/${a.id}/plain`, { method: 'DELETE' }), 'Removed.'); });
      holder.replaceChildren(
        el('div', { className: 'muted', textContent: a.plainUrl ? 'This is what a person gets with no frame.' : a.framed ? 'This picture has its frame in it. Add the art file to sell it with no frame too.' : 'This picture has no frame in it, so it is also what gets printed. Add a file only if you have a cleaner one.' }),
        a.plainUrl ? el('img', { className: 'thumb', src: a.plainUrl, alt: `${a.title}, no frame` }) : '', file, a.plainUrl ? remove : '');
    }
    draw();
    return el('div', { style: 'display:grid;gap:8px' }, el('h2', { style: 'margin:6px 0 0', textContent: 'Art with no frame' }), holder, msg);
  }
  // ---- the other pictures of one piece (a side, a corner, in a room): up to 5 more, never in the shop grid ----
  const SIDE_NAMES = ['Front', 'Side', 'Corner', 'Back', 'Detail', 'In a room', 'Other'];
  function pictureBox(a) {
    let rows = [];
    const list = el('div', { style: 'display:grid;gap:6px' });
    const count = el('div', { className: 'muted' });
    const msg = el('div', { className: 'muted', role: 'status', style: 'min-height:18px' });
    const label = el('select', { ariaLabel: 'Which side the new picture shows' }, ...SIDE_NAMES.slice(1).map((n) => el('option', { value: n, textContent: n })));
    const file = el('input', { type: 'file', accept: 'image/jpeg,image/png,image/webp', ariaLabel: 'Choose a picture of another side' });
    const add = el('button', { className: 'small', textContent: 'Add picture' });
    const draw = () => {
      count.textContent = `${rows.length + 1} of 6 pictures. The one above is the main picture: it is the only one in the shop grid. The others show on the product page, in this order.`;
      add.disabled = file.disabled = rows.length >= 5;
      list.replaceChildren(...rows.map((r, i) => {
        const pick = el('select', { ariaLabel: `Side shown by picture ${i + 1}` }, ...SIDE_NAMES.map((n) => el('option', { value: n, textContent: n, selected: n === r.label })));
        const btn = (text, name, go, off) => { const b = el('button', { className: 'small', textContent: text, ariaLabel: name, disabled: !!off }); b.addEventListener('click', go); return b; };
        pick.addEventListener('change', () => run(api(`/v1/atelier/pictures/${r.id}`, json('PATCH', { label: pick.value })), 'Saved.'));
        return el('div', { style: 'display:grid;grid-template-columns:48px 1fr auto auto auto;gap:6px;align-items:center' },
          el('img', { src: r.imageUrl, alt: r.label, style: 'width:48px;height:48px;object-fit:contain;background:var(--soft);border-radius:8px' }), pick,
          btn('↑', 'Move up', () => run(api(`/v1/atelier/pictures/${r.id}`, json('PATCH', { move: 'up' })), 'Moved.'), i === 0),
          btn('↓', 'Move down', () => run(api(`/v1/atelier/pictures/${r.id}`, json('PATCH', { move: 'down' })), 'Moved.'), i === rows.length - 1),
          btn('✕', 'Remove', () => { if (confirm('Remove this picture?')) run(api(`/v1/atelier/pictures/${r.id}`, { method: 'DELETE' }), 'Removed.'); }));
      }));
    };
    const run = async (promise, done) => {
      msg.className = 'muted'; msg.textContent = 'Saving…';
      try { rows = await promise; draw(); msg.className = 'good'; msg.textContent = done; } catch (e) { msg.className = 'bad'; msg.textContent = e.message; }
    };
    add.addEventListener('click', () => {
      if (!file.files[0]) { msg.className = 'bad'; msg.textContent = 'Choose a picture first.'; return; }
      const form = new FormData(); form.append('file', file.files[0]); form.append('label', label.value);
      run(api(`/v1/atelier/artworks/${a.id}/pictures`, { method: 'POST', body: form }), 'Added.').then(() => { file.value = ''; });
    });
    api(`/v1/atelier/artworks/${a.id}/pictures`).then((r) => { rows = r; draw(); }).catch((e) => { msg.className = 'bad'; msg.textContent = e.message; });
    draw();
    return el('div', { style: 'display:grid;gap:8px' }, el('h2', { style: 'margin:6px 0 0', textContent: 'Other sides of this piece' }), count, list,
      el('div', { style: 'display:grid;grid-template-columns:1fr auto;gap:6px;align-items:center' }, file, label), add, msg);
  }
  async function loadPicturePrices(a, box, msg) {
    try {
      const p = await api(`/v1/atelier/artworks/${a.id}/prices`);
      if (!p.sizes.length) { box.replaceChildren(el('span', { className: 'muted', textContent: 'No sizes yet. Add some in Prices and sizes.' })); return; }
      const rows = (sizes, plain) => sizes.map((s) => {
        const input = el('input', { type: 'number', min: 0, step: 100, className: `cellin${s.own != null ? ' own' : ''}`, value: s.own != null ? String(s.own) : '', placeholder: s.inherited != null ? `${money(s.inherited)} (${s.inheritedFrom === 'category' ? 'its category' : 'starting price'})` : 'not for sale', ariaLabel: `Price for ${s.label}${plain ? ' with no frame' : ''}` });
        input.addEventListener('change', async () => {
          msg.className = 'muted'; msg.textContent = 'Saving price…';
          try { await api('/v1/atelier/prices', json('PUT', { cells: [{ sizeId: s.id, framed: plain ? false : p.framed, plain, artworkId: a.id, amount: input.value === '' ? null : Math.round(Number(input.value)) }] })); await loadItems(); renderStats(); renderLibraryKeepScroll(); msg.className = 'good'; msg.textContent = 'Price saved.'; loadPicturePrices(items.find((x) => x.id === a.id) || a, box, msg); }
          catch (e) { msg.className = 'bad'; msg.textContent = e.message; }
        });
        return el('div', { style: 'display:grid;grid-template-columns:96px 1fr auto;gap:8px;align-items:center' }, el('span', { textContent: s.label + (s.published ? '' : ' (hidden)') }), input, s.own != null ? el('span', { className: 'badge live', textContent: 'Own' }) : el('span'));
      });
      box.replaceChildren(el('b', { textContent: 'With a frame' }), ...rows(p.sizes, false),
        el('b', { textContent: 'No frame' }), ...(p.plainSizes ? rows(p.plainSizes, true) : [el('span', { className: 'muted', textContent: 'Add the art with no frame above first.' })]));
    } catch (e) { box.replaceChildren(el('span', { className: 'bad', textContent: e.message })); }
  }

  // ---- set one price for the ticked pictures ----
  $('bulk-price').addEventListener('click', async () => {
    $('price-bulk').hidden = false; $('pb-msg').textContent = '';
    try { await loadPrices(); } catch (e) { $('pb-msg').className = 'bad'; $('pb-msg').textContent = e.message; return; }
    if (!pr.ready) { $('pb-msg').className = 'bad'; $('pb-msg').textContent = 'The size list is not set up yet. Wait a minute, then try again.'; return; }
    $('pb-size').replaceChildren(...pr.sizes.map((s) => el('option', { value: s.id, textContent: s.label, selected: s.isDefault })));
  });
  $('pb-cancel').addEventListener('click', () => { $('price-bulk').hidden = true; });
  $('pb-save').addEventListener('click', async () => {
    const sizeId = $('pb-size').value, amount = $('pb-amount').value === '' ? null : Math.round(Number($('pb-amount').value)), plain = $('pb-list').value === 'plain', msg = $('pb-msg');
    if (!sizeId) return;
    const chosen = [...selected].map((id) => items.find((x) => x.id === id)).filter((a) => a && a.kind === 'print');
    if (!chosen.length) { msg.className = 'bad'; msg.textContent = 'None of the ticked pictures is sold (examples have no price).'; return; }
    msg.className = 'muted'; msg.textContent = 'Saving…'; $('pb-save').disabled = true;
    try {
      for (let i = 0; i < chosen.length; i += 200) await api('/v1/atelier/prices', json('PUT', { cells: chosen.slice(i, i + 200).map((a) => ({ sizeId, framed: plain ? false : !!a.framed, plain, artworkId: a.id, amount })) }));
      await loadItems(); renderStats(); renderLibrary(); msg.className = 'good'; msg.textContent = `Price set on ${plural(chosen.length, 'picture', 'pictures')}${chosen.length < selected.size ? ` (${selected.size - chosen.length} skipped: examples)` : ''}.`;
    } catch (e) { msg.className = 'bad'; msg.textContent = e.message; }
    $('pb-save').disabled = false;
  });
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
        a.framed ? el('span', { className: 'badge', textContent: 'Framed' }) : '',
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
    let failed = 0, reason = '';
    for (let i = 0; i < ids.length; i++) {
      note.className = 'muted'; note.textContent = `${label} ${i + 1} of ${ids.length}…`;
      const a = items.find((x) => x.id === ids[i]);
      try { Object.assign(a, await api(`/v1/atelier/artworks/${ids[i]}`, json('PATCH', change))); } catch (e) { failed++; reason = e.message; if (e.message === 'Not staff.' || e.message === 'Session ended.') return; }
    }
    document.querySelectorAll('#bulk button').forEach((b) => { b.disabled = false; });
    selected.clear(); note.className = failed ? 'bad' : 'good'; note.textContent = failed ? `${failed} could not be changed. ${reason}` : 'Done.';
    renderStats(); renderCategories(); renderLatest(); renderLibrary();
  }
  $('bulk-live').addEventListener('click', () => bulk({ status: 'live' }, 'Showing'));
  $('bulk-draft').addEventListener('click', () => bulk({ status: 'draft' }, 'Hiding'));
  $('bulk-example').addEventListener('click', () => bulk({ kind: 'example' }, 'Marking as example'));
  $('bulk-print').addEventListener('click', () => bulk({ kind: 'print' }, 'Marking as a print'));
  $('bulk-framed').addEventListener('click', () => bulk({ framed: true }, 'Marking as framed'));
  $('bulk-unframed').addEventListener('click', () => bulk({ framed: false }, 'Marking as unframed'));
  $('bulk-move').addEventListener('click', () => bulk({ category_id: $('bulk-cat').value }, 'Moving'));
  $('bulk-delete').addEventListener('click', async () => {
    const ids = [...selected];
    if (!ids.length || !confirm(`Delete ${plural(ids.length, 'picture', 'pictures')} for good? Their files, prices and extra pictures go too. This cannot be undone.`)) return;
    document.querySelectorAll('#bulk button').forEach((b) => { b.disabled = true; });
    const r = await deletePictures(ids, (t, k) => { $('bulk-msg').className = k; $('bulk-msg').textContent = t; });
    document.querySelectorAll('#bulk button').forEach((b) => { b.disabled = false; });
    $('bulk-msg').className = r.failed ? 'bad' : 'good'; $('bulk-msg').textContent = r.failed ? `${r.failed} could not be deleted. ${r.reason}` : `Deleted ${plural(r.gone, 'picture', 'pictures')}.`;
  });
  $('bulk-none').addEventListener('click', () => { selected.clear(); $('bulk-msg').textContent = ''; renderLibrary(); });

  // ================= naming with AI =================
  // Uploading never waits for this. Each artwork is named by its own request, several at a time, and saved as it arrives,
  // so stopping, or one failure, loses nothing. The server looks at a small copy and never overwrites a name a person typed.
  let ai = { keyFound: true, model: 'unknown', perBatch: 8, auto: true, models: [] };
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
  // ---- naming settings, inside the Upload page (the card "Naming with AI") ----
  const aiMsg = (text, cls = 'muted') => { $('ai-msg').className = cls; $('ai-msg').textContent = text; };
  let aiDirty = false;
  const aiReady = () => ai.keyFound !== false && !!ai.model;
  function renderAiSummary() {
    const s = $('ai-summary');
    if (ai.keyFound === false) { s.className = 'bad'; s.textContent = 'No key yet: naming is off. FAL_KEY is not set in Railway Variables.'; }
    else if (!ai.model) { s.className = 'bad'; s.textContent = 'Choose a model first (Settings).'; }
    else { s.className = 'muted'; s.textContent = `Model: ${ai.model}`; }
  }
  function fillModelSelect() {
    const sel = $('ai-model'), known = (ai.models || []).map((m) => m.id);
    sel.replaceChildren(...(ai.models || []).map((m) => el('option', { value: m.id, textContent: m.note ? `${m.label} (${m.id}) · ${m.note}` : `${m.label} (${m.id})` })), el('option', { value: '__other', textContent: 'Other: type a name…' }));
    const other = $('ai-model-other');
    if (ai.model && !known.includes(ai.model)) { sel.value = '__other'; other.value = ai.model; } else { sel.value = ai.model || (known[0] || '__other'); other.value = ''; }
    other.hidden = sel.value !== '__other';
  }
  const chosenModel = () => ($('ai-model').value === '__other' ? $('ai-model-other').value.trim() : $('ai-model').value);
  function renderAi() {
    const key = $('ai-key');
    key.className = ai.keyFound === false ? 'bad' : 'good';
    key.textContent = ai.keyFound === false ? 'No key yet. Naming is off.' : 'Key found. Naming is on.';
    $('ai-key-note').textContent = ai.keyFound === false
      ? 'FAL_KEY is not set in Railway Variables. Add it there (the key is never typed into this page) and this turns green.'
      : 'The key itself is never shown here. It lives only in Railway.';
    fillModelSelect();
    $('ai-batch').value = ai.perBatch || 8; $('ai-auto').checked = ai.auto !== false; $('ai-rules').value = ai.rules || ai.defaultRules || '';
    const canSave = ai.canSave !== false;
    ['ai-model', 'ai-model-other', 'ai-batch', 'ai-auto', 'ai-rules', 'ai-save', 'ai-reset'].forEach((id) => { $(id).disabled = !canSave; });
    $('ai-test').disabled = !aiReady();
    $('ai-test-out').className = 'muted';
    $('ai-test-out').textContent = ai.keyFound === false ? 'Needs the key first.' : (!ai.model ? 'Choose a model first.' : '');
    aiDirty = false; renderAiSummary();
    aiMsg(canSave ? '' : 'These cannot be saved yet: run migration 0006 in Supabase (SQL Editor), then reload this page. Until then naming uses the model from Railway.', canSave ? 'muted' : 'bad');
  }
  async function showAi() { await loadAi(); renderAi(); if (queue.length) renderQueue(); }
  $('ai-toggle').addEventListener('click', () => { const open = $('ai-settings').hidden; $('ai-settings').hidden = !open; $('ai-toggle').setAttribute('aria-expanded', String(open)); $('ai-toggle').textContent = open ? 'Close ▴' : 'Settings ▾'; });
  $('ai-model').addEventListener('change', () => { $('ai-model-other').hidden = $('ai-model').value !== '__other'; aiDirty = true; });
  ['ai-model-other', 'ai-batch', 'ai-rules'].forEach((id) => $(id).addEventListener('input', () => { aiDirty = true; }));
  $('ai-auto').addEventListener('change', () => { aiDirty = true; });
  $('ai-reset').addEventListener('click', () => { $('ai-rules').value = ai.defaultRules || ''; aiDirty = true; aiMsg('The original rules are back in the box. Press Save to keep them.'); });
  $('ai-save').addEventListener('click', async () => {
    const model = chosenModel(), rules = $('ai-rules').value.trim(), perBatch = Number($('ai-batch').value);
    if (!model) return aiMsg('Choose a model, or type its name under Other.', 'bad');
    if (!Number.isInteger(perBatch) || perBatch < 1 || perBatch > 12) return aiMsg('How many at a time must be a whole number from 1 to 12.', 'bad');
    if (!rules) return aiMsg('The rules cannot be empty. Press Put the rules back for the original ones.', 'bad');
    $('ai-save').disabled = true; aiMsg('Saving…');
    try { ai = await api('/v1/atelier/ai', json('PATCH', { model, rules, per_batch: perBatch, auto: $('ai-auto').checked })); renderAi(); aiMsg('Saved.', 'good'); if (queue.length) renderQueue(); }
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
    $('ai-test').disabled = !aiReady();
  });

  // ================= categories =================
  function renderCategories() {
    const stats = new Map(categories.map((c) => [c.id, { all: 0, live: 0 }]));
    items.forEach((a) => { const s = stats.get(a.categoryId); if (s) { s.all++; if (a.status === 'live') s.live++; } });
    $('catgrid').replaceChildren(...categories.map((c) => {
      const s = stats.get(c.id), name = el('input', { type: 'text', value: c.name, maxLength: 80, ariaLabel: `Name of ${c.name}` });
      const rename = el('button', { className: 'small', textContent: 'Rename' });
      const view = el('button', { className: 'small', textContent: 'View pictures' });
      const del = el('button', { className: 'small', textContent: 'Delete', style: 'color:var(--bad)' });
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
      view.addEventListener('click', () => openFolderView(c.id, ''));
      del.addEventListener('click', () => deleteFolder(c, (t, k) => { msg.className = k; msg.textContent = t; }));
      return el('div', { className: `card${on ? '' : ' off'}` }, name, el('div', { className: 'muted', style: 'margin:8px 0', textContent: `${plural(s.all, 'picture', 'pictures')} · ${s.live} live · ${s.all - s.live} draft` }),
        el('label', { className: 'switch' }, flip, word), note, el('div', { className: 'row', style: 'margin-top:8px' }, rename, view, del), msg);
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

  /** Does a title still look like a file name or an id (IMG_8841, a3f9c2e1b7, D4e1d690 0351 11f0)? Mirrors the server's rule. */
  const CODE_PATTERNS = [/^(img|dsc|dscn|dscf|pxl|image|photo|pic|picture|screenshot|scan|whatsapp image|untitled|copy of)\b[\s_-]*[\w\s().-]*\d/i, /^[0-9a-f]{8,}$/i, /^[\d\s._-]+$/];
  function looksLikeCode(title) {
    const t = String(title).split(/\s+/).filter(Boolean).join(' ');
    if (!t) return true;
    if (CODE_PATTERNS.some((p) => p.test(t))) return true;
    const pieces = t.split(/[\s._-]+/).filter(Boolean);
    if (pieces.every((k) => /^[0-9a-f]+$/i.test(k)) && pieces.reduce((n, k) => n + k.length, 0) >= 10 && pieces.some((k) => /\d/.test(k))) return true;
    const compact = t.replace(/ /g, '');
    return !t.includes(' ') && compact.length >= 8 && /\d/.test(compact) && /[a-zA-Z]/.test(compact);
  }
  // Whether a folder's pictures already contain their frame. On to start with: most of the pictures are framed, and a framed picture
  // must never get a second frame. Keyed by the lower-case folder (category) name.
  const framedFolders = new Map();
  const isFramed = (e) => (e.framedOverride !== undefined ? e.framedOverride : framedFolders.get(categoryNameOf(e).toLowerCase()) !== false);  // a picture's own switch wins over its folder's
  /** A small JPEG copy (512 px) as a data address, for the AI to look at. Made in the browser, so nothing is sent before it is needed. */
  async function smallCopy(e) {
    if (e.small) return e.small;
    const bmp = await createImageBitmap(e.file);
    for (const longest of [512, 384, 256]) {
      const k = Math.min(1, longest / Math.max(bmp.width, bmp.height)), c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(bmp.width * k)); c.height = Math.max(1, Math.round(bmp.height * k));
      const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(bmp, 0, 0, c.width, c.height);
      const url = c.toDataURL('image/jpeg', 0.7);
      if (url.length < 380000) { e.small = url; break; }
    }
    if (bmp.close) bmp.close();
    if (!e.small) throw new Error('Could not make a small copy of this picture.');
    return e.small;
  }

  function addEntries(list) {
    for (const { file, rel } of list) {
      if (!/^image\/(jpeg|png|webp)$/.test(file.type)) { ignored++; continue; }
      const title = niceTitle(file.name);
      const e = { id: nextId++, file, rel, cat: folderCategory(rel), title, titleBy: 'upload', aiTags: [], name: ai.auto !== false && looksLikeCode(title), url: URL.createObjectURL(file), state: 'ready', msg: '', note: '' };
      const probe = new Image();
      probe.onload = () => {
        e.note = `${probe.naturalWidth}×${probe.naturalHeight}px`;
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
    $('review').hidden = queue.length === 0; $('review-empty').hidden = queue.length > 0;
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
      // One switch per folder for each of: the frame is already in the picture, and naming with AI.
      const tools = el('div', { className: 'row', style: 'gap:22px;margin:0 0 10px' });
      if (!$('asexample').checked) {
        const fbox = el('input', { type: 'checkbox', checked: framedFolders.get(key) !== false, role: 'switch', disabled: running, ariaLabel: `${name}: pictures already framed` });
        fbox.addEventListener('change', () => { framedFolders.set(key, fbox.checked); entries.forEach((x) => { x.framedOverride = undefined; }); renderQueue(); });
        tools.append(el('label', { className: 'switch' }, fbox, el('span', { textContent: 'Already framed (the frame is in the picture)' })));
      }
      const waiting = entries.filter((x) => x.state === 'ready');
      const abox = el('input', { type: 'checkbox', checked: aiReady() && waiting.length > 0 && waiting.every((x) => x.name), role: 'switch', disabled: running || !aiReady() || !waiting.length, ariaLabel: `Name every picture in ${name} with AI` });
      abox.addEventListener('change', () => { waiting.forEach((x) => { x.name = abox.checked; }); renderQueue(); });
      tools.append(el('label', { className: 'switch' }, abox, el('span', { textContent: aiReady() ? 'Name all with AI' : 'Naming is off (see Naming with AI above)' })));
      const grid = el('div', {}, el('div', { className: 'qhead' }, el('span'), el('span', { textContent: 'Title (click to type)' }), el('span', { textContent: 'Framed · AI name' }), el('span', { className: 'hide-small', textContent: 'Status' }), el('span')), ...entries.map(renderQueued));
      return [head, tools, grid];
    }));
    updateQueueButtons();
  }
  function renderQueued(e) {
    const title = el('input', { type: 'text', value: e.title, maxLength: 80, ariaLabel: 'Title', disabled: e.state === 'done' });
    // A name typed by a person is kept as it is: the AI is not asked about this picture any more.
    title.addEventListener('input', () => { e.title = title.value; e.titleBy = 'upload'; e.name = false; if (e.nameBox) e.nameBox.checked = false; });
    const status = el('div', { className: 'status muted' });
    const warnEl = el('div', { className: 'status warn' });
    const remove = el('button', { className: 'small', textContent: 'Remove', disabled: running });
    // Per picture: is the frame already in it, and should the AI name it? (The folder's switches set these for every picture; these override one.)
    const ready = e.state === 'ready' && aiReady();
    const nameBox = el('input', { type: 'checkbox', checked: !!e.name && ready, disabled: running || !ready, ariaLabel: `Name ${e.title} with AI` });
    nameBox.addEventListener('change', () => { e.name = nameBox.checked; renderQueue(); });
    const example = $('asexample').checked;
    const frameBox = el('input', { type: 'checkbox', checked: isFramed(e), disabled: running || example || e.state !== 'ready', ariaLabel: `${e.title} is already framed` });
    frameBox.addEventListener('change', () => { e.framedOverride = frameBox.checked; renderQueue(); });
    const opts = el('div', { className: 'row', style: 'gap:12px;flex-wrap:nowrap' }, example ? '' : el('label', { className: 'check', title: 'The frame is already in the picture' }, frameBox, el('span', { textContent: 'Framed' })), el('label', { className: 'check', title: ready ? 'Name this picture with AI while uploading' : 'Naming is off' }, nameBox, el('span', { textContent: 'AI' })));
    const row = el('div', { className: 'qrow' }, el('img', { className: 'thumb2', src: e.url, alt: '', loading: 'lazy', decoding: 'async' }), title, opts, el('div', {}, status, warnEl), remove);
    remove.addEventListener('click', () => { URL.revokeObjectURL(e.url); queue = queue.filter((q) => q !== e); renderQueue(); });
    e.tile = row; e.statusEl = status; e.warnEl = warnEl; e.titleEl = title; e.nameBox = nameBox; paintStatus(e);
    return row;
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
  $('asexample').addEventListener('change', renderQueue);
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
  // ---- naming during upload ----
  const NAME_BATCH_MAX = 12;
  let aiFatal = '', aiLast = '';   // aiFatal: a setup problem (no key, no model, key refused, unknown model): naming is skipped for the rest of this upload
  /** Name the marked pictures of one group together. Never throws for a naming problem: a picture that got no name is flagged and still uploads.
   *  Returns false only when the session ended. */
  async function nameBatch(folder, batch, groupEntries, titlesSoFar) {
    const marked = batch.filter((e) => e.name && e.titleBy !== 'ai');
    if (!marked.length) return true;
    if (aiFatal) { marked.forEach((e) => { e.nameFailed = true; e.msg = ''; paintStatus(e); }); return true; }
    try {
      const others = groupEntries.filter((x) => !batch.includes(x)), every = Math.max(1, Math.floor(others.length / 4));
      const pictures = [];
      for (const e of marked) pictures.push({ key: String(e.id), image: await smallCopy(e) });
      const context = [];
      for (const x of others.filter((_, i) => i % every === 0).slice(0, 4)) { try { context.push(await smallCopy(x)); } catch { /* a context picture that will not decode is simply left out */ } }
      const body = json('POST', { folder, pictures, context, already: titlesSoFar.slice(-40) });
      let got;
      try { got = await api('/v1/atelier/ai/name-batch', body); }
      catch (err) { if (!worthRetry(err.message) || setupProblem(err.message)) throw err; await new Promise((r) => setTimeout(r, 1500)); got = await api('/v1/atelier/ai/name-batch', body); }
      const byKey = new Map(got.results.map((r) => [r.key, r]));
      for (const e of marked) {
        const r = byKey.get(String(e.id));
        if (r) { e.title = r.title; e.aiTags = r.tags; e.titleBy = 'ai'; e.nameFailed = false; titlesSoFar.push(r.title); if (e.titleEl) e.titleEl.value = r.title; e.msg = `Named: ${r.title}`; }
        else { e.nameFailed = true; e.msg = ''; }
        paintStatus(e);
      }
    } catch (err) {
      if (err.message === 'Not staff.' || err.message === 'Session ended.') return false;
      if (setupProblem(err.message)) aiFatal = err.message;
      aiLast = err.message;
      marked.forEach((e) => { e.nameFailed = true; e.msg = ''; paintStatus(e); });
    }
    return true;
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
      let ok = 0, failed = 0, done = 0;
      const retryNaming = [];
      aiFatal = ''; aiLast = '';
      // Folder by folder. Inside a folder, a group of pictures at a time: the marked ones are named together (the AI also sees a few
      // other pictures from the same folder), then each is saved with its name. So names arrive while the folder uploads, not after.
      const groups = new Map();
      work.forEach((e) => { const n = categoryNameOf(e); if (!groups.has(n)) groups.set(n, []); groups.get(n).push(e); });
      outer: for (const [folderName, entries] of groups) {
        const titlesSoFar = [];
        const size = Math.max(1, Math.min(ai.perBatch || 8, NAME_BATCH_MAX));
        for (let at = 0; at < entries.length; at += size) {
          if (stopRequested) break outer;
          const batch = entries.slice(at, at + size);
          if (aiReady() && batch.some((e) => e.name && e.titleBy !== 'ai')) {
            msg.textContent = `Naming ${folderName || 'pictures'} with AI (${Math.min(at + size, entries.length)} of ${entries.length})…`;
            batch.forEach((e) => { if (e.name && e.titleBy !== 'ai') { e.msg = 'Naming…'; paintStatus(e); } });
            if (!(await nameBatch(folderName, batch, entries, titlesSoFar))) return;
          }
          for (const e of batch) {
            if (stopRequested) break outer;
            done++; msg.textContent = `Uploading ${done} of ${work.length}…`;
            e.state = 'uploading'; paintStatus(e);
            const form = new FormData();
            form.append('file', e.file); form.append('title', e.title); form.append('category_id', ids.get(categoryNameOf(e).toLowerCase()));
            form.append('tags', [...e.aiTags, ...$('tags').value.split(',')].join(',')); form.append('creator_name', $('creator').value); form.append('publish', $('publish').checked ? 'true' : 'false');
            form.append('kind', $('asexample').checked ? 'example' : 'print'); form.append('title_by', e.titleBy === 'ai' ? 'ai' : 'upload');
            if (!$('asexample').checked && isFramed(e)) form.append('framed', 'true');
            try {
              const a = await api('/v1/atelier/artworks', { method: 'POST', body: form });
              e.state = 'done'; ok++;
              if (e.nameFailed && e.name) retryNaming.push(a.id);
              e.warns = a.warnings || [];
              e.msg = `Saved as ${a.status === 'live' ? 'live' : 'draft'}${a.kind === 'example' ? ' example' : ''}${a.framed ? ', already framed' : ''}, ${e.warns.length && !a.sizesTotal ? 'about ' : ''}${a.ratio[0]}:${a.ratio[1]}.${e.titleBy === 'ai' ? ' Named by AI.' : e.nameFailed ? ' Could not be named yet.' : ''}${a.note ? ` ${a.note}` : ''}`;
            } catch (err) {
              if (err.message === 'Not staff.' || err.message === 'Session ended.') return;
              e.state = 'error'; e.tried = true; e.msg = err.message; failed++;
            }
            paintStatus(e); bar.value = done;
          }
        }
      }
      const skipped = queue.filter((e) => e.state === 'skip').length, left = work.length - ok - failed, warned = queue.filter((e) => e.state === 'done' && e.warns && e.warns.length).length;
      msg.className = failed ? 'bad' : 'good';
      msg.textContent = `${ok} uploaded${warned ? ` (${warned} with a ▲ warning, saved anyway)` : ''}${skipped ? `, ${skipped} skipped` : ''}${failed ? `, ${failed} failed (red notes)` : ''}${left > 0 ? `, ${left} not started (stopped)` : ''}.`;
      await refresh();
      if (aiFatal) { msg.className = 'bad'; msg.textContent += ` Naming was skipped: ${aiFatal} The pictures kept their file names and show as "Needs a name".`; }
      else if (retryNaming.length) { msg.textContent += ` ${plural(retryNaming.length, 'picture', 'pictures')} could not be named while uploading, so naming them again now.`; libInside = true; renderLibrary(); location.hash = 'library'; nameWithAI(retryNaming); }
    } catch (err) { msg.className = 'bad'; msg.textContent = err.message; }
    finally { running = false; renderQueue(); }
  }

  // ================= prices and sizes =================
  // Every price is typed by Dwayne. The server keeps them and works out what a customer pays; this page only edits the numbers.
  // One list of sizes serves every piece, each with a price "with frame" and one with "no frame".
  let pr = { ready: false, sizes: [], categories: [], starting: {}, byCategory: {}, styles: [], colours: [], styleExtras: {}, colourExtras: {}, ownSize: {} };
  let prPlain = false;
  async function loadPrices() { pr = await api('/v1/atelier/prices'); return pr; }
  const prMsg = (text, cls = 'muted') => { $('pr-msg').className = cls; $('pr-msg').textContent = text; };
  const feet = (s) => (s.widthIn % 12 === 0 && s.heightIn % 12 === 0 ? ` (${s.widthIn / 12} × ${s.heightIn / 12} ft)` : '');
  // "With frame" is two lists underneath (framed photos, and pictures the app frames); one number fills both.
  const listed = (trio) => (!trio ? null : prPlain ? trio.plain : trio.framed ?? trio.unframed);
  function priceInput(value, placeholder, onSave, label) {
    const input = el('input', { type: 'number', min: 0, step: 100, className: `cellin${value != null ? ' own' : ''}`, value: value != null ? String(value) : '', placeholder: placeholder || '', ariaLabel: label });
    input.addEventListener('change', async () => {
      const amount = input.value === '' ? null : Math.round(Number(input.value));
      if (amount !== null && (!Number.isFinite(amount) || amount < 0)) { prMsg('A price must be a number from 0 up.', 'bad'); return; }
      input.classList.add('pending'); prMsg('Saving…');
      try { await onSave(amount); prMsg('Saved.', 'good'); } catch (e) { prMsg(e.message, 'bad'); }
      input.classList.remove('pending');
    });
    return input;
  }
  async function savePrice(sizeId, categoryId, amount) {
    const base = { sizeId, categoryId: categoryId || null, amount };
    const cells = prPlain ? [{ ...base, plain: true }] : [{ ...base, framed: true }, { ...base, framed: false }];
    await api('/v1/atelier/prices', json('PUT', { cells }));
    await loadPrices(); renderPricesGrid(); loadItems().then(() => { renderStats(); renderLibraryKeepScroll(); });
  }
  function renderPrices() {
    const banner = $('pr-banner');
    banner.hidden = pr.ready; $('pr-body').hidden = !pr.ready;
    if (!pr.ready) { banner.textContent = 'The size list is not set up yet. The server sets it up when it starts: wait a minute, then reload this page.'; return; }
    $('pl-with').setAttribute('aria-pressed', String(!prPlain)); $('pl-plain').setAttribute('aria-pressed', String(prPlain));
    renderSizes(); renderPricesGrid(); renderOwnSize();
  }
  async function sizeChange(path, options, done) {
    try { await api(path, options); await loadPrices(); renderPrices(); prMsg(done, 'good'); loadItems().then(() => { renderStats(); renderLibraryKeepScroll(); }); }
    catch (e) { prMsg(e.message, 'bad'); renderSizes(); }
  }
  function renderSizes() {
    const rows = pr.sizes.map((s) => {
      const pub = el('input', { type: 'checkbox', checked: s.published, role: 'switch', ariaLabel: `${s.label} published` });
      pub.addEventListener('change', () => sizeChange(`/v1/atelier/sizes/${s.id}`, json('PATCH', { published: pub.checked }), pub.checked ? 'Size published.' : 'Size hidden: it is not offered in the app.'));
      const def = s.isDefault ? el('span', { className: 'badge live', textContent: 'Default' }) : el('button', { className: 'small', textContent: 'Make default' });
      if (!s.isDefault) def.addEventListener('click', () => sizeChange(`/v1/atelier/sizes/${s.id}`, json('PATCH', { isDefault: true }), `${s.label} is now the default.`));
      const remove = el('button', { className: 'small', textContent: 'Remove', disabled: s.isDefault });
      remove.addEventListener('click', () => { if (confirm(`Remove ${s.label} and its prices?`)) sizeChange(`/v1/atelier/sizes/${s.id}`, { method: 'DELETE' }, 'Size removed.'); });
      return el('div', { className: 'szrow' }, el('b', { textContent: s.label + feet(s) }), el('label', { className: 'switch' }, pub, el('span', { textContent: s.published ? 'Published' : 'Hidden' })), def, remove);
    });
    const w = el('input', { type: 'number', min: 1, step: 0.5, placeholder: 'width', ariaLabel: 'Width in inches', style: 'width:90px' }), h = el('input', { type: 'number', min: 1, step: 0.5, placeholder: 'height', ariaLabel: 'Height in inches', style: 'width:90px' });
    const add = el('button', { className: 'small primary', textContent: 'Add size' });
    add.addEventListener('click', () => sizeChange('/v1/atelier/sizes', json('POST', { widthIn: Number(w.value), heightIn: Number(h.value) }), 'Size added. Give it a price below.'));
    $('pr-sizes').replaceChildren(...rows, el('div', { className: 'row', style: 'margin-top:10px' }, el('span', { className: 'muted', textContent: 'Add any size, in inches:' }), w, el('span', { textContent: '×' }), h, add));
  }
  function renderPricesGrid() {
    const sizes = pr.sizes, n = sizes.length, cols = `minmax(150px,1.4fr) repeat(${n}, minmax(96px,1fr))`;
    const head = el('div', { className: 'prow', style: `grid-template-columns:${cols}` }, el('span', { className: 'phead', textContent: 'Category' }), ...sizes.map((s) => el('span', { className: 'phead', textContent: `${s.label}${s.isDefault ? ' ★' : ''}${s.published ? '' : ' (hidden)'}` })));
    const start = el('div', { className: 'prow start', style: `grid-template-columns:${cols}` }, el('div', {}, el('b', { textContent: 'Every category' }), el('div', { className: 'muted', textContent: 'the starting price' })),
      ...sizes.map((s) => priceInput(listed(pr.starting[s.id]), 'empty', (a) => savePrice(s.id, null, a), `Starting price for ${s.label}`)));
    const cats = pr.categories.map((c) => el('div', { className: 'prow', style: `grid-template-columns:${cols}` }, el('div', {}, el('b', { textContent: c.name }), el('div', { className: 'muted', textContent: plural(c.pictures, 'picture', 'pictures') })),
      ...sizes.map((s) => { const own = listed((pr.byCategory[c.id] || {})[s.id]), base = listed(pr.starting[s.id]);
        return priceInput(own, base != null ? `${money(base)}` : 'empty', (a) => savePrice(s.id, c.id, a), `${c.name} price for ${s.label}`); })));
    $('pr-grid').replaceChildren(head, start, ...cats);
    $('pr-grid-title').textContent = prPlain ? 'Price with no frame' : 'Price with a frame';
    $('pr-frames').hidden = prPlain;
    if (prPlain) return;
    const scols = `minmax(110px,1fr) repeat(${n}, minmax(80px,1fr))`;
    $('pr-styles').replaceChildren(el('div', { className: 'prow', style: `grid-template-columns:${scols};min-width:480px` }, el('span', { className: 'phead', textContent: 'Style' }), ...sizes.map((s) => el('span', { className: 'phead', textContent: s.label.replace(' in', '') }))),
      ...pr.styles.map((st) => el('div', { className: 'prow', style: `grid-template-columns:${scols};min-width:480px` }, el('b', { textContent: st.label }),
        ...sizes.map((s) => priceInput((pr.styleExtras[st.key] || {})[s.id], '0', async (a) => { await api('/v1/atelier/frame-prices', json('PUT', { styles: [{ key: st.key, sizeId: s.id, amount: a }] })); await loadPrices(); }, `${st.label} frame extra at ${s.label}`)))));
    $('pr-colours').replaceChildren(...pr.colours.map((c) => el('div', { style: 'display:grid;grid-template-columns:1fr 130px;gap:8px;align-items:center' }, el('b', { textContent: c.label }),
      priceInput(pr.colourExtras[c.key], '0', async (a) => { await api('/v1/atelier/frame-prices', json('PUT', { colours: [{ key: c.key, amount: a }] })); await loadPrices(); }, `${c.label} colour extra`))));
  }
  function renderOwnSize() {
    const o = pr.ownSize;
    $('own-on').checked = !!o.on;
    $('own-framed').value = o.framedPerSqft ?? ''; $('own-plain').value = o.plainPerSqft ?? ''; $('own-small').value = o.smallestPrice ?? '';
    $('own-min').value = o.minSideIn ?? 6; $('own-max').value = o.maxSideIn ?? 96;
    ownExample();
  }
  // Says in plain words what the typed rate means, before it is saved. (The server does the real working out.)
  function ownExample() {
    const rate = Number($('own-framed').value), small = Number($('own-small').value) || 0;
    $('own-example').textContent = rate > 0 ? `For example, 24 × 36 in with a frame is 6 square feet: ${money(Math.max(rate * 6, small))}. Prices round up to the next ₦100.` : 'Type a price per square foot to see an example.';
  }
  ['own-framed', 'own-small'].forEach((id) => $(id).addEventListener('input', ownExample));
  $('own-save').addEventListener('click', async () => {
    const number = (id) => ($(id).value === '' ? null : Number($(id).value));
    try {
      pr.ownSize = await api('/v1/atelier/own-size', json('PUT', { on: $('own-on').checked, framedPerSqft: number('own-framed'), plainPerSqft: number('own-plain'), smallestPrice: number('own-small'), minSideIn: number('own-min') ?? 6, maxSideIn: number('own-max') ?? 96 }));
      renderOwnSize(); say('own-msg', pr.ownSize.on ? 'Saved. People can now type their own size.' : 'Saved. Own sizes are switched off.', 'good');
    } catch (e) { say('own-msg', e.message, 'bad'); }
  });
  $('pl-with').addEventListener('click', () => { prPlain = false; if (pr.ready) renderPrices(); });
  $('pl-plain').addEventListener('click', () => { prPlain = true; if (pr.ready) renderPrices(); });
  async function showPrices() { try { await loadPrices(); renderPrices(); } catch (e) { $('pr-banner').hidden = false; $('pr-banner').textContent = e.message; } }

  // ---- Frames: colours and styles ----
  const say = (id, text, kind) => { const p = $(id); p.textContent = text; p.className = kind || 'muted'; };
  let frames = null;
  function renderFrames() {
    $('fr-colours').replaceChildren(...frames.colours.map((c) => {
      const pub = el('input', { type: 'checkbox', checked: c.published, role: 'switch', ariaLabel: `${c.label} published` });
      pub.addEventListener('change', () => frameChange(`/v1/atelier/frames/colours/${c.key}`, { published: pub.checked }, pub.checked ? `${c.label} is in the app.` : `${c.label} is out of the app.`, () => { pub.checked = !pub.checked; }));
      const def = c.isDefault ? el('span', { className: 'badge live', textContent: 'Default' }) : el('button', { className: 'small', textContent: 'Make default' });
      if (!c.isDefault) def.addEventListener('click', () => frameChange(`/v1/atelier/frames/colours/${c.key}`, { isDefault: true }, `${c.label} is now the default colour.`));
      const swatch = el('span', { style: `width:22px;height:22px;border-radius:50%;background:${c.hex};border:1px solid var(--line);flex:none` });
      return el('div', { className: 'row', style: 'justify-content:space-between;padding:7px 0;border-bottom:1px solid var(--line)' },
        el('span', { className: 'row' }, swatch, el('b', { textContent: c.label }), el('span', { className: 'muted', textContent: c.hex })),
        el('label', { className: 'switch' }, pub, el('span', { textContent: c.published ? 'Published' : 'Off' })), def);
    }));
    $('fr-styles').replaceChildren(...frames.styles.map((s) => {
      const pub = el('input', { type: 'checkbox', checked: s.published, role: 'switch', ariaLabel: `${s.label} published` });
      pub.addEventListener('change', () => frameChange(`/v1/atelier/frames/styles/${s.key}`, { published: pub.checked }, pub.checked ? `${s.label} is in the app.` : `${s.label} is out of the app.`, () => { pub.checked = !pub.checked; }));
      return el('div', { className: 'row', style: 'justify-content:space-between;padding:7px 0;border-bottom:1px solid var(--line)' },
        el('span', {}, el('b', { textContent: s.label }), el('span', { className: 'muted', textContent: `  ${s.widthCm} cm wide` })),
        el('label', { className: 'switch' }, pub, el('span', { textContent: s.published ? 'Published' : 'Off' })));
    }));
  }
  async function frameChange(path, body, done, undo) {
    try { frames = await api(path, json('PATCH', body)); renderFrames(); say('fr-msg', done, 'good'); }
    catch (e) { if (undo) undo(); say('fr-msg', e.message, 'bad'); }
  }
  async function showFrames() {
    $('fr-banner').hidden = true;
    try { frames = await api('/v1/atelier/frames'); renderFrames(); } catch (e) { $('fr-banner').hidden = false; $('fr-banner').textContent = e.message; }
  }
  $('fr-add').addEventListener('click', async () => {
    try {
      frames = await api('/v1/atelier/frames/colours', json('POST', { label: $('fr-new-name').value, hex: $('fr-new-hex').value }));
      $('fr-new-name').value = ''; $('fr-new-hex').value = ''; renderFrames(); say('fr-msg', 'Colour added, switched off. Switch it on when it is ready.', 'good');
    } catch (e) { say('fr-msg', e.message, 'bad'); }
  });

  // ---- Shipping: delivery areas ----
  let areas = [];
  function renderShipping() {
    const cols = 'minmax(170px,1.3fr) minmax(170px,1.3fr) 120px 130px';
    const head = el('div', { className: 'prow', style: `grid-template-columns:${cols}` }, ...['Area', 'How long it takes', 'Fee (naira)', 'Shown'].map((t) => el('span', { className: 'phead', style: 'text-align:left', textContent: t })));
    const rows = areas.map((a) => {
      const save = (patch, undo) => async () => { try { areas = await api(`/v1/atelier/shipping/${a.id}`, json('PATCH', patch())); renderShipping(); say('sh-msg', 'Saved.', 'good'); } catch (e) { if (undo) undo(); say('sh-msg', e.message, 'bad'); } };
      const name = el('input', { type: 'text', value: a.name, maxLength: 60, ariaLabel: 'Area' }), how = el('input', { type: 'text', value: a.howLong, maxLength: 60, ariaLabel: `How long to ${a.name}` });
      const fee = el('input', { type: 'number', min: 0, step: 100, value: String(a.fee), ariaLabel: `Fee for ${a.name}` }), pub = el('input', { type: 'checkbox', checked: a.published, role: 'switch', ariaLabel: `${a.name} shown` });
      name.addEventListener('change', save(() => ({ name: name.value }), () => { name.value = a.name; }));
      how.addEventListener('change', save(() => ({ howLong: how.value }), () => { how.value = a.howLong; }));
      fee.addEventListener('change', save(() => ({ fee: Number(fee.value || 0) }), () => { fee.value = String(a.fee); }));
      pub.addEventListener('change', save(() => ({ published: pub.checked }), () => { pub.checked = !pub.checked; }));
      return el('div', { className: 'prow', style: `grid-template-columns:${cols}` }, name, how, fee, el('label', { className: 'switch' }, pub, el('span', { textContent: a.published ? 'Published' : 'Off' })));
    });
    $('sh-list').replaceChildren(head, ...rows);
  }
  async function showShipping() {
    $('sh-banner').hidden = true; $('sh-body').hidden = false;
    try { areas = await api('/v1/atelier/shipping'); renderShipping(); }
    catch (e) { $('sh-banner').hidden = false; $('sh-banner').textContent = e.message; $('sh-body').hidden = true; }
  }
  $('sh-add').addEventListener('click', async () => {
    try {
      areas = await api('/v1/atelier/shipping', json('POST', { name: $('sh-new-name').value, howLong: $('sh-new-how').value, fee: Number($('sh-new-fee').value || 0) }));
      $('sh-new-name').value = ''; $('sh-new-how').value = ''; $('sh-new-fee').value = ''; renderShipping(); say('sh-msg', 'Area added.', 'good');
    } catch (e) { say('sh-msg', e.message, 'bad'); }
  });

  // ================= unpriced =================
  async function showUnpriced() {
    let u;
    try { u = await api('/v1/atelier/unpriced'); } catch (e) { $('un-banner').hidden = false; $('un-banner').textContent = e.message; return; }
    $('un-banner').hidden = u.ready; if (!u.ready) { $('un-banner').textContent = 'The price list is not set up yet. The server sets it up when it starts: wait a minute, then reload this page.'; return; }
    $('un-stats').replaceChildren(...[['Pictures sold', u.sold], ['In the app (priced)', u.sold - u.unpriced], ['Unpriced, hidden', u.unpriced]].map(([l, n], i) => el('div', { className: 'stat' }, el('b', { textContent: String(n), style: i === 2 && n ? 'color:var(--accent)' : '' }), el('span', { className: 'muted', textContent: l }))));
    const cats = u.categories.map((c) => {
      const all = u.allUnpriced.includes(c.name), b = el('button', { className: 'small', textContent: 'Show them' });
      b.addEventListener('click', () => openFolderView(c.id, 'nopriced'));
      return el('div', { className: 'todo' }, el('span', {}, el('b', { textContent: c.name }), el('div', { className: 'muted', textContent: all ? `all ${c.pictures} pictures are unpriced` : `${c.unpriced} of ${c.pictures} unpriced` })), all ? el('span', { className: 'badge live', textContent: 'Category unpriced' }) : b);
    });
    $('un-cats').replaceChildren(...(cats.length ? cats : [el('div', { className: 'todo muted', textContent: u.sold ? 'Every category is priced.' : 'No pictures yet.' })]));
    if (cats.length) $('un-cats').append(el('p', { className: 'muted', textContent: 'Every other category is fully priced.' }));
    $('un-list').replaceChildren(...(u.pictures.length ? u.pictures.map((p) => { const b = el('button', { className: 'small', textContent: 'Set price' }); b.addEventListener('click', () => { const a = items.find((x) => x.id === p.id); openFolderView(a ? a.categoryId : '', ''); setTimeout(() => openPanel(p.id), 0); }); return el('div', { className: 'row', style: 'justify-content:space-between;padding:6px 0;border-bottom:1px solid var(--line)' }, el('span', {}, el('b', { textContent: p.title }), el('span', { className: 'muted', textContent: `  ${p.category}` })), b); }) : [el('span', { className: 'muted', textContent: 'Nothing is waiting for a price.' })]));
    if (u.unpriced > u.pictures.length) $('un-list').append(el('p', { className: 'muted', textContent: `Showing the first ${u.pictures.length} of ${u.unpriced}. Open a category to see the rest.` }));
  }

  // ================= overview: a report with three tabs =================
  // Sales comes from paid orders. Marketing has nothing to count until messages can be sent, so it shows [0] honestly.
  let ovTab = 'sales', salesData = null;
  const stat = (label, big, sub) => el('div', { className: 'stat' }, el('b', { textContent: big }), el('span', { className: 'muted', textContent: label }), sub ? el('div', { className: 'muted', textContent: sub }) : '');
  const line = (left, right) => el('div', { className: 'row', style: 'justify-content:space-between;padding:6px 0;border-bottom:1px solid var(--line)' }, el('span', { textContent: left }), el('span', { className: 'muted', textContent: right }));
  function renderSales() {
    const s = salesData;
    if (!s) return;
    $('ov-sales-stats').replaceChildren(
      stat('Sales this month', `₦${s.monthTotal.toLocaleString('en-US')}`, s.monthOrders ? 'delivery included' : 'nothing sold yet'),
      stat('Orders this month', String(s.monthOrders)),
      stat('Paid, waiting to be made', String(s.waitingToMake)),
      stat('Not paid', String(s.unpaid)));
    $('ov-top').replaceChildren(...(s.top.length ? s.top.map((t, i) => line(`${i + 1}.  ${t.title}`, `${t.qty} sold · ₦${t.total.toLocaleString('en-US')}`)) : [el('span', { className: 'muted', textContent: 'Nothing sold this month.' })]));
    $('ov-where').textContent = s.states.length ? s.states.map((x) => `${x.state}: ${x.orders}`).join(' · ') : 'No orders this month.';
  }
  function renderReport() {
    document.querySelectorAll('[data-ovtab]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.ovtab === ovTab)));
    document.querySelectorAll('[data-ovpane]').forEach((p) => { p.hidden = p.dataset.ovpane !== ovTab; });
    renderSales();
    if (ovTab === 'sales' && session) api('/v1/atelier/sales').then((s) => { salesData = s; renderSales(); }).catch((e) => { $('ov-where').textContent = e.message; });
    $('ov-mkt-stats').replaceChildren(stat('Emails sent', '[0]', 'this month'), stat('Notifications sent', '[0]', 'this month'), stat('Opened', '[–]'), stat('People who can be reached', '[0]'));
  }
  document.querySelectorAll('[data-ovtab]').forEach((b) => b.addEventListener('click', () => { ovTab = b.dataset.ovtab; renderReport(); }));

  // ================= events and tickets =================
  let eventList = [];
  const pad = (n) => String(n).padStart(2, '0');
  const toLocal = (iso) => { const d = new Date(iso); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`; };
  const fromLocal = (v) => new Date(v).toISOString();
  function renderEvents() {
    $('ev-list').replaceChildren(...(eventList.length ? eventList.map(renderEvent) : [el('p', { className: 'empty', textContent: 'No events yet. Add the first one above.' })]));
  }
  function renderEvent(e) {
    const save = (patch, undo, done) => async () => {
      try { eventList = await api(`/v1/atelier/events/${e.id}`, json('PATCH', patch())); renderEvents(); say('ev-msg', done || 'Saved.', 'good'); } catch (err) { if (undo) undo(); say('ev-msg', err.message, 'bad'); }
    };
    const field = (label, input) => el('label', { className: 'muted' }, label, input);
    const title = el('input', { type: 'text', value: e.title, maxLength: 80, ariaLabel: 'Title' }), venue = el('input', { type: 'text', value: e.venue, maxLength: 80, ariaLabel: 'Venue' });
    const when = el('input', { type: 'datetime-local', value: toLocal(e.startsAt), ariaLabel: 'When' }), colour = el('input', { type: 'color', value: e.coverColour.toLowerCase(), ariaLabel: 'Cover colour' });
    const about = el('textarea', { rows: 3, value: e.about, maxLength: 1000, placeholder: '[A few lines about the event.]', ariaLabel: 'About' });
    const pub = el('input', { type: 'checkbox', checked: e.published, role: 'switch', ariaLabel: `${e.title} in the app` });
    title.addEventListener('change', save(() => ({ title: title.value }), () => { title.value = e.title; }));
    venue.addEventListener('change', save(() => ({ venue: venue.value }), () => { venue.value = e.venue; }));
    when.addEventListener('change', save(() => ({ startsAt: fromLocal(when.value) }), () => { when.value = toLocal(e.startsAt); }));
    colour.addEventListener('change', save(() => ({ coverColour: colour.value }), () => { colour.value = e.coverColour.toLowerCase(); }));
    about.addEventListener('change', save(() => ({ about: about.value }), () => { about.value = e.about; }));
    pub.addEventListener('change', save(() => ({ published: pub.checked }), () => { pub.checked = !pub.checked; }, pub.checked ? `${e.title} is in the app.` : `${e.title} is out of the app.`));
    const tickets = e.tickets.map((t) => {
      const tsave = (patch, undo) => async () => { try { eventList = await api(`/v1/atelier/event-tickets/${t.id}`, json('PATCH', patch())); renderEvents(); say('ev-msg', 'Saved.', 'good'); } catch (err) { if (undo) undo(); say('ev-msg', err.message, 'bad'); } };
      const n = el('input', { type: 'text', value: t.name, maxLength: 40, ariaLabel: 'Ticket name' }), pr = el('input', { type: 'number', min: 0, step: 500, value: String(t.price), ariaLabel: `Price of ${t.name}` }), q = el('input', { type: 'number', min: 0, step: 1, value: String(t.quantity), ariaLabel: `How many ${t.name} tickets exist` });
      n.addEventListener('change', tsave(() => ({ name: n.value }), () => { n.value = t.name; }));
      pr.addEventListener('change', tsave(() => ({ price: Number(pr.value || 0) }), () => { pr.value = String(t.price); }));
      q.addEventListener('change', tsave(() => ({ quantity: Number(q.value || 0) }), () => { q.value = String(t.quantity); }));
      return el('div', { className: 'tkrow' }, n, pr, q, el('span', { className: 'muted', textContent: `${t.sold} sold` }));
    });
    const tn = el('input', { type: 'text', maxLength: 40, placeholder: 'e.g. General', ariaLabel: 'New ticket name' }), tp = el('input', { type: 'number', min: 0, step: 500, placeholder: '₦ price', ariaLabel: 'New ticket price' }), tq = el('input', { type: 'number', min: 0, step: 1, placeholder: 'How many', ariaLabel: 'New ticket count' });
    const tadd = el('button', { className: 'small', textContent: 'Add ticket' });
    tadd.addEventListener('click', async () => {
      try { eventList = await api(`/v1/atelier/events/${e.id}/tickets`, json('POST', { name: tn.value, price: Number(tp.value || 0), quantity: Number(tq.value || 0) })); renderEvents(); say('ev-msg', 'Ticket added.', 'good'); } catch (err) { say('ev-msg', err.message, 'bad'); }
    });
    return el('div', { className: `evcard${e.published ? '' : ' off'}` },
      el('div', { className: 'row', style: 'justify-content:space-between' }, el('b', { textContent: e.published ? 'In the app' : 'Draft (not in the app)' }), el('label', { className: 'switch' }, pub, el('span', { textContent: e.published ? 'Published' : 'Off' }))),
      el('div', { className: 'evgrid' }, field('Title', title), field('Venue', venue), field('When', when), el('label', { className: 'muted', style: 'max-width:90px' }, 'Cover', colour)),
      field('About', about),
      el('div', {}, el('div', { className: 'phead', style: 'text-align:left;margin-bottom:6px', textContent: 'Tickets' }),
        el('div', { style: 'display:grid;gap:8px' }, ...(tickets.length ? tickets : [el('span', { className: 'muted', textContent: 'No tickets yet.' })]),
          el('div', { className: 'tkrow' }, tn, tp, tq, tadd))));
  }
  async function showEvents() {
    $('ev-banner').hidden = true; $('ev-body').hidden = false;
    try { eventList = await api('/v1/atelier/events'); renderEvents(); }
    catch (e) { $('ev-banner').hidden = false; $('ev-banner').textContent = e.message; $('ev-body').hidden = true; }
  }
  $('ev-add').addEventListener('click', async () => {
    if (!$('ev-new-when').value) { say('ev-msg', 'Choose when it happens.', 'bad'); return; }
    try {
      eventList = await api('/v1/atelier/events', json('POST', { title: $('ev-new-title').value, venue: $('ev-new-venue').value, startsAt: fromLocal($('ev-new-when').value), coverColour: $('ev-new-colour').value }));
      $('ev-new-title').value = ''; $('ev-new-venue').value = ''; $('ev-new-when').value = ''; renderEvents(); say('ev-msg', 'Event added, switched off. Add its tickets, then switch it on.', 'good');
    } catch (e) { say('ev-msg', e.message, 'bad'); }
  });

  // ================= users =================
  // Everyone who has signed up, newest first, 50 at a time. A super admin can delete a person (type their email to confirm).
  let people = [], peoplePage = 0, peopleTotal = 0;
  const when = (iso) => (iso ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : 'Never');
  function deleteButton(p) {
    const b = el('button', { className: 'small', type: 'button', textContent: 'Delete', ariaLabel: `Delete ${p.email || 'this person'}` });
    if (p.staff || !p.email) { b.disabled = true; b.title = p.staff ? 'On the team. Remove them from the Team page first.' : 'No email to confirm with.'; }
    b.addEventListener('click', () => removePerson(p));
    return b;
  }
  async function removePerson(p) {
    const typed = prompt(`Delete ${p.name || p.email} for good?\n\nTheir sign-in, saved addresses and alerts are removed. Orders they paid for are kept. This cannot be undone.\n\nType their email to confirm:\n${p.email}`);
    if (typed === null) return;
    try {
      await api(`/v1/atelier/users/${encodeURIComponent(p.id)}`, json('DELETE', { email: typed.trim() }));
      people = people.filter((o) => o.id !== p.id); peopleTotal = Math.max(0, peopleTotal - 1);
      renderUsers();
      say('us-msg', `${p.email} was deleted. Their paid orders are kept.`, 'good');
    } catch (e) { say('us-msg', e.message, 'bad'); }
  }
  function renderUsers() {
    const q = $('us-q').value.trim().toLowerCase();
    const shown = people.filter((p) => !q || `${p.name || ''} ${p.email || ''}`.toLowerCase().includes(q));
    $('us-count').textContent = `${plural(peopleTotal, 'person', 'people')} signed up`;
    const head = ['Person', 'Signed up with', 'Joined', 'Last in', 'Email', ''].map((t) => el('b', { className: 'muted', textContent: t }));
    const rows = shown.flatMap((p) => [
      el('span', {}, el('b', { textContent: p.name || p.email || 'No email' }), p.name && p.email ? el('div', { className: 'muted', textContent: p.email }) : '', p.staff ? el('span', { className: 'badge live', textContent: 'Staff' }) : ''),
      el('span', { textContent: p.signedUpWith }), el('span', { textContent: when(p.createdAt) }), el('span', { textContent: when(p.lastSignInAt) }),
      el('span', { className: p.emailConfirmed ? 'good' : 'muted', textContent: p.emailConfirmed ? 'Confirmed' : 'Not confirmed' }),
      deleteButton(p)]);
    const grid = $('us-grid');
    grid.style.gridTemplateColumns = 'minmax(180px,2fr) repeat(4,minmax(90px,1fr)) 80px';
    grid.replaceChildren(...head, ...(rows.length ? rows : []));
    if (!rows.length) grid.replaceChildren(el('p', { className: 'empty', style: 'grid-column:1/-1', textContent: people.length ? 'Nobody matches that.' : 'Nobody has signed up yet.' }));
    $('us-more').hidden = people.length >= peopleTotal;
    $('us-msg').textContent = people.length < peopleTotal ? `Showing ${people.length} of ${peopleTotal}.` : '';
  }
  async function loadPeople(page) {
    const r = await api(`/v1/atelier/users?page=${page}&per_page=50`);
    people = page === 1 ? r.people : [...people, ...r.people.filter((p) => !people.some((o) => o.id === p.id))];
    peoplePage = page; peopleTotal = r.total;
    if (page === 1) $('us-week').textContent = `${plural(r.newThisWeek, 'person', 'people')} joined in the last 7 days${r.total > r.perPage ? ' (of the newest 50)' : ''}.`;
    renderUsers();
  }
  async function showUsers() {
    $('us-banner').hidden = true; $('us-body').hidden = false;
    try { await loadPeople(1); }
    catch (e) { $('us-banner').hidden = false; $('us-banner').textContent = e.message; $('us-body').hidden = true; }
  }
  $('us-q').addEventListener('input', renderUsers);
  $('us-more').addEventListener('click', async () => {
    $('us-more').disabled = true;
    try { await loadPeople(peoplePage + 1); } catch (e) { $('us-msg').className = 'bad'; $('us-msg').textContent = e.message; }
    $('us-more').disabled = false;
  });

  // ================= videos =================
  const MAX_FILM_BYTES = 200 * 1024 * 1024, MAX_FILM_SECONDS = 120, CHUNK = 20 * 1024 * 1024;
  let videoList = [];
  const clock = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  function renderVideos() {
    $('vd-list').replaceChildren(...(videoList.length ? videoList.map(renderVideo) : [el('p', { className: 'empty', textContent: 'No films yet. Add the first one above.' })]));
  }
  function renderVideo(v) {
    const save = (patch, undo, done) => async () => {
      try { videoList = await api(`/v1/atelier/videos/${v.id}`, json('PATCH', patch())); renderVideos(); say('vd-msg', done || 'Saved.', 'good'); } catch (err) { if (undo) undo(); say('vd-msg', err.message, 'bad'); }
    };
    const title = el('input', { type: 'text', value: v.title, maxLength: 80, ariaLabel: 'Title' });
    const about = el('input', { type: 'text', value: v.about, maxLength: 400, placeholder: '[A line about the film.]', ariaLabel: 'A line about the film' });
    const pub = el('input', { type: 'checkbox', checked: v.published, role: 'switch', ariaLabel: `${v.title} in the app` });
    const del = el('button', { className: 'small', textContent: 'Delete' });
    title.addEventListener('change', save(() => ({ title: title.value }), () => { title.value = v.title; }));
    about.addEventListener('change', save(() => ({ about: about.value }), () => { about.value = v.about; }));
    pub.addEventListener('change', save(() => ({ published: pub.checked }), () => { pub.checked = !pub.checked; }, pub.checked ? `${v.title} is in the app.` : `${v.title} is out of the app.`));
    del.addEventListener('click', async () => {
      if (!confirm(`Delete "${v.title}" for good? Switch it off instead if you may want it back.`)) return;
      try { videoList = await api(`/v1/atelier/videos/${v.id}`, { method: 'DELETE' }); renderVideos(); say('vd-msg', 'Deleted.', 'good'); } catch (err) { say('vd-msg', err.message, 'bad'); }
    });
    return el('div', { className: `evcard${v.published ? '' : ' off'}` },
      el('div', { className: 'row', style: 'justify-content:space-between;align-items:center' },
        el('span', { className: 'muted', textContent: `${clock(v.durationSeconds)} · ${v.megabytes} MB` }),
        el('label', { className: 'switch' }, pub, el('span', { textContent: v.published ? 'In the app' : 'Off' }))),
      el('div', { style: 'display:grid;grid-template-columns:120px 1fr;gap:12px;align-items:start' },
        v.posterUrl ? el('img', { src: v.posterUrl, alt: v.title, style: 'width:120px;height:90px;object-fit:contain;background:var(--soft);border-radius:10px' }) : el('div', { style: 'width:120px;height:90px;background:var(--soft);border-radius:10px' }),
        el('div', { style: 'display:grid;gap:8px' }, title, about, del)));
  }
  async function showVideos() {
    $('vd-banner').hidden = true; $('vd-body').hidden = false;
    try { videoList = await api('/v1/atelier/videos'); renderVideos(); }
    catch (e) { $('vd-banner').hidden = false; $('vd-banner').textContent = e.message; $('vd-body').hidden = true; }
  }
  // How long is this film, read from the file itself in the browser, so a film that is too long is refused before a big upload starts.
  const filmSeconds = (file) => new Promise((resolve) => {
    const v = document.createElement('video'), url = URL.createObjectURL(file);
    v.preload = 'metadata'; v.onloadedmetadata = () => { URL.revokeObjectURL(url); resolve(v.duration); }; v.onerror = () => { URL.revokeObjectURL(url); resolve(null); }; v.src = url;
  });
  // Sends the film to Cloudinary in 20 MB pieces (so a big file and a slow connection are fine), with a progress bar.
  function sendFilm(file, ticket, onProgress) {
    const id = `${Date.now()}-${Math.random().toString(16).slice(2)}`;
    const send = (start, end) => new Promise((resolve, reject) => {
      const form = new FormData();
      form.append('file', file.slice(start, end), file.name);
      Object.entries({ api_key: ticket.apiKey, timestamp: ticket.timestamp, signature: ticket.signature, folder: ticket.folder, public_id: ticket.public_id }).forEach(([k, val]) => form.append(k, val));
      const x = new XMLHttpRequest();
      x.open('POST', ticket.uploadUrl);
      if (file.size > CHUNK) { x.setRequestHeader('X-Unique-Upload-Id', id); x.setRequestHeader('Content-Range', `bytes ${start}-${end - 1}/${file.size}`); }
      x.upload.onprogress = (e) => { if (e.lengthComputable) onProgress((start + e.loaded) / file.size); };
      x.onload = () => { let j = {}; try { j = JSON.parse(x.responseText); } catch { /* not JSON */ } if (x.status >= 200 && x.status < 300) resolve(j); else reject(new Error((j.error && j.error.message) || `The video store refused the film (${x.status}).`)); };
      x.onerror = () => reject(new Error('Could not reach the video store. Check your connection and try again.'));
      x.send(form);
    });
    return (async () => { let last = {}; for (let start = 0; start < file.size; start += CHUNK) last = await send(start, Math.min(start + CHUNK, file.size)); return last; })();
  }
  $('vd-add').addEventListener('click', async () => {
    const file = $('vd-file').files[0], title = $('vd-title').value.trim(), bar = $('vd-bar'), btn = $('vd-add');
    if (!file) { say('vd-msg', 'Choose a film first.', 'bad'); return; }
    if (!title) { say('vd-msg', 'Give the film a title.', 'bad'); return; }
    if (file.size > MAX_FILM_BYTES) { say('vd-msg', 'That film is larger than 200 MB.', 'bad'); return; }
    btn.disabled = true; say('vd-msg', 'Checking the film…');
    try {
      const secs = await filmSeconds(file);
      if (secs && secs > MAX_FILM_SECONDS + 1) throw new Error(`That film is ${Math.round(secs)} seconds. Films can be up to 2 minutes.`);
      const ticket = await api('/v1/atelier/videos/upload-ticket', { method: 'POST' });
      bar.hidden = false; bar.value = 0; say('vd-msg', 'Uploading… you can leave this page open and carry on elsewhere in the Atelier.');
      const sent = await sendFilm(file, ticket, (f) => { bar.value = f; });
      say('vd-msg', 'Checking it arrived…');
      videoList = await api('/v1/atelier/videos', json('POST', { title, about: $('vd-about').value, publicId: sent.public_id, publish: $('vd-publish').checked }));
      $('vd-file').value = ''; $('vd-title').value = ''; $('vd-about').value = ''; $('vd-publish').checked = false; renderVideos();
      say('vd-msg', 'Film added.', 'good');
    } catch (e) { say('vd-msg', e.message, 'bad'); }
    bar.hidden = true; btn.disabled = false;
  });

  // ================= notifications: a kind (each fills in a starting text), the words, a picture, a phone preview, a test to me =================
  const NT_KINDS = {
    plain: { title: '', text: '' },
    picture: { title: 'Look what just arrived', text: 'Open the app to see it framed.', pic: true },
    newart: { title: 'New on the walls', text: '[Ten] new [Abstract] prints are in. Open Uncollos to see them framed.', pic: true },
    offer: { title: '[20%] off [Nature] prints', text: 'Until [Sunday]. Framed and delivered to your door.', pic: true },
    event: { title: '[Event name], [date]', text: 'Tickets are open in the app. [Place], [time].', pic: true },
    lowstock: { title: 'Only [3] copies left', text: '[Piece name] is nearly gone. When every copy is sold, it is not made again.', pic: true },
    furniture: { title: 'New: [the piece]', text: 'Made to order in [two weeks]. Ask about it in the chat.', pic: true },
    memes: { title: 'New memes: [the pack]', text: '[Twelve] new memes, from ₦100. Open Memes in the app.', pic: true },
    season: { title: 'Detty December picks', text: 'Framed art for full houses. [15%] off until [31 December].', pic: true },
    comeback: { title: 'A lot is new on the walls', text: '[Number] new pieces since you last looked. Come and see.', pic: false },
  };
  let ntKind = 'plain', ntImage = '';
  const ntPreview = () => {
    $('nt-prev-title').textContent = $('nt-title').value.trim() || 'Title'; $('nt-prev-text').textContent = $('nt-text').value.trim() || 'Message';
    $('nt-prev-img').hidden = !ntImage; if (ntImage) $('nt-prev-img').src = ntImage;
    $('nt-pic-clear').hidden = !ntImage;
  };
  ['nt-title', 'nt-text'].forEach((id) => $(id).addEventListener('input', ntPreview));
  document.querySelectorAll('#nt-kinds .k-ico').forEach((n) => n.append(icon(n.dataset.icon, 22)));
  document.querySelectorAll('#nt-kinds [data-ntkind]').forEach((b) => b.addEventListener('click', () => {
    ntKind = b.dataset.ntkind;
    document.querySelectorAll('#nt-kinds [data-ntkind]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    const k = NT_KINDS[ntKind];
    const typed = $('nt-title').value.trim() || $('nt-text').value.trim();
    if (!typed || window.confirm('Replace what you typed with the starting text for this kind?')) { $('nt-title').value = k.title; $('nt-text').value = k.text; }
    $('nt-pic-wrap').hidden = !k.pic; if (!k.pic) ntImage = '';
    ntPreview();
  }));
  $('nt-pic-pick').addEventListener('click', () => $('nt-pic').click());
  $('nt-pic-clear').addEventListener('click', () => { ntImage = ''; ntPreview(); });
  $('nt-pic').addEventListener('change', async (e) => {
    const f = e.target.files[0]; e.target.value = '';
    if (!f) return;
    $('nt-pic-state').textContent = 'Sending the picture…';
    const form = new FormData(); form.append('file', f);
    try { ntImage = (await api('/v1/atelier/notifications/picture', { method: 'POST', body: form })).url; $('nt-pic-state').textContent = 'Picture ready.'; }
    catch (err) { $('nt-pic-state').textContent = err.message; }
    ntPreview();
  });
  async function showNotifications() {
    $('nt-msg').textContent = '';
    try { const a = await api('/v1/atelier/notifications'); $('nt-count').textContent = a.ready ? `Everyone sees it under the bell. ${plural(a.phones, 'phone', 'phones')} also get an alert.` : 'Notifications are being set up: reload in a minute.'; }
    catch (e) { $('nt-msg').className = 'bad'; $('nt-msg').textContent = e.message; }
  }
  const ntBody = () => ({ title: $('nt-title').value.trim(), body: $('nt-text').value.trim(), imageUrl: ntImage });
  const ntCheck = (b) => { if (b.title.length < 2 || b.body.length < 2) { say('nt-msg', 'Write a title and a message.', 'bad'); return false; } if (/\[[^\]]+\]/.test(b.title + b.body)) { say('nt-msg', 'Fill in the words in [brackets] first.', 'bad'); return false; } return true; };
  $('nt-test').addEventListener('click', async () => {
    const body = ntBody(); if (!ntCheck(body)) return;
    $('nt-test').disabled = true;
    try {
      const r = await api('/v1/atelier/notifications/test', json('POST', body));
      say('nt-msg', !r.phones ? 'None of your phones has alerts switched on: open the Uncollos app signed in as you, allow notifications, then try again.'
        : r.sent ? `Sent to ${plural(r.sent, 'of your phones', 'of your phones')}. Alerts work if it arrives in a few seconds.` : `Your ${plural(r.phones, 'phone was', 'phones were')} found, but the alert service did not take it. Try again in a minute.`, r.sent ? 'good' : 'bad');
    } catch (e) { say('nt-msg', e.message, 'bad'); }
    $('nt-test').disabled = false;
  });
  $('nt-send').addEventListener('click', async () => {
    const body = ntBody(), btn = $('nt-send'); if (!ntCheck(body)) return;
    if (!window.confirm(`Send "${body.title}" to everyone? It cannot be taken back.`)) return;
    btn.disabled = true;
    try { const r = await api('/v1/atelier/notifications', json('POST', body)); $('nt-title').value = ''; $('nt-text').value = ''; ntImage = ''; ntPreview(); say('nt-msg', `Sent. ${plural(r.phones, 'phone', 'phones')} took the alert.`, 'good'); }
    catch (e) { say('nt-msg', e.message, 'bad'); }
    btn.disabled = false;
  });

  // ================= orders =================
  // An order is "paid" only on Paystack's word. Here staff only move it along as it is made.
  const STEP_NAMES = { waiting: 'Waiting for payment', paid: 'Paid', made: 'Printed and framed', ready: 'Ready for Goyar', sent: 'On its way', delivered: 'Delivered', cancelled: 'Cancelled' };
  const MOVABLE = ['paid', 'made', 'ready', 'sent', 'delivered'];
  let orderPage = { ready: true, paymentsOn: false, orders: [] };
  const naira = (n) => `₦${Number(n).toLocaleString('en-US')}`;
  const shortDay = (iso) => (iso ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : '');

  function stepControl(o) {
    if (o.status === 'cancelled') return el('span', { className: 'muted', textContent: STEP_NAMES.cancelled });
    const choices = o.status === 'waiting' ? ['waiting', 'cancelled'] : [...MOVABLE, 'cancelled'];
    const select = el('select', { ariaLabel: `Step of order ${o.number}` }, ...choices.map((s) => el('option', { value: s, textContent: STEP_NAMES[s], selected: s === o.status })));
    select.addEventListener('change', async () => {
      const to = select.value;
      if (to === 'cancelled' && !window.confirm(`Cancel order ${o.number}?${o.status === 'waiting' ? '' : ' It has been paid, so you will need to refund it in Paystack.'}`)) { select.value = o.status; return; }
      select.disabled = true;
      try { orderPage = await api(`/v1/atelier/orders/${o.id}`, json('PATCH', { status: to })); renderOrders(); }
      catch (e) { $('or-msg').className = 'bad'; $('or-msg').textContent = e.message; select.value = o.status; select.disabled = false; }
    });
    return select;
  }

  function renderOrders() {
    const want = $('or-filter').value;
    const shown = orderPage.orders.filter((o) => !want || o.status === want);
    $('or-count').textContent = `${plural(orderPage.orders.length, 'order', 'orders')}, newest first.`;
    $('or-banner').hidden = orderPage.ready && orderPage.paymentsOn;
    $('or-banner').textContent = !orderPage.ready ? 'Orders are being set up: reload in a minute.' : 'Payment is switched off, so nobody can order yet. Add PAYSTACK_SECRET_KEY in Railway.';
    const head = ['Order', 'Buyer', 'Items', 'Total', 'Paid', 'Step'].map((t) => el('b', { className: 'muted', textContent: t }));
    const rows = shown.flatMap((o) => {
      const paid = !!o.paidAt;
      return [
        el('span', {}, el('b', { textContent: o.number }), el('div', { className: 'muted', textContent: shortDay(o.createdAt) }), o.note ? el('div', { className: 'bad', textContent: o.note }) : ''),
        el('span', {}, el('b', { textContent: o.name }), el('div', { className: 'muted', textContent: `${o.street}, ${o.city}, ${o.state}` }), el('div', { className: 'muted', textContent: `${o.phone} · ${o.email}` })),
        el('span', {}, ...o.items.map((i) => el('div', {}, el('span', { textContent: `${i.qty} × ${i.title}` }), el('div', { className: 'muted', textContent: i.detail })))),
        el('span', {}, el('b', { textContent: naira(o.total) }), el('div', { className: 'muted', textContent: `delivery ${naira(o.deliveryFee)}` })),
        el('span', {}, el('span', { className: paid ? 'badge live' : 'badge', textContent: paid ? 'Paid' : 'Not paid' })),
        el('span', { style: 'display:grid;gap:6px' }, stepControl(o), o.status === 'waiting' || o.status === 'cancelled' ? '' : el('span', { className: 'row' }, act('Stickers', () => stickers(`/v1/atelier/orders/${o.id}/labels`, `Stickers for ${o.number}`, 'or-msg')), o.status === 'delivered' ? '' : act('Goyar', () => goyarBox(o))))];
    });
    const grid = $('or-grid');
    grid.style.gridTemplateColumns = 'minmax(90px,.8fr) minmax(170px,1.4fr) minmax(170px,1.4fr) minmax(90px,.6fr) 80px minmax(170px,1fr)';
    grid.style.rowGap = '14px';
    grid.style.alignItems = 'start';
    grid.replaceChildren(...head, ...rows);
    if (!rows.length) grid.replaceChildren(el('p', { className: 'empty', style: 'grid-column:1/-1', textContent: orderPage.orders.length ? 'No orders at that step.' : 'No orders yet.' }));
  }
  async function showOrders() {
    $('or-msg').textContent = '';
    $('or-goyar').hidden = true;
    try { orderPage = await api('/v1/atelier/orders'); renderOrders(); }
    catch (e) { $('or-msg').className = 'bad'; $('or-msg').textContent = e.message; }
  }
  $('or-filter').addEventListener('change', renderOrders);
  $('or-reload').addEventListener('click', showOrders);

  // ================= stickers and Goyar =================
  const act = (text, run) => { const b = el('button', { className: 'small', textContent: text }); b.addEventListener('click', run); return b; };
  const note = (id, text, tone) => { $(id).textContent = text; $(id).className = tone || ''; };

  // The server draws each square pattern; it is shown as a picture, never as part of the page.
  async function stickers(path, title, msg) {
    try {
      const labels = await api(path);
      if (!labels.length) { note(msg, 'No numbered copies there yet.', 'bad'); return; }
      $('sheet-title').textContent = title;
      $('sheet-grid').replaceChildren(...labels.map((l) => el('div', { className: 'sticker' },
        el('b', { textContent: 'UNCOLLOS' }), el('div', { textContent: l.title }),
        el('img', { src: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(l.qrSvg)}`, alt: `Code for ${l.title}` }),
        el('div', { textContent: l.editionSize === 1 ? 'Single release' : `Copy ${l.copyNo} of ${l.editionSize}` }),
        el('div', { textContent: 'Scan to check this copy' }))));
      $('sheet').hidden = false;
    } catch (e) { note(msg, e.message, 'bad'); }
  }
  $('sheet-close').addEventListener('click', () => { $('sheet').hidden = true; });
  $('sheet-print').addEventListener('click', () => window.print());

  const GOYAR_STEPS = { none: 'Not asked yet', retry: 'Goyar did not answer', requested: 'Looking for a rider', offered: 'Offered to a rider', assigned: 'Rider accepted', picked_up: 'Rider has it', at_drop: 'Rider is at the door', delivered: 'Delivered', failed: 'Coming back', returned: 'Came back', cancelled: 'Rider cancelled' };
  const readPoint = (text) => { const parts = text.split(',').map((x) => Number(x.trim())); return text.includes(',') && parts.length === 2 && parts.every(Number.isFinite) ? { lat: parts[0], lng: parts[1] } : null; };
  async function goyarBox(o) {
    const box = $('or-goyar'), path = `/v1/atelier/orders/${o.id}/goyar`;
    box.hidden = false;
    box.replaceChildren(el('p', { className: 'muted', textContent: `Asking about ${o.number}…` }));
    box.scrollIntoView({ block: 'nearest' });
    let d;
    try { d = await api(path); } catch (e) { box.replaceChildren(el('p', { className: 'bad', textContent: e.message })); return; }
    const says = el('p', { role: 'status', className: 'bad' });
    const run = async (fn) => { says.textContent = ''; try { await fn(); await goyarBox(o); } catch (e) { says.textContent = e.message; } };
    const idle = ['none', 'retry', 'cancelled', 'returned'].includes(d.status);
    const lines = [`Goyar for ${o.number}: ${GOYAR_STEPS[d.status] || d.status}`];
    if (d.pickupCode) lines.push(`Pickup code: ${d.pickupCode}. Tell the rider when they collect.`);
    if (d.rider) lines.push([d.rider.rider_first_name, d.rider.vehicle_colour, d.rider.vehicle_type, d.rider.vehicle_plate].filter(Boolean).join(' · '));
    if (d.fee !== null) lines.push(`${d.agreed ? 'Your agreed price' : 'Goyar charges'}: ${naira(d.fee)}${idle && d.etaMinutes ? `, about ${d.etaMinutes} min` : ''}`);
    if (d.note) lines.push(d.note);
    if (idle && !d.canAsk) lines.push(d.whyNot);
    const row = el('div', { className: 'row' });
    const needsPoint = idle && d.lat === null && d.whyNot.includes('no map pin');
    const point = el('input', { type: 'text', maxLength: 40, placeholder: 'Map point: 4.8156, 7.0498', ariaLabel: 'Map point of the address', style: 'width:240px' });
    if (needsPoint) row.append(point);
    if (idle && (d.canAsk || needsPoint)) row.append(act('Ask Goyar for a rider', () => run(() => api(path, json('POST', needsPoint ? readPoint(point.value) || {} : {})))));
    if (['requested', 'offered', 'assigned'].includes(d.status)) row.append(act('Cancel the rider', () => { if (window.confirm('Cancel the rider?')) run(() => api(path, { method: 'DELETE' })); }));
    if (d.status === 'failed') {
      const code = el('input', { type: 'text', maxLength: 4, placeholder: 'Returning rider\'s code', ariaLabel: 'Code the returning rider shows', style: 'width:200px' });
      row.append(code, act('I have the parcel back', () => run(async () => { const r = await api(`${path}/returned`, json('POST', { code: code.value.trim() })); if (!r.ok) throw new Error(`That code is wrong. ${r.triesLeft} tries left.`); })));
    }
    row.append(act('Close', () => { box.hidden = true; }));
    box.replaceChildren(...lines.map((t) => el('p', { textContent: t, style: 'margin:0 0 6px' })), row, says);
  }

  async function showPickup() {
    note('gp-msg', '');
    try {
      const s = await api('/v1/atelier/delivery-settings');
      $('gp-state').textContent = s.connected ? 'Goyar is connected.' : 'Goyar is not connected yet: its server has to be online and its key added to ours.';
      if (s.pickup) { $('gp-name').value = s.pickup.placeName; $('gp-area').value = s.pickup.area; $('gp-contact').value = s.pickup.contact; $('gp-point').value = `${s.pickup.lat}, ${s.pickup.lng}`; }
    } catch (e) { note('gp-msg', e.message, 'bad'); }
  }
  $('gp-save').addEventListener('click', async () => {
    const at = readPoint($('gp-point').value);
    if (!at) { note('gp-msg', 'Type the map point as two numbers, such as 4.8156, 7.0498.', 'bad'); return; }
    try { await api('/v1/atelier/delivery-settings', json('PUT', { placeName: $('gp-name').value, area: $('gp-area').value, contact: $('gp-contact').value, ...at })); note('gp-msg', 'Saved.', 'good'); }
    catch (e) { note('gp-msg', e.message, 'bad'); }
  });

  // ================= furniture =================
  let furn = { ready: true, items: [] }, editing = null, furnOpenId = null, fuKind = '';
  // editing: the id of the piece in the form, or null for a new one
  const fuPiece = () => furn.items.find((x) => x.id === editing);
  const colourRow = (c = { name: '', hex: '#8a6544' }) => {
    const name = el('input', { type: 'text', value: c.name, maxLength: 30, placeholder: 'e.g. Oak', ariaLabel: 'Colour name' });
    const hex = el('input', { type: 'color', value: c.hex.toLowerCase(), ariaLabel: 'Colour', style: 'width:52px' });
    const remove = el('button', { type: 'button', className: 'small', textContent: 'Remove' });
    const row = el('div', { style: 'display:grid;grid-template-columns:minmax(0,1fr) 52px auto;gap:8px;align-items:center' }, name, hex, remove);
    remove.addEventListener('click', () => row.remove());
    return row;
  };
  function renderFormPictures() {
    const piece = fuPiece();
    $('fu-pictures').replaceChildren(...(piece ? piece.pictures : []).map((p) => {
      const remove = el('button', { type: 'button', className: 'small', textContent: 'Remove' });
      remove.addEventListener('click', async () => {
        remove.disabled = true;
        try { furn = await api(`/v1/atelier/furniture/${editing}/pictures/${p.id}`, { method: 'DELETE' }); renderFurniture(); renderFormPictures(); }
        catch (e) { say('fu-msg', e.message, 'bad'); remove.disabled = false; }
      });
      return el('span', { style: 'display:grid;gap:4px;justify-items:center' }, el('img', { src: p.imageUrl, alt: '', style: 'width:76px;height:76px;object-fit:contain;background:var(--soft);border-radius:8px' }), remove);
    }));
  }
  function fillForm(piece) {
    editing = piece ? piece.id : null;
    $('fu-form-title').textContent = piece ? `Edit ${piece.name}` : 'Add a piece';
    $('fu-name').value = piece ? piece.name : '';
    $('fu-category').value = piece ? piece.category : '';
    $('fu-price').value = piece && piece.price ? piece.price : '';
    $('fu-make').value = piece ? piece.makeTime || '' : '';
    $('fu-w').value = piece ? piece.widthIn : '';
    $('fu-d').value = piece ? piece.depthIn : '';
    $('fu-h').value = piece ? piece.heightIn : '';
    $('fu-made').checked = !!(piece && piece.madeToOrder);
    $('fu-stock').value = piece ? piece.stock : 1;
    $('fu-stock-box').hidden = $('fu-made').checked;
    $('fu-about').value = piece ? piece.about : '';
    $('fu-files').value = '';
    $('fu-colours').replaceChildren(...(piece ? piece.colours : []).map(colourRow));
    renderFormPictures();
  }
  function renderPiece(p) {
    const on = el('input', { type: 'checkbox', checked: p.published, role: 'switch', ariaLabel: `${p.name} in the app` });
    on.addEventListener('change', async () => {
      try { furn = await api(`/v1/atelier/furniture/${p.id}`, json('PATCH', { published: on.checked })); renderFurniture(); say('fu-msg', on.checked ? `${p.name} is in the app.` : `${p.name} is out of the app.`, 'good'); }
      catch (e) { on.checked = !on.checked; say('fu-msg', e.message, 'bad'); }
    });
    const edit = el('button', { className: 'small', textContent: 'Edit' }), del = el('button', { className: 'small', textContent: 'Delete' });
    edit.addEventListener('click', () => { fillForm(p); $('fu-form-title').scrollIntoView({ behavior: 'smooth', block: 'start' }); });
    del.addEventListener('click', async () => {
      if (!window.confirm(`Delete "${p.name}" and its pictures for good? Switch it off instead if you may want it back. Past orders keep their record of it.`)) return;
      try { furn = await api(`/v1/atelier/furniture/${p.id}`, { method: 'DELETE' }); if (editing === p.id) fillForm(null); renderFurniture(); say('fu-msg', 'Deleted.', 'good'); }
      catch (e) { say('fu-msg', e.message, 'bad'); }
    });
    const stock = p.madeToOrder ? 'Made to order' : p.stock ? `${p.stock} in stock` : 'Sold out';
    const first = p.pictures[0];
    return el('div', { className: `evcard${p.published ? '' : ' off'}` },
      el('div', { style: 'display:grid;grid-template-columns:96px minmax(0,1fr);gap:12px;align-items:start' },
        first ? el('img', { src: first.imageUrl, alt: p.name, style: 'width:96px;height:96px;object-fit:contain;background:var(--soft);border-radius:10px' }) : el('div', { className: 'muted', textContent: 'No picture', style: 'width:96px;height:96px;background:var(--soft);border-radius:10px;display:grid;place-items:center' }),
        el('div', { style: 'display:grid;gap:6px' },
          el('div', { className: 'row', style: 'justify-content:space-between' }, el('b', { textContent: p.name }), el('label', { className: 'switch' }, on, el('span', { textContent: p.published ? 'In the app' : 'Off' }))),
          el('span', { className: 'muted', textContent: `${p.category} · ${p.price ? naira(p.price) : 'Asking price'}${p.makeTime ? ` · ${p.makeTime} to make` : ''} · ${p.widthIn} × ${p.depthIn} × ${p.heightIn} in` }),
          el('div', { className: 'row' }, el('span', { className: 'badge', textContent: stock }), edit, del))));
  }
  // One button for a whole kind: "Switch on all 5" while any is off, "Switch all off" when all are on.
  function kindSwitch(kind) {
    const mine = furn.items.filter((x) => x.category === kind), off = mine.filter((x) => !x.published).length;
    const on = off > 0;
    const b = el('button', { type: 'button', className: on ? 'small primary' : 'small', style: 'margin-left:auto', textContent: on ? `Switch on all ${off} in ${kind}` : `Switch all ${kind} off` });
    b.addEventListener('click', async () => {
      if (!on && !confirm(`Take all ${mine.length} ${kind} out of the app?`)) return;
      b.disabled = true;
      try {
        const r = await api('/v1/atelier/furniture/switch-kind', json('POST', { category: kind, published: on }));
        furn = { ...r.page, loaded: true };
        say('fu-msg', on ? `${plural(r.changed, 'piece', 'pieces')} in ${kind} switched on: people see them in the app within a minute.${r.skipped ? ` ${plural(r.skipped, 'piece has', 'pieces have')} no picture and stayed off.` : ''}` : `${plural(r.changed, 'piece', 'pieces')} in ${kind} taken out of the app.`, 'good');
        renderFurniture();
      } catch (err) { say('fu-msg', err.message, 'bad'); b.disabled = false; }
    });
    return b;
  }
  function renderFurniture() {
    $('fu-count').textContent = `${plural(furn.items.length, 'piece', 'pieces')}, ${furn.items.filter((x) => x.published).length} in the app.`;
    $('fu-kinds').replaceChildren(...[...new Set(['Chairs', 'Tables', 'Shelves', 'Beds', ...furn.items.map((x) => x.category)])].map((v) => el('option', { value: v })));
    const kinds = [...new Set(furn.items.map((x) => x.category))];
    if (fuKind && !kinds.includes(fuKind)) fuKind = '';
    $('fu-kindbar').replaceChildren(...['', ...kinds].map((k) => {
      const n = k ? furn.items.filter((x) => x.category === k).length : furn.items.length;
      const b = el('button', { type: 'button', className: 'chip', ariaPressed: String(k === fuKind), textContent: `${k || 'All'} · ${n}` });
      b.addEventListener('click', () => { fuKind = k; renderFurniture(); });
      return b;
    }), ...(fuKind ? [kindSwitch(fuKind)] : []));
    const shown = furn.items.filter((x) => !fuKind || x.category === fuKind);
    $('fu-list').replaceChildren(...(shown.length ? shown.map(renderPiece) : [el('p', { className: 'empty', textContent: 'No furniture yet. Add pieces from photos in Upload › Furniture, or one piece with the form.' })]));
  }
  async function showFurniture() {
    $('fu-banner').hidden = true; $('fu-body').hidden = false; $('fu-msg').textContent = '';
    try {
      furn = await api('/v1/atelier/furniture');
      if (!furn.ready) throw new Error('Furniture is being set up: reload in a minute.');
      furn.loaded = true;
      renderFurniture(); if (editing && !fuPiece()) fillForm(null);
      if (furnOpenId) { const p = furn.items.find((x) => x.id === furnOpenId); furnOpenId = null; if (p) { fillForm(p); $('fu-form-title').scrollIntoView({ block: 'start' }); } }
    } catch (e) { $('fu-banner').hidden = false; $('fu-banner').textContent = e.message; $('fu-body').hidden = true; }
  }
  $('fu-new').addEventListener('click', () => { fillForm(null); $('fu-name').focus(); });
  $('fu-made').addEventListener('change', () => { $('fu-stock-box').hidden = $('fu-made').checked; });
  $('fu-add-colour').addEventListener('click', () => $('fu-colours').append(colourRow()));
  $('fu-save').addEventListener('click', async () => {
    const number = (id) => Number($(id).value);
    const body = {
      name: $('fu-name').value.trim(), category: $('fu-category').value.trim() || 'Other', price: Math.round(number('fu-price')) || 0, makeTime: $('fu-make').value,
      widthIn: number('fu-w'), depthIn: number('fu-d'), heightIn: number('fu-h'), madeToOrder: $('fu-made').checked, stock: Math.round(number('fu-stock')) || 0, about: $('fu-about').value,
      colours: [...$('fu-colours').children].map((row) => ({ name: row.querySelector('input[type=text]').value.trim(), hex: row.querySelector('input[type=color]').value })),
    };
    if (!body.name) { say('fu-msg', 'Give the piece a name.', 'bad'); return; }
    if (!(body.price > 0)) { say('fu-msg', 'Give it a price in naira.', 'bad'); return; }
    if (!(body.widthIn > 0 && body.depthIn > 0 && body.heightIn > 0)) { say('fu-msg', 'Give its width, depth and height in inches.', 'bad'); return; }
    const files = [...$('fu-files').files];
    $('fu-save').disabled = true; say('fu-msg', 'Saving…');
    try {
      if (editing) furn = await api(`/v1/atelier/furniture/${editing}`, json('PUT', body));
      else { const added = await api('/v1/atelier/furniture', json('POST', body)); furn = added.page; editing = added.id; }
      for (let i = 0; i < files.length; i++) {
        say('fu-msg', `Adding picture ${i + 1} of ${files.length}…`);
        const form = new FormData(); form.append('file', files[i]);
        furn = await api(`/v1/atelier/furniture/${editing}/pictures`, { method: 'POST', body: form });
      }
      const done = fuPiece();
      fillForm(done); renderFurniture();
      say('fu-msg', done.published ? 'Saved.' : done.pictures.length ? 'Saved. Switch it on to show it in the app.' : 'Saved. Add a picture, then switch it on.', 'good');
    } catch (e) { renderFurniture(); if (editing) { $('fu-form-title').textContent = `Edit ${body.name}`; renderFormPictures(); } say('fu-msg', e.message, 'bad'); }
    $('fu-save').disabled = false;
  });

  // ================= 3D test =================
  const ANGLES = { Front: { yaw: 0, pitch: 0 }, Corner: { yaw: -0.62, pitch: 0.16 }, Side: { yaw: -1.32, pitch: 0 }, Back: { yaw: Math.PI, pitch: 0 } };
  const SVGNS = 'http://www.w3.org/2000/svg';
  // ================= website (uncollos.site) =================
  const web = { s: null, frames: null, fields: [] };
  const webThumb = (a) => (a.imageUrl && a.imageUrl.includes('/image/upload/') ? a.imageUrl.replace('/image/upload/', `/image/upload/${a.framed ? 'e_trim:12/' : ''}c_limit,w_160,q_auto,f_auto/`) : a.imageUrl || '');
  // A list of chosen pieces: what is picked, with remove and move, and a box to find another one.
  function piecePicker(box, ids, max, changed) {
    const chosen = el('div', { className: 'row' });
    const find = el('input', { type: 'text', placeholder: 'Type a title or album', style: 'max-width:220px' });
    const pick = el('select', { style: 'max-width:280px' });
    find.setAttribute('aria-label', 'Find a piece'); pick.setAttribute('aria-label', 'Piece to add');
    const add = el('button', { type: 'button', textContent: max === 1 ? 'Use this' : 'Add' });
    const fill = () => {
      const q = find.value.trim().toLowerCase();
      const found = items.filter((a) => a.imageUrl && a.kind === 'print' && !ids().includes(a.id) && (!q || `${a.title} ${a.category}`.toLowerCase().includes(q))).slice(0, 100);
      pick.replaceChildren(...found.map((a) => el('option', { value: a.id, textContent: `${a.title} · ${a.category}` })));
    };
    const draw = () => {
      chosen.replaceChildren(...ids().map((id, i) => {
        const a = items.find((x) => x.id === id);
        const left = el('button', { type: 'button', textContent: '←', title: 'Move earlier', disabled: i === 0 });
        left.addEventListener('click', () => { const next = ids().slice(); next.splice(i - 1, 0, next.splice(i, 1)[0]); changed(next); draw(); });
        const out = el('button', { type: 'button', textContent: 'Remove' });
        out.addEventListener('click', () => { changed(ids().filter((x) => x !== id)); draw(); });
        const tile = el('div', { style: 'width:104px;text-align:center;font-size:11px' }, a ? el('img', { src: webThumb(a), alt: '', style: 'width:100%;height:110px;object-fit:contain' }) : '', el('div', { textContent: a ? a.title : 'No longer in the library' }));
        const tools = el('div', { className: 'row', style: 'justify-content:center' });
        if (max > 1) tools.append(left);
        tools.append(out); tile.append(tools);
        return tile;
      }));
      fill();
      const full = max > 1 && ids().length >= max;
      add.disabled = full; add.textContent = max === 1 ? 'Use this' : full ? `Full (${max}): remove one first` : 'Add';
    };
    find.addEventListener('input', fill);
    add.addEventListener('click', () => { if (!pick.value) return; const next = max === 1 ? [pick.value] : ids().concat(pick.value).slice(0, max); changed(next); draw(); });
    $(box).replaceChildren(chosen, el('div', { className: 'row', style: 'margin-top:8px' }, find, pick, add));
    draw();
  }
  function webAlbums() {
    $('web-albums').replaceChildren(...web.s.albums.map((name, i) => {
      const up = el('button', { type: 'button', textContent: '↑', title: 'Move up', disabled: i === 0 });
      up.addEventListener('click', () => { web.s.albums.splice(i - 1, 0, web.s.albums.splice(i, 1)[0]); webAlbums(); });
      const out = el('button', { type: 'button', textContent: 'Remove' });
      out.addEventListener('click', () => { web.s.albums.splice(i, 1); webAlbums(); });
      return el('div', { className: 'row', style: 'margin-bottom:6px' }, el('b', { textContent: name, style: 'min-width:180px' }), i === 0 ? el('span', { className: 'badge live', textContent: 'Opens first' }) : '', up, out);
    }));
    $('web-album-pick').replaceChildren(...categories.filter((c) => !web.s.albums.includes(c.name)).map((c) => el('option', { value: c.name, textContent: c.isPublished ? c.name : `${c.name} (not in the app)` })));
  }
  function webFill() {
    const s = web.s;
    webAlbums();
    const single = (box, key) => piecePicker(box, () => (s[key] ? [s[key]] : []), 1, (next) => { s[key] = next[0] || ''; });
    single('web-hero', 'heroArt'); single('web-print', 'printArt');
    [['web-shelf', 'shelfArt', 9], ['web-strip', 'stripArt', 10], ['web-hidden', 'hiddenArt', 500]].forEach(([box, key, max]) => piecePicker(box, () => s[key], max, (next) => { s[key] = next; }));
    $('web-moulding').checked = s.heroMoulding;
    const options = (box, list, chosen) => $(box).replaceChildren(...list.map((x) => el('option', { value: x.key, textContent: x.label, selected: x.key === chosen })));
    options('web-style', web.frames.styles, s.heroStyle); options('web-colour', web.frames.colours, s.heroColour);
    $('web-hero-line').value = s.heroLine;
    $('web-words').replaceChildren(...[0, 1, 2, 3].map((i) => el('input', { type: 'text', maxLength: 30, value: s.stripWords[i] || '', style: 'max-width:150px', ariaLabel: `Big word ${i + 1}` })));
    $('web-ticker').value = s.ticker.join(', ');
    $('web-steps').replaceChildren(...[0, 1, 2, 3].map((i) => {
      const step = s.steps[i] || { title: '', text: '' };
      return el('div', { className: 'field' },
        el('label', { className: 'muted' }, `Step ${i + 1} heading`, el('input', { type: 'text', maxLength: 80, value: step.title, id: `web-step-title-${i}` })),
        el('label', { className: 'muted' }, `Step ${i + 1} words`, el('textarea', { maxLength: 400, rows: 3, value: step.text, id: `web-step-text-${i}`, style: 'width:100%' })));
    }));
    $('web-shops-title').value = s.shopsTitle; $('web-shops-text').value = s.shopsText;
    $('web-events-title').value = s.eventsTitle; $('web-end-title').value = s.endTitle;
    $('web-sentence').replaceChildren(...[0, 1, 2, 3, 4].map((i) => {
      const part = s.sentence[i] || { title: '', text: '' };
      return el('div', { className: 'row', style: 'margin-bottom:6px' },
        el('input', { type: 'text', maxLength: 80, value: part.title, id: `web-part-title-${i}`, placeholder: 'Big words', ariaLabel: `Part ${i + 1} big words`, style: 'max-width:180px' }),
        el('input', { type: 'text', maxLength: 400, value: part.text, id: `web-part-text-${i}`, placeholder: 'Small words under them', ariaLabel: `Part ${i + 1} small words`, style: 'flex:1;min-width:200px' }));
    }));
    $('web-does').value = s.does.join(', ');
    // Any album can be the ring or the fold album: every category is offered, and the one picked is added to the list on save.
    const everyAlbum = categories.map((c) => c.name);
    const albumOptions = (box, chosen, blank) => $(box).replaceChildren(...[...(blank ? [el('option', { value: '', textContent: blank, selected: !chosen })] : []), ...(chosen && !everyAlbum.includes(chosen) ? [chosen] : []).concat(everyAlbum).map((name) => el('option', { value: name, textContent: name, selected: name === chosen }))]);
    albumOptions('web-ring', s.ringAlbum, ''); albumOptions('web-fold', s.foldAlbum, 'The first album in the list');
    webTexts();
    $('web-chat-hello').value = s.chatHello; $('web-how-intro').value = s.howIntro;
    webFaq();
  }
  // The fixed words, grouped by page. Each box starts as what is live (or the page's own words); a box that still says the default is not saved.
  function webTexts() {
    const mine = web.s.texts || {};
    const groups = {};
    web.fields.forEach((f) => { (groups[f.page] = groups[f.page] || []).push(f); });
    const box = (f) => {
      const input = f.long ? el('textarea', { rows: 2, maxLength: 400, style: 'width:100%;height:64px;min-height:0' }) : el('input', { type: 'text', maxLength: 400 });
      input.value = mine[f.key] || f.default; input.dataset.key = f.key; input.dataset.default = f.default;
      return el('div', { className: 'field' }, el('label', { className: 'muted' }, f.label, input));
    };
    $('web-texts').replaceChildren(...Object.keys(groups).map((page) => el('details', { style: 'margin-bottom:8px' },
      el('summary', { textContent: page, style: 'cursor:pointer;font-weight:700;padding:6px 0' }), ...groups[page].map(box))));
  }
  function webFaq() {
    $('web-faq').replaceChildren(...web.s.faq.map((item, i) => {
      const q = el('input', { type: 'text', maxLength: 120, value: item.question, placeholder: 'Question', ariaLabel: `Question ${i + 1}`, style: 'width:100%' });
      const a = el('textarea', { maxLength: 500, rows: 2, value: item.answer, placeholder: 'Answer', ariaLabel: `Answer ${i + 1}`, style: 'width:100%' });
      q.addEventListener('input', () => { item.question = q.value; });
      a.addEventListener('input', () => { item.answer = a.value; });
      const out = el('button', { type: 'button', textContent: 'Remove' });
      out.addEventListener('click', () => { web.s.faq.splice(i, 1); webFaq(); });
      return el('div', { className: 'field' }, q, a, out);
    }));
    $('web-faq-add').disabled = web.s.faq.length >= 12;
  }
  $('web-faq-add').addEventListener('click', () => { if (web.s.faq.length < 12) { web.s.faq.push({ question: '', answer: '' }); webFaq(); } });
  // The whole site's look: a small drawing of each, from the drawing of 2026-12-26.
  function siteMini(key) {
    const b = (style, text) => el('b', { style, textContent: text || '' });
    const i = (style) => el('i', { style });
    const frame = (l, t, w, h, extra = '') => i(`left:${l}%;top:${t}%;width:${w}%;height:${h}%;${extra}`);
    const kids = {
      classic: ['#F7F7F5', [b('left:5%;top:6%;font-size:9px;color:#111', 'uncollos'), frame(8, 22, 34, 50, 'background:#ccc;transform:perspective(80px) rotateY(14deg)'), frame(50, 24, 12, 16, 'background:#ddd'), frame(65, 24, 12, 16, 'background:#ddd'), frame(80, 24, 12, 16, 'background:#ddd'), i('left:0;right:0;top:80%;height:9%;background:#FFC107')]],
      night: ['#0e0e10', [b('left:5%;top:6%;font:400 13px Georgia,serif;color:#eee', 'uncollos'), frame(8, 32, 36, 52, 'background:#222;border:3px solid #f2f2f2;box-shadow:0 0 14px rgba(255,200,61,.4)'), frame(50, 42, 18, 30, 'background:#222;border:3px solid #f2f2f2'), frame(73, 38, 20, 36, 'background:#222;border:3px solid #f2f2f2')]],
      loud: ['#FFC83D', [b('left:5%;top:30%;font-size:21px;line-height:.9;font-weight:900;color:#111', 'ART THAT\nSHUSHES'), frame(64, 14, 28, 36, 'background:#F2645A;border:3px solid #111;transform:rotate(8deg)'), frame(58, 56, 30, 30, 'background:#3D8BF2;border:3px solid #111;border-radius:50%')]],
      desktop: ['#1f3b5a', [frame(4, 6, 9, 12, 'background:#FFC83D'), frame(4, 26, 9, 12, 'background:#4CCB8A'), frame(4, 46, 9, 12, 'background:#F2645A'), frame(22, 10, 44, 54, 'background:#f4f1e8;border:2px solid #111;box-shadow:3px 3px 0 #111'), frame(56, 34, 38, 40, 'background:#f4f1e8;border:2px solid #111;box-shadow:3px 3px 0 #111'), frame(3, 86, 94, 9, 'background:#f4f1e8;border:2px solid #111;border-radius:0')]],
      editorial: ['#fff', [b('left:0;right:0;top:8%;text-align:center;font:400 15px Georgia,serif;color:#111', 'Rooms that remember you'), frame(6, 36, 26, 54, 'background:#ddd;border-radius:0'), frame(37, 30, 26, 62, 'background:#ccc;border-radius:0'), frame(68, 36, 26, 54, 'background:#ddd;border-radius:0')]],
      bento: ['#f1f0ec', [frame(4, 6, 44, 56, 'background:#111;border-radius:8px'), frame(52, 6, 20, 27, 'background:#FFC83D;border-radius:8px'), frame(76, 6, 20, 27, 'background:#3D8BF2;border-radius:8px'), frame(52, 36, 44, 26, 'background:#F2645A;border-radius:8px'), frame(4, 66, 28, 28, 'background:#4CCB8A;border-radius:8px'), frame(36, 66, 60, 28, 'background:#CDB8EC;border-radius:8px')]],
    }[key] || ['#eee', []];
    const box = el('span', { className: 'site', ariaHidden: 'true', style: `background:${kids[0]}` }, ...kids[1]);
    box.querySelectorAll('b').forEach((x) => { x.style.whiteSpace = 'pre'; });
    return box;
  }
  function webTemplates() {
    const now = web.s.template || 'classic';
    $('web-templates').replaceChildren(...Object.entries(web.templates || {}).map(([key, words]) => {
      const [name, rest = ''] = words.split(': '); const about = rest.charAt(0).toUpperCase() + rest.slice(1);
      const card = el('button', { type: 'button', className: 'look', ariaPressed: String(key === now), ariaLabel: `${name}: ${about}` }, siteMini(key),
        el('b', { textContent: `${name}${key === now ? ' · chosen' : ''}` }), el('small', { textContent: about }));
      card.addEventListener('click', () => { web.s.template = key; webTemplates(); say('web-msg', `${name} chosen. Save to put it on the website.`); });
      return card;
    }));
  }
  async function showWebsite() {
    say('web-msg', '');
    try {
      const [out, frames] = await Promise.all([api('/v1/atelier/website'), api('/v1/atelier/frames'), items.length ? null : loadItems(), categories.length ? null : loadCategories()]);
      web.s = out.settings; web.frames = frames; web.fields = out.fields || []; web.templates = out.templates || {};
      $('web-banner').hidden = out.canSave; if (!out.canSave) $('web-banner').textContent = 'Saving needs migration 0006, which the server applies when it starts.';
      $('web-save').disabled = !out.canSave; $('web-body').hidden = false;
      webFill(); webTemplates();
    } catch (e) { $('web-body').hidden = true; $('web-banner').hidden = false; $('web-banner').textContent = e.message; }
  }
  $('web-album-add').addEventListener('click', () => { const name = $('web-album-pick').value; if (name && web.s.albums.length < 12) { web.s.albums.push(name); webAlbums(); } });
  $('web-save').addEventListener('click', async () => {
    const s = web.s;
    Object.assign(s, {
      heroMoulding: $('web-moulding').checked, heroStyle: $('web-style').value || s.heroStyle, heroColour: $('web-colour').value || s.heroColour, heroLine: $('web-hero-line').value,
      stripWords: [...$('web-words').querySelectorAll('input')].map((i) => i.value), ticker: $('web-ticker').value.split(','),
      steps: [0, 1, 2, 3].map((i) => ({ title: $(`web-step-title-${i}`).value, text: $(`web-step-text-${i}`).value })),
      shopsTitle: $('web-shops-title').value, shopsText: $('web-shops-text').value, eventsTitle: $('web-events-title').value, endTitle: $('web-end-title').value,
      sentence: [0, 1, 2, 3, 4].map((i) => ({ title: $(`web-part-title-${i}`).value, text: $(`web-part-text-${i}`).value })),
      does: $('web-does').value.split(','), ringAlbum: $('web-ring').value || s.ringAlbum, foldAlbum: $('web-fold').value, chatHello: $('web-chat-hello').value, howIntro: $('web-how-intro').value,
      texts: Object.fromEntries([...$('web-texts').querySelectorAll('[data-key]')].filter((i) => i.value.trim() && i.value.trim() !== i.dataset.default).map((i) => [i.dataset.key, i.value])),
    });
    // An album picked for the ring or the fold goes on the list too, so people can tap to it.
    [s.ringAlbum, s.foldAlbum].forEach((name) => { if (name && !s.albums.some((x) => x.toLowerCase() === name.toLowerCase()) && s.albums.length < 12) s.albums.push(name); });
    say('web-msg', 'Saving…');
    try { web.s = (await api('/v1/atelier/website', json('PUT', s))).settings; webFill(); say('web-msg', 'Saved. The website shows it within a minute.', 'good'); } catch (e) { say('web-msg', e.message, 'bad'); }
  });

  // ================= messages from the website chat =================
  let msgOpen = '';
  const chatTime = (at) => new Date(at).toLocaleString([], { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
  async function showMessages() {
    try {
      const list = await api('/v1/atelier/chats');
      $('msg-banner').hidden = true;
      const fresh = list.filter((c) => c.unread).length;
      document.querySelectorAll('.side-messages').forEach((n) => { n.textContent = fresh ? String(fresh) : ''; });
      $('msg-list').replaceChildren(...(list.length ? list.map((c) => {
        const open = el('button', { type: 'button', style: 'display:block;width:100%;text-align:left;margin-bottom:6px' },
          el('b', { textContent: c.name || c.email || 'A visitor' }), ' ', c.unread ? el('span', { className: 'badge new', textContent: 'New' }) : '', el('span', { className: 'muted', textContent: ` ${chatTime(c.lastAt)}` }),
          c.inApp ? el('div', { className: 'badge', textContent: c.about ? `In the app · ${c.about}` : 'In the app' }) : '',
          el('div', { className: 'muted', textContent: c.preview }));
        open.addEventListener('click', () => openMessage(c.id));
        return open;
      }) : [el('p', { className: 'muted', textContent: 'No messages yet.' })]));
    } catch (e) { $('msg-banner').hidden = false; $('msg-banner').textContent = e.message; }
  }
  function drawThread(c) {
    msgOpen = c.id;
    $('msg-open').hidden = false;
    $('msg-who').textContent = [c.name || 'A visitor', c.email, c.inApp ? (c.about ? `in the app, about ${c.about}` : 'in the app') : ''].filter(Boolean).join(' · ');
    $('msg-thread').replaceChildren(...c.messages.map((m) => el('div', { style: `margin:6px 0;text-align:${m.fromStaff ? 'right' : 'left'}` },
      el('div', { className: 'badge', textContent: `${m.fromStaff ? 'Uncollos' : c.name || 'Visitor'} · ${chatTime(m.at)}` }),
      el('div', { textContent: m.body, style: 'white-space:pre-wrap;margin-top:2px' }))));
    $('msg-thread').scrollTop = $('msg-thread').scrollHeight;
  }
  async function openMessage(id) {
    say('msg-msg', '');
    try { drawThread(await api(`/v1/atelier/chats/${encodeURIComponent(id)}`)); $('msg-body').value = ''; showMessages(); } catch (e) { $('msg-banner').hidden = false; $('msg-banner').textContent = e.message; }
  }
  // New messages appear by themselves: the open page every 8 seconds, the number beside "Messages" every half minute.
  let ticks = 0;
  setInterval(async () => {
    if (!session || $('app').hidden || document.hidden) return;
    ticks += 1;
    if (currentView() === 'messages') {
      showMessages();
      if (msgOpen && !$('msg-open').hidden) {
        try {
          const c = await api(`/v1/atelier/chats/${encodeURIComponent(msgOpen)}`);
          // Redraw only when something arrived, so the page does not jump while an older message is being read.
          if (c.id === msgOpen && c.messages.length !== $('msg-thread').children.length) drawThread(c);
        } catch { /* the next tick tries again */ }
      }
    } else if (ticks % 4 === 1) showMessages();
  }, 8000);
  $('msg-reload').addEventListener('click', () => { showMessages(); if (msgOpen) openMessage(msgOpen); });
  $('msg-send').addEventListener('click', async () => {
    const body = $('msg-body').value.trim();
    if (!body || !msgOpen) return;
    $('msg-send').disabled = true;
    try { drawThread(await api(`/v1/atelier/chats/${encodeURIComponent(msgOpen)}/reply`, json('POST', { body }))); $('msg-body').value = ''; say('msg-msg', 'Sent.', 'good'); showMessages(); }
    catch (e) { say('msg-msg', e.message, 'bad'); }
    $('msg-send').disabled = false;
  });
  $('msg-delete').addEventListener('click', async () => {
    if (!msgOpen || !confirm('Delete this conversation? It cannot be undone.')) return;
    try { await api(`/v1/atelier/chats/${encodeURIComponent(msgOpen)}`, { method: 'DELETE' }); msgOpen = ''; $('msg-open').hidden = true; showMessages(); } catch (e) { say('msg-msg', e.message, 'bad'); }
  });

  const d3 = { frames: null, id: '', ratio: 1, uri: '', style: '', colour: '', look: { ...ANGLES.Corner, zoom: 1 }, drag: null, load: 0 };
  const svg = (tag, attrs) => { const n = document.createElementNS(SVGNS, tag); Object.entries(attrs).forEach(([k, v]) => n.setAttribute(k, v)); return n; };
  const clamp = (n, low, high) => Math.max(low, Math.min(high, n));
  const smaller = (url) => (url.includes('/image/upload/') ? url.replace('/image/upload/', '/image/upload/c_limit,w_1024,h_1024,q_85,f_jpg/') : url);

  // A picture that already has its frame is a photo of the frame on white: the white is cut away so the framed piece itself turns.
  const framedOnly = (url) => (url.includes('/image/upload/') ? url.replace('/image/upload/', '/image/upload/e_trim:12/c_limit,w_1100,h_1100,q_85,f_jpg/') : url);
  function draw3d() {
    const stage = $('d3-stage');
    if (!d3.uri || !window.Frame3D) { stage.replaceChildren(); return; }
    const width = stage.clientWidth, height = stage.clientHeight;
    if (!width || !height) return;
    const [shortIn, longIn] = $('d3-size').value.split('x').map(Number);
    const wood = d3.frames.colours.find((c) => c.key === d3.colour);
    const scene = { ratio: d3.ratio, longCm: longIn * 2.54, shortCm: shortIn * 2.54, frame: $('d3-framed').checked ? null : { style: d3.style, hex: wood ? wood.hex : '#1B1B1D' } };
    const d = window.Frame3D.draw(window.Frame3D.buildModel(scene), d3.look, width, height, d3.ratio);
    const piece = (s) => svg('polygon', { points: s.points, fill: s.fill, stroke: s.fill, 'stroke-width': 0.7, 'stroke-linejoin': 'round' });
    const picture = svg('g', { transform: `matrix(${d.picture.join(' ')})` });
    picture.append(svg('image', { href: d3.uri, x: 0, y: 0, width: window.Frame3D.PICTURE_UNITS, height: window.Frame3D.PICTURE_UNITS / d3.ratio, preserveAspectRatio: 'none' }));
    const all = svg('svg', { width, height });
    all.append(...d.mat.map(piece));
    if (d.facing) all.append(picture);
    if (d.shade > 0.01) all.append(svg('polygon', { points: d.outline, fill: '#000', opacity: d.shade }));
    all.append(...d.faces.map(piece));
    stage.replaceChildren(all);
  }
  function chips(box, list, chosen, pick) {
    $(box).replaceChildren(...list.map((x) => {
      const b = el('button', { type: 'button' }, x.hex ? el('i', { style: `display:inline-block;width:12px;height:12px;border-radius:50%;margin-right:6px;vertical-align:-1px;background:${x.hex}` }) : '', x.label);
      b.setAttribute('aria-pressed', String(x.key === chosen));
      b.addEventListener('click', () => pick(x.key));
      return b;
    }));
  }
  function frameChips() {
    chips('d3-styles', d3.frames.styles, d3.style, (k) => { d3.style = k; frameChips(); draw3d(); });
    chips('d3-colours', d3.frames.colours, d3.colour, (k) => { d3.colour = k; frameChips(); draw3d(); });
  }
  function fillPictures() {
    const q = $('d3-find').value.trim().toLowerCase();
    const found = items.filter((a) => a.imageUrl && a.kind === 'print' && (!q || `${a.title} ${a.category}`.toLowerCase().includes(q))).slice(0, 200);
    $('d3-pick').replaceChildren(...found.map((a) => el('option', { value: a.id, textContent: `${a.title} · ${a.category}`, selected: a.id === d3.id })));
    if (!found.length) say('d3-msg', items.length ? 'No picture matches.' : 'The library is empty or still loading.');
    else if ($('d3-pick').value !== d3.id) choosePicture($('d3-pick').value);
  }
  async function choosePicture(id) {
    const art = items.find((a) => a.id === id);
    if (!art) return;
    d3.id = id; const load = ++d3.load;
    say('d3-msg', 'Loading the picture…');
    $('d3-framed').checked = !!art.framed; $('d3-frame-box').hidden = !!art.framed;
    // The sizes it is really sold in, when it is in the app; otherwise a few common ones in its shape.
    let sizes = [];
    try { const r = await fetch(`/v1/artworks/${encodeURIComponent(id)}`); if (r.ok) sizes = (await r.json()).sizes || []; } catch { sizes = []; }
    const uri = art.framed ? framedOnly(art.imageUrl) : smaller(art.imageUrl);
    const image = new Image();
    image.onload = () => {
      if (load !== d3.load) return;
      d3.ratio = image.naturalWidth / image.naturalHeight; d3.uri = uri;
      if (!sizes.length) sizes = [12, 20, 30].map((long) => { const short = Math.round(long * Math.min(d3.ratio, 1 / d3.ratio)); return d3.ratio >= 1 ? [long, short] : [short, long]; });
      $('d3-size').replaceChildren(...sizes.map(([w, h]) => el('option', { value: `${Math.min(w, h)}x${Math.max(w, h)}`, textContent: `${w} × ${h} in` })));
      say('d3-msg', ''); draw3d();
    };
    image.onerror = () => { if (load === d3.load) { d3.uri = ''; draw3d(); say('d3-msg', 'That picture could not be loaded.', 'bad'); } };
    image.src = uri;
  }
  async function show3d() {
    if (!window.Frame3D) { say('d3-msg', 'The 3D part did not load. Reload the page.', 'bad'); return; }
    try {
      d3.frames = await api('/v1/atelier/frames');
      d3.frames = { colours: d3.frames.colours.filter((c) => c.published), styles: d3.frames.styles.filter((s) => s.published) };
      if (!d3.frames.styles.some((s) => s.key === d3.style)) d3.style = d3.frames.styles[0] ? d3.frames.styles[0].key : 'classic';
      if (!d3.frames.colours.some((c) => c.key === d3.colour)) d3.colour = d3.frames.colours[0] ? d3.frames.colours[0].key : '';
      frameChips(); fillPictures(); draw3d();
    } catch (e) { say('d3-msg', e.message, 'bad'); }
  }
  const setAngle = (name) => { $('d3-angles').querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.angle === name))); };
  $('d3-find').addEventListener('input', fillPictures);
  $('d3-pick').addEventListener('change', () => choosePicture($('d3-pick').value));
  $('d3-size').addEventListener('change', draw3d);
  $('d3-framed').addEventListener('change', () => { $('d3-frame-box').hidden = $('d3-framed').checked; draw3d(); });
  $('d3-angles').addEventListener('click', (e) => { const name = e.target.dataset.angle; if (!name) return; d3.look = { ...ANGLES[name], zoom: 1 }; setAngle(name); draw3d(); });
  $('d3-stage').addEventListener('pointerdown', (e) => { d3.drag = { x: e.clientX, y: e.clientY, yaw: d3.look.yaw, pitch: d3.look.pitch }; $('d3-stage').setPointerCapture(e.pointerId); });
  $('d3-stage').addEventListener('pointermove', (e) => {
    if (!d3.drag) return;
    d3.look = { ...d3.look, yaw: d3.drag.yaw + (e.clientX - d3.drag.x) / 160, pitch: clamp(d3.drag.pitch + (e.clientY - d3.drag.y) / 220, -0.7, 0.7) };
    setAngle(''); draw3d();
  });
  ['pointerup', 'pointercancel'].forEach((name) => $('d3-stage').addEventListener(name, () => { d3.drag = null; }));
  $('d3-stage').addEventListener('wheel', (e) => { e.preventDefault(); d3.look = { ...d3.look, zoom: clamp(d3.look.zoom * (e.deltaY < 0 ? 1.1 : 0.9), 0.7, 3.5) }; draw3d(); }, { passive: false });
  window.addEventListener('resize', () => { if (!$('view-3d').hidden) draw3d(); });

  // ================= Home page: the blocks of the app's Home =================
  const HM_NAMES = { banner: 'Banner', film: 'Film', products: 'Products', albums: 'Albums', events: 'Events', words: 'Words', all: 'All art, never ends' };
  let hm = { ready: false, blocks: [] }, hmOpen = null, hmVideos = [], hmFurniture = [], hmEvents = [];
  const pieceLabel = (a) => (a.code ? `${a.title} (${a.code})` : a.title);
  const prints = () => items.filter((a) => a.kind === 'print' && a.status === 'live');
  const catName = (id) => (categories.find((c) => c.id === id) || {}).name || 'an album';
  const ANIM_WORDS = { mixed: 'Mixed', slide: 'Slide', fade: 'Fade', zoom: 'Slow zoom', toss: 'Card toss', reveal: 'Reveal' };
  const slideDates = (s) => (s.showsFrom && s.showsUntil ? `${s.showsFrom} to ${s.showsUntil}` : s.showsFrom ? `from ${s.showsFrom}` : s.showsUntil ? `until ${s.showsUntil}` : '');
  const isSlide = (b) => b.kind === 'banner' && b.settings.background === 'photo';
  function renderSlides() {
    const slides = hm.blocks.filter(isSlide);
    const live = slides.filter((b) => b.published && !b.problem).length;
    $('hm-slides-count').textContent = slides.length ? `${live} of ${slides.length} showing` : 'None yet';
    $('hm-slides').replaceChildren(...(slides.length ? slides.map((b, i) => {
      const t = el('button', { type: 'button', className: `sl${b.published && !b.problem ? '' : ' off'}`, ariaLabel: `Slide ${i + 1}: open it` },
        el('span', { className: 'pic', style: b.imageUrl ? `background-image:url("${encodeURI(b.imageUrl)}")` : '' }),
        el('b', { textContent: `${i + 1}. ${b.settings.heading || 'No words'}` }),
        el('span', { className: 'muted', textContent: [ANIM_WORDS[b.settings.animation || 'mixed'], slideDates(b.settings) || 'Always', b.published ? (b.problem ? 'Not showing' : 'On') : 'Off'].join(' · ') }));
      t.addEventListener('click', () => { hmOpen = b.id; renderHome(); const row = document.querySelector(`[data-block="${b.id}"]`); if (row) row.scrollIntoView({ block: 'start', behavior: 'smooth' }); });
      return t;
    }) : [el('p', { className: 'muted', style: 'margin:0', textContent: 'No slides yet. + Slide adds one; give it a photo and switch it on. Ten or more make a long, varied slider.' })]));
  }
  function hmSummary(b) {
    const s = b.settings;
    if (b.kind === 'products') {
      const from = s.source === 'newest' ? 'Newest art' : s.source === 'album' ? catName(s.categoryId) : s.source === 'picked' ? plural(s.ids.length, 'piece you picked', 'pieces you picked') : 'Furniture';
      return [from, { row: 'row', two: 'two columns', big: 'one big' }[s.layout], s.source === 'furniture' ? '' : s.show === 'plain' ? 'plain art' : 'framed'].filter(Boolean).join(' · ');
    }
    if (b.kind === 'albums') return s.ids.length ? s.ids.map(catName).join(', ') : 'Your newest albums';
    if (b.kind === 'film') return (hmVideos.find((v) => v.id === s.videoId) || {}).title || 'No film chosen';
    if (b.kind === 'banner' && s.background === 'photo') return ['Photo slide', `arrives: ${ANIM_WORDS[s.animation || 'mixed']}`, slideDates(s), s.opens.kind === 'none' ? '' : 'opens something'].filter(Boolean).join(' · ');
    if (b.kind === 'banner') return { wall: 'Pieces on a wall', photo: 'Your photo', film: 'A film' }[s.background] + (s.opens.kind === 'none' ? '' : ' · has a button');
    if (b.kind === 'words') return s.line || 'A headline';
    if (b.kind === 'events') return 'Your switched-on events';
    return 'Two columns that load more as people scroll. Always last.';
  }
  async function hmCall(path, options, done) {
    try { hm = await api(path, options); renderHome(); if (done) say('hm-msg', done, 'good'); return true; }
    catch (e) { say('hm-msg', e.message, 'bad'); renderHome(); return false; }
  }
  function hmRow(b, i, movable) {
    const arrow = (text, move, off) => { const x = el('button', { type: 'button', className: 'small', textContent: text, ariaLabel: `Move ${move}`, disabled: off }); x.addEventListener('click', () => hmCall(`/v1/atelier/home/${b.id}`, json('PATCH', { move }))); return x; };
    const flip = el('input', { type: 'checkbox', checked: b.published, role: 'switch', ariaLabel: `${HM_NAMES[b.kind]} in the app` });
    flip.addEventListener('change', () => hmCall(`/v1/atelier/home/${b.id}`, json('PATCH', { published: flip.checked }), flip.checked ? 'Switched on: it shows the next time Home is opened.' : 'Switched off.'));
    const buttons = el('div', { className: 'row' });
    if (b.kind !== 'all') {
      const edit = el('button', { className: 'small', textContent: hmOpen === b.id ? 'Close' : 'Edit' });
      edit.addEventListener('click', () => { hmOpen = hmOpen === b.id ? null : b.id; renderHome(); });
      const del = el('button', { className: 'small', textContent: 'Delete' });
      del.addEventListener('click', () => { if (confirm('Delete this block?')) hmCall(`/v1/atelier/home/${b.id}`, { method: 'DELETE' }, 'Deleted.'); });
      buttons.append(edit, del);
    }
    const title = b.kind === 'all' ? HM_NAMES.all : `${HM_NAMES[b.kind]}${b.settings.heading ? `: ${b.settings.heading}` : ''}`;
    const words = el('div', { style: 'min-width:0' }, el('b', { textContent: title }), el('div', { className: 'muted', textContent: b.published ? hmSummary(b) : `${hmSummary(b)} · Switched off: not in the app` }));
    if (b.problem) words.append(el('div', { className: 'warn', style: 'font-size:12px', textContent: `Not showing yet: ${b.problem}` }));
    const row = el('div', { className: `evcard${b.published ? '' : ' off'}` },
      el('div', { className: 'blk' }, el('div', { className: 'arrows' }, ...(movable ? [arrow('▲', 'up', i === 0), arrow('▼', 'down', i === movable - 1)] : [])), words, el('label', { className: 'switch' }, flip), buttons));
    row.setAttribute('data-block', b.id);
    if (hmOpen === b.id) row.append(hmEditor(b));
    return row;
  }
  function hmEditor(b) {
    const s = JSON.parse(JSON.stringify(b.settings));
    const box = el('div', { style: 'display:grid;gap:12px;border-top:1px solid var(--line);padding-top:12px;max-width:640px' });
    const field = (label, node) => el('div', {}, el('label', { textContent: label }), node);
    const text = (key, label, max, placeholder) => { const i = el('input', { type: 'text', value: s[key], maxLength: max, placeholder: placeholder || '' }); i.addEventListener('input', () => { s[key] = i.value; }); return field(label, i); };
    const choose = (key, label, options) => {
      const seg = el('div', { className: 'tabs', style: 'margin:0' }, ...options.map(([value, name]) => { const x = el('button', { type: 'button', textContent: name }); x.setAttribute('aria-pressed', String(s[key] === value)); x.addEventListener('click', () => { s[key] = value; draw(); }); return x; }));
      return field(label, seg);
    };
    const select = (value, options, empty, onChange) => { const sel = el('select', {}, el('option', { value: '', textContent: empty }), ...options.map(([v, n]) => el('option', { value: v, textContent: n, selected: v === value }))); sel.addEventListener('change', () => onChange(sel.value)); return sel; };
    const films = () => field('Film (from your Videos page)', select(s.videoId, hmVideos.map((v) => [v.id, v.published ? v.title : `${v.title} (switched off)`]), hmVideos.length ? 'Choose a film' : 'No films yet: add one on Videos', (v) => { s.videoId = v; }));
    function picker() {
      const list = el('datalist', { id: `hm-pieces-${b.id}` }, ...prints().map((a) => el('option', { value: pieceLabel(a) })));
      const input = el('input', { type: 'search', placeholder: 'Type a name, then choose it', ariaLabel: 'Add a piece' });
      input.setAttribute('list', list.id);
      input.addEventListener('change', () => { const a = prints().find((x) => pieceLabel(x) === input.value); if (a && !s.ids.includes(a.id) && s.ids.length < 24) { s.ids.push(a.id); draw(); } });
      const chosen = s.ids.map((id) => { const a = items.find((x) => x.id === id); const out = el('button', { type: 'button', className: 'small', textContent: `${a ? a.title : 'A removed piece'}  ✕` }); out.addEventListener('click', () => { s.ids = s.ids.filter((x) => x !== id); draw(); }); return out; });
      return field('Pieces, in the order they show', el('div', { style: 'display:grid;gap:8px' }, el('div', { className: 'row' }, ...chosen), input, list));
    }
    function draw() {
      const parts = [];
      if (b.kind === 'banner' || b.kind === 'words') parts.push(text('heading', 'Headline', 80), text('line', 'One line under it', 200));
      else if (b.kind !== 'film') parts.push(text('heading', 'Heading (leave empty for the usual one)', 80));
      if (b.kind === 'banner') {
        parts.push(choose('background', 'Behind the words', [['wall', 'Pieces on a wall'], ['photo', 'My photo'], ['film', 'A film']]));
        if (s.background === 'film') parts.push(films());
        if (s.background === 'photo') {
          const file = el('input', { type: 'file', accept: 'image/jpeg,image/png,image/webp', ariaLabel: 'Choose a photo' });
          file.addEventListener('change', async () => {
            if (!file.files[0]) return;
            const form = new FormData(); form.append('file', file.files[0]);
            say('hm-msg', 'Uploading the photo…');
            try { hm = await api(`/v1/atelier/home/${b.id}/photo`, { method: 'POST', body: form }); b.imageUrl = (hm.blocks.find((x) => x.id === b.id) || {}).imageUrl; say('hm-msg', 'Photo added.', 'good'); draw(); }
            catch (e) { say('hm-msg', e.message, 'bad'); }
          });
          parts.push(field('Photo', el('div', { style: 'display:grid;gap:6px' }, b.imageUrl ? el('img', { src: b.imageUrl, alt: '', style: 'max-width:220px;border-radius:10px' }) : el('span', { className: 'muted', textContent: 'No photo yet.' }), file)));
          parts.push(choose('animation', 'How it arrives in the slider', Object.entries(ANIM_WORDS)));
          const day = (key, label) => { const d = el('input', { type: 'date', value: s[key] || '', ariaLabel: label }); d.addEventListener('change', () => { s[key] = d.value; }); return el('label', { className: 'muted', style: 'display:grid;gap:4px' }, label, d); };
          parts.push(field('Shows (leave both empty for always; Lagos dates, both days included)', el('div', { className: 'row', style: 'gap:12px' }, day('showsFrom', 'First day'), day('showsUntil', 'Last day'))));
        }
        parts.push(text('button', 'Button words', 30, 'e.g. See the collection'));
        const kinds = [['album', 'An album'], ['piece', 'One piece'], ['furniture', 'A piece of furniture'], ['event', 'An event']];
        parts.push(field('The button opens', select(s.opens.kind === 'none' ? '' : s.opens.kind, kinds, 'Nothing (no button)', (v) => { s.opens = { kind: v || 'none', target: '' }; draw(); })));
        if (s.opens.kind !== 'none') {
          const choices = { album: categories.map((c) => [c.id, c.name]), piece: prints().map((a) => [a.id, pieceLabel(a)]), furniture: hmFurniture.map((f) => [f.id, f.name]), event: hmEvents.map((e) => [e.id, e.title]) }[s.opens.kind];
          parts.push(field('Which one', select(s.opens.target, choices, 'Choose', (v) => { s.opens.target = v; })));
        }
      }
      if (b.kind === 'film') parts.push(films());
      if (b.kind === 'products') {
        parts.push(choose('source', 'Which pieces', [['newest', 'Newest'], ['album', 'One album'], ['picked', 'I pick them'], ['furniture', 'Furniture']]));
        if (s.source === 'album') parts.push(field('Album', select(s.categoryId, categories.map((c) => [c.id, c.name]), 'Choose an album', (v) => { s.categoryId = v; })));
        if (s.source === 'picked') parts.push(picker());
        parts.push(choose('layout', 'Laid out as', [['row', 'Row'], ['two', 'Two columns'], ['big', 'One big']]));
        if (s.source !== 'furniture') parts.push(choose('show', 'Show them', [['framed', 'Framed'], ['plain', 'Plain art']]));
      }
      if (b.kind === 'albums') {
        const ticks = categories.map((c) => { const t = el('input', { type: 'checkbox', checked: s.ids.includes(c.id) }); t.addEventListener('change', () => { s.ids = t.checked ? [...s.ids, c.id] : s.ids.filter((x) => x !== c.id); }); return el('label', { className: 'check' }, t, el('span', { textContent: c.name })); });
        parts.push(field('Which albums (tick none for the newest)', el('div', { className: 'row' }, ...ticks)));
      }
      const save = el('button', { className: 'primary', textContent: 'Save' });
      save.addEventListener('click', async () => { if (await hmCall(`/v1/atelier/home/${b.id}`, json('PUT', { settings: s }), 'Saved.')) { hmOpen = null; renderHome(); } });
      const cancel = el('button', { textContent: 'Cancel' });
      cancel.addEventListener('click', () => { hmOpen = null; renderHome(); });
      box.replaceChildren(...parts, el('div', { className: 'row' }, save, cancel));
    }
    draw();
    return box;
  }
  function renderHome() {
    $('hm-banner').hidden = hm.ready; $('hm-body').hidden = !hm.ready;
    if (!hm.ready) { $('hm-banner').textContent = 'The Home page is not set up yet. The server sets it up when it starts: wait a minute, then reload this page.'; return; }
    const movable = hm.blocks.filter((b) => b.kind !== 'all').length;
    const on = hm.blocks.some((b) => b.published && b.kind !== 'all' && !b.problem);
    $('hm-state').textContent = on ? "The app's Home is your switched-on blocks, top to bottom." : 'No block is showing yet, so the app builds Home by itself.';
    $('hm-list').replaceChildren(...hm.blocks.map((b, i) => hmRow(b, i, b.kind === 'all' ? 0 : movable)));
    renderSlides();
  }
  // ---- the look: which Home template the app shows, each drawn as a small phone so staff see it before choosing ----
  let look = null;
  const LOOK_WORDS = {
    classic: ['Classic', 'Room photos sliding at the top, events, then rows of new art.'],
    cards: ['Cards', 'Big flat colour cards stacked: hello, events, new art, albums, furniture.'],
    mosaic: ['Mosaic', 'A two-column wall of photos, stacked albums and notes.'],
    spotlight: ['Spotlight', 'One large piece at a time that you swipe, with albums and events on top.'],
    gallery: ['Gallery wall', 'A painted wall with pieces hung salon-style; tap one to open it.'],
    ribbon: ['Ribbon', 'Pieces ride a band that never stops; the name sits across it.'],
    magazine: ['Magazine', 'A cover: one piece, a big headline and the story of the week.'],
    night: ['Night', 'A dark room, spotlights on three pieces, warm light.'],
    festive: ['Festive', 'String lights and wrapped albums, in the season\'s colour.'],
    bento: ['Bento', 'Tiles of different sizes: piece of the day, an event, memes, furniture.'],
  };
  const LOOK_COLOUR = { classic: '#d9d4c8', cards: '#FFC83D', mosaic: '#CDB8EC', spotlight: '#9B9BA1', gallery: '#2F5D50', ribbon: '#FFC83D', magazine: '#F6EBC8', night: '#3a3a40', festive: '#B3261E', bento: '#4CCB8A' };
  const bx = (style, ...kids) => el('div', { style }, ...kids);
  function miniPhone(key) {
    const line = (w, c = 'var(--line)', h = 5) => bx(`height:${h}px;width:${w};border-radius:4px;background:${c};flex:none`);
    const pic = (h, c = 'var(--soft)', extra = '') => bx(`height:${h};border-radius:8px;background:${c};flex:none;${extra}`);
    const row = (...kids) => bx('display:flex;gap:4px;flex:none', ...kids);
    const top = row(bx('width:10px;height:10px;border-radius:50%;background:var(--accent)'), line('40%', 'var(--line)', 6));
    let parts;
    if (key === 'cards') {
      parts = [top,
        bx('background:var(--soft);border-radius:9px;padding:6px;display:grid;gap:3px', line('50%'), line('85%', 'var(--muted)', 6), line('65%', 'var(--muted)', 6)),
        bx('background:var(--pop-coral);border-radius:9px;height:16px'),
        bx('background:var(--pop-yellow);border-radius:9px;padding:5px;display:grid;gap:4px', line('30%', 'rgba(0,0,0,.3)'), row(pic('26px', '#fff', 'flex:1'), pic('26px', '#fff', 'flex:1'), pic('26px', '#fff', 'flex:1'))),
        bx('background:var(--pop-green);border-radius:9px;padding:5px;display:grid;gap:3px', bx('height:10px;border-radius:6px;background:var(--pop-cream, #F6EBC8)'), bx('height:10px;border-radius:6px;background:#F6EBC8')),
        bx('background:var(--pop-blue);border-radius:9px;height:30px')];
    } else if (key === 'mosaic') {
      const col = (...kids) => bx('flex:1;display:grid;gap:4px;align-content:start', ...kids);
      parts = [top, bx('align-self:center;width:52%;height:9px;border-radius:9px;background:var(--pop-green);box-shadow:0 0 8px var(--pop-green);flex:none'),
        row(col(pic('38px', 'var(--line)', 'transform:rotate(-5deg)'), bx('height:26px;border-radius:8px;background:var(--card);border:1px solid var(--line)'), pic('44px')),
          col(pic('30px'), bx('height:34px;border-radius:8px;background:var(--pop-green)'), pic('40px', 'var(--line)')))];
    } else if (key === 'spotlight') {
      parts = [top, row(bx('flex:1;height:12px;border-radius:6px;border:1px solid var(--line)'), bx('flex:1;height:12px;border-radius:6px;border:1px solid var(--line)')),
        line('45%', 'var(--muted)', 6),
        row(bx('width:9%;height:92px;border-radius:8px;background:var(--soft);opacity:.6'),
          bx('flex:1;height:100px;border-radius:12px;background:var(--line);position:relative;overflow:hidden', bx('position:absolute;left:0;right:0;bottom:0;height:24px;background:rgba(11,11,12,.62)'), bx('position:absolute;top:5px;left:5px;width:10px;height:10px;border-radius:50%;background:rgba(11,11,12,.62)')),
          bx('width:9%;height:92px;border-radius:8px;background:var(--soft);opacity:.6'))];
    } else if (key === 'gallery') {
      const hang = (l, t, w, h) => bx(`position:absolute;left:${l}%;top:${t}%;width:${w}%;height:${h}%;background:#fff;padding:2px;box-shadow:0 3px 6px rgba(0,0,0,.35)`, bx('width:100%;height:100%;background:var(--line)'));
      parts = [top, bx('position:relative;flex:1;border-radius:10px;background:#2F5D50', hang(8, 6, 38, 34), hang(54, 4, 36, 26), hang(56, 38, 32, 28), hang(6, 48, 44, 40), hang(56, 72, 28, 18))];
    } else if (key === 'ribbon') {
      const tiles = [0, 1, 2, 3, 4].map(() => bx('flex:none;width:30%;height:44px;border-radius:5px;background:#fff;border:2px solid #111'));
      parts = [top, bx('height:22px'), bx('margin:0 -14px;padding:6px 0;background:var(--pop-yellow);transform:rotate(-5deg);display:flex;gap:4px;position:relative', ...tiles,
        bx('position:absolute;left:24%;top:38%;font-weight:900;font-size:12px;color:#111;background:var(--pop-yellow);padding:0 3px', el('span', { textContent: 'uncollos' }))),
        bx('margin:8px -14px 0;height:12px;background:#111;transform:rotate(4deg)')];
    } else if (key === 'magazine') {
      parts = [top, bx('font-weight:900;font-size:13px;letter-spacing:1px;flex:none', el('span', { textContent: 'UNCOLLOS' })), bx('height:2px;background:var(--ink);flex:none'),
        line('80%', 'var(--muted)', 7), pic('92px', 'var(--line)', 'border:2px solid var(--ink);border-radius:0'), line('90%'), line('70%'), line('50%')];
    } else if (key === 'night') {
      const cone = (l) => bx(`position:absolute;top:0;left:${l}%;width:30%;height:70%;background:linear-gradient(rgba(255,200,61,.55),rgba(255,200,61,0));clip-path:polygon(44% 0,56% 0,100% 100%,0 100%)`);
      const art = (l, t, w, h) => bx(`position:absolute;left:${l}%;top:${t}%;width:${w}%;height:${h}%;background:#ddd;border:2px solid #fff;box-shadow:0 0 10px rgba(255,200,61,.6)`);
      parts = [bx('position:relative;flex:1;border-radius:10px;background:#0C0C0E;margin:-9px -7px', cone(2), cone(35), cone(68), art(8, 46, 20, 24), art(39, 38, 22, 32), art(72, 46, 20, 24))];
    } else if (key === 'festive') {
      const bulbs = bx('display:flex;justify-content:space-between;flex:none', ...['#FFC83D', '#fff', '#4CCB8A', '#FFC83D', '#fff', '#F2645A', '#FFC83D'].map((c) => bx(`width:6px;height:8px;border-radius:4px;background:${c}`)));
      const gift = bx('flex:1;height:38px;border-radius:6px;background:#fff;position:relative', bx('position:absolute;left:44%;top:0;bottom:0;width:12%;background:var(--pop-yellow)'), bx('position:absolute;top:44%;left:0;right:0;height:12%;background:var(--pop-yellow)'));
      parts = [bx('flex:1;border-radius:10px;background:#B3261E;margin:-9px -7px;padding:9px 7px;display:flex;flex-direction:column;gap:5px', bulbs, line('75%', '#fff', 8), pic('60px', '#fff'), row(gift, gift.cloneNode(true)))];
    } else if (key === 'bento') {
      const t = (c, s) => bx(`border-radius:7px;background:${c};${s}`);
      parts = [top, bx('flex:1;display:grid;grid-template-columns:1fr 1fr;grid-template-rows:1fr 1fr .9fr .9fr;gap:4px', t('var(--line)', 'grid-row:span 2'), t('var(--pop-coral)', ''), t('var(--pop-yellow)', ''), t('var(--pop-blue)', 'grid-column:span 2'), t('var(--pop-green)', ''), t('var(--pop-lilac)', ''))];
    } else {
      parts = [top, bx('height:10px;border-radius:8px;border:1px solid var(--line);flex:none'), pic('64px', 'var(--line)'), bx('height:12px;border-radius:6px;background:var(--accent);flex:none'),
        line('35%', 'var(--muted)'), row(pic('34px', 'var(--soft)', 'flex:1'), pic('34px', 'var(--soft)', 'flex:1'), pic('34px', 'var(--soft)', 'flex:1')), row(pic('30px', 'var(--soft)', 'flex:1'), pic('30px', 'var(--soft)', 'flex:1'))];
    }
    return el('div', { className: 'phone', ariaHidden: 'true' }, ...parts, el('span', { className: 'navpill' }));
  }
  const lookName = (k) => (LOOK_WORDS[k] || [k])[0];
  const lookSelect = (value, onChange, none) => {
    const sel = el('select', { ariaLabel: 'Look' }, ...(none ? [el('option', { value: '', textContent: none, selected: !value })] : []),
      ...Object.keys(LOOK_WORDS).map((k) => el('option', { value: k, textContent: lookName(k), selected: k === value })));
    sel.addEventListener('change', () => onChange(sel.value));
    return sel;
  };
  const hourBox = (value, onChange, most) => {
    const i = el('input', { type: 'number', min: most === 24 ? 1 : 0, max: most, value, className: 'tw', ariaLabel: 'Hour' });
    i.addEventListener('change', () => onChange(Math.max(0, Math.min(most, Number(i.value) || 0))));
    return i;
  };
  function renderSchedule() {
    const L = look.look, box = $('lk-sched');
    box.hidden = L.mode !== 'schedule';
    if (box.hidden) return;
    const onBox = (rule) => { const t = el('input', { type: 'checkbox', checked: rule.on, ariaLabel: 'On' }); t.addEventListener('change', () => { rule.on = t.checked; renderSchedule(); }); return t; };
    // a day at a glance, as on the drawing
    const shown = L.hours.filter((h) => h.on).sort((a, b) => a.starts - b.starts);
    const bar = el('div', { className: 'daybar', ariaHidden: 'true' });
    let at = 0;
    shown.forEach((h) => {
      if (h.starts > at) bar.append(el('span', { style: `flex:${h.starts - at};background:var(--soft);color:var(--muted)`, textContent: lookName(L.template) }));
      const from = Math.max(at, h.starts);
      if (h.ends > from) bar.append(el('span', { style: `flex:${h.ends - from};background:${LOOK_COLOUR[h.template]};${['night', 'gallery', 'festive'].includes(h.template) ? 'color:#fff' : ''}`, textContent: lookName(h.template) }));
      at = Math.max(at, h.ends);
    });
    if (at < 24) bar.append(el('span', { style: `flex:${24 - at};background:var(--soft);color:var(--muted)`, textContent: lookName(L.template) }));
    const hours = el('table', {}, el('tr', {}, ...['On', 'From', 'To', 'Look', ''].map((t) => el('th', { textContent: t }))),
      ...L.hours.map((h, i) => {
        const del = el('button', { type: 'button', className: 'small', textContent: 'Remove' });
        del.addEventListener('click', () => { L.hours.splice(i, 1); renderSchedule(); });
        return el('tr', {}, el('td', {}, onBox(h)), el('td', {}, hourBox(h.starts, (v) => { h.starts = Math.min(v, 23); renderSchedule(); }, 23), el('span', { textContent: ' :00' })),
          el('td', {}, hourBox(h.ends, (v) => { h.ends = Math.max(v, 1); renderSchedule(); }, 24), el('span', { textContent: ' :00' })),
          el('td', {}, lookSelect(h.template, (v) => { h.template = v; renderSchedule(); })), el('td', {}, del));
      }));
    const addHour = el('button', { type: 'button', className: 'small', textContent: '+ Hours', disabled: L.hours.length >= 12 });
    addHour.addEventListener('click', () => { L.hours.push({ starts: 9, ends: 12, template: 'cards', on: true }); renderSchedule(); });
    const weekend = el('div', { className: 'row', style: 'gap:8px;flex-wrap:wrap' }, el('b', { textContent: 'Saturday and Sunday' }),
      lookSelect(L.weekend, (v) => { L.weekend = v; renderSchedule(); }, 'Same as weekdays'), el('span', { className: 'muted', textContent: 'from' }),
      hourBox(L.weekendStarts, (v) => { L.weekendStarts = Math.min(v, 23); }, 23), el('span', { className: 'muted', textContent: 'to' }), hourBox(L.weekendEnds, (v) => { L.weekendEnds = Math.max(v, 1); }, 24));
    const TONES = [['red', 'Red'], ['coral', 'Coral'], ['green', 'Green'], ['yellow', 'Yellow'], ['blue', 'Blue']];
    const seasons = el('table', {}, el('tr', {}, ...['On', 'Name', 'From', 'To', 'Look', 'Headline (Festive)', 'Colour', ''].map((t) => el('th', { textContent: t }))),
      ...L.seasons.map((r, i) => {
        const text = (key, cls, max, ph) => { const x = el('input', { type: 'text', value: r[key], maxLength: max, className: cls, placeholder: ph, ariaLabel: key }); x.addEventListener('input', () => { r[key] = x.value; }); return x; };
        const tone = el('select', { ariaLabel: 'Colour' }, ...TONES.map(([v, n]) => el('option', { value: v, textContent: n, selected: v === r.tone })));
        tone.addEventListener('change', () => { r.tone = tone.value; });
        const del = el('button', { type: 'button', className: 'small', textContent: 'Remove' });
        del.addEventListener('click', () => { L.seasons.splice(i, 1); renderSchedule(); });
        return el('tr', {}, el('td', {}, onBox(r)), el('td', {}, text('name', '', 40, 'e.g. Big drop')), el('td', {}, text('starts', 'dw', 5, '12-01')), el('td', {}, text('ends', 'dw', 5, '12-31')),
          el('td', {}, lookSelect(r.template, (v) => { r.template = v; })), el('td', {}, text('words', '', 60, 'e.g. Detty December picks')), el('td', {}, tone), el('td', {}, del));
      }));
    const addSeason = el('button', { type: 'button', className: 'small', textContent: '+ Season or drop', disabled: L.seasons.length >= 20 });
    addSeason.addEventListener('click', () => { L.seasons.push({ name: '', starts: '03-01', ends: '03-07', template: 'ribbon', words: '', tone: 'yellow', on: true }); renderSchedule(); });
    box.replaceChildren(
      el('div', {}, el('b', { textContent: 'A day' }), el('span', { className: 'muted', textContent: ' · Lagos time. Hours no rule covers show the phone chosen below.' })), bar,
      el('div', { style: 'overflow-x:auto' }, hours), el('div', { className: 'row' }, addHour), weekend,
      el('div', {}, el('b', { textContent: 'Seasons and drops' }), el('span', { className: 'muted', textContent: ' · dates as month-day (12-01). They win over the hour and the weekend. A season that ends before it starts runs over New Year.' })),
      el('div', { style: 'overflow-x:auto' }, seasons), el('div', { className: 'row' }, addSeason));
  }
  function renderLook() {
    if (!look) return;
    const mode = look.look.mode;
    document.querySelectorAll('input[name="lk-mode"]').forEach((r) => { r.checked = r.value === mode; });
    $('lk-now').textContent = `Showing now: ${lookName(look.showingNow)}`;
    $('lk-list').className = 'looks';
    $('lk-list').removeAttribute('style');
    const single = mode === 'fixed' || mode === 'schedule';
    $('lk-list').replaceChildren(...Object.keys(look.templates).map((key) => {
      const on = single ? look.look.template === key : look.look.turns.includes(key);
      const [name, words] = LOOK_WORDS[key] || [key, look.templates[key]];
      const tag = on ? (mode === 'fixed' ? ' · chosen' : mode === 'schedule' ? ' · otherwise' : ' · in turn') : '';
      const card = el('button', { type: 'button', className: 'look', ariaPressed: String(on), ariaLabel: `${name}: ${words}` }, miniPhone(key),
        el('b', { textContent: `${name}${tag}` }), el('small', { textContent: words }));
      card.addEventListener('click', () => {
        if (single) look.look.template = key;
        else look.look.turns = look.look.turns.includes(key) ? look.look.turns.filter((t) => t !== key) : [...look.look.turns, key];
        renderLook();
      });
      return card;
    }));
    renderSchedule();
  }
  document.querySelectorAll('input[name="lk-mode"]').forEach((r) => r.addEventListener('change', () => { if (look) { look.look.mode = r.value; renderLook(); } }));
  $('lk-save').addEventListener('click', async () => {
    try { look = await api('/v1/atelier/home-look', json('PUT', look.look)); renderLook(); say('lk-msg', 'Saved. Phones get it the next time they open Home.', 'good'); }
    catch (e) { say('lk-msg', e.message, 'bad'); }
  });
  async function showHome() {
    api('/v1/atelier/home-look').then((l) => { look = l; renderLook(); }).catch((e) => say('lk-msg', e.message, 'bad'));
    try {
      if (!items.length) await loadItems();
      const [home, videos, pieces, evs] = await Promise.all([api('/v1/atelier/home'), api('/v1/atelier/videos').catch(() => []), api('/v1/atelier/furniture').catch(() => ({ items: [] })), api('/v1/atelier/events').catch(() => [])]);
      hm = home; hmVideos = videos; hmFurniture = pieces.items || []; hmEvents = evs; renderHome();
    } catch (e) { $('hm-banner').hidden = false; $('hm-banner').textContent = e.message; }
  }
  $('hm-add').querySelectorAll('button').forEach((x) => x.addEventListener('click', async () => {
    x.disabled = true;
    const before = new Set(hm.blocks.map((b) => b.id));
    const slide = !!x.dataset.slide;
    if (await hmCall('/v1/atelier/home', json('POST', { kind: x.dataset.kind, slide }), slide ? 'Slide added, switched off. Give it a photo, then switch it on.' : 'Added, switched off. Fill it in, then switch it on.')) {
      const added = hm.blocks.find((b) => !before.has(b.id));
      if (added) { hmOpen = added.id; renderHome(); }
    }
    x.disabled = false;
  }));

  // ================= plain art for many pieces at once =================
  let plainQueue = [];
  const bare = (name) => name.toLowerCase().replace(/\.[a-z0-9]{2,5}$/, '').replace(/[^a-z0-9]/g, '');
  const sellable = () => items.filter((a) => a.kind === 'print');
  function matchPiece(file) {
    const want = bare(file.name), inFolder = $('lib-inside').hidden ? '' : $('f-cat').value;
    const hit = (a) => bare(a.title) === want || bare(a.title.split(' - ').slice(1).join(' - ')) === want || bare(a.code || '') === want;
    let found = want ? sellable().filter(hit) : [];
    if (found.length > 1 && inFolder) found = found.filter((a) => a.categoryId === inFolder);
    return found.length === 1 ? pieceLabel(found[0]) : '';
  }
  function renderPlainQueue() {
    $('plain-list').replaceChildren(...plainQueue.map((q) => {
      const input = el('input', { type: 'search', value: q.piece, placeholder: 'Choose a piece, or leave empty to skip', ariaLabel: `Piece for ${q.file.name}`, disabled: q.state === 'done' });
      input.setAttribute('list', 'plain-pieces');
      input.addEventListener('change', () => { q.piece = input.value; });
      return el('div', { style: 'display:grid;grid-template-columns:minmax(120px,1fr) minmax(160px,1.4fr) minmax(90px,.8fr);gap:8px;align-items:center;padding:4px 0' },
        el('span', { textContent: q.file.name, style: 'overflow:hidden;text-overflow:ellipsis;white-space:nowrap' }), input, el('span', { className: q.state === 'error' ? 'bad' : q.state === 'done' ? 'good' : 'muted', style: 'font-size:12px', textContent: q.msg }));
    }));
    $('plain-send').disabled = !plainQueue.some((q) => q.state !== 'done');
  }
  function takePlainFiles(files) {
    plainQueue = [...files].filter((f) => /^image\/(jpeg|png|webp)$/.test(f.type)).map((file) => { const piece = matchPiece(file); return { file, piece, state: 'ready', msg: piece ? 'Matched by name' : 'No match: choose' }; });
    $('plain-pieces').replaceChildren(...sellable().map((a) => el('option', { value: pieceLabel(a) })));
    renderPlainQueue();
    say('plain-msg', plainQueue.length ? `${plural(plainQueue.length, 'file', 'files')}, ${plainQueue.filter((q) => q.piece).length} matched by name. Check them, then press Upload.` : 'No JPEG, PNG or WebP files there.', plainQueue.length ? 'muted' : 'bad');
  }
  $('plain-open').addEventListener('click', () => { $('plain-card').hidden = !$('plain-card').hidden; });
  $('plain-pick').addEventListener('click', () => $('plain-files').click());
  $('plain-pick-folder').addEventListener('click', () => $('plain-folder').click());
  ['plain-files', 'plain-folder'].forEach((id) => $(id).addEventListener('change', () => { takePlainFiles($(id).files); $(id).value = ''; }));
  $('plain-send').addEventListener('click', async () => {
    $('plain-send').disabled = true;
    let done = 0, failed = 0;
    for (const q of plainQueue) {
      if (q.state === 'done' || !q.piece) continue;
      const a = sellable().find((x) => pieceLabel(x) === q.piece);
      if (!a) { q.state = 'error'; q.msg = 'No piece of that name'; failed++; renderPlainQueue(); continue; }
      q.msg = 'Uploading…'; renderPlainQueue();
      const form = new FormData(); form.append('file', q.file);
      try { Object.assign(a, await api(`/v1/atelier/artworks/${a.id}/plain`, { method: 'POST', body: form })); q.state = 'done'; q.msg = 'Added'; done++; }
      catch (e) { q.state = 'error'; q.msg = e.message; failed++; if (e.message === 'Not staff.' || e.message === 'Session ended.') break; }
      renderPlainQueue();
    }
    renderPlainQueue(); renderLibraryKeepScroll();
    say('plain-msg', `${done} added${failed ? `, ${failed} failed` : ''}.`, failed ? 'bad' : 'good');
  });

  // ================= stores =================
  const tabsOf = (view, pick) => document.querySelectorAll(`#view-${view} .tabs button[data-tab]`).forEach((b) => b.addEventListener('click', () => {
    document.querySelectorAll(`#view-${view} .tabs button[data-tab]`).forEach((o) => o.setAttribute('aria-pressed', String(o === b)));
    pick(b.dataset.tab);
  }));
  // Only web links a store gave us are offered; anything else is left as nothing.
  const outside = (url, text) => (/^https:\/\//.test(url || '') ? el('a', { href: url, textContent: text, target: '_blank', rel: 'noopener noreferrer', style: 'color:var(--ink);font-weight:700' }) : '');
  const complain = (id) => (e) => say(id, e.message, 'bad');
  const count = (sel, n) => document.querySelectorAll(sel).forEach((e) => { e.textContent = n || ''; });

  let storeList = { ready: true, waiting: [], partners: [], declined: [] }, storeTab = 'waiting';
  function renderStore(s) {
    const lines = [`Contact: ${s.contactName}`, `Phone: ${s.phone}`, s.email && `Email: ${s.email}`, `${s.street}, ${s.city}, ${s.state}`, s.goods && `Sells: ${s.goods}`, s.note, s.declineReason && `Reason: ${s.declineReason}`].filter(Boolean);
    const links = [s.paperworkUrl ? outside(s.paperworkUrl, 'Open the paperwork') : el('span', { className: 'muted', textContent: 'No paperwork sent.' })];
    if (s.lat !== null && s.lng !== null) links.push(outside(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${s.lat},${s.lng}`)}`, 'See on the map'));
    const card = el('div', { className: 'card', style: 'display:grid;gap:6px;align-content:start' },
      el('div', { className: 'row', style: 'justify-content:space-between' }, el('b', { textContent: s.name }), el('span', { className: `badge${s.status === 'partner' ? ' live' : ''}`, textContent: s.status === 'partner' ? 'Partner' : s.status === 'waiting' ? 'Waiting' : 'Declined' })),
      ...lines.map((t) => el('span', { textContent: t })));
    if (/^https:\/\//.test(s.photoUrl || '')) card.append(el('img', { src: s.photoUrl, alt: `Outside of ${s.name}`, style: 'width:100%;height:180px;object-fit:cover;border-radius:10px' }));
    card.append(el('div', { className: 'row' }, ...links));
    if (s.status === 'partner') { card.append(el('div', { className: 'row' }, act('Stickers for its pieces', () => stickers(`/v1/atelier/stores/${s.id}/labels`, `Stickers for ${s.name}`, 'st-msg')))); return card; }
    const decide = async (decision, reason) => {
      try { storeList = await api(`/v1/atelier/stores/${s.id}/decision`, json('POST', { decision, reason })); renderStores(); say('st-msg', decision === 'approve' ? `${s.name} is now a partner.` : `${s.name} was declined.`, 'good'); }
      catch (e) { complain('st-msg')(e); }
    };
    const approve = el('button', { className: 'small primary', textContent: 'Approve as partner' });
    approve.addEventListener('click', () => { if (window.confirm(`Approve ${s.name}? It becomes a partner and can ask to buy albums.`)) decide('approve', ''); });
    if (s.status !== 'waiting') { card.append(el('div', { className: 'row' }, approve)); return card; }
    const reason = el('input', { type: 'text', maxLength: 300, placeholder: 'Why not (the store sees this)', ariaLabel: `Why ${s.name} is declined` });
    const no = el('button', { className: 'small', textContent: 'Not now' });
    no.addEventListener('click', () => decide('decline', reason.value));
    card.append(el('div', { className: 'row' }, approve), reason, el('div', { className: 'row' }, no));
    return card;
  }
  function renderStores() {
    const list = storeList[storeTab];
    $('st-count').textContent = `${storeList.waiting.length} waiting, ${plural(storeList.partners.length, 'partner', 'partners')}.`;
    count('.side-stores', storeList.waiting.length);
    const nothing = !storeList.ready ? 'Stores are not set up yet. The server sets them up when it starts.' : { waiting: 'No applications waiting.', partners: 'No partner stores yet.', declined: 'Nobody declined.' }[storeTab];
    $('st-list').replaceChildren(...(list.length ? list.map(renderStore) : [el('p', { className: 'empty', textContent: nothing })]));
  }
  async function showStores() {
    say('st-msg', '');
    try { storeList = await api('/v1/atelier/stores'); renderStores(); }
    catch (e) { $('st-list').replaceChildren(); $('st-count').textContent = ''; complain('st-msg')(e); }
  }
  tabsOf('stores', (t) => { storeTab = t; renderStores(); });
  $('st-reload').addEventListener('click', showStores);

  // ================= creators =================
  let creatorList = { ready: true, creators: [] }, creatorTab = 'waiting';
  const stageWords = { review: 'In review', more: 'Needs more', listed: 'For sale', showcase: 'Shown only', declined: 'Declined', withdrawn: 'Withdrawn' };
  async function openProof(p) {
    try { window.open((await api(`/v1/atelier/creators/proofs/${p.id}/link`)).url, '_blank', 'noopener'); } catch (e) { complain('cr-msg')(e); }
  }
  function creatorPiece(creatorId, piece, again) {
    const note = el('input', { type: 'text', maxLength: 600, placeholder: 'What was agreed, or why not (the artist reads this)', ariaLabel: `Note for ${piece.title}`, value: piece.note || '' });
    const decide = async (decision, ask) => {
      if (ask && !window.confirm(ask)) return;
      try { await api(`/v1/atelier/creators/${creatorId}/pieces/${piece.id}/decision`, json('POST', { decision, note: note.value })); say('cr-msg', `${piece.title}: done.`, 'good'); again(); }
      catch (e) { complain('cr-msg')(e); }
    };
    const box = el('div', { className: 'card', style: 'display:grid;gap:6px;grid-template-columns:90px 1fr' },
      piece.imageUrl ? el('img', { src: piece.imageUrl, alt: piece.title, style: 'width:90px;height:110px;object-fit:cover;border-radius:8px' }) : el('span'),
      el('div', { style: 'display:grid;gap:6px;align-content:start' },
        el('div', { className: 'row', style: 'justify-content:space-between' }, el('b', { textContent: piece.title }), el('span', { className: `badge${piece.stage === 'listed' || piece.stage === 'showcase' ? ' live' : ''}`, textContent: stageWords[piece.stage] || piece.stage })),
        el('span', { className: 'muted', textContent: `Wants it ${piece.wants === 'show' ? 'shown, not sold' : 'sold'}. ${piece.priced ? 'Priced by the artist.' : piece.wants === 'show' ? '' : 'No price yet: it stays hidden in the app until the artist sets one.'}` }),
        el('div', { className: 'row' }, ...(piece.proofs.length ? piece.proofs.map((p) => act(`Open ${p.fileName || 'document'}`, () => openProof(p))) : [el('span', { className: 'bad', textContent: 'No documents.' })])),
        note,
        el('div', { className: 'row' },
          act('List for sale', () => decide('list', `List ${piece.title} for sale? It goes in the app now, in the ${piece.category || 'Artists'} album.`)),
          act('Show only', () => decide('showcase', `Show ${piece.title} on the artist's page, not for sale?`)),
          act('Ask for more', () => decide('more')), act('Decline', () => decide('decline')))));
    return box;
  }
  async function renderCreatorDetail(card, c) {
    try {
      const d = await api(`/v1/atelier/creators/${c.id}`);
      const again = () => renderCreatorDetail(card, c);
      const note = el('input', { type: 'text', maxLength: 600, placeholder: 'A note for the artist', ariaLabel: `Note for ${d.creator.artistName}`, value: d.creator.decisionNote || '' });
      const decide = async (decision) => {
        try { await api(`/v1/atelier/creators/${c.id}/decision`, json('POST', { decision, note: note.value })); say('cr-msg', `${d.creator.artistName}: done.`, 'good'); await showCreators(); }
        catch (e) { complain('cr-msg')(e); }
      };
      card.replaceChildren(
        el('div', { className: 'row', style: 'justify-content:space-between' }, el('b', { textContent: d.creator.artistName }), el('span', { className: `badge${d.creator.status === 'accepted' ? ' live' : ''}`, textContent: { waiting: 'Waiting', accepted: 'Creator', declined: 'Declined' }[d.creator.status] })),
        ...[`Legal name: ${d.creator.legalName}`, d.email && `Email: ${d.email}`, d.creator.bio].filter(Boolean).map((t) => el('span', { textContent: t })),
        outside(d.creator.link, 'Their link') || el('span', { className: 'muted', textContent: d.creator.link ? `Link: ${d.creator.link}` : 'No link.' }),
        note,
        el('div', { className: 'row' }, act('Accept as creator', () => decide('accept')), act('Ask for more', () => decide('more')), act('Decline', () => decide('decline'))),
        ...(d.pieces.length ? d.pieces.map((p) => creatorPiece(c.id, p, again)) : [el('p', { className: 'muted', textContent: 'No pieces yet.' })]));
    } catch (e) { complain('cr-msg')(e); }
  }
  function renderCreators() {
    const list = creatorList.creators.filter((c) => c.status === creatorTab);
    const waiting = creatorList.creators.filter((c) => c.status === 'waiting').length;
    const review = creatorList.creators.reduce((n, c) => n + c.inReview, 0);
    $('cr-count').textContent = `${waiting} waiting, ${plural(review, 'piece', 'pieces')} in review.`;
    count('.side-creators', waiting + review);
    const nothing = !creatorList.ready ? 'Creators are not set up yet. The server sets them up when it starts.' : { waiting: 'No applications waiting.', accepted: 'No creators yet.', declined: 'Nobody declined.' }[creatorTab];
    $('cr-list').replaceChildren(...(list.length ? list.map((c) => {
      const card = el('div', { className: 'card', style: 'display:grid;gap:6px;align-content:start' },
        el('div', { className: 'row', style: 'justify-content:space-between' }, el('b', { textContent: c.artistName }), el('span', { className: 'muted', textContent: `${plural(c.pieces, 'piece', 'pieces')}${c.inReview ? `, ${c.inReview} to look at` : ''}` })),
        el('span', { textContent: c.legalName }), act('Open', () => renderCreatorDetail(card, c)));
      return card;
    }) : [el('p', { className: 'empty', textContent: nothing })]));
  }
  async function showCreators() {
    say('cr-msg', '');
    try { creatorList = await api('/v1/atelier/creators'); renderCreators(); }
    catch (e) { $('cr-list').replaceChildren(); $('cr-count').textContent = ''; complain('cr-msg')(e); }
  }
  tabsOf('creators', (t) => { creatorTab = t; renderCreators(); });
  $('cr-reload').addEventListener('click', showCreators);

  // ================= claims and reports =================
  let claimList = { ready: true, claims: [], reports: [] }, claimTab = 'review';
  const claimWords = { review: 'In review', more: 'Needs more', accepted: 'Accepted', agreed: 'Agreed', declined: 'Declined', disputed: 'Disputed' };
  const outcomeWords = { credit: 'Credit only', show: 'Shown, not sold', withdraw: 'Withdrawn', royalty: 'Royalty', mix: 'A mix' };
  const reasonWords = { mine: 'Says it is theirs', rights: 'Rights complaint', nudity: 'Nudity', other: 'Something else' };
  const claimTabs = { review: ['review', 'more'], accepted: ['accepted', 'agreed'], disputed: ['disputed'], declined: ['declined'] };
  async function openClaimProof(p) {
    try { window.open((await api(`/v1/atelier/claims/proofs/${p.id}/link`)).url, '_blank', 'noopener'); } catch (e) { complain('cl-msg')(e); }
  }
  async function renderClaimDetail(card, c) {
    try {
      const d = await api(`/v1/atelier/claims/${c.id}`);
      const again = () => renderClaimDetail(card, c);
      const note = el('input', { type: 'text', maxLength: 600, placeholder: 'A note for them (never an amount)', ariaLabel: `Note for ${d.legalName}`, value: d.note || '' });
      const terms = el('textarea', { rows: 3, maxLength: 2000, placeholder: 'What was agreed, in words (only the team reads this)', ariaLabel: 'What was agreed', value: d.agreedTerms || '' });
      const outcome = el('select', { ariaLabel: 'The outcome' }, ...Object.entries(outcomeWords).map(([v, t]) => el('option', { value: v, textContent: t, selected: v === d.outcome })));
      const run = async (path, body, ask) => {
        if (ask && !window.confirm(ask)) return;
        try { await api(`/v1/atelier/claims/${c.id}/${path}`, json('POST', body)); say('cl-msg', `${d.pieceTitle}: done.`, 'good'); await showClaims(); }
        catch (e) { complain('cl-msg')(e); }
      };
      const settled = d.status === 'declined' || d.status === 'agreed';
      card.replaceChildren(
        el('div', { className: 'row', style: 'justify-content:space-between' }, el('b', { textContent: d.pieceTitle }), el('span', { className: `badge${d.status === 'accepted' || d.status === 'agreed' ? ' live' : ''}`, textContent: claimWords[d.status] || d.status })),
        d.imageUrl ? el('img', { src: d.imageUrl, alt: d.pieceTitle, style: 'width:120px;border-radius:8px' }) : el('span'),
        ...[`Claimant: ${d.legalName}${d.creditName ? ` (credit as ${d.creditName})` : ''}`, d.email && `Email: ${d.email}`, d.phone && `Phone: ${d.phone}`, `Shown now as: ${d.creatorName || 'unknown'}${d.ownerVerified ? ' · Owner verified' : ''}`,
          d.others ? `${plural(d.others, 'other claim', 'other claims')} on this piece.` : '', d.statement].filter(Boolean).map((t) => el('span', { textContent: t })),
        el('div', { className: 'row' }, ...(d.proofs.length ? d.proofs.map((p) => act(`Open ${p.fileName || 'document'}`, () => openClaimProof(p))) : [el('span', { className: 'bad', textContent: 'No documents.' })])),
        note,
        ...(settled ? [] : [el('div', { className: 'row' },
          act('Accept', () => run('decision', { decision: 'accept', note: note.value }, `Accept this claim? ${d.pieceTitle} is marked Owner verified.`)),
          act('Ask for more', () => run('decision', { decision: 'more', note: note.value })),
          act('Decline', () => run('decision', { decision: 'decline', note: note.value })))]),
        el('div', { className: 'row' }, act('Hide the piece', () => run('hide', {}, `Hide ${d.pieceTitle} from the app?`))),
        ...(d.status === 'accepted' || d.status === 'agreed' ? [
          el('b', { textContent: d.status === 'agreed' ? 'Agreed' : 'Record what was agreed (super admin)' }), outcome, terms,
          ...(d.status === 'accepted' ? [act('Record the agreement', () => run('agree', { outcome: outcome.value, terms: terms.value, note: note.value }, 'Record this agreement? The person is told the outcome in plain words.'))] : [])] : []),
        act('Close', again));
    } catch (e) { complain('cl-msg')(e); }
  }
  function renderClaims() {
    const live = claimList.claims, open = claimList.reports.filter((r) => r.status === 'open');
    const waiting = live.filter((c) => c.status === 'review' || c.status === 'more' || c.status === 'disputed').length;
    $('cl-count').textContent = `${waiting} to look at, ${plural(open.length, 'report', 'reports')} open.`;
    count('.side-claims', waiting + open.length);
    const list = claimTab === 'reports' ? [] : live.filter((c) => claimTabs[claimTab].includes(c.status));
    const nothing = !claimList.ready ? 'Claims are not set up yet. The server sets them up when it starts.' : claimTab === 'reports' ? 'No reports.' : 'Nothing here.';
    if (claimTab === 'reports') {
      $('cl-list').replaceChildren(...(open.length ? open.map((r) => {
        const done = async (action) => {
          try { await api(`/v1/atelier/reports/${r.id}`, json('POST', { action })); say('cl-msg', `${r.pieceTitle}: done.`, 'good'); await showClaims(); } catch (e) { complain('cl-msg')(e); }
        };
        return el('div', { className: 'card', style: 'display:grid;gap:6px;align-content:start' },
          el('div', { className: 'row', style: 'justify-content:space-between' }, el('b', { textContent: r.pieceTitle }), el('span', { className: 'badge', textContent: reasonWords[r.reason] || r.reason })),
          r.imageUrl ? el('img', { src: r.imageUrl, alt: r.pieceTitle, style: 'width:120px;border-radius:8px' }) : el('span'),
          el('span', { className: 'muted', textContent: `${plural(r.reportsOnPiece, 'open report', 'open reports')}${r.pieceStatus === 'draft' ? ' · already hidden' : ''}` }),
          ...(r.details ? [el('span', { textContent: r.details })] : []),
          el('div', { className: 'row' }, act('Hide the piece', () => done('hide')), act('Dismiss', () => done('dismiss'))));
      }) : [el('p', { className: 'empty', textContent: nothing })]));
      return;
    }
    $('cl-list').replaceChildren(...(list.length ? list.map((c) => {
      const card = el('div', { className: 'card', style: 'display:grid;gap:6px;align-content:start' },
        el('div', { className: 'row', style: 'justify-content:space-between' }, el('b', { textContent: c.pieceTitle }), el('span', { className: 'muted', textContent: `${claimWords[c.status] || c.status}${c.outcome ? ` · ${outcomeWords[c.outcome]}` : ''}` })),
        el('span', { textContent: c.legalName }), act('Open', () => renderClaimDetail(card, c)));
      return card;
    }) : [el('p', { className: 'empty', textContent: nothing })]));
  }
  async function showClaims() {
    say('cl-msg', '');
    try { claimList = await api('/v1/atelier/claims'); renderClaims(); }
    catch (e) { $('cl-list').replaceChildren(); $('cl-count').textContent = ''; complain('cl-msg')(e); }
  }
  tabsOf('claims', (t) => { claimTab = t; renderClaims(); });
  $('cl-reload').addEventListener('click', showClaims);

  // ================= memes =================
  let memeList = { ready: true, buying: false, memes: [], packs: [] }, memeTab = 'memes';
  const ticked = new Set();
  const priceSelect = (value, label) => el('select', { ariaLabel: label }, ...[100, 200, 300, 500, 1000].map((p) => el('option', { value: String(p), textContent: naira(p), selected: p === value })));
  function renderMemes() {
    const live = memeList.memes.filter((m) => m.live).length;
    $('mm-count').textContent = memeList.ready ? `${plural(live, 'meme', 'memes')} in the shop, ${plural(memeList.packs.length, 'pack', 'packs')}.${memeList.buying ? '' : ' Buying is off until Google Play payments are switched on (GOOGLE_PLAY_SERVICE_ACCOUNT in Railway).'}` : '';
    $('mm-packbar').hidden = memeTab !== 'memes';
    $('mm-ticked').textContent = ticked.size ? `${ticked.size} ticked` : 'Tick two or more memes below.';
    const nothing = !memeList.ready ? 'Memes are not set up yet. The server adds them when it starts.' : memeTab === 'packs' ? 'No packs yet. Tick memes on the Memes tab to make one.' : 'No memes yet. Choose pictures above.';
    const run = async (call, done) => { try { await call; say('mm-msg', done, 'good'); await showMemes(); } catch (e) { complain('mm-msg')(e); } };
    if (memeTab === 'packs') {
      const titles = Object.fromEntries(memeList.memes.map((m) => [m.id, m.title]));
      $('mm-list').replaceChildren(...(memeList.packs.length ? memeList.packs.map((p) => {
        const price = priceSelect(p.price, `Price of ${p.title}`);
        const save = (body) => run(api(`/v1/atelier/meme-packs/${p.id}`, json('PUT', Object.assign({ title: p.title, price: p.price, memeIds: p.memeIds, live: p.live }, body))), `${p.title}: saved.`);
        price.addEventListener('change', () => save({ price: Number(price.value) }));
        return el('div', { className: 'card', style: 'display:grid;gap:6px;align-content:start' },
          el('div', { className: 'row', style: 'justify-content:space-between' }, el('b', { textContent: p.title }), el('span', { className: `badge${p.live ? ' live' : ''}`, textContent: p.live ? 'In the shop' : 'Hidden' })),
          el('span', { className: 'muted', textContent: `${plural(p.memeIds.length, 'meme', 'memes')} · ${plural(p.sold, 'sale', 'sales')}` }),
          el('span', { textContent: p.memeIds.map((i) => titles[i] || '(removed)').join(', ') }),
          price, act(p.live ? 'Hide' : 'Show in the shop', () => save({ live: !p.live })));
      }) : [el('p', { className: 'empty', textContent: nothing })]));
      return;
    }
    $('mm-list').replaceChildren(...(memeList.memes.length ? memeList.memes.map((m) => {
      const title = el('input', { type: 'text', value: m.title, maxLength: 80, ariaLabel: 'Title' });
      const cat = el('input', { type: 'text', value: m.category, maxLength: 60, placeholder: 'Category', ariaLabel: `Category of ${m.title}` });
      const price = priceSelect(m.price, `Price of ${m.title}`);
      const tick = el('input', { type: 'checkbox', checked: ticked.has(m.id), ariaLabel: `Tick ${m.title} for a pack` });
      tick.addEventListener('change', () => { if (tick.checked) ticked.add(m.id); else ticked.delete(m.id); $('mm-ticked').textContent = ticked.size ? `${ticked.size} ticked` : 'Tick two or more memes below.'; });
      const patch = (body) => run(api(`/v1/atelier/memes/${m.id}`, json('PATCH', body)), `${m.title}: saved.`);
      title.addEventListener('change', () => patch({ title: title.value }));
      cat.addEventListener('change', () => patch({ category: cat.value }));
      price.addEventListener('change', () => patch({ price: Number(price.value) }));
      return el('div', { className: 'card', style: 'display:grid;gap:6px;align-content:start' },
        el('img', { src: m.previewUrl, alt: m.title, loading: 'lazy', style: 'width:100%;border-radius:8px' }),
        el('div', { className: 'row', style: 'justify-content:space-between' }, el('label', { className: 'row' }, tick, el('span', { textContent: 'Pack' })), el('span', { className: `badge${m.live ? ' live' : ''}`, textContent: m.live ? 'In the shop' : 'Hidden' })),
        title, cat, price,
        el('span', { className: 'muted', textContent: `${plural(m.sold, 'sale', 'sales')}${m.inPacks ? ` · in ${plural(m.inPacks, 'pack', 'packs')}` : ''}` }),
        act(m.live ? 'Hide' : 'Show in the shop', () => patch({ live: !m.live })));
    }) : [el('p', { className: 'empty', textContent: nothing })]));
  }
  async function showMemes() {
    say('mm-msg', '');
    try { memeList = { ...(await api('/v1/atelier/memes')), loaded: true }; renderMemes(); }
    catch (e) { $('mm-list').replaceChildren(); $('mm-count').textContent = ''; complain('mm-msg')(e); }
  }
  tabsOf('memes', (t) => { memeTab = t; renderMemes(); });
  $('mm-reload').addEventListener('click', showMemes);
  $('mm-files').addEventListener('change', async (e) => {
    const files = [...e.target.files]; e.target.value = '';
    if (!files.length) return;
    say('mm-msg', `Adding ${plural(files.length, 'meme', 'memes')}…`);
    const added = [], failed = [];
    for (let i = 0; i < files.length; i += 10) {  // ten at a time, so one slow batch never times out
      const form = new FormData();
      files.slice(i, i + 10).forEach((f) => form.append('files', f));
      form.append('category', $('mm-cat').value); form.append('price', $('mm-price').value);
      try { const r = await api('/v1/atelier/memes', { method: 'POST', body: form }); added.push(...r.added); failed.push(...r.failed); }
      catch (err) { failed.push(...files.slice(i, i + 10).map((f) => ({ name: f.name, why: err.message }))); }
    }
    await showMemes();
    say('mm-msg', `${plural(added.length, 'meme', 'memes')} added.${failed.length ? ` Not added: ${failed.map((f) => `${f.name} (${f.why})`).join('; ')}` : ''}`, failed.length ? 'bad' : 'good');
  });
  $('mm-pack-save').addEventListener('click', async () => {
    try {
      await api('/v1/atelier/meme-packs', json('POST', { title: $('mm-pack-title').value, price: Number($('mm-pack-price').value), memeIds: [...ticked] }));
      ticked.clear(); $('mm-pack-title').value = '';
      await showMemes(); say('mm-msg', 'Pack made.', 'good');
    } catch (e) { complain('mm-msg')(e); }
  });

  // ================= marketing: email drafts, the AI studio, talking instead of typing =================
  let mk = { emailReady: false, aiReady: false, emails: [], models: {}, jobs: [] }, emTab = 'draft', emOpen = null;
  async function loadMarketing() { mk = await api('/v1/atelier/marketing'); }
  // The five looks an email can take, each with a starting text. The server draws them (app/email_layouts.py); this only asks.
  const EM_STARTS = {
    letter: { subject: 'A note from Uncollos', body: 'Hello,\n\n[What you want to say.]\n\nThank you for hanging art with us.\nDwayne, Uncollos', button: '' },
    announce: { subject: '[Something new] is here', body: '[One or two sentences about it.]\n\nOpen the app to see it framed on a wall.', button: 'Open Uncollos' },
    newart: { subject: '[Ten] new [Abstract] prints', body: '[A line about the new pieces: the artist, the colours, the mood.]\n\nEach one comes framed, ready to hang.', button: 'See the new art' },
    offer: { subject: '[20%] off [Nature] prints', body: 'Until [Sunday], every [Nature] print is [20%] off, framed and delivered to your door.', button: 'Shop the offer' },
    event: { subject: '[Event name], [date]', body: '[Where]: [place]\n[When]: [date], [time]\n\n[What happens there.] Tickets are in the app.', button: 'Get a ticket' },
  };
  let emLayout = 'letter', emImage = '', emTimer = null;
  function markLayout() { document.querySelectorAll('#em-layouts [data-emlayout]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.emlayout === emLayout))); }
  function emailFields(e) {
    $('em-name').value = e ? e.name : ''; $('em-kind').value = e ? e.kind : emTab;
    $('em-subject').value = e ? e.subject : ''; $('em-body').value = e ? e.body : '';
    emLayout = e ? (e.layout || 'letter') : emLayout; emImage = e ? (e.imageUrl || '') : '';
    $('em-btn-text').value = e ? (e.buttonText || '') : ''; $('em-btn-url').value = e ? (e.buttonUrl || '') : '';
    ['em-copy', 'em-test', 'em-delete'].forEach((id) => { $(id).disabled = !e; });
    markLayout(); emailPreview();
  }
  function emailPreview() {
    $('em-pic-clear').hidden = !emImage; $('em-pic-state').textContent = emImage ? 'Picture ready.' : (emLayout === 'letter' ? '' : 'This look shows a picture well.');
    clearTimeout(emTimer);
    emTimer = setTimeout(async () => {
      try {
        const r = await api('/v1/atelier/marketing/emails/preview', json('POST', emailBody()));
        const doc = new DOMParser().parseFromString(r.html, 'text/html');  // drawn by our server, every typed word already escaped
        const box = $('em-preview');
        const root = box.shadowRoot || box.attachShadow({ mode: 'open' });
        root.replaceChildren(...[...doc.body.childNodes].map((n) => document.importNode(n, true)));
      } catch (err) { say('em-msg', err.message, 'bad'); }
    }, 350);
  }
  ['em-subject', 'em-body', 'em-btn-text', 'em-btn-url'].forEach((id) => $(id).addEventListener('input', emailPreview));
  document.querySelectorAll('#em-layouts [data-emlayout]').forEach((b) => b.addEventListener('click', () => {
    emLayout = b.dataset.emlayout; markLayout();
    const st = EM_STARTS[emLayout], empty = !$('em-subject').value.trim() && !$('em-body').value.trim();
    if (empty || window.confirm('Fill in the starting text for this look? What you wrote is replaced.')) {
      $('em-subject').value = st.subject; $('em-body').value = st.body; $('em-btn-text').value = st.button;
      if (!$('em-name').value.trim()) $('em-name').value = `${b.querySelector('b').textContent}, [month]`;
    }
    emailPreview();
  }));
  $('em-pic-pick').addEventListener('click', () => $('em-pic').click());
  $('em-pic-clear').addEventListener('click', () => { emImage = ''; emailPreview(); });
  $('em-pic').addEventListener('change', async (e) => {
    const f = e.target.files[0]; e.target.value = '';
    if (!f) return;
    $('em-pic-state').textContent = 'Sending the picture…';
    const form = new FormData(); form.append('file', f);
    try { emImage = (await api('/v1/atelier/marketing/emails/picture', { method: 'POST', body: form })).url; } catch (err) { say('em-msg', err.message, 'bad'); }
    emailPreview();
  });
  function renderEmail() {
    $('em-state').textContent = mk.emailReady ? 'Drafts and templates for emails to customers.' : 'Drafts and templates. Tests cannot be sent until RESEND_API_KEY is set in Railway.';
    const mine = mk.emails.filter((e) => e.kind === emTab);
    $('em-list').replaceChildren(...(mine.length ? mine.map((e) => {
      const b = el('button', { className: 'small', style: `text-align:left;justify-content:flex-start${emOpen && emOpen.id === e.id ? ';outline:2px solid var(--accent, #FFC107)' : ''}` },
        el('b', { textContent: e.name || '[Untitled]' }), el('span', { className: 'muted', textContent: ` · ${e.subject || 'no subject'}` }));
      b.addEventListener('click', () => { emOpen = e; emailFields(e); renderEmail(); emSendState(); loadSends(); });
      return b;
    }) : [el('p', { className: 'empty', textContent: emTab === 'draft' ? 'No drafts yet. Write one on the right.' : 'No templates yet. Save an email with Kind: Template.' })]));
  }
  // ---- ready-made emails, and sending to the people staff paste ----
  let starters = [], stGroup = 'Businesses';
  const LAYOUT_NAMES = { letter: 'Letter', announce: 'Announcement', newart: 'New art', offer: 'Offer', event: 'Event' };
  function renderStarters() {
    document.querySelectorAll('#em-start-tabs button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.stgroup === stGroup)));
    $('em-starters').replaceChildren(...starters.filter((x) => x.group === stGroup).map((x) => {
      const b = el('button', { type: 'button', ariaLabel: `Start from: ${x.name}` }, el('em', { textContent: LAYOUT_NAMES[x.layout] || x.layout }), el('b', { textContent: x.name }), el('span', { textContent: x.about }));
      b.addEventListener('click', () => {
        const typed = $('em-subject').value.trim() || $('em-body').value.trim();
        if (typed && !window.confirm('Replace what is in the email now with this ready-made one?')) return;
        emOpen = null; emailFields(null);
        $('em-name').value = x.name; $('em-kind').value = 'draft';
        $('em-subject').value = x.subject; $('em-body').value = x.body; $('em-btn-text').value = x.buttonText; $('em-btn-url').value = x.buttonUrl;
        emLayout = x.layout; markLayout(); emailPreview(); renderEmail(); emSendState();
        say('em-msg', 'Filled in. Change the words in [brackets], then Save. Nothing is sent until you press Send.', 'good');
        $('em-subject').scrollIntoView({ block: 'center', behavior: 'smooth' });
      });
      return b;
    }));
  }
  document.querySelectorAll('#em-start-tabs button').forEach((b) => b.addEventListener('click', () => { stGroup = b.dataset.stgroup; renderStarters(); }));
  const ADDRESS = /[^@\s<>,;"']+@[^@\s<>,;"']+\.[A-Za-z]{2,}/;
  function emSendState() {
    const n = new Set($('em-to').value.split(/[\n;]+/).map((l) => (l.match(ADDRESS) || [''])[0].toLowerCase()).filter(Boolean)).size;
    $('em-to-count').textContent = n ? `${plural(n, 'person', 'people')}${n > 50 ? ': 50 at most in one go' : ''}` : '';
    $('em-send').disabled = !emOpen || !n || n > 50;
    $('em-send').textContent = emOpen ? `Send “${emOpen.name}”` : 'Save the email first';
  }
  $('em-to').addEventListener('input', emSendState);
  async function loadSends() {
    if (!emOpen) { $('em-sends').textContent = 'Open a saved email to see who it went to.'; return; }
    try {
      const rows = await api(`/v1/atelier/marketing/emails/${emOpen.id}/sends`);
      $('em-sends').replaceChildren(...(rows.length ? rows.map((r) => el('div', { className: 'row', style: 'justify-content:space-between;gap:8px;border-bottom:1px solid var(--line);padding:4px 0' },
        el('span', { textContent: r.toName ? `${r.toName} · ${r.toAddress}` : r.toAddress }),
        el('span', { className: r.ok ? 'muted' : 'bad', textContent: `${r.ok ? '' : 'Did not go · '}${new Date(r.sentAt).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}` })))
        : [el('span', { textContent: 'Not sent to anyone yet.' })]));
    } catch (e) { $('em-sends').textContent = e.message; }
  }
  $('em-send').addEventListener('click', async () => {
    if (!emOpen) return;
    const n = $('em-to-count').textContent;
    if (!window.confirm(`Send “${emOpen.subject}” to ${n}? Each gets their own copy. This cannot be taken back. (It sends the saved email: Save first if you changed it.)`)) return;
    $('em-send').disabled = true; say('em-send-msg', 'Sending… (about two a second)');
    try {
      const r = await api(`/v1/atelier/marketing/emails/${emOpen.id}/send`, json('POST', { to: $('em-to').value, again: $('em-again').checked }));
      const parts = [r.sent.length ? `Sent to ${plural(r.sent.length, 'person', 'people')}.` : 'Nobody new to send to.',
        r.already.length ? `Left out ${r.already.length} who already had it: ${r.already.slice(0, 5).join(', ')}${r.already.length > 5 ? '…' : ''}.` : '',
        r.failed.length ? `Did not go to: ${r.failed.join(', ')}.` : ''];
      say('em-send-msg', parts.filter(Boolean).join(' '), r.failed.length ? 'bad' : 'good');
      if (r.sent.length && !r.failed.length) $('em-to').value = '';
      await loadSends();
    } catch (e) { say('em-send-msg', e.message, 'bad'); }
    emSendState();
  });
  async function showEmail() {
    say('em-msg', '');
    try {
      await loadMarketing(); if (emOpen) emOpen = mk.emails.find((e) => e.id === emOpen.id) || null; emailFields(emOpen); renderEmail();
      if (!starters.length) starters = await api('/v1/atelier/marketing/emails/starters').catch(() => []);
      renderStarters(); emSendState(); loadSends();
    } catch (e) { complain('em-msg')(e); }
  }
  tabsOf('email', (t) => { emTab = t; renderEmail(); });
  $('em-new').addEventListener('click', () => { emOpen = null; emailFields(null); renderEmail(); emSendState(); loadSends(); $('em-name').focus(); });
  const emailBody = () => ({ kind: $('em-kind').value, name: $('em-name').value, subject: $('em-subject').value, body: $('em-body').value,
    layout: emLayout, imageUrl: emImage, buttonText: $('em-btn-text').value.trim(), buttonUrl: $('em-btn-url').value.trim() });
  $('em-save').addEventListener('click', async () => {
    try {
      emOpen = emOpen ? await api(`/v1/atelier/marketing/emails/${emOpen.id}`, json('PUT', emailBody())) : await api('/v1/atelier/marketing/emails', json('POST', emailBody()));
      emTab = emOpen.kind; await showEmail(); say('em-msg', 'Saved.', 'good');
    } catch (e) { complain('em-msg')(e); }
  });
  $('em-copy').addEventListener('click', async () => {
    try { emOpen = await api('/v1/atelier/marketing/emails', json('POST', { ...emailBody(), kind: 'draft', name: `${$('em-name').value} (copy)` })); emTab = 'draft'; await showEmail(); say('em-msg', 'A new draft, ready to change.', 'good'); }
    catch (e) { complain('em-msg')(e); }
  });
  $('em-test').addEventListener('click', async () => {
    if (!emOpen) return;
    try { const r = await api(`/v1/atelier/marketing/emails/${emOpen.id}/test`, { method: 'POST' }); say('em-msg', `Test sent to ${r.sentTo}. Save first if you changed it.`, 'good'); }
    catch (e) { complain('em-msg')(e); }
  });
  $('em-delete').addEventListener('click', async () => {
    if (!emOpen || !window.confirm(`Delete “${emOpen.name}”?`)) return;
    try { await api(`/v1/atelier/marketing/emails/${emOpen.id}`, { method: 'DELETE' }); emOpen = null; await showEmail(); say('em-msg', 'Deleted.', 'good'); }
    catch (e) { complain('em-msg')(e); }
  });

  const MODEL_LABELS = { textToVideo: 'Video from words', imageToVideo: 'Video from a picture', videoToVideo: 'Video from a video', imageToImage: 'Picture from a picture', textToImage: 'Picture from words', transcribe: 'Voice to words' };
  const STATUS_WORDS = { waiting: 'Waiting', working: 'Being made…', done: 'Ready', failed: 'Did not work' };
  // The studio: one tab per job. Each tab says what it does, asks for a file when the job starts from one, and lists only its own results.
  const SD_TABS = {
    'text-to-image': { title: 'Artwork', model: 'textToImage', about: 'New art from a description: for the shop, for adverts, or to try an idea before a print.', hint: 'e.g. An abstract painting in warm yellows and deep blue, thick brush strokes, gallery light' },
    'image-to-image': { title: 'Picture → picture', model: 'imageToImage', need: 'image', about: 'Start from a picture and say what to change: the style, the season, the room it hangs in.', hint: 'e.g. The same print, hung in a bright Lagos living room with plants' },
    'text-to-video': { title: 'Video from words', model: 'textToVideo', about: 'A short film from a description, for adverts and the Home page.', hint: 'e.g. A slow camera move across a framed print on a warm living-room wall, evening light' },
    'image-to-video': { title: 'Picture → video', model: 'imageToVideo', need: 'image', about: 'Brings a still picture to life: a slow zoom, moving light, a camera pass.', hint: 'e.g. Slow push in towards the frame, soft light moving across the wall' },
    'video-to-video': { title: 'Video → video', model: 'videoToVideo', need: 'video', about: 'Start from a video and restyle it: a painted look, another light, another season.', hint: 'e.g. Turn it into a hand-painted watercolour look' },
  };
  let sdTab = 'text-to-image';
  function studioTab() {
    document.querySelectorAll('#sd-tabs button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.sdtab === sdTab)));
    const models = sdTab === 'models', t = SD_TABS[sdTab];
    $('sd-maker').hidden = models; $('sd-models-card').hidden = !models;
    $('sd-made-title').textContent = models ? 'Everything made' : `Made: ${t.title}`;
    if (!models) {
      $('sd-title').textContent = t.title; $('sd-about').textContent = t.about; $('sd-prompt').placeholder = t.hint;
      $('sd-file-wrap').hidden = !t.need;
      $('sd-file').accept = t.need === 'image' ? 'image/jpeg,image/png,image/webp' : 'video/mp4,video/quicktime,video/webm';
      $('sd-file-label').textContent = t.need === 'image' ? 'Start from this picture (up to 15 MB)' : 'Start from this video (up to 90 MB)';
      $('sd-model-now').textContent = mk.models[t.model] ? `Model: ${mk.models[t.model]}` : '';
    }
    renderStudioList();
  }
  document.querySelectorAll('#sd-tabs button').forEach((b) => b.addEventListener('click', () => { sdTab = b.dataset.sdtab; studioTab(); }));
  function renderStudioList() {
    const jobs = sdTab === 'models' ? mk.jobs : mk.jobs.filter((j) => j.kind === sdTab);
    $('sd-list').replaceChildren(...(jobs.length ? jobs.map((j) => {
      const shown = j.status !== 'done' ? el('div', { className: 'empty', style: 'aspect-ratio:1;display:grid;place-items:center', textContent: STATUS_WORDS[j.status] || j.status })
        : j.isVideo ? el('video', { src: j.outputUrl, controls: true, loop: true, muted: true, playsInline: true, style: 'width:100%;border-radius:8px' })
          : el('img', { src: j.outputUrl, alt: j.prompt || 'Made picture', loading: 'lazy', style: 'width:100%;border-radius:8px' });
      const card = el('div', { className: 'card', style: 'display:grid;gap:6px;align-content:start' }, shown,
        el('div', { className: 'row', style: 'justify-content:space-between' }, el('b', { textContent: (SD_TABS[j.kind] || {}).title || j.kind }),
          el('span', { className: `badge${j.status === 'done' ? ' live' : ''}`, textContent: STATUS_WORDS[j.status] || j.status })),
        el('span', { className: 'muted', textContent: j.prompt || '(no description)' }));
      if (j.error) card.append(el('span', { className: 'bad', textContent: j.error }));
      const row = el('div', { className: 'row' });
      if (j.status === 'done') row.append(el('a', { href: j.outputUrl, target: '_blank', rel: 'noopener', textContent: 'Open / download' }));
      row.append(act('Remove', async () => { try { await api(`/v1/atelier/marketing/jobs/${j.id}`, { method: 'DELETE' }); await showStudio(); } catch (e) { complain('sd-msg')(e); } }));
      card.append(row);
      return card;
    }) : [el('p', { className: 'empty', textContent: 'Nothing made here yet.' })]));
  }
  function renderStudio() {
    $('sd-state').textContent = mk.aiReady ? 'Make art, pictures and videos with AI.' : 'The AI is not set up yet: add FAL_KEY in Railway.';
    $('sd-make').disabled = !mk.aiReady;
    $('sd-models').replaceChildren(...Object.keys(MODEL_LABELS).map((k) => el('label', {}, el('span', { className: 'muted', textContent: MODEL_LABELS[k] }),
      el('input', { type: 'text', value: mk.models[k] || '', name: k, maxLength: 120, ariaLabel: MODEL_LABELS[k] }))));
    studioTab();
  }
  let studioTimer = null;
  async function showStudio() {
    try { await loadMarketing(); renderStudio(); } catch (e) { complain('sd-msg')(e); }
    clearTimeout(studioTimer);
    // Videos take minutes: look again every 20 seconds while one is being made and this page is open.
    if (mk.jobs.some((j) => j.status === 'working' || j.status === 'waiting')) studioTimer = setTimeout(() => { if (currentView() === 'studio') showStudio(); }, 20000);
  }
  studioTab();
  $('sd-reload').addEventListener('click', showStudio);
  $('sd-make').addEventListener('click', async () => {
    const form = new FormData();
    form.append('kind', sdTab); form.append('prompt', $('sd-prompt').value);
    const file = $('sd-file').files[0];
    if (file && !$('sd-file-wrap').hidden) form.append('file', file);
    $('sd-make').disabled = true; say('sd-msg', file ? 'Sending the file and asking the AI…' : 'Asking the AI…');
    try { await api('/v1/atelier/marketing/jobs', { method: 'POST', body: form }); say('sd-msg', 'Started. It shows below when it is ready.', 'good'); await showStudio(); }
    catch (e) { complain('sd-msg')(e); }
    $('sd-make').disabled = !mk.aiReady;
  });
  $('sd-models-save').addEventListener('click', async () => {
    const body = {}; document.querySelectorAll('#sd-models input').forEach((i) => { body[i.name] = i.value; });
    try { mk.models = await api('/v1/atelier/marketing/models', json('PUT', body)); renderStudio(); say('sd-msg', 'Models saved.', 'good'); }
    catch (e) { complain('sd-msg')(e); }
  });

  // Talk: record from the microphone, then the server turns the voice note into words and they are added to the box.
  document.querySelectorAll('#em-talk, #sd-talk').forEach((btn) => {
    let rec = null, parts = [];
    const msg = btn.id === 'em-talk' ? 'em-msg' : 'sd-msg';
    btn.addEventListener('click', async () => {
      if (rec) { rec.stop(); return; }
      if (!navigator.mediaDevices || !window.MediaRecorder) { say(msg, 'This browser cannot record. Try Chrome.', 'bad'); return; }
      let stream;
      try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch { say(msg, 'The microphone was not allowed. Allow it in the browser and try again.', 'bad'); return; }
      parts = []; rec = new MediaRecorder(stream);
      rec.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); };
      rec.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const type = rec.mimeType || 'audio/webm'; rec = null; btn.textContent = 'Talk';
        const form = new FormData(); form.append('file', new Blob(parts, { type }), 'voice.webm');
        say(msg, 'Turning your voice into words…');
        try {
          const r = await api('/v1/atelier/marketing/transcribe', { method: 'POST', body: form });
          const box = $(btn.dataset.target); box.value = (box.value ? `${box.value.trimEnd()} ` : '') + r.text; box.focus();
          say(msg, r.text ? 'Added what you said.' : 'No words were heard. Try again, a little closer.', r.text ? 'good' : 'bad');
        } catch (e) { complain(msg)(e); }
      };
      rec.start(); btn.textContent = 'Stop and add words'; say(msg, 'Listening… press Stop when you are done.');
    });
  });

  // ================= folders: the Library, Products and Upload share one look (colour folders like the app's meme folders) =================
  const FOLDER_COLOURS = ['--pop-yellow', '--pop-blue', '--pop-orange', '--pop-lilac', '--pop-green', '--pop-coral'];
  const PEEKS = [{ l: 10, t: 6, r: -11 }, { l: 32, t: 0, r: -2 }, { l: 54, t: 7, r: 10 }];
  /** One folder. Covers peek out of the top and hop up when the mouse is on it. */
  function folderEl({ title, sub, covers = [], index = 0, colour, off, tag, iconName, onOpen }) {
    const fc = `var(${colour || FOLDER_COLOURS[index % FOLDER_COLOURS.length]})`;
    const shown = covers.slice(0, 3), spots = shown.length === 1 ? [PEEKS[1]] : shown.length === 2 ? [PEEKS[0], PEEKS[2]] : PEEKS;
    const front = el('span', { className: 'front' }, ...(iconName && !shown.length ? [el('span', { style: 'position:absolute;top:12px;left:14px;opacity:.8' }, icon(iconName, 24))] : []),
      el('b', { textContent: title }), el('span', { textContent: sub || '' }), ...(tag ? [el('em', { className: 'tag', textContent: tag })] : []));
    const f = el('button', { type: 'button', className: `folder${off ? ' off' : ''}`, ariaLabel: `Open ${title}${sub ? `, ${sub}` : ''}` },
      el('span', { className: 'tab' }), el('span', { className: 'back' }),
      ...shown.map((u, i) => el('img', { className: 'peek', src: u, alt: '', decoding: 'async', style: `left:${spots[i].l}%;top:${spots[i].t}%;--r:${spots[i].r}deg` })),
      el('span', { className: 'step-up' }), front);
    f.style.setProperty('--fc', fc);
    f.addEventListener('click', onOpen);
    return f;
  }
  function drawCrumbs() {
    const trail = [['Products', () => goLib('root')]];
    if (libLevel === 'art' || libInside) trail.push(['Art pieces', libInside ? () => goLib('art') : null]);
    if (libInside) { const c = categories.find((x) => x.id === $('f-cat').value); trail.push([c ? c.name : 'All pictures', null]); }
    if (libLevel === 'furniture' || libLevel === 'fkind') trail.push(['Furniture', () => goLib('furniture')]);
    if (libLevel === 'fkind') trail.push([libKind, null]);
    const parts = [];
    trail.forEach(([label, go], i) => {
      if (i) parts.push(el('span', { textContent: '›' }));
      if (go && i < trail.length - 1) { const b = el('button', { type: 'button', textContent: label }); b.addEventListener('click', go); parts.push(b); } else parts.push(el('b', { textContent: label }));
    });
    $('lib-crumbs').replaceChildren(...(trail.length > 1 ? parts : []));
  }
  const furnCovers = (list) => list.flatMap((p) => (p.pictures[0] ? [small(p.pictures[0].imageUrl)] : [])).slice(0, 3);
  let libFurnLoading = false, libMemesLoading = false;
  function needFurniture(then) {
    if (furn.loaded || libFurnLoading) return;
    libFurnLoading = true;
    api('/v1/atelier/furniture').then((r) => { furn = { ...r, loaded: true }; }).catch(() => { furn = { ...furn, loaded: true }; }).finally(() => { libFurnLoading = false; then(); });
  }
  function needMemes(then) {
    if (memeList.loaded || libMemesLoading) return;
    libMemesLoading = true;
    api('/v1/atelier/memes').then((r) => { memeList = { ...r, loaded: true }; }).catch(() => { memeList = { ...memeList, loaded: true }; }).finally(() => { libMemesLoading = false; then(); });
  }
  function renderLibRoot() {
    needFurniture(renderLibrary); needMemes(renderLibrary);
    $('lib-title').textContent = 'Library';
    $('lib-count').textContent = 'Everything uploaded, in folders. Open one.';
    const artCovers = items.filter((a) => a.imageUrl).slice(0, 3).map((a) => small(a.imageUrl));
    const memes = memeList.memes || [];
    $('foldergrid').replaceChildren(
      el('div', { className: 'fwrap' }, folderEl({ title: 'Art pieces', sub: `${plural(categories.length, 'folder', 'folders')} · ${plural(items.length, 'picture', 'pictures')}`, covers: artCovers, colour: '--pop-yellow', iconName: 'image', onOpen: () => goLib('art') })),
      el('div', { className: 'fwrap' }, folderEl({ title: 'Furniture', sub: furn.loaded ? `${plural(new Set(furn.items.map((p) => p.category)).size, 'kind', 'kinds')} · ${plural(furn.items.length, 'piece', 'pieces')}` : 'Opening…', covers: furn.loaded ? furnCovers(furn.items) : [], colour: '--pop-blue', iconName: 'chair', onOpen: () => goLib('furniture') })),
      el('div', { className: 'fwrap' }, folderEl({ title: 'Memes', sub: memeList.loaded ? `${plural(memes.length, 'meme', 'memes')} · ${plural((memeList.packs || []).length, 'pack', 'packs')}` : 'Opening…', covers: memes.slice(0, 3).map((m) => m.previewUrl), colour: '--pop-lilac', iconName: 'smile', onOpen: () => { location.hash = 'memes'; } })));
  }
  function furnKinds() {
    const by = new Map();
    (furn.items || []).forEach((p) => { if (!by.has(p.category)) by.set(p.category, []); by.get(p.category).push(p); });
    return [...by.entries()].sort((a, b) => b[1].length - a[1].length);
  }
  function renderFurnKinds() {
    needFurniture(renderLibrary);
    $('lib-title').textContent = 'Furniture';
    const kinds = furnKinds();
    $('lib-count').textContent = furn.loaded ? `${plural(kinds.length, 'kind', 'kinds')} · ${plural(furn.items.length, 'piece', 'pieces')}` : 'Opening…';
    const add = el('button', { type: 'button', className: 'folder new' }, el('b', { className: 'plus', textContent: '+' }), el('b', { textContent: 'Add furniture' }), el('span', { className: 'muted', textContent: 'Opens Upload › Furniture' }));
    add.addEventListener('click', () => { setUpKind('furniture'); location.hash = 'upload'; });
    $('foldergrid').replaceChildren(...kinds.map(([kind, list], i) => el('div', { className: 'fwrap' },
      folderEl({ title: kind, sub: `${plural(list.length, 'piece', 'pieces')} · ${list.filter((p) => p.published).length} in the app`, covers: furnCovers(list), index: i + 1, tag: list.some((p) => !p.published) ? `${list.filter((p) => !p.published).length} off` : '', onOpen: () => goLib('fkind', kind) }))),
    el('div', { className: 'fwrap' }, add));
  }
  function renderFurnPieces() {
    const list = (furn.items || []).filter((p) => p.category === libKind);
    $('lib-title').textContent = libKind;
    $('lib-count').textContent = `${plural(list.length, 'piece', 'pieces')} · ${list.filter((p) => p.published).length} in the app. Open one to fill it in.`;
    $('lib-furn').replaceChildren(el('div', { className: 'fgrid', style: 'grid-template-columns:repeat(auto-fill,minmax(170px,1fr))' }, ...list.map((p) => {
      const card = el('button', { type: 'button', className: `fcard${p.published ? '' : ' off'}`, ariaLabel: `Open ${p.name}` },
        p.pictures[0] ? el('img', { src: small(p.pictures[0].imageUrl), alt: '', decoding: 'async', style: 'width:100%;aspect-ratio:1;object-fit:cover;border-radius:10px;background:var(--soft)' }) : el('div', { className: 'empty', textContent: 'No picture' }),
        el('b', { textContent: p.name, style: 'overflow:hidden;text-overflow:ellipsis;white-space:nowrap' }),
        el('div', { className: 'row', style: 'justify-content:space-between' }, el('span', { className: 'muted', textContent: p.price ? naira(p.price) : 'Asking price' }), el('span', { className: `badge${p.published ? ' live' : ''}`, textContent: p.published ? 'In the app' : 'Off' })));
      card.addEventListener('click', () => { furnOpenId = p.id; fuKind = p.category; location.hash = 'furniture'; });
      return card;
    })));
  }

  // ================= Products: furniture, frames, memes and art prices, each a folder =================
  // ================= Products: every thing people buy, in folders, and what sells =================
  let prPeriod = 'month', prSales = null;
  const PERIOD_WORDS = { day: 'today', week: 'in the last 7 days', month: 'in the last 30 days', all: 'since we opened' };
  const KIND_WORDS = { art: 'Art pieces', furniture: 'Furniture', memes: 'Memes' };
  const naira0 = (n) => `₦${Number(n || 0).toLocaleString('en-US')}`;
  async function showProducts() {
    const draw = drawProducts = () => {
      const memes = memeList.memes || [];
      const noPrice = unpricedItems().length;
      const artCovers = items.filter((a) => a.imageUrl).slice(0, 3).map((a) => small(a.imageUrl));
      const fr = frames ? `${plural(frames.colours.filter((c) => c.published).length, 'colour', 'colours')} on · ${plural(frames.styles.filter((x) => x.published).length, 'style', 'styles')}` : 'Opening…';
      const tile = (opts, words) => el('div', { className: 'fwrap' }, folderEl(opts), el('span', { className: 'muted', textContent: words }));
      const add = el('button', { type: 'button', className: 'folder new' }, el('b', { className: 'plus', textContent: '+' }), el('b', { textContent: 'Add products' }), el('span', { className: 'muted', textContent: 'Opens Upload' }));
      add.addEventListener('click', () => { location.hash = 'upload'; });
      $('pr-folders').replaceChildren(
        tile({ title: 'Art pieces', sub: `${plural(categories.length, 'folder', 'folders')} · ${plural(items.length, 'picture', 'pictures')}`, covers: artCovers, colour: '--pop-yellow', iconName: 'image', onOpen: () => goLib('art') }, 'Framed prints, one folder per category (Abstract, Nature...).'),
        tile({ title: 'Furniture', sub: furn.loaded ? `${plural(new Set(furn.items.map((p) => p.category)).size, 'kind', 'kinds')} · ${plural(furn.items.length, 'piece', 'pieces')}` : 'Opening…', covers: furn.loaded ? furnCovers(furn.items) : [], colour: '--pop-blue', iconName: 'chair', onOpen: () => goLib('furniture') }, 'One folder per kind: Lamps, House items...'),
        tile({ title: 'Frames', sub: fr, colour: '--pop-orange', iconName: 'frame', onOpen: () => { location.hash = 'frames'; } }, 'The frame colours and styles people pick for a print.'),
        tile({ title: 'Memes', sub: memeList.loaded ? `${plural(memes.length, 'meme', 'memes')} · ${plural((memeList.packs || []).length, 'pack', 'packs')}` : 'Opening…', covers: memes.slice(0, 3).map((m) => m.previewUrl), colour: '--pop-lilac', iconName: 'smile', onOpen: () => { location.hash = 'memes'; } }, 'Prices, packs, hide or show.'),
        tile({ title: 'Prices and sizes', sub: 'For every art print', colour: '--pop-green', iconName: 'tag', onOpen: () => { location.hash = 'prices'; } }, 'The sizes and what each costs, framed or not.'),
        tile({ title: 'Unpriced', sub: noPrice ? `${plural(noPrice, 'picture waits', 'pictures wait')} for a price` : 'Every picture has a price', colour: '--pop-coral', iconName: 'tag', tag: noPrice ? String(noPrice) : '', onOpen: () => { location.hash = 'unpriced'; } }, 'Pictures not in the app until priced.'),
        el('div', { className: 'fwrap' }, add));
    };
    draw(); needFurniture(draw); needMemes(draw);
    if (!frames) api('/v1/atelier/frames').then((f) => { frames = f; draw(); }).catch(() => {});
    loadProductSales();
  }
  async function loadProductSales() {
    document.querySelectorAll('[data-prperiod]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.prperiod === prPeriod)));
    try { prSales = await api(`/v1/atelier/sales/products?period=${prPeriod}`); drawProductSales(); }
    catch (e) { $('pr-sales').replaceChildren(el('p', { className: 'bad', textContent: e.message })); }
  }
  function drawProductSales() {
    const s = prSales, when = PERIOD_WORDS[s.period];
    const kinds = s.kinds.map((k) => el('div', { className: 'stat' }, el('b', { textContent: naira0(k.total) }), el('span', { className: 'muted', textContent: `${KIND_WORDS[k.kind]} · ${plural(k.qty, 'sold', 'sold')}` })));
    const max = Math.max(1, ...s.categories.map((c) => c.total));
    const bars = s.categories.length ? s.categories.map((c) => el('div', { className: 'sbar' },
      el('span', { textContent: `${c.category}` }), el('span', { className: 'muted', textContent: KIND_WORDS[c.kind] }),
      el('i', {}, el('em', { style: `width:${Math.max(3, Math.round((c.total / max) * 100))}%` })), el('b', { textContent: `${naira0(c.total)} · ${c.qty}` })))
      : [el('p', { className: 'muted', textContent: `Nothing sold ${when}.` })];
    const top = s.top.length ? s.top.map((t, i) => el('div', { className: 'row', style: 'justify-content:space-between;padding:6px 0;border-bottom:1px solid var(--line)' },
      el('span', { textContent: `${i + 1}.  ${t.title}` }), el('span', { className: 'muted', textContent: `${KIND_WORDS[t.kind]} · ${t.qty} sold · ${naira0(t.total)}` })))
      : [el('p', { className: 'muted', textContent: `Nothing sold ${when}.` })];
    $('pr-sales').replaceChildren(el('div', { className: 'stats' }, ...kinds),
      el('div', { className: 'two even', style: 'margin-top:12px' },
        el('div', { className: 'card' }, el('h2', { textContent: 'Best categories' }), ...bars),
        el('div', { className: 'card' }, el('h2', { textContent: 'Best pieces' }), ...top)));
  }
  document.querySelectorAll('[data-prperiod]').forEach((b) => b.addEventListener('click', () => { prPeriod = b.dataset.prperiod; loadProductSales(); }));

  // ================= Upload, step 1: what is it (art, furniture, memes, video)? =================
  let upKind = 'art';
  function setUpKind(kind) {
    upKind = kind;
    document.querySelectorAll('#up-kinds [data-upkind]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.upkind === kind)));
    ['art', 'furniture', 'memes', 'video'].forEach((k) => { $(`up-${k}`).hidden = k !== kind; });
    if (kind === 'furniture') needFurniture(drawUpfKinds), drawUpfKinds();
    if (kind === 'memes') needMemes(drawUpmCats), drawUpmCats();
  }
  document.querySelectorAll('#up-kinds .k-ico, #sd-tabs .k-ico').forEach((n) => n.append(icon(n.dataset.icon, 22)));
  document.addEventListener('click', (e) => { const k = e.target.closest('[data-upkind]'); if (k) setUpKind(k.dataset.upkind); });

  // ---- furniture: pick the kind (the folder), then the photos; each photo becomes a piece, switched off ----
  // upfQueue: [{ file, kind }]. A photo from a folder takes the folder's name as its kind; a loose photo takes the kind picked above.
  let upfKind = '', upfQueue = [];
  const upfExtra = new Set(JSON.parse(localStorage.getItem('upf-extra') || '[]'));  // kinds added here that have no piece yet
  const cleanKind = (k) => String(k || '').trim().replace(/\s+/g, ' ').slice(0, 40);
  function drawUpfKinds() {
    const have = (furn.items || []).map((p) => p.category);
    const kinds = [...new Set([...have, 'Lamps', 'House items', ...upfExtra, ...upfQueue.map((q) => q.kind), ...(upfKind ? [upfKind] : [])])];
    $('upf-kinds').replaceChildren(...kinds.map((k) => {
      const n = have.filter((c) => c === k).length;
      const b = el('button', { type: 'button', className: 'chip', ariaPressed: String(k === upfKind), textContent: n ? `${k} · ${n}` : k });
      b.addEventListener('click', () => { upfKind = upfKind === k ? '' : k; drawUpfKinds(); });
      return b;
    }));
    $('upf-into').textContent = upfKind ? `Loose photos go into Library › Furniture › ${upfKind}. Folders go by their own name.` : 'A folder names its own kind. For loose photos, pick a kind first.';
  }
  function addUpfKind() {
    const k = cleanKind($('upf-new').value);
    if (!k) return;
    upfExtra.add(k); localStorage.setItem('upf-extra', JSON.stringify([...upfExtra]));
    upfKind = k; $('upf-new').value = ''; drawUpfKinds();
  }
  $('upf-add').addEventListener('click', addUpfKind);
  $('upf-new').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); addUpfKind(); } });
  // entries: [{ file, rel }] where rel is the path inside what was chosen, e.g. "funiture Products/Lamps/lamp1.jpg"
  function takeUpf(entries) {
    let skipped = 0, loose = 0;
    for (const { file, rel } of entries) {
      if (!/^image\/(jpeg|png|webp)$/.test(file.type)) { skipped += 1; continue; }
      const parts = String(rel || file.name).split('/');
      const kind = parts.length > 1 ? cleanKind(parts[parts.length - 2]) : upfKind;
      if (!kind) { loose += 1; continue; }
      upfQueue.push({ file, kind, url: URL.createObjectURL(file) });
    }
    drawUpfReview();
    drawUpfKinds();
    const notes = [loose ? `${plural(loose, 'loose photo was', 'loose photos were')} left out: pick a kind first, or choose their folder.` : '', skipped ? `${plural(skipped, 'file stays', 'files stay')} out: not a JPEG, PNG or WebP.` : ''].filter(Boolean).join(' ');
    say('upf-msg', notes, notes ? 'bad' : '');
    if (notes) $('upf-review').hidden = false;
  }
  function drawUpfReview() {
    $('upf-review').hidden = !upfQueue.length;
    const groups = new Map();
    upfQueue.forEach((q) => { if (!groups.has(q.kind)) groups.set(q.kind, []); groups.get(q.kind).push(q); });
    $('upf-title').textContent = upfQueue.length ? `${plural(upfQueue.length, 'photo', 'photos')} in ${plural(groups.size, 'kind', 'kinds')}` : 'Nothing chosen';
    $('upf-sub').textContent = 'Each one becomes a piece, switched off, with “Asking price”. Nothing is sent until you press Upload.';
    $('upf-preview').replaceChildren(...[...groups].map(([kind, list]) => {
      const drop = el('button', { type: 'button', className: 'small', textContent: 'Leave out' });
      drop.addEventListener('click', () => { upfQueue = upfQueue.filter((q) => { if (q.kind === kind) URL.revokeObjectURL(q.url); return q.kind !== kind; }); drawUpfReview(); drawUpfKinds(); });
      const more = list.length > 24 ? el('span', { className: 'muted', textContent: `+${list.length - 24} more` }) : '';
      return el('div', { className: 'upf-group' },
        el('div', { className: 'row', style: 'justify-content:space-between' }, el('b', { textContent: `${kind} · ${plural(list.length, 'photo', 'photos')}` }), drop),
        el('div', { className: 'thumbs' }, ...list.slice(0, 24).map((q) => el('img', { src: q.url, alt: q.file.name, title: q.file.name })), more));
    }));
  }
  $('upf-pick').addEventListener('click', () => { if (!upfKind) { say('upf-msg', 'Loose photos need a kind: pick one in step 2, or use Choose a folder.', 'bad'); $('upf-review').hidden = false; return; } $('upf-files').click(); });
  $('upf-pickdir').addEventListener('click', () => $('upf-dir').click());
  $('upf-files').addEventListener('change', (e) => { takeUpf([...e.target.files].map((f) => ({ file: f, rel: f.name }))); e.target.value = ''; });
  $('upf-dir').addEventListener('change', (e) => { takeUpf([...e.target.files].map((f) => ({ file: f, rel: f.webkitRelativePath || f.name }))); e.target.value = ''; });
  const upfDrop = $('upf-drop');
  upfDrop.addEventListener('dragover', (e) => { e.preventDefault(); upfDrop.classList.add('over'); });
  upfDrop.addEventListener('dragleave', () => upfDrop.classList.remove('over'));
  upfDrop.addEventListener('drop', async (e) => {
    e.preventDefault(); upfDrop.classList.remove('over');
    // Dropped folders can only be read during this event, so take the entries before waiting for anything.
    const entries = [...e.dataTransfer.items].map((i) => (i.webkitGetAsEntry ? i.webkitGetAsEntry() : null)).filter(Boolean);
    const loose = [...e.dataTransfer.files];
    const found = [];
    const walk = async (entry, path) => {
      if (entry.isFile) found.push({ file: await new Promise((res, rej) => entry.file(res, rej)), rel: path + entry.name });
      else if (entry.isDirectory) {
        const reader = entry.createReader();
        for (;;) { const batch = await new Promise((res, rej) => reader.readEntries(res, rej)); if (!batch.length) break; for (const child of batch) await walk(child, `${path}${entry.name}/`); }
      }
    };
    try { for (const entry of entries) await walk(entry, ''); } catch { /* fall back to the plain file list */ }
    takeUpf(found.length ? found : loose.map((f) => ({ file: f, rel: f.name })));
  });
  $('upf-clear').addEventListener('click', () => { upfQueue.forEach((q) => URL.revokeObjectURL(q.url)); upfQueue = []; say('upf-msg', ''); drawUpfReview(); drawUpfKinds(); });
  $('upf-send').addEventListener('click', async () => {
    if (!upfQueue.length) return;
    const queue = upfQueue, total = queue.length;
    const groups = new Map();
    queue.forEach((q) => { if (!groups.has(q.kind)) groups.set(q.kind, []); groups.get(q.kind).push(q.file); });
    $('upf-send').disabled = true; $('upf-clear').disabled = true; $('upf-bar').hidden = false; $('upf-bar').max = total; $('upf-bar').value = 0;
    let added = 0, done = 0; const failed = [], into = [];
    for (const [kind, files] of groups) {
      let mine = 0;
      for (let i = 0; i < files.length; i += 20) {  // twenty at a time, so one slow batch never times out
        say('upf-msg', `Sending ${kind} to Cloudinary… ${done + Math.min(20, files.length - i)} of ${total}`);
        const form = new FormData();
        files.slice(i, i + 20).forEach((f) => form.append('files', f));
        form.append('category', kind);
        try { const r = await api('/v1/atelier/furniture/from-photos', { method: 'POST', body: form }); added += r.added; mine += r.added; failed.push(...r.failed); furn = { ...r.page, loaded: true }; }
        catch (err) { failed.push(`${kind}, ${plural(files.slice(i, i + 20).length, 'photo', 'photos')}: ${err.message}`); }
        done += files.slice(i, i + 20).length;
        $('upf-bar').value = done;
      }
      if (mine) { into.push(`${kind} ${mine}`); upfExtra.delete(kind); }
    }
    localStorage.setItem('upf-extra', JSON.stringify([...upfExtra]));
    queue.forEach((q) => URL.revokeObjectURL(q.url));
    upfQueue = [];
    $('upf-send').disabled = false; $('upf-clear').disabled = false; $('upf-bar').hidden = true;
    drawUpfReview(); $('upf-review').hidden = false;
    $('upf-title').textContent = 'Uploaded';
    say('upf-msg', `${plural(added, 'piece', 'pieces')} added, switched off${into.length ? ` (${into.join(', ')})` : ''}.${failed.length ? ` Not added: ${failed.join('; ')}` : ' Next: Products › Furniture, fill them in and switch them on (one by one, or “Switch on all” for a kind).'}`, failed.length ? 'bad' : 'good');
    drawUpfKinds();
  });

  // ---- memes: the kind (the folder) and price, then the pictures ----
  function drawUpmCats() { $('upm-cats').replaceChildren(...[...new Set((memeList.memes || []).map((m) => m.category).filter(Boolean))].map((c) => el('option', { value: c }))); }
  $('upm-pick').addEventListener('click', () => $('upm-files').click());
  $('upm-files').addEventListener('change', async (e) => {
    const files = [...e.target.files]; e.target.value = '';
    if (!files.length) return;
    say('upm-msg', `Adding ${plural(files.length, 'meme', 'memes')}…`);
    const added = [], failed = [];
    for (let i = 0; i < files.length; i += 10) {
      const form = new FormData();
      files.slice(i, i + 10).forEach((f) => form.append('files', f));
      form.append('category', $('upm-cat').value); form.append('price', $('upm-price').value);
      try { const r = await api('/v1/atelier/memes', { method: 'POST', body: form }); added.push(...r.added); failed.push(...r.failed); }
      catch (err) { failed.push(...files.slice(i, i + 10).map((f) => ({ name: f.name, why: err.message }))); }
    }
    memeList = { ...memeList, loaded: false }; needMemes(drawUpmCats);
    say('upm-msg', `${plural(added.length, 'meme', 'memes')} added (see Products › Memes).${failed.length ? ` Not added: ${failed.map((f) => `${f.name} (${f.why})`).join('; ')}` : ''}`, failed.length ? 'bad' : 'good');
  });

  // ================= album sales =================
  let albumSales = [], albumTab = 'requested';
  function renderSale(s) {
    const card = el('div', { className: 'card', style: 'display:grid;gap:8px;align-content:start' },
      el('div', { className: 'row', style: 'justify-content:space-between' }, el('b', { textContent: s.album }), el('span', { className: `badge${s.status === 'delivered' ? ' live' : ''}`, textContent: s.status === 'delivered' ? 'Delivered' : s.status === 'cancelled' ? 'Cancelled' : 'Asked' })),
      el('span', { className: 'muted', textContent: `${s.storeName} · ${plural(s.pieces, 'piece', 'pieces')}` }));
    if (s.status !== 'requested') { if (s.price !== null) card.append(el('span', { className: 'muted', textContent: `Price agreed: ${naira(s.price)}` })); return card; }
    if (s.price !== null) card.append(el('span', { className: 'muted', textContent: `Price set: ${naira(s.price)}. Waiting for the store to pay.` }));
    const price = el('input', { type: 'number', min: 0, step: 1, placeholder: s.price !== null ? 'Change the price, in ₦' : 'Price, in ₦', ariaLabel: `Price of ${s.album} for ${s.storeName}` });
    const typed = () => { const n = Number(price.value); if (!price.value || !Number.isInteger(n) || n < 0) { say('as-msg', 'Type the price in whole naira first.', 'bad'); return null; } return n; };
    const set = el('button', { className: 'small', textContent: s.price !== null ? 'Change price' : 'Set price for Paystack' });
    const done = el('button', { className: 'small primary', textContent: 'Paid and delivered' }), off = el('button', { className: 'small', textContent: 'Cancel request' });
    set.addEventListener('click', async () => {
      const n = typed(); if (n === null) return;
      set.disabled = true;
      try { albumSales = await api(`/v1/atelier/album-sales/${s.id}/quote`, json('POST', { price: n })); renderAlbumSales(); say('as-msg', `Price set. ${s.storeName} has been told and can pay now.`, 'good'); }
      catch (e) { set.disabled = false; complain('as-msg')(e); }
    });
    done.addEventListener('click', async () => {
      const n = typed(); if (n === null) return;
      if (!window.confirm(`Give the pieces to ${s.storeName}? It gets one copy of every piece in ${s.album}, and those copies leave each edition.`)) return;
      done.disabled = true;
      try {
        const r = await api(`/v1/atelier/album-sales/${s.id}/deliver`, json('POST', { price: n }));
        albumSales = await api('/v1/atelier/album-sales'); renderAlbumSales();
        say('as-msg', `${plural(r.given, 'piece', 'pieces')} given to ${s.storeName}.${r.skipped.length ? ` No copy left of: ${r.skipped.join(', ')}.` : ''}`, 'good');
      } catch (e) { done.disabled = false; complain('as-msg')(e); }
    });
    off.addEventListener('click', async () => {
      if (!window.confirm(`Cancel ${s.storeName}'s request for ${s.album}?`)) return;
      try { albumSales = await api(`/v1/atelier/album-sales/${s.id}/cancel`, { method: 'POST' }); renderAlbumSales(); say('as-msg', 'Cancelled.', 'good'); }
      catch (e) { complain('as-msg')(e); }
    });
    card.append(price, el('div', { className: 'row' }, set, done, off));
    return card;
  }
  function renderAlbumSales() {
    const asked = albumSales.filter((s) => s.status === 'requested');
    const list = albumTab === 'requested' ? asked : albumSales.filter((s) => s.status !== 'requested');
    $('as-count').textContent = `${plural(asked.length, 'request', 'requests')} waiting.`;
    count('.side-albums', asked.length);
    $('as-list').replaceChildren(...(list.length ? list.map(renderSale) : [el('p', { className: 'empty', textContent: albumTab === 'requested' ? 'No store is asking for an album.' : 'Nothing delivered yet.' })]));
  }
  async function showAlbumSales() {
    say('as-msg', '');
    try { albumSales = await api('/v1/atelier/album-sales'); renderAlbumSales(); }
    catch (e) { $('as-list').replaceChildren(); $('as-count').textContent = ''; complain('as-msg')(e); }
  }
  tabsOf('albumsales', (t) => { albumTab = t; renderAlbumSales(); });
  $('as-reload').addEventListener('click', showAlbumSales);

  // ================= logs =================
  let logTab = 'activity', logRows = [], logAsk = 0;
  const logWhen = (iso) => (iso ? new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '');
  function renderLogs() {
    const activity = logTab === 'activity';
    const cols = activity ? '110px minmax(140px,1fr) minmax(160px,1.4fr) minmax(120px,1.2fr)' : '110px 80px minmax(110px,.6fr) minmax(240px,2.4fr)';
    const row = (cells, head) => el('div', { className: 'prow', style: `grid-template-columns:${cols};align-items:start` }, ...cells.map((t) => el('span', { className: head ? 'phead tcell' : '', textContent: t, style: 'overflow-wrap:anywhere;white-space:pre-wrap' })));
    const head = row(activity ? ['When', 'Who', 'What', 'On'] : ['When', 'Level', 'Part', 'Message'], true);
    const body = logRows.map((r) => row(activity ? [logWhen(r.at), r.who, r.action, r.target] : [logWhen(r.at), r.level, r.category, r.message]));
    $('lg-grid').replaceChildren(...(logRows.length ? [head, ...body] : [el('p', { className: 'empty', textContent: activity ? 'Nothing recorded yet. Every change staff make shows here.' : 'No errors. Good.' })]));
    $('lg-count').textContent = logRows.length ? `${logRows.length} shown.` : '';
  }
  async function loadLogs(more) {
    const mine = ++logAsk;
    const params = new URLSearchParams({ offset: String(more ? logRows.length : 0), search: $('lg-q').value.trim() });
    if (logTab === 'errors') params.set('level', $('lg-level').value);
    $('lg-level').hidden = logTab !== 'errors';
    if (!more) say('lg-msg', 'Looking…');
    try {
      const rows = await api(`/v1/atelier/logs/${logTab}?${params}`);
      if (mine !== logAsk) return;  // an older question: a newer one is on its way
      logRows = more ? logRows.concat(rows) : rows;
      say('lg-msg', ''); renderLogs();
      $('lg-more').hidden = rows.length < 50;
    } catch (e) {
      if (mine !== logAsk) return;
      if (!more) { logRows = []; $('lg-grid').replaceChildren(); $('lg-count').textContent = ''; $('lg-more').hidden = true; }
      complain('lg-msg')(e);
    }
  }
  function showLogs() { loadLogs(false); }
  tabsOf('logs', (t) => { logTab = t; logRows = []; loadLogs(false); });
  let logTyping = null;
  $('lg-q').addEventListener('input', () => { clearTimeout(logTyping); logTyping = setTimeout(() => loadLogs(false), 350); });
  $('lg-level').addEventListener('change', () => loadLogs(false));
  $('lg-more').addEventListener('click', () => loadLogs(true));

  // ================= start =================
  async function enter() {
    $('signin').hidden = true; $('app').hidden = false; $('who').textContent = $('who-side').textContent = session && session.email ? session.email : '';
    route();
    loadAi();
    try { await refresh(); } catch (e) { if (!$('app').hidden) { $('lib-msg').className = 'bad'; $('lib-msg').textContent = `Could not load: ${e.message}`; } }
  }
  finishGoogle().then((handled) => { if (handled) return; if (session) enter(); else $('signin').hidden = false; });
})();
