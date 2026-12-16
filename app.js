import { db } from './db.js';
import { readTags, titleFromFilename } from './tags.js';
import { realDuration } from './duration.js';

/* ================= helpers ================= */
const $ = (s) => document.querySelector(s);
const esc = (s = '') => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (t) => { if (!isFinite(t) || t < 0) t = 0; const m = Math.floor(t / 60); const s = Math.floor(t % 60); return `${m}:${String(s).padStart(2, '0')}`; };
const fmtT = (t) => { if (!isFinite(t) || t < 0) t = 0; const m = Math.floor(t / 60); const s = t - m * 60; return `${m}:${s.toFixed(1).padStart(4, '0')}`; };
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const fmtLong =(t) => { const m = Math.round(t / 60); return m >= 60 ? `${Math.floor(m / 60)} hr ${m % 60} min` : `${m} min`; };
const fmtSize = (b) => (b >= 1e9 ? (b / 1e9).toFixed(1) + ' GB' : Math.round(b / 1e6) + ' MB');
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const shuffled = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const local = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* ignore */ } },
};

const P_ = (d, fill) => `<path d="${d}"${fill ? ' fill="currentColor" stroke="none"' : ''}/>`;
const ICONS = {
  plus: P_('M12 5v14M5 12h14'),
  home: P_('M3 10.5L12 3l9 7.5V21h-6v-6H9v6H3z'),
  'home-fill': P_('M3 10.5L12 3l9 7.5V21h-6v-6H9v6H3z', true),
  library: P_('M4 4v16M9 4v16M14 5l6 15'),
  'library-fill': '<path d="M4 4v16M9 4v16M14 5l6 15" stroke-width="3.2"/>',
  'search-fill': '<circle cx="11" cy="11" r="7" stroke-width="3.2"/><path d="M20 20l-3.5-3.5" stroke-width="3.2"/>',
  play: P_('M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z', true),
  pause: '<rect x="6" y="5" width="4" height="14" rx="1" fill="currentColor" stroke="none"/><rect x="14" y="5" width="4" height="14" rx="1" fill="currentColor" stroke="none"/>',
  next: P_('M5 6.2v11.6a1 1 0 0 0 1.5.86l8.6-5.8a1 1 0 0 0 0-1.72L6.5 5.34A1 1 0 0 0 5 6.2z', true) + '<rect x="16.5" y="5" width="2.5" height="14" rx="1" fill="currentColor" stroke="none"/>',
  prev: P_('M19 6.2v11.6a1 1 0 0 1-1.5.86l-8.6-5.8a1 1 0 0 1 0-1.72l8.6-5.8A1 1 0 0 1 19 6.2z', true) + '<rect x="5" y="5" width="2.5" height="14" rx="1" fill="currentColor" stroke="none"/>',
  shuffle: P_('M16 3h5v5M4 20L21 3M21 16v5h-5M15 15l6 6M4 4l5 5'),
  repeat: P_('M17 1l4 4-4 4M3 11V9a4 4 0 0 1 4-4h14M7 23l-4-4 4-4M21 13v2a4 4 0 0 1-4 4H3'),
  heart: P_('M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1 1.1L12 21l7.8-7.5 1-1.1a5.5 5.5 0 0 0 0-7.8z'),
  'heart-fill': P_('M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1 1.1L12 21l7.8-7.5 1-1.1a5.5 5.5 0 0 0 0-7.8z', true),
  dots: '<circle cx="5" cy="12" r="1.6" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none"/><circle cx="19" cy="12" r="1.6" fill="currentColor" stroke="none"/>',
  'chev-down': P_('M6 9l6 6 6-6'),
  'chev-left': P_('M15 18l-6-6 6-6'),
  'chev-right': P_('M9 18l6-6-6-6'),
  music: P_('M9 18V5l12-2v13') + '<circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',
  list: P_('M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01'),
  search: '<circle cx="11" cy="11" r="7"/>' + P_('M20 20l-3.5-3.5'),
  sort: P_('M3 6h18M6 12h12M10 18h4'),
  trash: P_('M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6'),
  edit: P_('M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z'),
  minus: P_('M5 12h14'),
  check: P_('M20 6L9 17l-5-5'),
  x: P_('M18 6L6 18M6 6l12 12'),
  queue: P_('M3 6h13M3 12h13M3 18h8M17 14v8M21 18h-8'),
  share: P_('M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8M16 6l-4-4-4 4M12 2v13'),
  moon: P_('M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z'),
  grid: P_('M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z'),
  scissors: '<circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/>' + P_('M20 4L8.12 15.88M14.47 14.48L20 20M8.12 8.12L12 12'),
};
const icon = (n, cls = '') => `<svg class="ic ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[n] || ''}</svg>`;

const EXT_TYPES = { mp3: 'audio/mpeg', m4a: 'audio/mp4', mp4: 'audio/mp4', aac: 'audio/aac', wav: 'audio/wav', flac: 'audio/flac', aif: 'audio/aiff', aiff: 'audio/aiff', ogg: 'audio/ogg', opus: 'audio/ogg' };
const guessType = (name) => EXT_TYPES[(name.split('.').pop() || '').toLowerCase()] || 'audio/mpeg';

/* ================= state ================= */
const S = { songs: [], playlists: [], tab: 'home', page: null, query: '', sort: local.get('sort', 'recent'), libFilter: '', sel: null, selCtx: '' };
const P = { context: [], ctx: '', queue: [], idx: -1, shuffle: local.get('shuffle', false), repeat: local.get('repeat', 'off'), speed: local.get('speed', 1), resumeAt: 0 };
const audio = $('#audio');
const seek = $('#seek');
const artUrls = new Map();
const artData = new Map();
let curUrl = null;
let loadedId = null;
let seeking = false;

const songById = (id) => S.songs.find((s) => s.id === id);
const curId = () => P.queue[P.idx];
// Several songs can share one audio file (trimmed copies), so songs point at a fileId.
const fileIdOf = (s) => s.fileId || s.id;
// The part of a song that actually plays (trimStart/trimEnd are in seconds, 0 = not trimmed).
function rangeOf(s) {
  if (!s) return { start: 0, end: 0, len: 0 };
  let full = s.id === loadedId && isFinite(audio.duration) && audio.duration > 0 ? audio.duration : s.duration || 0;
  if (s.real && full > s.real * 1.5) full = s.real; // the browser overstates this file's length
  const start = full ? Math.min(s.trimStart || 0, full) : s.trimStart || 0;
  const end = s.trimEnd && (!full || s.trimEnd <= full) ? s.trimEnd : full;
  return { start, end, len: Math.max(0, end - start) };
}
const isTrimmed = (s) => !!(s.trimStart || s.trimEnd);
const SORT_LABEL = { recent: 'Recently added', title: 'Title', artist: 'Artist', plays: 'Most played' };
const SPEEDS = [0.75, 1, 1.25, 1.5, 2];

function artUrl(s) {
  if (!s?.art) return null;
  let u = artUrls.get(s.id);
  if (!u) { u = URL.createObjectURL(s.art); artUrls.set(s.id, u); }
  return u;
}
const artInner = (s) => { const u = artUrl(s); return u ? `<img src="${u}" alt="">` : icon('music'); };
const artHtml = (s, cls = 'art') => `<div class="${cls}">${artInner(s)}</div>`;

/* ================= library views ================= */
function sorted(list) {
  const a = list.slice();
  if (S.sort === 'title') a.sort((x, y) => x.title.localeCompare(y.title));
  else if (S.sort === 'artist') a.sort((x, y) => (x.artist || '~').localeCompare(y.artist || '~') || x.title.localeCompare(y.title));
  else if (S.sort === 'plays') a.sort((x, y) => (y.plays || 0) - (x.plays || 0) || y.addedAt - x.addedAt);
  else a.sort((x, y) => y.addedAt - x.addedAt);
  return a;
}
function filtered(list) {
  const q = S.query.trim().toLowerCase();
  if (!q) return list;
  return list.filter((s) => `${s.title} ${s.artist} ${s.album}`.toLowerCase().includes(q));
}
const recentSongs = () => S.songs.slice().sort((a, b) => b.addedAt - a.addedAt).slice(0, 20);
const topSongs = () => S.songs.filter((s) => s.plays).sort((a, b) => b.plays - a.plays).slice(0, 20);
const playedSongs = () => S.songs.filter((s) => s.playedAt).sort((a, b) => b.playedAt - a.playedAt).slice(0, 20);
function contextList(ctx) {
  if (ctx === 'songs') return sorted(S.songs);
  if (ctx === 'liked') return sorted(S.songs.filter((s) => s.liked));
  if (ctx === 'search') return S.query.trim() ? filtered(sorted(S.songs)) : [];
  if (ctx === 'recent') return recentSongs();
  if (ctx === 'top') return topSongs();
  if (ctx === 'played') return playedSongs();
  if (ctx.startsWith('pl:')) {
    const pl = S.playlists.find((p) => p.id === ctx.slice(3));
    return pl ? pl.songIds.map(songById).filter(Boolean) : [];
  }
  const g = parseGroup(ctx);
  if (g) return sorted(S.songs.filter((s) => (s[g.kind] || '') === g.name));
  return [];
}
// Artist and album pages use contexts like "artist:Name" and "album:Name".
function parseGroup(ctx) {
  const m = /^(artist|album):([\s\S]*)$/.exec(ctx || '');
  return m && { kind: m[1], name: m[2] };
}
const groupName = (kind, name) => name || (kind === 'artist' ? 'Unknown artist' : 'Unknown album');
const CTX_LABEL = { songs: 'All songs', liked: 'Liked Songs', search: 'Search', recent: 'Recently added', top: 'Most played', played: 'Recently played' };
function ctxLabel(ctx) {
  const g = parseGroup(ctx);
  if (g) return groupName(g.kind, g.name);
  if (ctx?.startsWith('pl:')) return S.playlists.find((p) => p.id === ctx.slice(3))?.name || 'Playlist';
  return CTX_LABEL[ctx] || 'Queue';
}
function groupsOf(kind) {
  const m = new Map();
  for (const s of S.songs) {
    const k = s[kind] || '';
    if (!m.has(k)) m.set(k, []);
    m.get(k).push(s);
  }
  return [...m].sort((a, b) => !a[0] - !b[0] || a[0].localeCompare(b[0]));
}

function rowHtml(s, ctx) {
  const len = rangeOf(s).len;
  const sub = `${s.liked ? icon('heart-fill', 'mini-heart') : ''}${isTrimmed(s) ? icon('scissors', 'mini-heart') : ''}${esc(s.artist || 'Unknown artist')}${len ? ' · ' + fmt(len) : ''}`;
  const c = esc(ctx);
  const picked = S.sel?.has(s.id);
  const tail = S.sel
    ? `<span class="check">${icon('check')}</span>`
    : `<button class="icon-btn more" data-action="menu" data-id="${s.id}" data-ctx="${c}" aria-label="More">${icon('dots')}</button>`;
  return `<li class="row song${s.id === loadedId ? ' playing' : ''}${picked ? ' selected' : ''}" data-action="${S.sel ? 'select' : 'play'}" data-id="${s.id}" data-ctx="${c}"${S.sel ? ` aria-selected="${!!picked}"` : ''}>
    ${artHtml(s)}
    <div class="meta"><div class="t">${esc(s.title)}</div><div class="s">${sub}</div></div>
    ${tail}
  </li>`;
}

const emptyHtml = (title, text, withImport) => `<div class="empty">${icon('music', 'big')}<h2>${title}</h2><p>${text}</p>${withImport ? `<button class="btn primary" data-action="import">${icon('plus')} Import audio</button>` : ''}</div>`;
const selectLink = (ctx) => (S.sel ? '' : `<button class="link" data-action="select-start" data-ctx="${esc(ctx)}">Select</button>`);

// Square cover for a page: songs, liked, playlist, artist or album.
function coverHtml(ctx, cls = 'art') {
  if (ctx === 'liked') return `<div class="${cls} liked-art">${icon('heart-fill')}</div>`;
  if (ctx === 'songs') return `<div class="${cls} songs-art">${icon('music')}</div>`;
  const round = ctx.startsWith('artist:') ? ' round' : '';
  return artHtml(contextList(ctx).find((s) => s.art), cls + round);
}

function pageExists(page) {
  if (page === 'songs' || page === 'liked') return true;
  if (page.startsWith('pl:')) return S.playlists.some((p) => p.id === page.slice(3));
  return contextList(page).length > 0;
}

function render() {
  document.querySelectorAll('.tabs button').forEach((b) => {
    const on = b.dataset.tab === S.tab;
    b.classList.toggle('active', on);
    b.querySelector('span').innerHTML = icon(on ? b.dataset.on : b.dataset.off);
  });
  if (S.page && !pageExists(S.page)) S.page = null;
  document.body.classList.toggle('detail', !!S.page);
  $('#btnBack').classList.toggle('hidden', !S.page);
  $('#main').style.removeProperty('--tint');
  if (S.page) renderPage(S.page);
  else if (S.tab === 'search') renderSearch();
  else if (S.tab === 'library') renderLibrary();
  else renderHome();
  updateSelectionUi();
  updateHeroPlay();
  onScroll();
}

/* ---------- home ---------- */
const greeting = () => { const h = new Date().getHours(); return h >= 5 && h < 12 ? 'Good morning' : h >= 12 && h < 18 ? 'Good afternoon' : 'Good evening'; };
const songCard = (s, ctx) => `<li class="card${s.id === loadedId ? ' playing' : ''}" data-action="play" data-id="${s.id}" data-ctx="${ctx}">${artHtml(s)}<div class="t">${esc(s.title)}</div><div class="s">${esc(s.artist || 'Unknown artist')}</div></li>`;
const pageCard = (ctx, sub) => `<li class="card" data-action="open" data-page="${esc(ctx)}">${coverHtml(ctx)}<div class="t">${esc(ctxLabel(ctx))}</div><div class="s">${sub}</div></li>`;
const shelf = (title, cards) => (cards.length ? `<section><h2>${title}</h2><ul class="shelf">${cards.join('')}</ul></section>` : '');

function renderHome() {
  $('#title').textContent = greeting();
  const main = $('#main');
  if (!S.songs.length) {
    main.innerHTML = emptyHtml('Your library is empty', 'Tap + to import songs from the Files app: iCloud Drive, On My iPhone, or anything you saved there.', true);
    return;
  }
  const artists = groupsOf('artist').filter(([name]) => name);
  const albums = groupsOf('album').filter(([name]) => name);
  const quick = ['liked', 'songs', ...S.playlists.map((p) => 'pl:' + p.id), ...albums.map(([n]) => 'album:' + n), ...artists.map(([n]) => 'artist:' + n)].slice(0, 8);
  main.innerHTML = `
    <ul class="quick">${quick.map((ctx) => `<li data-action="open" data-page="${esc(ctx)}">${coverHtml(ctx)}<span>${esc(ctxLabel(ctx))}</span></li>`).join('')}</ul>
    ${shelf('Recently played', playedSongs().map((s) => songCard(s, 'played')))}
    ${shelf('Recently added', recentSongs().map((s) => songCard(s, 'recent')))}
    ${shelf('Most played', topSongs().map((s) => songCard(s, 'top')))}
    ${shelf('Your artists', artists.map(([n, songs]) => pageCard('artist:' + n, plural(songs.length, 'song'))))}
    ${shelf('Albums', albums.map(([n, songs]) => pageCard('album:' + n, esc(songs[0].artist || 'Unknown artist'))))}`;
}

/* ---------- search ---------- */
const TILE_COLORS = ['#e13300', '#1e3264', '#8400e7', '#148a08', '#e8115b', '#0d73ec', '#af2896', '#ba5d07', '#477d95', '#8d67ab'];
function renderSearch() {
  $('#title').textContent = 'Search';
  const main = $('#main');
  if (!S.songs.length) {
    main.innerHTML = emptyHtml('Nothing to search yet', 'Import songs first.', true);
    return;
  }
  main.innerHTML = `<label class="search">${icon('search')}<input id="q" type="search" placeholder="What do you want to listen to?" value="${esc(S.query)}" enterkeyhint="search" autocomplete="off"></label><div id="results"></div>`;
  const q = $('#q');
  q.addEventListener('input', () => { S.query = q.value; renderResults(); updateSelectionUi(); });
  q.addEventListener('keydown', (e) => { if (e.key === 'Enter') q.blur(); });
  renderResults();
}
function renderResults() {
  const box = $('#results');
  const query = S.query.trim().toLowerCase();
  const groups = ['artist', 'album'].flatMap((kind) => groupsOf(kind).filter(([n]) => n).map(([n, songs]) => ({ kind, name: n, ctx: `${kind}:${n}`, songs })));
  if (!query) {
    const tiles = ['liked', 'songs', ...groups.map((g) => g.ctx)];
    box.innerHTML = `<h2>Browse all</h2><ul class="tiles">${tiles.map((ctx, i) => `<li style="background:${TILE_COLORS[i % TILE_COLORS.length]}" data-action="open" data-page="${esc(ctx)}"><span>${esc(ctxLabel(ctx))}</span>${coverHtml(ctx)}</li>`).join('')}</ul>`;
    return;
  }
  const songs = contextList('search');
  const found = groups.filter((g) => g.name.toLowerCase().includes(query)).slice(0, 6);
  if (!songs.length && !found.length) { box.innerHTML = `<p class="none">No results for “${esc(S.query.trim())}”</p>`; return; }
  box.innerHTML = `
    <ul class="list">${found.map((g) => `<li class="row" data-action="open" data-page="${esc(g.ctx)}">${coverHtml(g.ctx)}<div class="meta"><div class="t">${esc(g.name)}</div><div class="s">${g.kind === 'artist' ? 'Artist' : 'Album'}</div></div>${icon('chev-right', 'chev')}</li>`).join('')}</ul>
    ${songs.length ? `<div class="list-head"><span>Songs</span>${selectLink('search')}</div>` : ''}
    <ul class="list">${songs.map((s) => rowHtml(s, 'search')).join('')}</ul>`;
}

/* ---------- your library ---------- */
const LIB_FILTERS = [['playlist', 'Playlists'], ['artist', 'Artists'], ['album', 'Albums']];
function renderLibrary() {
  $('#title').textContent = 'Your Library';
  const f = S.libFilter;
  const item = (ctx, sub) => `<li class="row lib" data-action="open" data-page="${esc(ctx)}">${coverHtml(ctx)}<div class="meta"><div class="t">${esc(ctxLabel(ctx))}</div><div class="s">${sub}</div></div></li>`;
  const rows = [];
  if (!f || f === 'playlist') {
    const liked = S.songs.filter((s) => s.liked).length;
    rows.push(item('liked', `Playlist · ${plural(liked, 'song')}`));
    if (!f) rows.push(item('songs', `${plural(S.songs.length, 'song')}${S.songs.length ? ' · ' + fmtSize(S.songs.reduce((a, s) => a + (s.size || 0), 0)) : ''}`));
    for (const p of S.playlists) rows.push(item('pl:' + p.id, `Playlist · ${plural(p.songIds.filter(songById).length, 'song')}`));
  }
  for (const [kind, label] of [['artist', 'Artist'], ['album', 'Album']]) {
    if (f && f !== kind) continue;
    for (const [name, songs] of groupsOf(kind)) {
      if (!name && !f) continue; // "Unknown" only shows under its own filter
      rows.push(item(`${kind}:${name}`, `${label} · ${plural(songs.length, 'song')}`));
    }
  }
  if (f === 'playlist') rows.push(`<li class="row lib" data-action="new-playlist"><div class="art add">${icon('plus')}</div><div class="meta"><div class="t">New playlist</div></div></li>`);
  $('#main').innerHTML = `
    <div class="chips">${f ? `<button class="chip round-chip" data-action="lib-filter" data-id="" aria-label="Clear filter">${icon('x')}</button>` : ''}${LIB_FILTERS.map(([k, label]) => `<button class="chip${f === k ? ' on' : ''}" data-action="lib-filter" data-id="${f === k ? '' : k}">${label}</button>`).join('')}</div>
    <ul class="list">${rows.join('') || '<li class="none">Nothing here yet</li>'}</ul>`;
}

/* ---------- songs, liked, playlist, artist and album pages ---------- */
function renderPage(ctx) {
  const songs = contextList(ctx);
  const g = parseGroup(ctx);
  const pl = ctx.startsWith('pl:') ? ctx.slice(3) : null;
  const dur = songs.reduce((a, s) => a + rangeOf(s).len, 0);
  const kind = g ? (g.kind === 'artist' ? 'Artist' : 'Album') : ctx === 'songs' ? 'Library' : 'Playlist';
  const c = esc(ctx);
  $('#title').textContent = ctxLabel(ctx);

  let empty = '';
  if (!songs.length) {
    if (pl) empty = `<li class="none">Empty playlist.<br><button class="btn" data-action="pl-add" data-id="${pl}">${icon('plus')} Add songs</button></li>`;
    else if (ctx === 'liked') empty = '<li class="none">Tap the heart on any song to add it here.</li>';
    else empty = `<li class="none">No songs yet.<br><button class="btn" data-action="import">${icon('plus')} Import audio</button></li>`;
  }

  $('#main').innerHTML = `
    <div class="hero">
      ${coverHtml(ctx, 'art cover')}
      <h2>${esc(ctxLabel(ctx))}</h2>
      <div class="s">${kind} · ${plural(songs.length, 'song')}${dur ? ' · ' + fmtLong(dur) : ''}</div>
      <div class="hero-actions">
        <button class="icon-btn hero-shuffle${P.shuffle ? ' on' : ''}" data-action="shuffle" aria-label="Shuffle">${icon('shuffle')}</button>
        ${ctx === 'songs' || ctx === 'liked' ? `<button class="icon-btn" data-action="sort" aria-label="Sort">${icon('sort')}</button>` : ''}
        ${pl ? `<button class="icon-btn" data-action="pl-menu" data-id="${pl}" aria-label="Playlist options">${icon('dots')}</button>` : ''}
        ${songs.length ? selectLink(ctx) : ''}
        <button class="play-btn accent" data-action="hero-play" data-ctx="${c}" aria-label="Play"${songs.length ? '' : ' disabled'}></button>
      </div>
    </div>
    <ul class="list" id="list">${songs.map((s) => rowHtml(s, ctx)).join('') || empty}</ul>`;

  const main = $('#main');
  if (ctx === 'liked') main.style.setProperty('--tint', '80, 56, 160');
  else if (ctx === 'songs') main.style.setProperty('--tint', '24, 110, 82');
  else tintOf(songs.find((s) => s.art), ctxLabel(ctx)).then((t) => { if (S.page === ctx) main.style.setProperty('--tint', t); });
}

function updateHeroPlay() {
  const b = document.querySelector('[data-action="hero-play"]');
  if (b) b.innerHTML = icon(b.dataset.ctx === P.ctx && loadedId && !audio.paused ? 'pause' : 'play');
}

// The header turns solid once the page title has scrolled away.
function onScroll() {
  document.body.classList.toggle('scrolled', window.scrollY > (S.page ? 240 : 8));
}
window.addEventListener('scroll', onScroll, { passive: true });

function openPage(page) {
  S.page = page;
  render();
  window.scrollTo(0, 0);
}

function highlightRows() {
  document.querySelectorAll('.row.song, .card[data-id]').forEach((r) => r.classList.toggle('playing', r.dataset.id === loadedId));
}

/* ---------- cover colours ---------- */
const tints = new Map();
// An "r, g, b" colour taken from the cover (or from the name), dark enough for white text.
async function tintOf(s, name = '') {
  const key = s?.art ? s.id : 'name:' + name;
  if (tints.has(key)) return tints.get(key);
  let rgb = null;
  if (s?.art) {
    try {
      const img = new Image();
      img.src = artUrl(s);
      await img.decode();
      const cv = document.createElement('canvas');
      cv.width = cv.height = 16;
      const g = cv.getContext('2d');
      g.drawImage(img, 0, 0, 16, 16);
      const d = g.getImageData(0, 0, 16, 16).data;
      let r = 0, gr = 0, b = 0, total = 0;
      for (let i = 0; i < d.length; i += 4) {
        const w = Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2]) + 8; // favour colourful pixels
        r += d[i] * w; gr += d[i + 1] * w; b += d[i + 2] * w; total += w;
      }
      rgb = [r / total, gr / total, b / total];
    } catch { /* fall back to the name */ }
  }
  if (!rgb) {
    const hue = [...name].reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) % 360, 7);
    const f = (n) => { const k = (n + hue / 30) % 12; return 255 * (0.35 - 0.18 * Math.max(-1, Math.min(k - 3, 9 - k, 1))); };
    rgb = [f(0), f(8), f(4)];
  }
  const scale = Math.min(1, 130 / Math.max(1, ...rgb));
  const out = rgb.map((v) => Math.round(v * scale)).join(', ');
  tints.set(key, out);
  return out;
}

/* ================= sheets / dialogs ================= */
let sheetOnClose = null;
function runSheetOnClose() { const f = sheetOnClose; sheetOnClose = null; f?.(); }
function sheet({ title, subtitle, art, items = [], body = '', onMount, onClose }) {
  runSheetOnClose();
  sheetOnClose = onClose || null;
  const w = $('#sheet');
  w.innerHTML = `<div class="sheet-backdrop"></div><div class="sheet" role="dialog" aria-modal="true">
    <div class="grabber"></div>
    ${title ? `<div class="sheet-head">${art !== undefined ? artHtml(art) : ''}<div class="meta"><div class="t">${esc(title)}</div>${subtitle ? `<div class="s">${esc(subtitle)}</div>` : ''}</div></div>` : ''}
    ${body}
    ${items.map((it, i) => `<button class="sheet-item${it.danger ? ' danger' : ''}" data-i="${i}">${it.icon ? icon(it.icon) : ''}<span>${esc(it.label)}</span></button>`).join('')}
  </div>`;
  w.classList.remove('hidden');
  void w.offsetWidth;
  w.classList.add('open');
  w.querySelector('.sheet-backdrop').onclick = closeSheet;
  w.querySelectorAll('[data-i]').forEach((b) => { b.onclick = () => { closeSheet(); items[+b.dataset.i].fn(); }; });
  onMount?.(w);
}
function closeSheet() {
  runSheetOnClose();
  const w = $('#sheet');
  w.classList.remove('open');
  setTimeout(() => { if (!w.classList.contains('open')) { w.classList.add('hidden'); w.innerHTML = ''; } }, 260);
}
function formSheet({ title, fields, submit = 'Save', onSubmit }) {
  const body = `<form class="sheet-form">
    ${fields.map((f) => `<label><span>${esc(f.label)}</span><input name="${f.key}" value="${esc(f.value || '')}" placeholder="${esc(f.placeholder || '')}" autocomplete="off"></label>`).join('')}
    <div class="form-actions"><button type="button" class="btn" data-cancel>Cancel</button><button type="submit" class="btn primary">${esc(submit)}</button></div>
  </form>`;
  sheet({
    title, body,
    onMount(w) {
      const form = w.querySelector('form');
      form.querySelector('input')?.focus();
      form.querySelector('[data-cancel]').onclick = closeSheet;
      form.onsubmit = (e) => { e.preventDefault(); const v = Object.fromEntries(new FormData(form)); closeSheet(); onSubmit(v); };
    },
  });
}
const confirmSheet = (title, label, fn) => sheet({ title, items: [{ label, icon: 'trash', danger: true, fn }, { label: 'Cancel', icon: 'x', fn: () => {} }] });

let toastTimer;
function toast(msg, ms = 2200) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.remove('hidden');
  clearTimeout(toastTimer);
  if (ms) toastTimer = setTimeout(() => t.classList.add('hidden'), ms);
}

/* ================= song actions ================= */
function songMenu(id, ctx) {
  const s = songById(id);
  if (!s) return;
  const items = [
    { label: 'Play next', icon: 'next', fn: () => playNext(id) },
    { label: 'Add to queue', icon: 'queue', fn: () => addToQueue(id) },
    { label: s.liked ? 'Remove from Liked' : 'Add to Liked', icon: s.liked ? 'heart-fill' : 'heart', fn: () => toggleLike(id) },
    { label: 'Add to playlist…', icon: 'list', fn: () => pickPlaylist([id]) },
    { label: 'Select', icon: 'check', fn: () => startSelect(ctx, id) },
    { label: 'Share / save file…', icon: 'share', fn: () => shareSongs([id]) },
    { label: isTrimmed(s) ? 'Edit trim…' : 'Trim…', icon: 'scissors', fn: () => trimEditor(id) },
    { label: 'Edit info…', icon: 'edit', fn: () => editSong(id) },
  ];
  if (ctx?.startsWith('pl:')) items.push({ label: 'Remove from this playlist', icon: 'minus', fn: () => removeFromPlaylist(ctx.slice(3), [id]) });
  items.push({ label: 'Delete from library', icon: 'trash', danger: true, fn: () => confirmSheet(`Delete “${s.title}” from your library?`, 'Delete song', () => deleteSongs([id])) });
  sheet({ title: s.title, subtitle: s.artist, art: s, items });
}

async function saveSong(s) { await db.put('songs', s); }

async function toggleLike(id) {
  const s = songById(id);
  s.liked = !s.liked;
  await saveSong(s);
  toast(s.liked ? 'Added to Liked' : 'Removed from Liked');
  render();
  if (id === loadedId) updateNowPlaying();
}

function editSong(id) {
  const s = songById(id);
  formSheet({
    title: 'Edit info',
    fields: [{ key: 'title', label: 'Title', value: s.title }, { key: 'artist', label: 'Artist', value: s.artist }, { key: 'album', label: 'Album', value: s.album }],
    async onSubmit(v) {
      s.title = v.title.trim() || s.title;
      s.artist = v.artist.trim();
      s.album = v.album.trim();
      await saveSong(s);
      render();
      if (id === loadedId) updateNowPlaying();
    },
  });
}

async function deleteSongs(ids) {
  const gone = new Set(ids);
  const victims = S.songs.filter((s) => gone.has(s.id));
  if (!victims.length) return;
  const wasCurrent = gone.has(loadedId) || gone.has(curId());
  const wasPlaying = !!loadedId && !audio.paused;
  S.songs = S.songs.filter((s) => !gone.has(s.id));
  // only delete audio that no remaining (trimmed) copy still uses
  const inUse = new Set(S.songs.map(fileIdOf));
  for (const v of victims) {
    await db.del('songs', v.id);
    const fid = fileIdOf(v);
    if (!inUse.has(fid)) { await db.del('files', fid); peakCache.delete(fid); }
    if (artUrls.has(v.id)) { URL.revokeObjectURL(artUrls.get(v.id)); artUrls.delete(v.id); }
    artData.delete(v.id);
  }
  for (const p of S.playlists) {
    if (p.songIds.some((x) => gone.has(x))) { p.songIds = p.songIds.filter((x) => !gone.has(x)); await db.put('playlists', p); }
  }
  const before = P.queue.slice(0, P.idx).filter((x) => gone.has(x)).length;
  P.queue = P.queue.filter((x) => !gone.has(x));
  P.context = P.context.filter((x) => !gone.has(x));
  P.idx -= before;
  if (P.idx >= P.queue.length) P.idx = P.queue.length ? 0 : -1;
  if (wasCurrent) {
    loadToken++;
    audio.pause();
    loadedId = null;
    P.resumeAt = 0;
    if (P.idx >= 0) loadAndPlay(wasPlaying);
  }
  updateNowPlaying();
  updatePlayState();
  saveSession();
  render();
  toast(victims.length === 1 ? 'Deleted' : `Deleted ${victims.length} songs`);
}

/* ================= multi-select ================= */
function startSelect(ctx, firstId) {
  S.sel = new Set(firstId ? [firstId] : []);
  S.selCtx = ctx;
  render();
}
function endSelect() {
  if (!S.sel) return;
  S.sel = null;
  render();
}
function toggleSelect(row) {
  const id = row.dataset.id;
  const on = !S.sel.has(id);
  if (on) S.sel.add(id); else S.sel.delete(id);
  row.classList.toggle('selected', on);
  row.setAttribute('aria-selected', on);
  updateSelectionUi();
}
// Selected ids, in the order the current view shows them.
function selectedIds() {
  if (!S.sel) return [];
  const all = S.selCtx.startsWith('pl:') ? contextList(S.selCtx) : sorted(S.songs);
  return all.filter((s) => S.sel.has(s.id)).map((s) => s.id);
}
function selectAll() {
  const visible = contextList(S.selCtx).map((s) => s.id);
  const every = visible.every((id) => S.sel.has(id));
  visible.forEach((id) => (every ? S.sel.delete(id) : S.sel.add(id)));
  document.querySelectorAll('.row.song').forEach((r) => {
    const on = S.sel.has(r.dataset.id);
    r.classList.toggle('selected', on);
    r.setAttribute('aria-selected', on);
  });
  updateSelectionUi();
}
function updateSelectionUi() {
  const on = !!S.sel;
  document.body.classList.toggle('selecting', on);
  $('#selbar').classList.toggle('hidden', !on);
  $('#selTop').classList.toggle('hidden', !on);
  $('#btnImport').classList.toggle('hidden', on);
  if (!on) return;
  const n = S.sel.size;
  $('#title').textContent = `${n} selected`;
  const visible = contextList(S.selCtx);
  $('#selAll').textContent = visible.length && visible.every((s) => S.sel.has(s.id)) ? 'None' : 'All';
  document.querySelectorAll('#selbar button').forEach((b) => { b.disabled = !n; });
}
function bulkAction(name) {
  const ids = selectedIds();
  if (!ids.length) return;
  const count = plural(ids.length, 'song');
  if (name === 'play') {
    P.context = ids.slice();
    P.queue = P.shuffle ? shuffled(ids) : ids.slice();
    P.idx = 0; P.ctx = ''; P.resumeAt = 0;
    endSelect();
    loadAndPlay();
  } else if (name === 'queue') {
    endSelect();
    if (!curId()) { P.queue = ids.slice(); P.context = ids.slice(); P.ctx = ''; P.idx = 0; loadAndPlay(); return; }
    P.queue.push(...ids);
    saveSession();
    toast(`Added ${count} to queue`);
  } else if (name === 'playlist') {
    pickPlaylist(ids);
  } else if (name === 'like') {
    setLiked(ids, !ids.every((id) => songById(id).liked));
  } else if (name === 'more') {
    const items = [
      { label: 'Play next', icon: 'next', fn: () => playNextMany(ids) },
      { label: 'Share / save files…', icon: 'share', fn: () => { endSelect(); shareSongs(ids); } },
    ];
    if (S.selCtx.startsWith('pl:')) items.push({ label: 'Remove from this playlist', icon: 'minus', fn: () => { const pid = S.selCtx.slice(3); S.sel = null; removeFromPlaylist(pid, ids); } });
    sheet({ title: `${count} selected`, items });
  } else if (name === 'delete') {
    confirmSheet(`Delete ${count} from your library?`, `Delete ${count}`, () => { S.sel = null; deleteSongs(ids); });
  }
}
async function setLiked(ids, liked) {
  for (const id of ids) {
    const s = songById(id);
    if (!s) continue;
    s.liked = liked;
    await saveSong(s);
  }
  S.sel = null;
  render();
  updateNowPlaying();
  toast(`${liked ? 'Added to' : 'Removed from'} Liked: ${plural(ids.length, 'song')}`);
}
function playNextMany(ids) {
  endSelect();
  if (!curId()) { P.queue = ids.slice(); P.context = ids.slice(); P.ctx = ''; P.idx = 0; loadAndPlay(); return; }
  P.queue.splice(P.idx + 1, 0, ...ids);
  saveSession();
  toast('Playing next');
}

/* ---------- share / export the original audio files ---------- */
async function shareSongs(ids) {
  const files = [];
  const seen = new Set();
  for (const id of ids) {
    const s = songById(id);
    if (!s || seen.has(fileIdOf(s))) continue;
    seen.add(fileIdOf(s));
    const blob = await db.get('files', fileIdOf(s));
    if (blob) files.push(new File([blob], s.fileName || `${s.title}.mp3`, { type: blob.type }));
  }
  if (!files.length) return toast('Audio file missing');
  if (navigator.canShare?.({ files })) {
    try { await navigator.share({ files }); return; } catch (err) { if (err.name === 'AbortError') return; }
  }
  for (const f of files) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(f);
    a.download = f.name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  }
  toast(`Saved ${plural(files.length, 'file')}`);
}

/* ================= playlists ================= */
async function createPlaylist(name, songIds = []) {
  const pl = { id: uid(), name: name.trim() || 'New playlist', songIds: [...songIds], createdAt: Date.now() };
  S.playlists.push(pl);
  await db.put('playlists', pl);
  return pl;
}
function newPlaylistForm(songIds) {
  formSheet({
    title: 'New playlist', submit: 'Create',
    fields: [{ key: 'name', label: 'Name', placeholder: 'My playlist' }],
    async onSubmit(v) {
      const pl = await createPlaylist(v.name, songIds);
      if (songIds) { S.sel = null; toast('Added to ' + pl.name); }
      else { S.tab = 'library'; S.page = 'pl:' + pl.id; }
      render();
    },
  });
}
function pickPlaylist(songIds) {
  sheet({
    title: 'Add to playlist',
    items: [{ label: 'New playlist…', icon: 'plus', fn: () => newPlaylistForm(songIds) },
      ...S.playlists.map((p) => ({ label: p.name, icon: 'list', fn: () => addToPlaylist(p.id, songIds) }))],
  });
}
async function addToPlaylist(pid, ids) {
  const p = S.playlists.find((x) => x.id === pid);
  const fresh = ids.filter((id) => !p.songIds.includes(id));
  if (fresh.length) {
    p.songIds.push(...fresh);
    await db.put('playlists', p);
  }
  S.sel = null;
  render();
  if (!fresh.length) return toast('Already in ' + p.name);
  toast(ids.length === 1 ? 'Added to ' + p.name : `Added ${plural(fresh.length, 'song')} to ${p.name}`);
}
async function removeFromPlaylist(pid, ids) {
  const p = S.playlists.find((x) => x.id === pid);
  p.songIds = p.songIds.filter((x) => !ids.includes(x));
  await db.put('playlists', p);
  render();
}
function playlistMenu(pid) {
  const p = S.playlists.find((x) => x.id === pid);
  sheet({
    title: p.name,
    items: [
      { label: 'Add songs…', icon: 'plus', fn: () => addSongsSheet(pid) },
      { label: 'Rename…', icon: 'edit', fn: () => formSheet({ title: 'Rename playlist', fields: [{ key: 'name', label: 'Name', value: p.name }], async onSubmit(v) { p.name = v.name.trim() || p.name; await db.put('playlists', p); render(); } }) },
      { label: 'Delete playlist', icon: 'trash', danger: true, fn: () => confirmSheet(`Delete “${p.name}”? Songs stay in your library.`, 'Delete playlist', async () => {
        S.playlists = S.playlists.filter((x) => x.id !== pid); await db.del('playlists', pid); S.page = null; render();
      }) },
    ],
  });
}
function addSongsSheet(pid) {
  const p = S.playlists.find((x) => x.id === pid);
  if (!S.songs.length) return toast('Import some songs first');
  const body = `<div class="pick-list">${sorted(S.songs).map((s) => `<label class="pick"><input type="checkbox" value="${s.id}" ${p.songIds.includes(s.id) ? 'checked' : ''}>${artHtml(s)}<span class="meta"><span class="t">${esc(s.title)}</span><span class="s">${esc(s.artist || 'Unknown artist')}</span></span><span class="check">${icon('check')}</span></label>`).join('')}</div>
    <div class="form-actions sticky"><button class="btn primary" data-done>Done</button></div>`;
  sheet({
    title: 'Add to ' + p.name, body,
    onMount(w) {
      w.querySelector('[data-done]').onclick = async () => {
        const checked = [...w.querySelectorAll('input:checked')].map((i) => i.value);
        const set = new Set(checked);
        p.songIds = [...p.songIds.filter((id) => set.has(id)), ...checked.filter((id) => !p.songIds.includes(id))];
        await db.put('playlists', p);
        closeSheet();
        render();
      };
    },
  });
}

/* ================= import ================= */
async function shrinkArt(blob, max = 512) {
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const sc = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    if (sc === 1 && blob.size < 250000) return blob;
    const c = document.createElement('canvas');
    c.width = Math.round(img.naturalWidth * sc);
    c.height = Math.round(img.naturalHeight * sc);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return await new Promise((r) => c.toBlob((b) => r(b || blob), 'image/jpeg', 0.86));
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}
function probeDuration(blob) {
  return new Promise((resolve) => {
    const a = new Audio();
    const u = URL.createObjectURL(blob);
    let done = false;
    const fin = (v) => { if (done) return; done = true; URL.revokeObjectURL(u); a.removeAttribute('src'); resolve(isFinite(v) && v > 0 ? v : 0); };
    a.preload = 'metadata';
    a.onloadedmetadata = () => fin(a.duration);
    a.onerror = () => fin(0);
    setTimeout(() => fin(0), 6000);
    a.src = u;
  });
}

// Store the length read from the file itself. real = 0 means the format couldn't be read.
async function checkDuration(s, blob) {
  if (s.real !== undefined) return;
  s.real = await realDuration(blob);
  if (s.real && (!s.duration || s.duration > s.real * 1.5)) s.duration = s.real;
}
// Fix songs that were imported before the length was checked.
async function repairDurations() {
  let changed = false;
  for (const s of S.songs.filter((x) => x.real === undefined)) {
    try {
      const blob = await db.get('files', fileIdOf(s));
      if (!blob) continue;
      const before = s.duration;
      await checkDuration(s, blob);
      if (!S.songs.includes(s)) continue; // deleted while we were reading it
      await saveSong(s);
      if (s.duration !== before) changed = true;
    } catch (err) {
      console.warn('duration check failed', s.title, err);
    }
  }
  if (changed && !S.sel && document.activeElement?.id !== 'q') { render(); updateNowPlaying(); }
}

async function importFiles(files) {
  let ok = 0, skipped = 0, failed = 0;
  for (let i = 0; i < files.length; i++) {
    const f = files[i];
    toast(`Importing ${i + 1} of ${files.length}…`, 0);
    if (S.songs.some((s) => s.fileName === f.name && s.size === f.size)) { skipped++; continue; }
    try {
      const tags = await readTags(f);
      const fb = titleFromFilename(f.name);
      const blob = new Blob([await f.arrayBuffer()], { type: f.type || guessType(f.name) });
      const [duration, art] = await Promise.all([probeDuration(blob), tags.art ? shrinkArt(tags.art) : null]);
      const song = {
        id: uid(), title: tags.title || fb.title, artist: tags.artist || fb.artist || '', album: tags.album || '',
        art, duration, size: f.size, fileName: f.name, addedAt: Date.now() + i, liked: false,
      };
      await checkDuration(song, blob);
      await db.put('files', blob, song.id);
      await db.put('songs', song);
      S.songs.push(song);
      ok++;
    } catch (err) {
      console.error('import failed', f.name, err);
      failed++;
    }
  }
  let msg = `Imported ${plural(ok, 'song')}`;
  if (skipped) msg += ` · ${skipped} already in library`;
  if (failed) msg += ` · ${failed} failed`;
  toast(msg, 3500);
  try { await navigator.storage?.persist?.(); } catch { /* ignore */ }
  render();
}

/* ================= playback ================= */
// iOS only lets an <audio> element start playing on its own after it has played once during a tap.
// On the first tap we play a short silent clip to unlock it, so later async play() calls work.
function silentWavUrl() {
  const n = 800, b = new ArrayBuffer(44 + n), v = new DataView(b);
  const w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  w(0, 'RIFF'); v.setUint32(4, 36 + n, true); w(8, 'WAVE'); w(12, 'fmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, 8000, true); v.setUint32(28, 8000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true);
  w(36, 'data'); v.setUint32(40, n, true); new Uint8Array(b, 44).fill(128);
  return URL.createObjectURL(new Blob([b], { type: 'audio/wav' }));
}
const SILENT = silentWavUrl();
let unlocked = false;
function unlock() {
  if (unlocked) return;
  unlocked = true;
  if (loadedId) return;
  audio.src = SILENT;
  audio.play().then(() => { if (audio.src === SILENT) audio.pause(); }).catch(() => {});
}
document.addEventListener('touchend', unlock, true);
document.addEventListener('click', unlock, true);

function playFrom(ctx, id, opts = {}) {
  const list = contextList(ctx).map((s) => s.id);
  if (!list.length) return;
  if (opts.shuffle !== undefined) { P.shuffle = opts.shuffle; local.set('shuffle', P.shuffle); updateModes(); }
  P.context = list;
  P.ctx = ctx;
  let start = id ? list.indexOf(id) : P.shuffle ? Math.floor(Math.random() * list.length) : 0;
  if (start < 0) start = 0;
  if (P.shuffle) { P.queue = [list[start], ...shuffled(list.filter((_, i) => i !== start))]; P.idx = 0; }
  else { P.queue = list.slice(); P.idx = start; }
  P.resumeAt = 0;
  loadAndPlay();
}

let loadToken = 0;
async function loadAndPlay(autoplay = true) {
  const id = curId();
  const s = songById(id);
  if (!s) return;
  const token = ++loadToken;
  const blob = await db.get('files', fileIdOf(s));
  if (token !== loadToken) return;
  if (!blob) { toast(`Audio file missing for “${s.title}”`); return; }
  if (s.real === undefined) {
    await checkDuration(s, blob);
    if (token !== loadToken) return;
  }
  if (autoplay) s.playedAt = Date.now();
  saveSong(s);
  if (curUrl) URL.revokeObjectURL(curUrl);
  curUrl = URL.createObjectURL(blob);
  loadedId = id;
  endedFor = null;
  counted = false;
  audio.src = curUrl;
  applySpeed();
  const startAt = Math.max(P.resumeAt || 0, s.trimStart || 0);
  P.resumeAt = 0;
  if (startAt) {
    audio.addEventListener('loadedmetadata', () => { try { audio.currentTime = startAt; } catch { /* ignore */ } }, { once: true });
  }
  updateNowPlaying();
  highlightRows();
  saveSession();
  if (autoplay) { try { await audio.play(); } catch (err) { console.warn('play failed', err); } }
  updatePlayState();
}

function toggle() {
  if (!curId()) { if (S.songs.length) playFrom(S.page === 'liked' ? 'liked' : 'songs'); return; }
  if (loadedId !== curId()) { loadAndPlay(); return; }
  if (audio.paused) audio.play().catch(() => {}); else audio.pause();
}
function next(auto = false) {
  if (!P.queue.length) return;
  if (auto && sleep.endOfSong) {
    clearSleep();
    audio.pause(); audio.currentTime = rangeOf(songById(loadedId)).start; endedFor = null; updatePlayState();
    return;
  }
  if (auto && P.repeat === 'one') { counted = false; endedFor = null; audio.currentTime = rangeOf(songById(loadedId)).start; audio.play().catch(() => {}); return; }
  if (P.idx < P.queue.length - 1) P.idx++;
  else if (P.repeat === 'all' || !auto) P.idx = 0;
  else { audio.pause(); audio.currentTime = rangeOf(songById(loadedId)).start; endedFor = null; updatePlayState(); return; }
  P.resumeAt = 0;
  loadAndPlay();
}
function prev() {
  if (!P.queue.length) return;
  const r = rangeOf(songById(loadedId));
  if (audio.currentTime - r.start > 3 || (P.idx === 0 && P.repeat !== 'all')) { audio.currentTime = r.start; endedFor = null; return; }
  P.idx = P.idx > 0 ? P.idx - 1 : P.queue.length - 1;
  P.resumeAt = 0;
  loadAndPlay();
}
function toggleShuffle() {
  P.shuffle = !P.shuffle;
  local.set('shuffle', P.shuffle);
  const cur = curId();
  if (cur) {
    if (P.shuffle) { P.queue = [cur, ...shuffled(P.queue.filter((_, i) => i !== P.idx))]; P.idx = 0; }
    else { P.queue = P.context.length ? P.context.slice() : P.queue; P.idx = Math.max(0, P.queue.indexOf(cur)); }
    saveSession();
  }
  updateModes();
  toast(P.shuffle ? 'Shuffle on' : 'Shuffle off', 1200);
}
function cycleRepeat() {
  P.repeat = { off: 'all', all: 'one', one: 'off' }[P.repeat];
  local.set('repeat', P.repeat);
  updateModes();
  toast({ off: 'Repeat off', all: 'Repeat all', one: 'Repeat one' }[P.repeat], 1200);
}
function playNext(id) {
  if (!curId()) { P.queue = [id]; P.context = [id]; P.ctx = ''; P.idx = 0; loadAndPlay(); return; }
  P.queue.splice(P.idx + 1, 0, id);
  saveSession();
  toast('Playing next');
}
function addToQueue(id) {
  if (!curId()) return playNext(id);
  P.queue.push(id);
  saveSession();
  toast('Added to queue');
}
function showQueue() {
  const upcoming = P.queue.slice(P.idx + 1, P.idx + 61).map((id, i) => ({ s: songById(id), i: P.idx + 1 + i })).filter((x) => x.s);
  if (!upcoming.length) return toast('Nothing up next');
  sheet({
    title: 'Up next', subtitle: ctxLabel(P.ctx),
    items: upcoming.map(({ s, i }) => ({ label: `${s.title}${s.artist ? ' · ' + s.artist : ''}`, icon: 'music', fn: () => { P.idx = i; P.resumeAt = 0; loadAndPlay(); } })),
  });
}

/* ================= speed and sleep timer ================= */
function applySpeed() {
  audio.defaultPlaybackRate = P.speed;
  audio.playbackRate = P.speed;
}
function updateExtras() {
  $('#btnSpeed').textContent = `${P.speed}×`;
  $('#btnSpeed').classList.toggle('on', P.speed !== 1);
  const left = sleep.at ? Math.max(1, Math.ceil((sleep.at - Date.now()) / 60000)) : 0;
  $('#sleepLabel').textContent = sleep.endOfSong ? 'End of song' : left ? `${left} min` : 'Sleep timer';
  $('#btnSleep').classList.toggle('on', !!(sleep.at || sleep.endOfSong));
}
function speedSheet() {
  sheet({
    title: 'Playback speed',
    items: SPEEDS.map((v) => ({ label: v === 1 ? 'Normal' : `${v}×`, icon: P.speed === v ? 'check' : '', fn: () => { P.speed = v; local.set('speed', v); applySpeed(); updateExtras(); updatePosition(); } })),
  });
}
const sleep = { at: 0, endOfSong: false, timer: 0 };
function clearSleep() {
  clearTimeout(sleep.timer);
  sleep.at = 0;
  sleep.endOfSong = false;
  updateExtras();
}
function setSleep(minutes) {
  clearSleep();
  if (minutes === 'song') sleep.endOfSong = true;
  else if (minutes) { sleep.at = Date.now() + minutes * 60000; sleep.timer = setTimeout(checkSleep, minutes * 60000); }
  updateExtras();
  toast(minutes === 'song' ? 'Stopping after this song' : minutes ? `Stopping in ${minutes} min` : 'Sleep timer off');
}
// Also called from timeupdate, because phones delay timers while the screen is locked.
function checkSleep() {
  if (!sleep.at) return;
  if (Date.now() >= sleep.at) { clearSleep(); audio.pause(); }
  else updateExtras();
}
function sleepSheet() {
  const items = [5, 15, 30, 45, 60].map((m) => ({ label: `${m} minutes`, icon: 'moon', fn: () => setSleep(m) }));
  items.push({ label: 'End of this song', icon: 'music', fn: () => setSleep('song') });
  if (sleep.at || sleep.endOfSong) items.push({ label: 'Turn off', icon: 'x', fn: () => setSleep(0) });
  sheet({ title: 'Sleep timer', items });
}

/* ================= trim editor ================= */
const peakCache = new Map();
// Decode at a low sample rate so long songs don't eat the iPhone's memory.
async function decodeLow(ab) {
  const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  if (OAC) {
    try { const oc = new OAC(1, 1, 8000); return await new Promise((res, rej) => oc.decodeAudioData(ab.slice(0), res, rej)); } catch { /* fall back */ }
  }
  const AC = window.AudioContext || window.webkitAudioContext;
  const ac = new AC();
  try { return await new Promise((res, rej) => ac.decodeAudioData(ab, res, rej)); } finally { try { ac.close(); } catch { /* ignore */ } }
}
async function peaksFor(fid, blob, real) {
  if (peakCache.has(fid)) return peakCache.get(fid);
  const buf = await decodeLow(await blob.arrayBuffer());
  let ch = buf.getChannelData(0), duration = buf.duration;
  if (real && duration > real * 1.5) { ch = ch.subarray(0, Math.floor(real * buf.sampleRate)); duration = real; }
  const n = 1000;
  const block = Math.max(1, Math.floor(ch.length / n));
  const stride = Math.max(1, Math.floor(block / 64));
  const peaks = new Float32Array(n);
  let max = 0;
  for (let i = 0; i < n; i++) {
    let m = 0;
    for (let j = 0, o = i * block; j < block; j += stride) { const v = Math.abs(ch[o + j] || 0); if (v > m) m = v; }
    peaks[i] = m;
    if (m > max) max = m;
  }
  if (max > 0) for (let i = 0; i < n; i++) peaks[i] /= max;
  const r = { peaks, duration };
  peakCache.set(fid, r);
  return r;
}

async function trimEditor(id) {
  const s = songById(id);
  if (!s) return;
  const blob = await db.get('files', fileIdOf(s));
  if (!blob) return toast('Audio file missing');
  await checkDuration(s, blob);
  const url = URL.createObjectURL(blob);
  const pa = new Audio();
  pa.preload = 'auto';
  pa.setAttribute('playsinline', '');
  pa.src = url;
  let dur = 0, raf = 0;
  const st = { start: s.trimStart || 0, end: s.trimEnd || 0, head: s.trimStart || 0, peaks: null };
  const STEP = 0.1;

  const body = `<div class="trim">
    <div class="trim-wave"><canvas></canvas><div class="trim-loading">Loading waveform…</div></div>
    <p class="trim-hint">Drag the white handles to keep only the part you want. Tap the wave to move the playhead.</p>
    <div class="trim-times">
      <div class="tt"><small>Start</small><div class="nudge"><button data-n="s-" aria-label="Start earlier">−</button><b data-v="s"></b><button data-n="s+" aria-label="Start later">+</button></div></div>
      <div class="tt mid"><small>Length</small><b data-v="l"></b></div>
      <div class="tt end"><small>End</small><div class="nudge"><button data-n="e-" aria-label="End earlier">−</button><b data-v="e"></b><button data-n="e+" aria-label="End later">+</button></div></div>
    </div>
    <div class="trim-play">
      <button class="btn" data-p="start">${icon('play')} From start</button>
      <button class="play-btn sm" data-p="toggle" aria-label="Play or pause preview"></button>
      <button class="btn" data-p="end">Hear ending</button>
    </div>
    <div class="form-actions">
      <button class="btn" data-a="reset">Reset</button>
      <button class="btn" data-a="copy">Save as copy</button>
      <button class="btn primary" data-a="save">Save</button>
    </div>
  </div>`;

  sheet({
    title: isTrimmed(s) ? 'Edit trim' : 'Trim song', subtitle: s.title, body,
    onClose() { cancelAnimationFrame(raf); pa.pause(); pa.removeAttribute('src'); pa.load(); URL.revokeObjectURL(url); },
    onMount(w) {
      const q = (sel) => w.querySelector(sel);
      const wave = q('.trim-wave'), cv = q('canvas'), ctx = cv.getContext('2d');
      const accent = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#2ee6a6';
      const PAD = 12;
      const minLen = () => Math.min(1, dur / 2);
      const xOf = (t) => PAD + (dur ? t / dur : 0) * (wave.clientWidth - PAD * 2);
      const tOf = (x) => clamp((x - PAD) / (wave.clientWidth - PAD * 2), 0, 1) * dur;
      const setT = (t) => { if (pa.readyState >= 1) pa.currentTime = t; else pa.addEventListener('loadedmetadata', () => { pa.currentTime = t; }, { once: true }); };

      function draw() {
        const dpr = window.devicePixelRatio || 1, W = wave.clientWidth, H = wave.clientHeight;
        if (cv.width !== Math.round(W * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, W, H);
        const inner = W - PAD * 2, bars = Math.floor(inner / 3), n = st.peaks?.length || 0;
        for (let i = 0; i < bars; i++) {
          const f = i / bars, t = f * dur;
          const v = n ? st.peaks[Math.floor(f * n)] : 0.12;
          const h = Math.max(2, v * (H - 28));
          ctx.fillStyle = t >= st.start && t <= st.end ? accent : 'rgba(255,255,255,0.18)';
          ctx.fillRect(PAD + i * 3, (H - h) / 2, 2, h);
        }
        if (!dur) return;
        if (!pa.paused || (st.head > st.start + 0.05 && st.head < st.end)) {
          ctx.fillStyle = 'rgba(255,255,255,0.75)';
          ctx.fillRect(xOf(st.head) - 1, 6, 2, H - 12);
        }
        for (const t of [st.start, st.end]) {
          const x = xOf(t);
          ctx.fillStyle = '#fff';
          ctx.fillRect(x - 1.5, 0, 3, H);
          for (const y of [8, H - 8]) { ctx.beginPath(); ctx.arc(x, y, 7, 0, Math.PI * 2); ctx.fill(); }
        }
      }
      function update() {
        q('[data-v="s"]').textContent = fmtT(st.start);
        q('[data-v="e"]').textContent = fmtT(st.end);
        q('[data-v="l"]').textContent = fmtT(st.end - st.start);
        q('[data-p="toggle"]').innerHTML = icon(pa.paused ? 'play' : 'pause');
        draw();
      }
      function gotDuration(d) {
        if (!d || !isFinite(d) || dur) return;
        dur = d;
        if (!st.end || st.end > dur) st.end = dur;
        st.start = clamp(st.start, 0, Math.max(0, st.end - minLen()));
        st.head = st.start;
        update();
      }
      gotDuration(s.duration);
      pa.addEventListener('loadedmetadata', () => gotDuration(s.real && pa.duration > s.real * 1.5 ? s.real : pa.duration));
      pa.addEventListener('play', update);
      pa.addEventListener('pause', update);
      peaksFor(fileIdOf(s), blob, s.real)
        .then((r) => { st.peaks = r.peaks; gotDuration(r.duration); q('.trim-loading')?.remove(); draw(); })
        .catch(() => { const l = q('.trim-loading'); if (l) l.textContent = 'No waveform for this file, but the handles still work'; });

      function loop() {
        cancelAnimationFrame(raf);
        const tick = () => {
          if (pa.paused) { update(); return; }
          st.head = pa.currentTime;
          if (st.head >= st.end) { pa.pause(); st.head = st.start; update(); return; }
          draw();
          raf = requestAnimationFrame(tick);
        };
        raf = requestAnimationFrame(tick);
      }
      function playFrom(t) {
        if (!dur) return;
        audio.pause();
        st.head = t;
        setT(t);
        pa.play().catch(() => {});
        loop();
      }

      // dragging handles / moving the playhead
      let drag = null;
      function move(e) {
        if (!dur) return;
        const t = tOf(e.clientX - wave.getBoundingClientRect().left);
        if (drag === 'start') { st.start = clamp(t, 0, st.end - minLen()); if (pa.paused) st.head = st.start; }
        else if (drag === 'end') st.end = clamp(t, st.start + minLen(), dur);
        else st.head = clamp(t, st.start, st.end);
        update();
      }
      wave.addEventListener('pointerdown', (e) => {
        if (!dur) return;
        const x = e.clientX - wave.getBoundingClientRect().left;
        const ds = Math.abs(x - xOf(st.start)), de = Math.abs(x - xOf(st.end));
        if (Math.min(ds, de) < 30) drag = ds < de || (ds === de && x < xOf(st.start)) ? 'start' : 'end';
        else drag = 'head';
        wave.setPointerCapture?.(e.pointerId);
        move(e);
      });
      wave.addEventListener('pointermove', (e) => { if (drag) move(e); });
      const endDrag = () => {
        if (!drag) return;
        if (!pa.paused) {
          if (drag === 'head') setT(st.head);
          else if (drag === 'start') { st.head = st.start; setT(st.start); }
          else if (pa.currentTime >= st.end) { pa.pause(); st.head = st.start; }
        }
        drag = null;
        update();
      };
      wave.addEventListener('pointerup', endDrag);
      wave.addEventListener('pointercancel', endDrag);

      q('.trim-times').addEventListener('click', (e) => {
        const b = e.target.closest('[data-n]');
        if (!b || !dur) return;
        const d = b.dataset.n.endsWith('+') ? STEP : -STEP;
        if (b.dataset.n[0] === 's') { st.start = clamp(st.start + d, 0, st.end - minLen()); if (pa.paused) st.head = st.start; }
        else st.end = clamp(st.end + d, st.start + minLen(), dur);
        update();
      });
      q('.trim-play').addEventListener('click', (e) => {
        const b = e.target.closest('[data-p]');
        if (!b) return;
        const p = b.dataset.p;
        if (p === 'start') playFrom(st.start);
        else if (p === 'end') playFrom(Math.max(st.start, st.end - 3));
        else if (!pa.paused) pa.pause();
        else playFrom(st.head >= st.start && st.head < st.end - 0.05 ? st.head : st.start);
      });

      const result = () => ({
        trimStart: st.start > 0.05 ? +st.start.toFixed(2) : 0,
        trimEnd: st.end < dur - 0.05 ? +st.end.toFixed(2) : 0,
      });
      q('.form-actions').addEventListener('click', async (e) => {
        const b = e.target.closest('[data-a]');
        if (!b || !dur) return;
        const a = b.dataset.a;
        if (a === 'reset') { st.start = 0; st.end = dur; st.head = 0; update(); return; }
        if (a === 'save') {
          Object.assign(s, result());
          if (!s.duration) s.duration = dur;
          await saveSong(s);
          closeSheet();
          if (s.id === loadedId) {
            const r = rangeOf(s);
            if (audio.currentTime < r.start || audio.currentTime >= r.end) audio.currentTime = r.start;
            endedFor = null;
            updateProgress();
            updatePosition();
          }
          render();
          toast(isTrimmed(s) ? 'Trim saved' : 'Trim removed');
        } else if (a === 'copy') {
          const r = result();
          if (!r.trimStart && !r.trimEnd) return toast('Move the handles first');
          const c = { ...s, ...r, id: uid(), fileId: fileIdOf(s), title: s.title + ' (cut)', duration: s.duration || dur, addedAt: Date.now(), liked: false, plays: 0, playedAt: 0 };
          await db.put('songs', c);
          S.songs.push(c);
          closeSheet();
          render();
          toast('Saved as a new song');
        }
      });
      update();
    },
  });
}

/* ================= now playing UI ================= */
function updateNowPlaying() {
  const s = songById(curId());
  const mini = $('#mini');
  if (!s) { mini.classList.add('hidden'); document.body.classList.remove('has-mini'); closeNow(); return; }
  mini.classList.remove('hidden');
  document.body.classList.add('has-mini');
  $('#miniArt').innerHTML = artInner(s);
  $('#miniTitle').textContent = s.title;
  $('#miniArtist').textContent = s.artist || 'Unknown artist';
  $('#nowArt').innerHTML = artInner(s);
  $('#nowTitle').textContent = s.title;
  $('#nowArtist').textContent = s.artist || 'Unknown artist';
  $('#nowCtx').textContent = ctxLabel(P.ctx);
  tintOf(s, s.title).then((t) => {
    if (curId() !== s.id) return;
    $('#now').style.setProperty('--tint', t);
    mini.style.setProperty('--tint', t);
  });
  const miniLike = $('#miniLike');
  miniLike.innerHTML = icon(s.liked ? 'heart-fill' : 'heart');
  miniLike.classList.toggle('on', !!s.liked);
  const like = $('#nowLike');
  like.innerHTML = icon(s.liked ? 'heart-fill' : 'heart');
  like.classList.toggle('on', !!s.liked);
  if (!loadedId && s.duration) {
    const r = rangeOf(s);
    const rel = clamp((P.resumeAt || 0) - r.start, 0, r.len);
    const p = r.len ? rel / r.len : 0;
    $('#miniBar').style.width = p * 100 + '%';
    seek.value = Math.round(p * 1000);
    $('#tCur').textContent = fmt(rel);
    $('#tDur').textContent = fmt(r.len);
    setFill();
  } else if (loadedId) updateProgress();
  setMediaMeta(s);
}

function updatePlayState() {
  const playing = !!loadedId && !audio.paused;
  const ic = icon(playing ? 'pause' : 'play');
  $('#miniPlay').innerHTML = ic;
  $('#nowPlay').innerHTML = ic;
  document.body.classList.toggle('is-playing', playing);
  updateHeroPlay();
  if ('mediaSession' in navigator) navigator.mediaSession.playbackState = playing ? 'playing' : 'paused';
}
function updateModes() {
  $('#btnShuffle').classList.toggle('on', P.shuffle);
  document.querySelector('.hero-shuffle')?.classList.toggle('on', P.shuffle);
  const r = $('#btnRepeat');
  r.classList.toggle('on', P.repeat !== 'off');
  r.classList.toggle('one', P.repeat === 'one');
}
const setFill = () => seek.style.setProperty('--p', seek.value / 10 + '%');
function updateProgress() {
  if (!loadedId) return;
  const r = rangeOf(songById(loadedId));
  const rel = clamp(audio.currentTime - r.start, 0, r.len);
  const p = r.len ? rel / r.len : 0;
  $('#miniBar').style.width = p * 100 + '%';
  if (!seeking) { seek.value = Math.round(p * 1000); $('#tCur').textContent = fmt(rel); setFill(); }
  $('#tDur').textContent = fmt(r.len);
}
function openNow() { $('#now').classList.add('open'); $('#now').setAttribute('aria-hidden', 'false'); document.body.classList.add('now-open'); }
function closeNow() { $('#now').classList.remove('open'); $('#now').setAttribute('aria-hidden', 'true'); document.body.classList.remove('now-open'); }

seek.addEventListener('input', () => {
  seeking = true;
  $('#tCur').textContent = fmt((seek.value / 1000) * rangeOf(songById(curId())).len);
  setFill();
});
seek.addEventListener('change', () => {
  const frac = seek.value / 1000;
  const r = rangeOf(songById(curId()));
  if (loadedId && isFinite(audio.duration)) { audio.currentTime = r.start + frac * r.len; endedFor = null; }
  else if (r.len) P.resumeAt = r.start + frac * r.len;
  seeking = false;
  updatePosition();
});

// swipe down to close the full player
(() => {
  const el = $('#now');
  let y0 = null, dy = 0;
  el.addEventListener('touchstart', (e) => { if (e.target.closest('#seek, .controls')) return; y0 = e.touches[0].clientY; dy = 0; el.style.transition = 'none'; }, { passive: true });
  el.addEventListener('touchmove', (e) => { if (y0 == null) return; dy = Math.max(0, e.touches[0].clientY - y0); el.style.transform = `translateY(${dy}px)`; }, { passive: true });
  el.addEventListener('touchend', () => { if (y0 == null) return; el.style.transition = ''; el.style.transform = ''; if (dy > 120) closeNow(); y0 = null; });
})();

/* ================= media session (lock screen / Control Center) ================= */
const blobToDataURL = (b) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(b); });
async function setMediaMeta(s) {
  if (!('mediaSession' in navigator)) return;
  let artwork = [{ src: new URL('icons/icon-512.png', location.href).href, sizes: '512x512', type: 'image/png' }];
  if (s.art) {
    try {
      let d = artData.get(s.id);
      if (!d) { d = await blobToDataURL(s.art); artData.set(s.id, d); }
      artwork = [{ src: d, sizes: '512x512', type: s.art.type || 'image/jpeg' }];
    } catch { /* keep default */ }
  }
  if (curId() !== s.id) return;
  navigator.mediaSession.metadata = new MediaMetadata({ title: s.title, artist: s.artist || '', album: s.album || '', artwork });
}
function updatePosition() {
  const ms = navigator.mediaSession;
  if (!ms?.setPositionState) return;
  if (!loadedId || !isFinite(audio.duration) || audio.duration <= 0) return;
  const r = rangeOf(songById(loadedId));
  if (!r.len) return;
  try { ms.setPositionState({ duration: r.len, playbackRate: audio.playbackRate || 1, position: clamp(audio.currentTime - r.start, 0, r.len) }); } catch { /* ignore */ }
}
if ('mediaSession' in navigator) {
  const h = (a, f) => { try { navigator.mediaSession.setActionHandler(a, f); } catch { /* unsupported */ } };
  h('play', () => toggle());
  h('pause', () => audio.pause());
  h('previoustrack', prev);
  h('nexttrack', () => next(false));
  h('seekto', (d) => { audio.currentTime = rangeOf(songById(loadedId)).start + d.seekTime; endedFor = null; updatePosition(); });
}

/* ================= audio events ================= */
let lastSave = 0;
let counted = false; // a play is counted once, at the halfway point
let endedFor = null; // guards against firing "end of trimmed song" twice
audio.addEventListener('play', () => { updatePlayState(); updatePosition(); });
audio.addEventListener('pause', () => { updatePlayState(); updatePosition(); saveSession(); });
audio.addEventListener('ended', () => { if (endedFor !== loadedId) next(true); });
audio.addEventListener('seeked', updatePosition);
audio.addEventListener('timeupdate', () => {
  const s = songById(loadedId);
  const end = rangeOf(s).end; // earlier than the file's end when trimmed or overstated
  if (end && (s.trimEnd || audio.duration > end + 1) && !audio.paused && audio.currentTime >= end - 0.05 && endedFor !== loadedId) {
    endedFor = loadedId;
    next(true);
    return;
  }
  updateProgress();
  checkSleep();
  if (!counted && s && !audio.paused) {
    const r = rangeOf(s);
    if (r.len && audio.currentTime - r.start >= r.len / 2) { counted = true; s.plays = (s.plays || 0) + 1; saveSong(s); }
  }
  const now = Date.now();
  if (now - lastSave > 5000) { lastSave = now; saveSession(); }
});
audio.addEventListener('loadedmetadata', () => {
  updatePosition();
  const s = songById(loadedId);
  if (s && !s.duration && isFinite(audio.duration)) { s.duration = audio.duration; saveSong(s); }
});
audio.addEventListener('error', () => {
  if (!loadedId || audio.src === SILENT) return;
  const s = songById(loadedId);
  toast(`Can't play “${s?.title || 'this file'}”. This format isn't supported on this device.`, 3500);
});

function saveSession() {
  local.set('session', { queue: P.queue, context: P.context, idx: P.idx, ctx: P.ctx, t: loadedId ? audio.currentTime || 0 : P.resumeAt || 0 });
}
function restoreSession() {
  const ss = local.get('session', null);
  if (!ss?.queue?.length) return;
  const ok = (id) => !!songById(id);
  const cur = ss.queue[ss.idx];
  P.queue = ss.queue.filter(ok);
  P.context = (ss.context || []).filter(ok);
  P.ctx = ss.ctx || '';
  P.idx = Math.max(0, P.queue.indexOf(cur));
  if (!P.queue.length) { P.idx = -1; return; }
  P.resumeAt = ok(cur) ? ss.t || 0 : 0;
}

/* ================= events ================= */
$('#file').addEventListener('change', (e) => {
  const files = [...e.target.files];
  e.target.value = '';
  if (files.length) importFiles(files);
});

document.addEventListener('click', (e) => {
  const tab = e.target.closest('[data-tab]');
  if (tab) {
    if (S.tab === tab.dataset.tab && !S.page) { window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
    S.tab = tab.dataset.tab; S.page = null; S.sel = null;
    render(); window.scrollTo(0, 0);
    return;
  }
  if (swiped) { swiped = false; return; }
  if (longPressed) { longPressed = false; return; }
  const el = e.target.closest('[data-action]');
  if (!el) return;
  const { action, id, ctx } = el.dataset;
  switch (action) {
    case 'import': $('#file').click(); break;
    case 'play': playFrom(ctx, id); break;
    case 'menu': songMenu(id, ctx); break;
    case 'select-start': startSelect(ctx); break;
    case 'select': toggleSelect(el); break;
    case 'select-all': selectAll(); break;
    case 'select-cancel': endSelect(); break;
    case 'bulk': bulkAction(el.dataset.bulk); break;
    case 'open': openPage(el.dataset.page); break;
    case 'lib-filter': S.libFilter = id; render(); break;
    case 'add':
      if (S.tab !== 'library') { $('#file').click(); break; }
      sheet({ title: 'Add', items: [
        { label: 'Import audio', icon: 'music', fn: () => $('#file').click() },
        { label: 'New playlist', icon: 'list', fn: () => newPlaylistForm(null) },
      ] });
      break;
    case 'hero-play':
      if (ctx === P.ctx && loadedId) toggle(); else playFrom(ctx, null);
      break;
    case 'queue': showQueue(); break;
    case 'like-mini': if (curId()) toggleLike(curId()); break;
    case 'speed': speedSheet(); break;
    case 'sleep': sleepSheet(); break;
    case 'toggle': toggle(); break;
    case 'next': next(false); break;
    case 'prev': prev(); break;
    case 'shuffle': toggleShuffle(); break;
    case 'repeat': cycleRepeat(); break;
    case 'open-now': openNow(); break;
    case 'close-now': closeNow(); break;
    case 'like-current': if (curId()) toggleLike(curId()); break;
    case 'now-menu': {
      const cid = curId();
      if (!cid) break;
      const s = songById(cid);
      sheet({
        title: s.title, subtitle: s.artist, art: s,
        items: [
          { label: 'Up next', icon: 'queue', fn: showQueue },
          { label: 'Add to playlist…', icon: 'list', fn: () => pickPlaylist([cid]) },
          { label: 'Share / save file…', icon: 'share', fn: () => shareSongs([cid]) },
          { label: isTrimmed(s) ? 'Edit trim…' : 'Trim…', icon: 'scissors', fn: () => trimEditor(cid) },
          { label: 'Edit info…', icon: 'edit', fn: () => editSong(cid) },
        ],
      });
      break;
    }
    case 'sort':
      sheet({
        title: 'Sort by',
        items: Object.entries(SORT_LABEL).map(([k, label]) => ({ label, icon: S.sort === k ? 'check' : '', fn: () => { S.sort = k; local.set('sort', k); render(); } })),
      });
      break;
    case 'new-playlist': newPlaylistForm(null); break;
    case 'back': S.page = null; S.sel = null; render(); window.scrollTo(0, 0); break;
    case 'pl-menu': playlistMenu(id); break;
    case 'pl-add': addSongsSheet(id); break;
    case 'install-close': $('#install').classList.add('hidden'); local.set('installDismissed', true); break;
  }
});

/* ================= swipe the mini player ================= */
let swiped = false;
(() => {
  const el = $('#mini');
  let x0 = null;
  el.addEventListener('pointerdown', (e) => { swiped = false; x0 = e.clientX; });
  el.addEventListener('pointerup', (e) => {
    if (x0 == null) return;
    const dx = e.clientX - x0;
    x0 = null;
    if (Math.abs(dx) < 60) return;
    swiped = true;
    if (dx < 0) next(false); else prev();
  });
  el.addEventListener('pointercancel', () => { x0 = null; });
})();

/* ================= long press to select ================= */
let longPressed = false;
(() => {
  let timer = 0, x = 0, y = 0;
  const cancel = () => clearTimeout(timer);
  document.addEventListener('pointerdown', (e) => {
    longPressed = false;
    cancel();
    const row = e.target.closest('.row.song');
    if (!row || S.sel || e.button || e.target.closest('button')) return;
    x = e.clientX; y = e.clientY;
    timer = setTimeout(() => {
      longPressed = true;
      navigator.vibrate?.(15);
      startSelect(row.dataset.ctx, row.dataset.id);
    }, 500);
  });
  document.addEventListener('pointermove', (e) => { if (Math.hypot(e.clientX - x, e.clientY - y) > 10) cancel(); });
  document.addEventListener('pointerup', cancel);
  document.addEventListener('pointercancel', cancel);
  window.addEventListener('scroll', cancel, { passive: true });
  document.addEventListener('contextmenu', (e) => { if (e.target.closest('.row.song')) e.preventDefault(); });
})();
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  if (!$('#sheet').classList.contains('hidden')) closeSheet();
  else endSelect();
});

/* ================= boot ================= */
async function boot() {
  document.querySelectorAll('[data-icon]').forEach((el) => { el.innerHTML = icon(el.dataset.icon); });
  try {
    [S.songs, S.playlists] = await Promise.all([db.all('songs'), db.all('playlists')]);
  } catch (e) {
    console.error(e);
    toast('Could not open storage on this device', 5000);
  }
  S.playlists.sort((a, b) => a.createdAt - b.createdAt);
  restoreSession();
  render();
  updateNowPlaying();
  updatePlayState();
  updateModes();
  applySpeed();
  updateExtras();
  repairDurations();

  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const standalone = navigator.standalone || matchMedia('(display-mode: standalone)').matches;
  if (isIOS && !standalone && !local.get('installDismissed', false)) $('#install').classList.remove('hidden');

  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    navigator.serviceWorker.register('sw.js').catch((e) => console.warn('SW failed', e));
  }
}
boot();
