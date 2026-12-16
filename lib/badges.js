const API = 'https://discord.com/api/v9';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';
const HOUSES = { bravery: 1, brilliance: 2, balance: 3 };

// Equip or leave a HypeSquad house (same call the Discord website makes)
async function setHouse(token, key) {
  const leave = key === 'leave';
  if (!leave && !HOUSES[key]) return { ok: false, error: 'Unknown house.' };
  try {
    const r = await fetch(`${API}/hypesquad/online`, {
      method: leave ? 'DELETE' : 'POST',
      headers: { Authorization: token, 'Content-Type': 'application/json', 'User-Agent': UA },
      body: leave ? undefined : JSON.stringify({ house_id: HOUSES[key] }),
    });
    if (r.status === 204 || r.status === 200) return { ok: true };
    let detail = '';
    try {
      const j = await r.json();
      if (j.captcha_key) return { ok: false, error: 'Discord asked for a captcha. Try again later, or set the house once from the Discord website.' };
      detail = j.message ? `: ${j.message}` : '';
    } catch {}
    if (r.status === 401) return { ok: false, error: 'Your token is no longer valid. Unlink and link it again.' };
    if (r.status === 429) return { ok: false, error: 'Discord is rate limiting this action. Try again in a minute.' };
    return { ok: false, error: `Discord rejected the request (${r.status})${detail}` };
  } catch (e) {
    return { ok: false, error: 'Could not reach Discord. Try again.' };
  }
}

// Current badges shown on the user's own profile
async function profileBadges(token, userId) {
  try {
    const r = await fetch(`${API}/users/${userId}/profile?with_mutual_guilds=false&with_mutual_friends_count=false`, {
      headers: { Authorization: token, 'User-Agent': UA },
    });
    if (!r.ok) return null;
    const j = await r.json();
    return (j.badges || []).map(b => b.description || b.id).filter(Boolean);
  } catch { return null; }
}

module.exports = { setHouse, profileBadges, HOUSES };
