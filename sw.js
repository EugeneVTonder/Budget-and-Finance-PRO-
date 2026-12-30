/* Budget and Finance PRO: offline support.
   Keep this file in the same folder as index.html.
   It only stores the app page and its fonts. Your entries are never stored or sent from here.
   The app always tries GitHub first, so a new index.html shows up the next time you open it with signal. */
const PREFIX = 'budget-pro-';
const CACHE = PREFIX + 'v1';
const PAGE = new URL('./', self.location).href;
const FONT_CSS = 'https://fonts.googleapis.com/css2?family=Sora:wght@400;500;600;700;800&family=IBM+Plex+Mono:wght@400;500;600;700&display=swap';
const WAIT_MS = 4000; // use the saved copy if GitHub takes longer than this

async function saveFonts(){
  const cache = await caches.open(CACHE);
  const res = await fetch(FONT_CSS);
  if(!res.ok) return;
  await cache.put(FONT_CSS, res.clone());
  const css = await res.text();
  const latin = css.split('/* ').filter(b=> b.startsWith('latin */')).join('') || css;
  const urls = [...new Set([...latin.matchAll(/url\((https:[^)]+)\)/g)].map(m=>m[1]))];
  await Promise.all(urls.map(async u=>{ const f = await fetch(u); if(f.ok) await cache.put(u, f); }));
}
async function fetchPage(){
  const res = await fetch(PAGE, { cache:'no-cache' });
  if(!res.ok) throw new Error('Page returned ' + res.status);
  const cache = await caches.open(CACHE);
  await cache.put(PAGE, res.clone());
  return res;
}
self.addEventListener('install', e=>{
  self.skipWaiting();
  // The page must save for offline mode to work. Fonts are a bonus.
  e.waitUntil(Promise.all([fetchPage(), saveFonts().catch(()=>{})]));
});
self.addEventListener('activate', e=>{
  // Only tidy this app's own old copies, because other GitHub Pages projects share the same storage
  e.waitUntil(caches.keys()
    .then(keys=> Promise.all(keys.filter(k=> k.startsWith(PREFIX) && k!==CACHE).map(k=> caches.delete(k))))
    .then(()=> self.clients.claim()));
});
self.addEventListener('fetch', e=>{
  const req = e.request;
  if(req.method !== 'GET') return;
  const url = new URL(req.url);
  const here = url.origin + url.pathname;
  if(req.mode === 'navigate' && (here === PAGE || here === PAGE + 'index.html')){
    const fresh = fetchPage();
    e.waitUntil(fresh.catch(()=>{}));
    e.respondWith((async ()=>{
      const saved = await caches.match(PAGE, { cacheName:CACHE });
      if(!saved) return fresh.catch(()=> fetch(req));
      const slow = new Promise(r=> setTimeout(()=> r(saved), WAIT_MS));
      return Promise.race([fresh.catch(()=> saved), slow]);
    })());
    return;
  }
  if(url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com'){
    e.respondWith((async ()=>{
      const saved = await caches.match(req, { cacheName:CACHE, ignoreVary:true });
      if(saved) return saved;
      const res = await fetch(req);
      if(res.ok){ const c = await caches.open(CACHE); await c.put(req, res.clone()); }
      return res;
    })());
  }
});
