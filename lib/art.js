// Finds artwork for a preset/activity name.
// 1) Discord's public "detectable applications" list (real game/app ids + icons)
// 2) fallback: website favicon (needs an application id to upload as external asset)

const norm = s => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
const fav = d => `https://www.google.com/s2/favicons?domain=${d}&sz=256`;

// apps Discord does not list
const HARD = {
  grandtheftautovi: { id: '1445160676522856458', icon: null },
};

let byName = new Map();
let loadedAt = 0;
const cache = new Map();

async function load() {
  if (byName.size && Date.now() - loadedAt < 6 * 3600 * 1000) return;
  try {
    const r = await fetch('https://discord.com/api/v10/applications/detectable');
    const list = await r.json();
    const m = new Map();
    for (const a of list) {
      const slim = { id: a.id, icon: a.icon || null };
      for (const n of [a.name, ...(a.aliases || [])]) {
        const k = norm(n);
        if (k && !m.has(k)) m.set(k, slim);
      }
    }
    byName = m;
    loadedAt = Date.now();
  } catch (e) {
    console.log('Detectable apps list failed:', e.message);
  }
}

function find(name) {
  const k = norm(name);
  if (!k) return null;
  if (byName.has(k)) return byName.get(k);
  if (HARD[k]) return HARD[k];
  if (k.length >= 6) for (const [n, a] of byName) if (n.startsWith(k)) return a;
  return null;
}

async function lookup(name, domain) {
  const key = norm(name) + '|' + (domain || '');
  if (cache.has(key)) return cache.get(key);
  await load();
  const hit = find(name);
  let res = null;
  if (hit) {
    const icon = hit.icon ? `https://cdn.discordapp.com/app-icons/${hit.id}/${hit.icon}.png?size=512` : (domain ? fav(domain) : '');
    res = { appId: hit.id, image: icon };
  } else if (domain) {
    res = { appId: '', image: fav(domain) };
  }
  if (res) cache.set(key, res);
  return res;
}

module.exports = { lookup, norm };
