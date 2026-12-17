const { headers } = require('./badges');
const API = 'https://discord.com/api/v9';

function normalize(q) {
  const c = q.config || {};
  const m = c.messages || {};
  const us = q.user_status || {};
  const rewards = ((c.rewards_config && c.rewards_config.rewards) || [])
    .map(r => (r.messages && (r.messages.name || r.messages.name_with_article)) || r.name || '')
    .filter(Boolean);
  let status = 'Not started';
  if (us.claimed_at) status = 'Claimed';
  else if (us.completed_at) status = 'Completed';
  else if (us.enrolled_at) status = 'In progress';
  const exp = c.expires_at ? Math.floor(Date.parse(c.expires_at) / 1000) : null;
  return {
    name: String(m.quest_name || m.game_title || 'Quest').slice(0, 100),
    game: String(m.game_title || '').slice(0, 60),
    rewards: rewards.slice(0, 2).map(x => String(x).slice(0, 60)),
    status,
    expires: exp && !Number.isNaN(exp) ? exp : null,
  };
}

// Read-only: lists the quests Discord shows on the user's own account
async function listQuests(token) {
  try {
    const r = await fetch(`${API}/quests/@me`, { headers: headers(token) });
    if (r.status === 401) return { error: 'Your token is no longer valid. Unlink and link it again.' };
    if (r.status === 403) return { error: 'Discord blocked this request from the bot server (403).' };
    if (r.status === 404) return { error: 'Quests are not available on your account right now.' };
    if (!r.ok) return { error: `Discord rejected the request (${r.status}).` };
    const j = await r.json();
    const arr = Array.isArray(j) ? j : (j.quests || []);
    const now = Date.now() / 1000;
    return { quests: arr.map(normalize).filter(q => !q.expires || q.expires > now) };
  } catch {
    return { error: 'Could not reach Discord. Try again.' };
  }
}

module.exports = { listQuests };
