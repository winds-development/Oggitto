const {
  EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle,
  StringSelectMenuBuilder, ModalBuilder, TextInputBuilder, TextInputStyle,
  ContainerBuilder, TextDisplayBuilder, SeparatorBuilder, SeparatorSpacingSize,
} = require('discord.js');
const PRESETS = require('./presets');
const { DEFAULT_CFG } = require('./rpc');

// 0x000000 is shown by Discord as "no color", so near-black is used for a visible black line
const COLOR = 0x010101;
const B = process.env.BULLET_EMOJI || '<:deeporangebullet:1582370678965796978>';

const TYPE_LABEL = {
  playing: 'Playing', streaming: 'Streaming', listening: 'Listening',
  watching: 'Watching', competing: 'Competing', custom: 'Custom Status',
};

const NONE = '`None`';
const quote = s => (s && String(s).trim() ? '"' + String(s).slice(0, 100) + '"' : NONE);
const code = s => '`' + String(s).replace(/`/g, "'").slice(0, 70) + '`';
const link = (label, url) => (label && /^https?:\/\//i.test(url || '') ? `[${label}](${url})` : NONE);
const footer = uid => ({ text: `Session ${uid}` });
const cfgOf = user => ({ ...DEFAULT_CFG, ...((user && user.cfg) || {}) });
const ln = (label, val) => `${B} **${label}:** ${val}`;
const hint = t => `-# ${t}`;
const base = () => new EmbedBuilder().setColor(COLOR);

const btn = (id, label, style = ButtonStyle.Secondary, disabled = false) =>
  new ButtonBuilder().setCustomId(id).setLabel(label).setStyle(style).setDisabled(disabled);
const row = (...c) => new ActionRowBuilder().addComponents(...c);

// compact view hides empty optional rows, full view (studio) shows everything
function preview(cfg, full = false) {
  const app = cfg.app_id || '';
  const t = String(cfg.timer);
  const timer = t === 'elapsed' ? 'Elapsed Time Enabled' : /^\d+$/.test(t) ? `Countdown, ${t} min` : 'Disabled';
  const party = /^(\d+)\s*\/\s*(\d+)$/.exec(cfg.party || '');
  const auto = cfg.type !== 'custom' && cfg.name ? 'Auto (matched by name)' : NONE;

  const out = [
    ln('Application', `${cfg.name ? cfg.name : NONE}${app ? ` (${code(app)})` : ''}`),
    ln('Activity Type', TYPE_LABEL[cfg.type] || 'Playing'),
    ln('Line 1 (Details)', quote(cfg.details)),
    ln('Line 2 (State)', quote(cfg.state)),
  ];
  const opt = (show, text) => { if (full || show) out.push(text); };

  opt(true, ln('Large Artwork', cfg.large_image ? code(cfg.large_image) + (cfg.large_text ? ` (${quote(cfg.large_text)})` : '') : auto));
  opt(cfg.small_image, ln('Small Icon', cfg.small_image ? code(cfg.small_image) + (cfg.small_text ? ` (${quote(cfg.small_text)})` : '') : NONE));
  opt(cfg.b1l && cfg.b1u, ln('Button 1', link(cfg.b1l, cfg.b1u)));
  opt(cfg.b2l && cfg.b2u, ln('Button 2', link(cfg.b2l, cfg.b2u)));
  opt(party, ln('Party', party ? `${party[1]} of ${party[2]} in Party` : NONE));
  opt(t !== 'none', ln('Timestamps', timer));
  opt(cfg.custom, ln('Custom Status', quote(cfg.custom)));
  out.push(ln('Presence', `${cfg.status} on ${cfg.device}`));
  return out;
}

function dashboard({ uid, user, gw, online }) {
  const linked = !!(user && user.tokenEnc);
  let status;
  if (!linked) status = 'Unlinked (Token Required)';
  else if (user.invalid) status = 'Token Invalid (Relink Required)';
  else if (gw && gw.ready) status = `Online and Broadcasting${gw.username ? ' as ' + gw.username : ''}`;
  else if (gw) status = 'Connecting';
  else status = 'Linked (Stopped)';
  const running = !!(gw && (gw.ready || !gw.stopped));
  const cfg = cfgOf(user);

  const e = base()
    .setTitle('Custom RPC Control Center')
    .setDescription('*Create, customize, and broadcast Discord Rich Presence in real time.*')
    .addFields(
      {
        name: 'Account and Gateway Standing',
        value: [
          ln('User', `<@${uid}>`),
          ln('Slot', code((user && user.slot) || 'None')),
          ln('Status', code(status)),
          ln('Active Gateway Connections', code(online + ' users')),
        ].join('\n'),
      },
      { name: 'Active Rich Presence Card Preview', value: preview(cfg).join('\n').slice(0, 1024) }
    )
    .setFooter(footer(uid));

  return {
    embeds: [e],
    components: [
      row(
        linked ? btn('rpc:unlink', 'Unlink Token', ButtonStyle.Danger) : btn('rpc:link', 'Link Token to Start', ButtonStyle.Success),
        btn('rpc:presets', 'Presets Library', ButtonStyle.Primary),
        btn('rpc:studio', 'Custom Studio'),
        btn('rpc:profiles', 'Saved Profiles')
      ),
      row(
        btn('rpc:start', 'Start', ButtonStyle.Success, !linked || running),
        btn('rpc:stop', 'Stop', ButtonStyle.Danger, !running),
        btn('rpc:refresh', 'Refresh'),
        btn('rpc:badge', 'Badges'),
        btn('rpc:help', 'How to Get Token')
      ),
    ],
  };
}

function presets(uid, cat) {
  const e = base().setTitle('Presets Library').setFooter(footer(uid));
  const catSel = new StringSelectMenuBuilder()
    .setCustomId('presets:cat')
    .setPlaceholder('Choose a category')
    .addOptions(Object.entries(PRESETS).map(([k, v]) => ({
      label: v.label, value: k, description: `${v.items.length} presets`, default: k === cat,
    })));
  const rows = [row(catSel)];
  if (cat && PRESETS[cat]) {
    e.setDescription([
      ln('Category', `**${PRESETS[cat].label}**`),
      ln('Presets', code(PRESETS[cat].items.length)),
      '',
      hint('Pick a preset below to apply it instantly. Artwork is added automatically. Edit it afterwards in Custom Studio.'),
    ].join('\n'));
    rows.push(row(
      new StringSelectMenuBuilder()
        .setCustomId('presets:pick:' + cat)
        .setPlaceholder('Choose a preset')
        .addOptions(PRESETS[cat].items.map((p, i) => ({
          label: p.name.slice(0, 100),
          description: ([p.details, p.state].filter(Boolean).join(' | ').slice(0, 100)) || undefined,
          value: String(i),
        })))
    ));
  } else {
    e.setDescription([
      `${B} Pick a category from the menu below to browse presets.`,
      '',
      hint('Every preset applies instantly with matching artwork.'),
    ].join('\n'));
  }
  rows.push(row(btn('rpc:home', 'Back')));
  return { embeds: [e], components: rows };
}

function studio(uid, user, note) {
  const e = base()
    .setTitle('Custom Studio')
    .setDescription([
      note ? `${B} **${note}**\n` : '',
      hint('Edit a section, then press Apply to broadcast. Artwork is matched by name unless you set your own image.'),
    ].filter(Boolean).join('\n'))
    .addFields({ name: 'Current Configuration', value: preview(cfgOf(user), true).join('\n').slice(0, 1024) })
    .setFooter(footer(uid));
  return {
    embeds: [e],
    components: [
      row(
        btn('studio:basic', 'Basic Details', ButtonStyle.Primary),
        btn('studio:art', 'Artwork'),
        btn('studio:buttons', 'Buttons'),
        btn('studio:extras', 'Timer and Extras')
      ),
      row(
        btn('studio:apply', 'Apply', ButtonStyle.Success),
        btn('studio:save', 'Save Profile'),
        btn('studio:reset', 'Reset', ButtonStyle.Danger),
        btn('rpc:home', 'Back')
      ),
    ],
  };
}

function profiles(uid, user) {
  const list = (user && user.profiles) || [];
  const e = base()
    .setTitle('Saved Profiles')
    .setDescription(
      list.length
        ? list.map(p => `${B} **${p.name}** - ${TYPE_LABEL[p.cfg.type] || 'Playing'}: ${p.cfg.name || p.cfg.state || 'None'}`).join('\n') + '\n\n' + hint('Load a profile to apply it instantly.')
        : `${B} No saved profiles yet.\n\n` + hint('Build one in Custom Studio and press Save Profile.')
    )
    .setFooter(footer(uid));
  const rows = [];
  if (list.length) {
    const opts = list.map((p, i) => ({ label: p.name.slice(0, 100), value: String(i) }));
    rows.push(row(new StringSelectMenuBuilder().setCustomId('profiles:load').setPlaceholder('Load a profile').addOptions(opts)));
    rows.push(row(new StringSelectMenuBuilder().setCustomId('profiles:delete').setPlaceholder('Delete a profile').addOptions(opts)));
  }
  rows.push(row(btn('rpc:home', 'Back')));
  return { embeds: [e], components: rows };
}

function linkPanel(uid) {
  const e = base()
    .setTitle('Link Your Account')
    .setDescription([
      `${B} Press **Link Token** and paste your Discord user token into the private form.`,
      `${B} It is encrypted before storage and only used to set your own presence.`,
      `${B} Unlinking deletes it instantly.`,
    ].join('\n'))
    .setFooter(footer(uid));
  return { embeds: [e], components: [row(btn('rpc:link', 'Link Token', ButtonStyle.Success), btn('rpc:help', 'How to Get Token'))] };
}

function tokenHelp() {
  return base()
    .setTitle('How to Get Your Token')
    .setDescription([
      `${B} Open Discord in a desktop web browser and log in.`,
      `${B} Press F12 to open developer tools and go to the Network tab.`,
      `${B} Switch to any channel so requests appear, then click a request going to discord.com/api.`,
      `${B} Under Request Headers, copy the value of Authorization.`,
      `${B} Press Link Token and paste it.`,
      '',
      hint('Never post your token in a channel. Only the private form accepts it, and it must belong to the account you are using.'),
    ].join('\n'));
}

const HELP_CATS = {
  utility: {
    label: 'Utility',
    cmds: [
      ['link', 'Link your Discord token securely'],
      ['unlink', 'Unlink and delete your token'],
      ['status', 'Check your token and gateway status'],
      ['start', 'Start broadcasting your presence'],
      ['stop', 'Stop broadcasting'],
      ['help', 'Show this help menu'],
    ],
  },
  rpc: {
    label: 'RPC',
    cmds: [
      ['rpc', 'Open the RPC control center'],
      ['presets', 'Browse the presets library'],
      ['custom', 'Open the custom RPC studio'],
      ['profiles', 'Manage your saved profiles'],
    ],
  },
  quests: {
    label: 'Quests',
    cmds: [
      ['quests', 'See the Discord quests available on your account'],
    ],
  },
};

const COMPONENTS_V2 = 1 << 15;
const HOME = process.env.HOME_EMOJI || '<:kuro_shy:1582463158310670436>';
const SUPPORT_URL = process.env.SUPPORT_URL || 'https://dc.gg/winds.dev';

// Help centre: one container with the category dropdowns inside it, support link below
function help(uid, prefix, bot = {}) {
  const name = bot.name || 'Bot';
  const NAME = name.toUpperCase();
  const text = t => new TextDisplayBuilder().setContent(t);
  const sep = () => new SeparatorBuilder().setDivider(true).setSpacing(SeparatorSpacingSize.Small);

  const c = new ContainerBuilder().setAccentColor(COLOR);
  c.addTextDisplayComponents(text(`## ${name} - Help Centre !!`));
  c.addSeparatorComponents(sep());
  c.addTextDisplayComponents(text([
    `${B} **${NAME} TYPE** - \`RPC MANAGER\``,
    `${B} **${NAME} SERVING** - \`${Number(bot.users || 0).toLocaleString('en-US')} users\``,
    `${B} **${NAME} PREFIX** - \`${prefix}\``,
  ].join('\n')));
  c.addSeparatorComponents(sep());
  c.addTextDisplayComponents(text(`${HOME} **MAIN FEATURES -**`));

  for (const [key, cat] of Object.entries(HELP_CATS)) {
    const options = cat.cmds.length
      ? cat.cmds.map(([n, d]) => ({ label: `${prefix}${n}`, description: d.slice(0, 100), value: n }))
      : [{ label: 'Coming soon', description: 'No commands in this category yet', value: 'none' }];
    c.addActionRowComponents(row(
      new StringSelectMenuBuilder()
        .setCustomId('help:' + key)
        .setPlaceholder(`${cat.label.toUpperCase()} CMD`)
        .addOptions(options)
    ));
  }

  c.addSeparatorComponents(sep());
  c.addTextDisplayComponents(text(`-# ${name} | <t:${Math.floor(Date.now() / 1000)}:F>`));

  const support = new ButtonBuilder().setLabel('Support').setStyle(ButtonStyle.Link).setURL(SUPPORT_URL);
  return { components: [c, row(support)], flags: COMPONENTS_V2 };
}

// shown privately when a command is picked from a help dropdown
function helpCommand(prefix, catKey, cmd) {
  const cat = HELP_CATS[catKey];
  const item = cat && cat.cmds.find(([n]) => n === cmd);
  const e = base();
  if (!item) {
    return e.setTitle(cat ? cat.label : 'Category')
      .setDescription(`${B} No commands here yet.\n\n` + hint('This category is coming soon.'));
  }
  return e.setTitle(`${prefix}${item[0]}`).setDescription([
    ln('Description', item[1]),
    ln('Prefix Usage', code(prefix + item[0])),
    ln('Slash Usage', code('/' + item[0])),
    ln('Category', cat.label),
  ].join('\n'));
}

function statusPanel({ uid, user, gw, me }) {
  const linked = !!(user && user.tokenEnc);
  let token = 'Not linked';
  if (linked) {
    if (user.invalid) token = 'Invalid (relink required)';
    else if (me) token = 'Valid';
    else if (me === null) token = 'Invalid or expired';
    else token = 'Linked';
  }
  const gateway = gw && gw.ready ? `Online${gw.username ? ' as ' + gw.username : ''}` : gw ? 'Connecting' : 'Offline';
  const cfg = cfgOf(user);
  const e = base()
    .setTitle('Token Status')
    .setDescription([
      ln('Token', code(token)),
      ln('Account', code(me && me.username ? me.username : linked ? 'Unknown' : 'None')),
      ln('Gateway', code(gateway)),
      ln('Broadcast', code(gw && gw.ready ? 'Active' : 'Stopped')),
      ln('Active RPC', cfg.name ? `${TYPE_LABEL[cfg.type] || 'Playing'} ${cfg.name}` : NONE),
      ln('Slot', code((user && user.slot) || 'None')),
      '',
      hint(linked ? 'Use the start or stop commands to control broadcasting.' : 'Use the link command to connect your account.'),
    ].join('\n'))
    .setFooter(footer(uid));
  return { embeds: [e] };
}

function badgePanel(uid) {
  const e = base()
    .setTitle('Discord Badges Control Center')
    .setDescription('*Claim your HypeSquad badge and check the badges on your profile.*')
    .addFields(
      {
        name: 'HypeSquad Badge',
        value: [
          `${B} Try to equip **Bravery**, **Brilliance** or **Balance** on your profile.`,
          `${B} Discord retired HypeSquad in 2025, so this request may be rejected.`,
        ].join('\n'),
      },
      {
        name: 'Game Variety, Game Time and Streaming',
        value: [
          `${B} These grow only from real desktop activity, so this bot cannot add them.`,
          `${B} Keep **Use data to personalize my Discord experience** on in Privacy settings.`,
          `${B} Play detectable games on the desktop app and share your screen with someone to earn tiers.`,
        ].join('\n'),
      }
    )
    .setFooter(footer(uid));
  return {
    embeds: [e],
    components: [
      row(
        btn('badge:hype', 'HypeSquad Badge', ButtonStyle.Primary),
        btn('badge:mine', 'My Badges'),
        btn('badge:home', 'Refresh'),
        btn('rpc:home', 'Back')
      ),
    ],
  };
}

function hypePanel(uid, note) {
  const e = base()
    .setTitle('Claim HypeSquad Badge')
    .setDescription([
      note ? `${B} **${note}**\n` : '',
      'Select a house from the dropdown below to instantly equip the badge to your profile.',
      '',
      `${B} **Bravery** - Leadership and Courage`,
      `${B} **Brilliance** - Intellect and Creativity`,
      `${B} **Balance** - Harmony and Equilibrium`,
      `${B} **Leave HypeSquad** - Remove the badge from your profile`,
      '',
      hint('Link your token first. Discord retired HypeSquad, so it may reject this request.'),
    ].filter(x => x !== '').join('\n'))
    .setFooter(footer(uid));
  const sel = new StringSelectMenuBuilder()
    .setCustomId('badge:house')
    .setPlaceholder('Choose a HypeSquad house')
    .addOptions([
      { label: 'Bravery', value: 'bravery', description: 'Leadership and Courage' },
      { label: 'Brilliance', value: 'brilliance', description: 'Intellect and Creativity' },
      { label: 'Balance', value: 'balance', description: 'Harmony and Equilibrium' },
      { label: 'Leave HypeSquad', value: 'leave', description: 'Remove the badge from your profile' },
    ]);
  return { embeds: [e], components: [row(sel), row(btn('badge:home', 'Back'))] };
}

function myBadges(uid, list) {
  const e = base().setTitle('My Badges').setFooter(footer(uid));
  if (list === null) e.setDescription(`${B} Could not load your badges right now. Try again in a moment.`);
  else if (!list.length) e.setDescription(`${B} No badges found on your profile.`);
  else e.setDescription(list.slice(0, 25).map(x => `${B} ${x}`).join('\n'));
  return { embeds: [e], components: [row(btn('badge:home', 'Back'))] };
}

function denied() {
  const e = base()
    .setTitle('Access Restricted')
    .setDescription([
      `${B} This bot is only available to members of the support server who hold the required role.`,
      `${B} Join the support server, get the role, then run the command again.`,
    ].join('\n'));
  const support = new ButtonBuilder().setLabel('Support').setStyle(ButtonStyle.Link).setURL(SUPPORT_URL);
  return { embeds: [e], components: [row(support)] };
}


function questsPanel(uid, res) {
  const e = base().setTitle('Discord Quests').setFooter(footer(uid));
  let desc;
  if (res.notLinked) desc = `${B} Link your token first with the link command to see your quests.`;
  else if (res.error) desc = `${B} ${res.error}`;
  else if (!res.quests.length) desc = `${B} No quests are available on your account right now.`;
  else {
    desc = res.quests.slice(0, 10).map(q => {
      const bits = [q.game, q.rewards.join(', '), q.status, q.expires ? `ends <t:${q.expires}:R>` : ''].filter(Boolean);
      return `${B} **${q.name}**\n-# ${bits.join(' | ')}`;
    }).join('\n');
  }
  e.setDescription(desc + '\n\n' + hint('Quests are finished inside Discord itself. Video quests only need a short video watched in the app, and finishing one earns the Quests badge.'));
  return { embeds: [e], components: [row(btn('quests:refresh', 'Refresh'), btn('rpc:home', 'Back'))] };
}


function modal(id, title, fields) {
  const m = new ModalBuilder().setCustomId(id).setTitle(title);
  for (const f of fields) {
    const max = f.max || 200;
    const t = new TextInputBuilder()
      .setCustomId(f.id)
      .setLabel(f.label)
      .setStyle(TextInputStyle.Short)
      .setRequired(!!f.required)
      .setMaxLength(max);
    if (f.ph) t.setPlaceholder(f.ph);
    if (f.value) t.setValue(String(f.value).slice(0, max));
    m.addComponents(row(t));
  }
  return m;
}

const linkModal = () => modal('modal:link', 'Link Discord Token', [
  { id: 'token', label: 'Discord user token', required: true, max: 300, ph: 'Paste your token here' },
]);

const basicModal = c => modal('modal:basic', 'Basic Details', [
  { id: 'type', label: 'Activity type', value: c.type, ph: 'playing, streaming, listening, watching, competing, custom', max: 20, required: true },
  { id: 'name', label: 'Name (game or app, or status text)', value: c.name, max: 128 },
  { id: 'details', label: 'Line 1 (details)', value: c.details, max: 128 },
  { id: 'state', label: 'Line 2 (state)', value: c.state, max: 128 },
  { id: 'url', label: 'Streaming URL (twitch or youtube)', value: c.url, max: 200 },
]);

const artModal = c => modal('modal:art', 'Artwork', [
  { id: 'app_id', label: 'Application ID (optional)', value: c.app_id, ph: 'Leave empty for automatic artwork', max: 25 },
  { id: 'large_image', label: 'Large image URL', value: c.large_image, max: 300 },
  { id: 'large_text', label: 'Large image hover text', value: c.large_text, max: 128 },
  { id: 'small_image', label: 'Small icon URL', value: c.small_image, max: 300 },
  { id: 'small_text', label: 'Small icon hover text', value: c.small_text, max: 128 },
]);

const buttonsModal = c => modal('modal:buttons', 'Buttons', [
  { id: 'b1l', label: 'Button 1 label', value: c.b1l, max: 32 },
  { id: 'b1u', label: 'Button 1 URL', value: c.b1u, max: 300 },
  { id: 'b2l', label: 'Button 2 label', value: c.b2l, max: 32 },
  { id: 'b2u', label: 'Button 2 URL', value: c.b2u, max: 300 },
]);

const extrasModal = c => modal('modal:extras', 'Timer and Extras', [
  { id: 'timer', label: 'Timer: none, elapsed, or minutes', value: c.timer, max: 6 },
  { id: 'party', label: 'Party size, example 1/4', value: c.party, max: 8 },
  { id: 'status', label: 'Status: online, idle, dnd', value: c.status, max: 10 },
  { id: 'device', label: 'Device: desktop, mobile, web', value: c.device, max: 10 },
  { id: 'custom', label: 'Custom status text (optional)', value: c.custom, max: 128 },
]);

const saveModal = () => modal('modal:save', 'Save Profile', [
  { id: 'name', label: 'Profile name', required: true, max: 32 },
]);

module.exports = {
  cfgOf, dashboard, presets, studio, profiles, linkPanel, tokenHelp, help, helpCommand, statusPanel, badgePanel, hypePanel, myBadges, denied, questsPanel,
  linkModal, basicModal, artModal, buttonsModal, extrasModal, saveModal,
};
