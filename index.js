const http = require('http');
const { Client, GatewayIntentBits, Partials, Events, SlashCommandBuilder, ActivityType } = require('discord.js');
const store = require('./lib/store');
const manager = require('./lib/manager');
const ui = require('./lib/ui');
const PRESETS = require('./lib/presets');
const { DEFAULT_CFG } = require('./lib/rpc');
const { enc, dec } = require('./lib/crypto');
const badges = require('./lib/badges');
const quests = require('./lib/quests');
const { createAccess } = require('./lib/access');

const BOT_TOKEN = process.env.BOT_TOKEN;
const PREFIX = process.env.PREFIX || '>';
const ALLOWED = (process.env.ALLOWED_USER_IDS || '').split(',').map(s => s.trim()).filter(Boolean);
const EPHEMERAL = 64;
const GUILD_ID = process.env.ALLOWED_GUILD_ID || '1460938919259672702';
const ROLE_ID = process.env.ALLOWED_ROLE_ID || '1582659153233707078';
const hypeCd = new Map();
const KNOWN = new Set(['rpc', 'panel', 'dashboard', 'link', 'status', 'presets', 'custom', 'studio', 'profiles', 'start', 'stop', 'unlink', 'help', 'badge', 'badges', 'quests', 'quest']);

if (!BOT_TOKEN) { console.error('BOT_TOKEN is missing'); process.exit(1); }
if (!process.env.ENCRYPTION_KEY) { console.error('ENCRYPTION_KEY is missing'); process.exit(1); }

// Render web service needs an open port
http.createServer((req, res) => { res.writeHead(200, { 'Content-Type': 'text/plain' }); res.end('ok'); })
  .listen(process.env.PORT || 3000);
if (process.env.RENDER_EXTERNAL_URL) {
  setInterval(() => fetch(process.env.RENDER_EXTERNAL_URL).catch(() => {}), 10 * 60 * 1000);
}
process.on('unhandledRejection', e => console.error('Unhandled:', e && e.message ? e.message : e));

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.DirectMessages,
    GatewayIntentBits.MessageContent,
  ],
  partials: [Partials.Channel],
});

const hasAccess = createAccess(client, GUILD_ID, ROLE_ID);

const COMMANDS = [
  ['rpc', 'Open the RPC control center'],
  ['link', 'Link your Discord token'],
  ['status', 'Check your token and gateway status'],
  ['presets', 'Browse the presets library'],
  ['custom', 'Open the custom RPC studio'],
  ['profiles', 'Manage saved profiles'],
  ['badge', 'Open the badge control center'],
  ['quests', 'See the quests available on your account'],
  ['start', 'Start broadcasting'],
  ['stop', 'Stop broadcasting'],
  ['unlink', 'Unlink and delete your token'],
  ['help', 'How to use this bot'],
].map(([n, d]) => new SlashCommandBuilder().setName(n).setDescription(d).toJSON());

// ---------- helpers ----------
async function getUser(id) {
  const u = (await store.get(id)) || { _id: id, profiles: [], active: false };
  u.cfg = { ...DEFAULT_CFG, ...(u.cfg || {}) };
  u.profiles = u.profiles || [];
  return u;
}

async function dash(uid) {
  const user = await store.get(uid);
  return ui.dashboard({ uid, user, gw: manager.get(uid), online: manager.count() });
}

async function verify(token) {
  try {
    const r = await fetch('https://discord.com/api/v10/users/@me', { headers: { Authorization: token } });
    if (!r.ok) return null;
    return await r.json();
  } catch { return null; }
}

function ownerOf(i) {
  const m = /Session (\d+)/.exec((i.message && i.message.embeds && i.message.embeds[0] && i.message.embeds[0].footer && i.message.embeds[0].footer.text) || '');
  return m ? m[1] : i.user.id;
}

async function guard(i) {
  if (ownerOf(i) === i.user.id) return true;
  await i.reply({ content: 'This panel belongs to someone else. Run the rpc command to open your own.', flags: EPHEMERAL });
  return false;
}

const botInfo = () => ({
  name: client.user.username,
  users: client.guilds.cache.reduce((a, g) => a + (g.memberCount || 0), 0),
});
const clean = (s, n = 128) => String(s || '').trim().slice(0, n);
const okUrl = s => (/^https?:\/\/\S+$/i.test(s || '') ? s.trim() : '');

async function questsPayload(uid) {
  const u = await store.get(uid);
  if (!u || !u.tokenEnc || u.invalid) return ui.questsPanel(uid, { notLinked: true });
  return ui.questsPanel(uid, await quests.listQuests(dec(u.tokenEnc)));
}

async function runCommand(cmd, uid) {
  switch (cmd) {
    case 'rpc': case 'panel': case 'dashboard': return dash(uid);
    case 'link': return ui.linkPanel(uid);
    case 'presets': return ui.presets(uid, null);
    case 'custom': case 'studio': return ui.studio(uid, await store.get(uid));
    case 'profiles': return ui.profiles(uid, await store.get(uid));
    case 'start': await manager.start(uid); return dash(uid);
    case 'stop': await manager.stopUser(uid); return dash(uid);
    case 'unlink': await manager.unlink(uid); return dash(uid);
    case 'badge': case 'badges': return ui.badgePanel(uid);
    case 'quests': case 'quest': return questsPayload(uid);
    case 'status': {
      const user = await store.get(uid);
      let me;
      if (user && user.tokenEnc && !user.invalid) {
        try { me = await verify(dec(user.tokenEnc)); } catch { me = null; }
      }
      return ui.statusPanel({ uid, user, gw: manager.get(uid), me });
    }
    case 'help': return ui.help(uid, PREFIX, botInfo());
    default: return null;
  }
}

// ---------- prefix commands ----------
client.on(Events.MessageCreate, async m => {
  if (m.author.bot || !m.content.startsWith(PREFIX)) return;
  const cmd = m.content.slice(PREFIX.length).trim().split(/\s+/)[0].toLowerCase();
  if (!KNOWN.has(cmd)) return;
  try {
    if (!(await hasAccess(m.author.id))) {
      return await m.reply({ ...ui.denied(), allowedMentions: { repliedUser: false } });
    }
    const payload = await runCommand(cmd, m.author.id);
    if (payload) await m.reply({ ...payload, allowedMentions: { repliedUser: false } });
  } catch (e) { console.error('Prefix error:', e.message); }
});

// ---------- interactions ----------
client.on(Events.InteractionCreate, async i => {
  try {
    const gated = i.isChatInputCommand() || i.isButton() || i.isStringSelectMenu() || i.isModalSubmit();
    if (gated && !(await hasAccess(i.user.id))) {
      return await i.reply({ ...ui.denied(), flags: EPHEMERAL });
    }
    if (i.isChatInputCommand()) {
      if (i.commandName === 'help') {
        const p = ui.help(i.user.id, PREFIX, botInfo());
        return await i.reply({ ...p, flags: p.flags | EPHEMERAL });
      }
      await i.deferReply({ flags: EPHEMERAL });
      const payload = await runCommand(i.commandName, i.user.id);
      return await i.editReply(payload || { content: 'Unknown command.' });
    }
    if (i.isButton()) return await onButton(i);
    if (i.isStringSelectMenu()) return await onSelect(i);
    if (i.isModalSubmit()) return await onModal(i);
  } catch (e) {
    console.error('Interaction error:', e.message);
    try {
      const msg = { content: 'Something went wrong. Try again.', flags: EPHEMERAL };
      if (i.deferred || i.replied) await i.followUp(msg); else await i.reply(msg);
    } catch {}
  }
});

async function onButton(i) {
  if (!(await guard(i))) return;
  const uid = i.user.id;
  switch (i.customId) {
    case 'rpc:home': case 'rpc:refresh': return i.update(await dash(uid));
    case 'rpc:badge': case 'badge:home': return i.update(ui.badgePanel(uid));
    case 'quests:refresh': await i.deferUpdate(); return i.editReply(await questsPayload(uid));
    case 'badge:hype': return i.update(ui.hypePanel(uid));
    case 'badge:mine': {
      await i.deferUpdate();
      const u = await getUser(uid);
      if (!u.tokenEnc || u.invalid) {
        await i.followUp({ content: 'Link your token first using Link Token on the dashboard.', flags: EPHEMERAL });
        return;
      }
      const list = await badges.profileBadges(dec(u.tokenEnc), uid);
      return i.editReply(ui.myBadges(uid, list));
    }
    case 'rpc:link': return i.showModal(ui.linkModal());
    case 'rpc:help': return i.reply({ embeds: [ui.tokenHelp()], flags: EPHEMERAL });
    case 'rpc:presets': return i.update(ui.presets(uid, null));
    case 'rpc:studio': return i.update(ui.studio(uid, await store.get(uid)));
    case 'rpc:profiles': return i.update(ui.profiles(uid, await store.get(uid)));
    case 'rpc:start': await i.deferUpdate(); await manager.start(uid); return i.editReply(await dash(uid));
    case 'rpc:stop': await i.deferUpdate(); await manager.stopUser(uid); return i.editReply(await dash(uid));
    case 'rpc:unlink': await i.deferUpdate(); await manager.unlink(uid); return i.editReply(await dash(uid));
    case 'studio:basic': return i.showModal(ui.basicModal((await getUser(uid)).cfg));
    case 'studio:art': return i.showModal(ui.artModal((await getUser(uid)).cfg));
    case 'studio:buttons': return i.showModal(ui.buttonsModal((await getUser(uid)).cfg));
    case 'studio:extras': return i.showModal(ui.extrasModal((await getUser(uid)).cfg));
    case 'studio:save': return i.showModal(ui.saveModal());
    case 'studio:apply': {
      await i.deferUpdate();
      const u = await getUser(uid);
      if (!u.tokenEnc) {
        await i.followUp({ content: 'Link your token first using Link Token on the dashboard.', flags: EPHEMERAL });
        return;
      }
      await manager.apply(uid);
      return i.editReply(ui.studio(uid, await store.get(uid), 'Applied.'));
    }
    case 'studio:reset': {
      await i.deferUpdate();
      const u = await getUser(uid);
      u.cfg = { ...DEFAULT_CFG }; u.slot = null;
      await store.set(u);
      return i.editReply(ui.studio(uid, u, 'Reset to defaults.'));
    }
  }
}

async function onSelect(i) {
  if (i.customId.startsWith('help:')) {
    await i.reply({ embeds: [ui.helpCommand(PREFIX, i.customId.split(':')[1], i.values[0])], flags: EPHEMERAL });
    // reset the dropdown so the same command can be picked again
    i.message.edit(ui.help(i.user.id, PREFIX, botInfo())).catch(() => {});
    return;
  }
  if (!(await guard(i))) return;
  const uid = i.user.id;
  const [a, b, c] = i.customId.split(':');

  if (a === 'badge' && b === 'house') {
    await i.deferUpdate();
    const u = await getUser(uid);
    if (!u.tokenEnc || u.invalid) {
      await i.followUp({ content: 'Link your token first using Link Token on the dashboard.', flags: EPHEMERAL });
      return;
    }
    if (Date.now() - (hypeCd.get(uid) || 0) < 8000) {
      await i.followUp({ content: 'Please wait a few seconds before changing the house again.', flags: EPHEMERAL });
      return;
    }
    hypeCd.set(uid, Date.now());
    const key = i.values[0];
    const res = await badges.setHouse(dec(u.tokenEnc), key);
    const names = { bravery: 'House of Bravery', brilliance: 'House of Brilliance', balance: 'House of Balance' };
    let note;
    if (!res.ok) note = res.error;
    else if (key === 'leave') {
      note = res.verified === false
        ? 'Discord accepted the request but a house is still set. Try again in a minute.'
        : 'You left HypeSquad. The badge is removed from your profile.';
    } else if (res.verified === true) {
      note = `${names[key]} is now set on your account (confirmed). Fully close and reopen Discord to see the badge.`;
    } else if (res.verified === false) {
      note = 'Discord accepted the request but your account does not show the house yet. Wait a minute and try again.';
    } else {
      note = `${names[key]} request accepted. Fully close and reopen Discord to see the badge.`;
    }
    return i.editReply(ui.hypePanel(uid, note));
  }

  if (a === 'presets' && b === 'cat') return i.update(ui.presets(uid, i.values[0]));

  if (a === 'presets' && b === 'pick') {
    const p = PRESETS[c] && PRESETS[c].items[Number(i.values[0])];
    if (!p) return i.reply({ content: 'Preset not found.', flags: EPHEMERAL });
    await i.deferUpdate();
    const u = await getUser(uid);
    u.cfg = { ...DEFAULT_CFG, status: u.cfg.status, device: u.cfg.device, type: p.type, name: p.name, details: p.details, state: p.state, url: p.url || '', domain: p.domain || '', timer: 'elapsed' };
    u.slot = null;
    await store.set(u);
    if (u.tokenEnc) await manager.apply(uid);
    await i.editReply(await dash(uid));
    if (!u.tokenEnc) await i.followUp({ content: 'Preset saved. Link your token to start broadcasting it.', flags: EPHEMERAL });
    return;
  }

  if (a === 'profiles' && b === 'load') {
    await i.deferUpdate();
    const u = await getUser(uid);
    const p = u.profiles[Number(i.values[0])];
    if (p) {
      u.cfg = { ...DEFAULT_CFG, ...p.cfg }; u.slot = p.name;
      await store.set(u);
      if (u.tokenEnc) await manager.apply(uid);
    }
    return i.editReply(await dash(uid));
  }

  if (a === 'profiles' && b === 'delete') {
    await i.deferUpdate();
    const u = await getUser(uid);
    u.profiles.splice(Number(i.values[0]), 1);
    await store.set(u);
    return i.editReply(ui.profiles(uid, u));
  }
}

async function onModal(i) {
  if (i.message && !(await guard(i))) return;
  const uid = i.user.id;
  const fromMsg = i.isFromMessage();
  await (fromMsg ? i.deferUpdate() : i.deferReply({ flags: EPHEMERAL }));
  const fail = m => (fromMsg ? i.followUp({ content: m, flags: EPHEMERAL }) : i.editReply({ content: m }));
  const f = k => i.fields.getTextInputValue(k);
  const u = await getUser(uid);

  switch (i.customId) {
    case 'modal:link': {
      if (ALLOWED.length && !ALLOWED.includes(uid)) return fail('You are not allowed to link an account on this bot.');
      const token = f('token').trim().replace(/^"|"$/g, '');
      const me = await verify(token);
      if (!me) return fail('That token is not valid.');
      if (me.id !== uid) return fail('That token belongs to a different account. Link the token of the account you are using right now.');
      u.tokenEnc = enc(token); u.invalid = false;
      await store.set(u);
      await manager.start(uid);
      return i.editReply(await dash(uid));
    }
    case 'modal:basic': {
      const type = clean(f('type'), 20).toLowerCase();
      u.cfg.type = ['playing', 'streaming', 'listening', 'watching', 'competing', 'custom'].includes(type) ? type : 'playing';
      const newName = clean(f('name')); if (newName !== u.cfg.name) u.cfg.domain = '';
      u.cfg.name = newName; u.cfg.details = clean(f('details')); u.cfg.state = clean(f('state'));
      u.cfg.url = okUrl(f('url'));
      u.slot = null;
      break;
    }
    case 'modal:art': {
      const app = clean(f('app_id'), 25);
      u.cfg.app_id = /^\d{15,25}$/.test(app) ? app : '';
      u.cfg.large_image = clean(f('large_image'), 300); u.cfg.large_text = clean(f('large_text'));
      u.cfg.small_image = clean(f('small_image'), 300); u.cfg.small_text = clean(f('small_text'));
      break;
    }
    case 'modal:buttons': {
      u.cfg.b1l = clean(f('b1l'), 32); u.cfg.b1u = okUrl(f('b1u'));
      u.cfg.b2l = clean(f('b2l'), 32); u.cfg.b2u = okUrl(f('b2u'));
      break;
    }
    case 'modal:extras': {
      const t = clean(f('timer'), 6).toLowerCase();
      u.cfg.timer = t === 'elapsed' ? 'elapsed' : /^\d+$/.test(t) && Number(t) > 0 && Number(t) <= 1440 ? t : 'none';
      const m = /^(\d{1,3})\s*\/\s*(\d{1,3})$/.exec(clean(f('party'), 8));
      u.cfg.party = m && Number(m[1]) <= Number(m[2]) && Number(m[2]) > 0 ? `${m[1]}/${m[2]}` : '';
      const st = clean(f('status'), 10).toLowerCase();
      u.cfg.status = ['online', 'idle', 'dnd'].includes(st) ? st : 'online';
      const dv = clean(f('device'), 10).toLowerCase();
      u.cfg.device = ['desktop', 'mobile', 'web'].includes(dv) ? dv : 'desktop';
      u.cfg.custom = clean(f('custom'));
      break;
    }
    case 'modal:save': {
      const name = clean(f('name'), 32);
      if (!name) return fail('Enter a profile name.');
      const snap = { ...u.cfg };
      const existing = u.profiles.findIndex(p => p.name.toLowerCase() === name.toLowerCase());
      if (existing >= 0) u.profiles[existing] = { name, cfg: snap };
      else if (u.profiles.length >= 20) return fail('You can save up to 20 profiles. Delete one first.');
      else u.profiles.push({ name, cfg: snap });
      u.slot = name;
      await store.set(u);
      return i.editReply(ui.studio(uid, u, `Saved profile ${name}.`));
    }
    default: return;
  }
  await store.set(u);
  return i.editReply(ui.studio(uid, u, 'Updated. Press Apply to broadcast.'));
}

// ---------- boot ----------
client.once(Events.ClientReady, async c => {
  console.log(`Logged in as ${c.user.tag}`);
  c.user.setPresence({ status: 'dnd', activities: [{ name: `${PREFIX}rpc`, type: ActivityType.Watching }] });
  if (!process.env.DEFAULT_APP_ID) process.env.DEFAULT_APP_ID = c.application.id;
  try { await c.application.commands.set(COMMANDS); console.log('Slash commands registered.'); }
  catch (e) { console.error('Command registration failed:', e.message); }
  const all = await store.all();
  let n = 0;
  for (const u of all) {
    if (u.tokenEnc && u.active && !u.invalid && (await hasAccess(u._id, true))) {
      setTimeout(() => manager.start(u._id, { wait: false }).catch(() => {}), n * 1500);
      n++;
    }
  }
  console.log(`Resuming ${n} linked account(s).`);

  // stop broadcasting for anyone who left the server or lost the role
  setInterval(async () => {
    for (const id of manager.activeIds()) {
      try { if (!(await hasAccess(id, true))) await manager.stopUser(id); } catch {}
    }
  }, 10 * 60 * 1000);
});

(async () => {
  await store.init();
  await client.login(BOT_TOKEN);
})();
