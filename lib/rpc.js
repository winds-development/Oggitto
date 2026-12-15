const art = require('./art');

const TYPES = { playing: 0, streaming: 1, listening: 2, watching: 3, custom: 4, competing: 5 };

const DEFAULT_CFG = {
  type: 'competing', name: '', details: '', state: '', url: '', domain: '',
  app_id: '', large_image: '', large_text: '', small_image: '', small_text: '',
  b1l: '', b1u: '', b2l: '', b2u: '',
  timer: 'elapsed', party: '', status: 'dnd', device: 'desktop', custom: '',
};

const cache = new Map();

async function ext(appId, url, token) {
  if (!url) return undefined;
  if (!/^https?:\/\//i.test(url)) return url; // asset key or mp: path
  const k = appId + url;
  if (cache.has(k)) return cache.get(k);
  try {
    const r = await fetch(`https://discord.com/api/v9/applications/${appId}/external-assets`, {
      method: 'POST',
      headers: { Authorization: token, 'Content-Type': 'application/json' },
      body: JSON.stringify({ urls: [url] }),
    });
    const j = await r.json();
    const p = j && j[0] && j[0].external_asset_path;
    if (p) { cache.set(k, 'mp:' + p); return 'mp:' + p; }
  } catch {}
  return undefined;
}

async function buildPresence(cfgIn, token, startAt) {
  const cfg = { ...DEFAULT_CFG, ...cfgIn };
  const start = startAt || Date.now();
  const acts = [];
  const type = TYPES[cfg.type] ?? 0;

  if (cfg.custom && type !== 4) {
    acts.push({ name: 'Custom Status', type: 4, state: cfg.custom.slice(0, 128) });
  }

  if (type === 4) {
    acts.push({ name: 'Custom Status', type: 4, state: (cfg.name || cfg.state || '').slice(0, 128) });
  } else {
    const o = { name: cfg.name || 'Discord', type };
    if (cfg.details) o.details = cfg.details;
    if (cfg.state) o.state = cfg.state;
    if (type === 1) o.url = cfg.url || 'https://twitch.tv/discord';

    const t = String(cfg.timer);
    if (t === 'elapsed') o.timestamps = { start };
    else if (/^\d+$/.test(t)) o.timestamps = { end: start + Number(t) * 60000 };

    const m = /^(\d+)\s*\/\s*(\d+)$/.exec(cfg.party || '');
    if (m) o.party = { id: 'party-' + start, size: [Number(m[1]), Number(m[2])] };

    const buttons = [[cfg.b1l, cfg.b1u], [cfg.b2l, cfg.b2u]].filter(([l, u]) => l && u);

    // artwork: user's own image wins, otherwise match by name automatically
    let appId = cfg.app_id || '';
    let large = cfg.large_image;
    const small = cfg.small_image;
    if (!large && !appId && cfg.name) {
      const a = await art.lookup(cfg.name, cfg.domain);
      if (a) { appId = a.appId; large = a.image; }
    }
    const useApp = appId || process.env.DEFAULT_APP_ID || '';

    if (useApp && (appId || large || small || buttons.length)) o.application_id = useApp;
    if (useApp && (large || small)) {
      const assets = {};
      const li = await ext(useApp, large, token);
      const si = await ext(useApp, small, token);
      if (li) { assets.large_image = li; if (cfg.large_text) assets.large_text = cfg.large_text; }
      if (si) { assets.small_image = si; if (cfg.small_text) assets.small_text = cfg.small_text; }
      if (Object.keys(assets).length) o.assets = assets;
    }
    if (useApp && buttons.length) {
      o.buttons = buttons.map(b => b[0].slice(0, 32));
      o.metadata = { button_urls: buttons.map(b => b[1]) };
    }
    acts.push(o);
  }
  return { since: null, activities: acts, status: cfg.status || 'online', afk: false };
}

module.exports = { TYPES, DEFAULT_CFG, buildPresence };
