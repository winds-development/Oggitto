// Only members of one server who hold one role may use the bot.
// Uses a REST member fetch, so the privileged Server Members intent is NOT needed.
function createAccess(client, guildId, roleId) {
  const cache = new Map();
  let warned = false;
  return async function hasAccess(uid, force = false) {
    const hit = cache.get(uid);
    if (!force && hit && Date.now() - hit.at < 60000) return hit.ok;
    let ok = false;
    try {
      const guild = client.guilds.cache.get(guildId) || (await client.guilds.fetch(guildId));
      const member = await guild.members.fetch(uid);
      ok = member.roles.cache.has(roleId);
    } catch (e) {
      if (e && (e.code === 10007 || e.code === 10013)) {
        ok = false; // not in the server
      } else {
        if (!warned) {
          warned = true;
          console.error('Access check failed. Is the bot added to the required server?', e && e.message);
        }
        if (hit) return hit.ok; // transient error, keep last known result
        ok = false;
      }
    }
    cache.set(uid, { ok, at: Date.now() });
    return ok;
  };
}

module.exports = { createAccess };
