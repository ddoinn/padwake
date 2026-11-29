// What Control Center knows before it first opens, kept from boot (Home imports this module):
// - notifications: games added, from `library` events (plus the last three days' additions at start, without toasts)
// - the running session, from `game` events, and whether the app just woke over it after Guide (`over`)
// - the toasts: "<game> / Was added to your library." and "Ready to play." when the app shows over a game that came up;
//   "System Software" when an update is ready, and after the app was updated; the session recap as a game ends; and
//   on the first Home of a new month, "Your October recap is ready." (row B4)
// Control Center reads `notices`, `session` and `takeOver()`.

import { host } from '../host.js';
import { toast } from './toast.js';
import { playSound } from '../input/input.js';
import { newlyEarned, tierName, TIER_COLOR } from '../journal/trophies.js';
import { due, build } from '../journal/recaps.js';

const DAY = 864e5;
export const notices = [];                 // newest first: {id, name, tile, at}
export const session = { id: null, kind: null, over: null, still: null };
const listeners = new Set();
export const onNotices = fn => (listeners.add(fn), () => listeners.delete(fn));

let known = null; // library ids seen so far; null until the first list

function seen(list) {
  known = new Set(list.map(g => g.id));
  const recent = list.filter(g => g.addedAt && Date.now() - g.addedAt < 3 * DAY).sort((a, b) => b.addedAt - a.addedAt);
  for (const g of recent.slice(0, 6)) notices.push({ id: g.id, name: g.name, tile: g.art?.tile ?? null, at: g.addedAt });
}

function added(list = []) {
  if (!known) return seen(list);
  const added = list.filter(g => !known.has(g.id));
  known = new Set(list.map(g => g.id));
  if (!added.length) return;
  for (const g of added) notices.unshift({ id: g.id, name: g.name, tile: g.art?.tile ?? null, at: Date.now() });
  notices.splice(20);
  if (added.length <= 2) {
    for (const g of added) toast({ title: g.name, message: 'Was added to your library.', icon: g.art?.tile ? host.fileUrl(g.art.tile) : 'glyph:library' });
  } else {
    toast({ title: 'Game Library', message: `${added.length} games were added.`, icon: 'glyph:library' });
  }
  listeners.forEach(fn => fn());
}

// The session recap, back on Home: how long it was (the host's own count; under a minute isn't a session), the trophies
// it earned (journal/trophies.js), then the achievements it added, as the host reads them just after a game ends. Only
// what the game's files say: with no count from before the session, a first read of old unlocks isn't "new". Nothing
// over the next game's launch screen.
const RECAP_MIN_SEC = 60;
const RECAP_AFTER_MS = 900;     // Home's return motion has settled
const RECAP_READ_MS = 30000;    // the read may ask the network once; later changes aren't this session's
let recap = null;               // {id, before, numbers, until}: the session being watched for its achievements

export function playedFor(sec) {
  const min = Math.round(sec / 60), h = Math.floor(min / 60), m = min % 60;
  return `You played for ${h ? `${h} h${m ? ` ${m} min` : ''}` : `${min} min`}.`;
}

function recapToast(g, message) {
  toast({ title: g?.name ?? recap?.id, message, icon: g?.art?.tile ? host.fileUrl(g.art.tile) : null });
}

function recapPlayed(id, played, numbers) {
  const after = { playtimeSec: numbers.playtimeSec + played, sessions: numbers.sessions + 1 };
  setTimeout(() => {
    if (session.id) return;
    const g = gameById(id);
    if (played >= RECAP_MIN_SEC) recapToast(g, playedFor(played));
    for (const t of newlyEarned(numbers, after)) {
      toast({ title: g?.name ?? id, message: `${tierName(t)} trophy: ${t.name}.`, icon: 'glyph:trophy', color: TIER_COLOR[t.tier],
        trophy: t.tier, onShow: () => playSound(`trophy-${t.tier}`) });
    }
  }, RECAP_AFTER_MS);
}

function recapAchievements() {
  if (!recap) return;
  if (performance.now() > recap.until) { recap = null; return; }
  const g = gameById(recap.id), n = (g?.achievements?.unlocked ?? 0) - (recap.before ?? Infinity);
  if (n > 0) {
    recapToast(g, n === 1 ? '1 new achievement.' : `${n} new achievements.`);
    recap = null;
  }
}

function game({ id, kind, state, show, played, failed }) {
  if (state === 'launching' || state === 'running') {
    Object.assign(session, { id, kind });
    // once per session (it gets both events); a recap left from this game's last session starts over
    if (kind === 'game' && !(recap?.id === id && recap.until === Infinity)) {
      const g = gameById(id);
      recap = { id, before: g?.achievements?.unlocked ?? null, numbers: { playtimeSec: g?.playtimeSec ?? 0, sessions: g?.sessions ?? 0 }, until: Infinity };
    }
  }
  if (state === 'over') {
    session.over = { show, at: performance.now(), wall: Date.now() };
    // Control Center over the game: fetch the still now (the host sends this before the window shows): half size
    // first, then full size
    session.still = show === 'control-center' ? still('small') : null;
    // the full size only once the window is up and Control Center has opened: 8 MB queued ahead of over_ready would
    // hold the window back
    const staged = session.still?.then(preStill);
    session.stillFull = staged?.then(() => new Promise(r => setTimeout(r, 300))).then(() => still('full')) ?? null;
  }
  if (state === 'ready' && document.visibilityState === 'visible') {
    // the app shows over the game as it came up (with the app asleep, the host shows this toast in its own window)
    const g = kind === 'media' ? library.media.find(m => m.id === id) : gameById(id);
    toast({ title: g?.name ?? id, message: 'Ready to play.', icon: g?.art?.tile ? host.fileUrl(g.art.tile) : null });
  }
  if (state === 'exited') {
    dropPreStill();
    Object.assign(session, { id: null, kind: null, over: null, still: null, stillFull: null });
    // a game that closed right away (`failed`) recorded nothing: no time, no trophies to tell
    if (kind === 'game' && played != null && !failed && recap?.id === id) {
      recap.until = performance.now() + RECAP_READ_MS;
      recapPlayed(id, played, recap.numbers);
      recapAchievements(); // its read may have finished before this event
    } else if (recap?.id === id) recap = null;
  }
}

// the library as last sent, and the Media entries (row A12: {id, name, art}), for Control Center (it may open before
// its own list call returns)
export const library = { games: [], media: [] };
const mediaList = () => host.media?.list?.().then(list => { library.media = list ?? []; }).catch(() => {});
const gameById = id => library.games.find(g => g.id === id);

// the still the host took as Guide was pressed, as an object URL (null without one)
async function still(size) {
  try {
    const buf = await host.games.backdrop(size);
    if (size === 'small') session.stillFetched = Date.now();
    return buf ? URL.createObjectURL(new Blob([buf], { type: buf.type || 'image/bmp' })) : null;
  } catch {
    return null;
  }
}

// The window is still hidden: decode the still and put it on the stage above every screen, then tell the host it may
// show the window. Its first frame is then the game, not black; Control Center adopts this image as it opens.
async function preStill(url) {
  dropPreStill();
  if (url) {
    const img = Object.assign(new Image(), { src: url, alt: '' });
    await img.decode().catch(() => {});
    img.className = 'pre-still';
    img.style.cssText = 'position:absolute;left:0;top:0;width:1920px;height:1080px;object-fit:fill;z-index:30';
    document.getElementById('stage')?.append(img);
    session.preStill = img;
    session.preStillAt = Date.now();
    // if Control Center never takes it, it must not cover the screen
    setTimeout(() => { if (session.preStill === img) dropPreStill(); }, 2000);
  }
  await host.games.overReady?.().catch(() => {});
}

export function dropPreStill() {
  session.preStill?.remove();
  session.preStill = null;
}

/// The pending "Guide over the game" for Control Center, once: {show, at, still, full} (still and full: Promises of an
/// object URL or null) or null.
export function takeOver() {
  const o = session.over;
  session.over = null;
  if (!o || o.show !== 'control-center' || performance.now() - o.at > 3000) return null;
  return { ...o, still: session.still ?? Promise.resolve(null), full: session.stillFull ?? Promise.resolve(null) };
}

// Control Center loads on first use; over a game that first use is the Guide press itself, so its module and styles
// are loaded ahead: soon after boot, and again as a game launches (the page sleeps right after)
let warmed = false;
function warm() {
  if (warmed) return;
  warmed = true;
  const href = './control-center/control-center.css';
  if (![...document.styleSheets].some(s => s.href?.endsWith('/control-center/control-center.css'))) {
    document.head.append(Object.assign(document.createElement('link'), { rel: 'stylesheet', href }));
  }
  import('./control-center.js').catch(() => { warmed = false; });
}
setTimeout(warm, 3000);
host.on('game', ({ state }) => { if (state === 'launching') warm(); });

// Control Center's first open over a game rasters its layers for the first time, and the GPU process compiles the
// shader programs for them (the cards, the scrims): 250–330 ms with every frame held, so the first Guide tap after a
// start showed the bar at ≈650 ms instead of ≈300 (row A7; Chromium trace: RasterDecoderImpl::DoEndRasterCHROMIUM
// waiting on ANGLE's shader compiles). The programs stay compiled for the life of the GPU process.
// Home's launch transition calls this while the screen holds still (the UI is out, the art waits for the launch screen):
// Control Center draws at a hair's opacity exactly as it will over this game (its card, the notifications, the
// scrims), held until its frames run smooth again, so the raster and the compiles are done. Once per kind of card
// (with or without art) per start. Resolves when it is popped.
const warmedCards = new Set();
const WARM_MAX = 1500; // ms a launch waits at most for the warm-up
export function warmControlCenter(app, g) {
  const key = `${!!(g?.art?.background ?? g?.art?.tile)}|${!!g?.art?.tile}|${!!notices[0]?.tile}`;
  if (!g || warmedCards.has(key) || app.top?.id !== 'home') return Promise.resolve();
  warmedCards.add(key);
  const warmed = app.push('control-center', { warm: { id: g.id, kind: 'game' } })
    .then(() => new Promise(done => {
      // at least 6 frames (the raster runs 2–4 frames in), then 3 in a row under 24 ms; 40 frames at most
      let n = 0, smooth = 0, last = performance.now();
      const frame = t => {
        smooth = t - last < 24 ? smooth + 1 : 0;
        last = t;
        if ((++n >= 6 && smooth >= 3) || n >= 40) done();
        else requestAnimationFrame(frame);
      };
      requestAnimationFrame(frame);
    }));
  // it's for looks, and the game waits on it: never longer than WARM_MAX. A page the browser treats as hidden gets no
  // frames (a headless probe with the display asleep never launched); the warm screen goes either way (finally).
  return Promise.race([warmed, new Promise(done => setTimeout(done, WARM_MAX))])
    .catch(() => warmedCards.delete(key))
    .finally(() => { if (app.top?.id === 'control-center' && app.top.el.classList.contains('warm')) app.pop(); });
}

// updates (cloud area): a toast once a new version has downloaded, and on the first start after an update. Both wait
// for the first Home (onHome, below): Home loads under the start screen, and a toast over "Press any button" would be
// gone before anyone looked. "Updated to" used to play 1.5 s into the start, under it, so nobody saw it.
let homeShown;
const firstHome = new Promise(done => { homeShown = done; });
const ready = u => firstHome.then(() => toast({ title: 'System Software', message: `Version ${u.latest} is ready to install.`, icon: 'glyph:update' }));
let updateState = null;
host.on('update', u => {
  if (u.state === 'ready' && updateState !== 'ready') ready(u);
  updateState = u.state;
});
// (a start installs a waiting update, so one that is ready now came in while the app was starting: toast it too)
host.cloud?.update().then(u => {
  const was = updateState;
  updateState = u.state;
  if (u.updatedFrom) firstHome.then(() => toast({ title: 'System Software', message: `Updated to version ${u.current}.`, icon: 'glyph:update' }));
  else if (u.state === 'ready' && was !== 'ready') ready(u);
}).catch(() => {});

host.on('library', list => { library.games = list ?? []; added(library.games); recapAchievements(); });
host.on('game', game);
host.on('game', ({ kind, state }) => { if (kind === 'media' && state === 'launching') mediaList(); });
mediaList();
host.library.list().then(list => { if (!known) { library.games = list ?? []; seen(library.games); } }).catch(() => {});
host.games.session?.().then(s => { if (s && !session.id) Object.assign(session, { id: s.id, kind: s.kind }); }).catch(() => {});

// Row B4: on the first Home of a new month, "Your October recap is ready." (on 1 January the year's too), once for each
// user: the month told is kept in the page's storage (`recap.noticed.<user>`). A month with no sessions gets none.
// Checked after the start screen, on a user switch, when the app comes back over a game, and at the turn of the month.
let recapCheck = Promise.resolve(), homeSeen = false;
function recapNotice() {
  if (!homeSeen) return recapCheck;
  recapCheck = recapCheck.then(async () => {
    const [users, log] = await Promise.all([host.users.list(), host.library.recap()]);
    const user = users?.current;
    if (!user) return;
    const key = `recap.noticed.${user}`, d = due(log);
    let told = null;
    try { told = localStorage.getItem(key); } catch {}
    if (told === d.key) return;
    try { localStorage.setItem(key, d.key); } catch {}
    // its icon: the period's most played game's tile, as the session recap's
    for (const p of [d.month, d.year].filter(Boolean)) {
      const tile = gameById(build(p, log).topGames[0]?.id)?.art?.tile;
      toast({ title: 'Recap', message: `Your ${p.name} recap is ready.`, icon: tile ? host.fileUrl(tile) : null });
    }
  }).catch(e => console.warn('recap notice', e));
  return recapCheck;
}
function nextMonth() {
  const d = new Date(Date.now());
  const ms = new Date(d.getFullYear(), d.getMonth() + 1, 1).getTime() - Date.now() + 1000;
  setTimeout(() => { recapNotice(); nextMonth(); }, Math.min(ms, 2 ** 31 - 1));
}
// "the first Home": Home on screen after the start screen came and went. At boot Home is put on before the start screen
// goes over it (start.js), so "start screen not on" alone is true for a moment and the toast would play under it. No
// start screen this time (a restart mid-sitting, or a ?scene= boot): Home is enough.
function onHome(fn) {
  const start = () => document.getElementById('screen-start');
  host.startup.info().then(i => !!i?.restarted, () => false).then(restarted => {
    let seen = restarted || !start();
    const check = () => {
      if (start()?.classList.contains('on')) seen = true;
      if (!seen || start()?.classList.contains('on') || !document.getElementById('screen-home')?.classList.contains('on')) return false;
      watch.disconnect();
      fn();
      return true;
    };
    const watch = new MutationObserver(check);
    if (!check()) watch.observe(document.getElementById('stage'), { attributes: true, attributeFilter: ['class'], subtree: true, childList: true });
  });
}
onHome(() => { homeSeen = true; homeShown(); recapNotice(); nextMonth(); });
host.on('users', () => recapNotice());
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') recapNotice(); });
export const checkRecapNotice = recapNotice; // tests
