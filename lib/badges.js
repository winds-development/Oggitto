const API = 'https://discord.com/api/v9';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';
const HOUSES = { bravery: 1, brilliance: 2, balance: 3 };
// public_flags bits that Discord sets for each HypeSquad house
const FLAGS = { bravery: 1 << 6, brilliance: 1 << 7, balance: 1 << 8 };
const ALL_HOUSE_FLAGS = FLAGS.bravery | FLAGS.brilliance | FLAGS.balance;

const SUPER = Buffer.from(JSON.stringify({
  os: 'Windows', browser: 'Chrome', device: '', system_locale: 'en-US',
  browser_user_agent: UA, browser_version: '124.0.0.0', os_version: '10',
  referrer: '', referring_domain: '', referrer_current: '', referring_domain_current: '',
  release_channel: 'stable', client_build_number: 300000, client_event_source: null,
})).toString('base64');

// look like the Discord web client
const headers = token => ({
  Authorization: token,
  'Content-Type': 'application/json',
  'User-Agent': UA,
  'X-Super-Properties': SUPER,
  'X-Discord-Locale': 'en-US',
  Origin: 'https://discord.com',
  Referer: 'https://discord.com/channels/@me',
  Accept: '*/*',
  'Accept-Language': 'en-US,en;q=0.9',
});

const sleep = ms => new Promise(r => setTimeout(r, ms));

async function publicFlags(token) {
  try {
    const r = await fetch(`${API}/users/@me`, { headers: headers(token) });
    if (!r.ok) return null;
    const j = await r.json();
    return j.public_flags || 0;
  } catch { return null; }
}

// Equip or leave a HypeSquad house, then confirm it on the account
async function setHouse(token, key) {
  const leave = key === 'leave';
  if (!leave && !HOUSES[key]) return { ok: false, error: 'Unknown house.' };
  try {
    const r = await fetch(`${API}/hypesquad/online`, {
      method: leave ? 'DELETE' : 'POST',
      headers: headers(token),
      body: leave ? undefined : JSON.stringify({ house_id: HOUSES[key] }),
    });
    if (r.status === 204 || r.status === 200) {
      await sleep(1200);
      const f = await publicFlags(token);
      let verified = null;
      if (f !== null) verified = leave ? (f & ALL_HOUSE_FLAGS) === 0 : (f & FLAGS[key]) !== 0;
      return { ok: true, verified };
    }
    let detail = '';
    try {
      const j = await r.json();
      if (j && j.captcha_key) return { ok: false, error: 'Discord asked for a captcha (it often does this for requests coming from a hosting server). Try again later or use the HypeSquad quiz on the Discord website.' };
      if (j && j.message) detail = `: ${String(j.message).slice(0, 120)}`;
    } catch {}
    if (r.status === 405 || r.status === 404) return { ok: false, error: `Discord has closed the HypeSquad endpoint (${r.status}), so this badge can no longer be set from outside the Discord app. This is on Discord's side, not the bot.` };
    if (r.status === 401) return { ok: false, error: 'Your token is no longer valid. Unlink and link it again.' };
    if (r.status === 403) return { ok: false, error: `Discord blocked this request (403)${detail}. This usually means the bot server's IP is blocked by Discord. Use the HypeSquad quiz on the Discord website instead.` };
    if (r.status === 429) return { ok: false, error: 'Discord is rate limiting this action. Try again in a minute.' };
    return { ok: false, error: `Discord rejected the request (${r.status})${detail}` };
  } catch {
    return { ok: false, error: 'Could not reach Discord. Try again.' };
  }
}

// Current badges shown on the user's own profile
async function profileBadges(token, userId) {
  try {
    const r = await fetch(`${API}/users/${userId}/profile?with_mutual_guilds=false&with_mutual_friends_count=false`, {
      headers: headers(token),
    });
    if (!r.ok) return null;
    const j = await r.json();
    return (j.badges || []).map(b => b.description || b.id).filter(Boolean);
  } catch { return null; }
}

module.exports = { setHouse, profileBadges, HOUSES, headers };
