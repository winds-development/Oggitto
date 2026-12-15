const {
  EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle,
  StringSelectMenuBuilder, ModalBuilder, TextInputBuilder, TextInputStyle,
} = require('discord.js');
const PRESETS = require('./presets');
const { DEFAULT_CFG } = require('./rpc');

const COLOR = 0xffb400;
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

const btn = (id, label, style = ButtonStyle.Secondary, disabled = false) =>
  new ButtonBuilder().setCustomId(id).setLabel(label).setStyle(style).setDisabled(disabled);
const row = (...c) => new ActionRowBuilder().addComponents(...c);

function preview(cfg) {
  const app = cfg.app_id || process.env.DEFAULT_APP_ID || '';
  const t = String(cfg.timer);
  const timer = t === 'elapsed' ? 'Elapsed Time Enabled' : /^\d+$/.test(t) ? `Countdown, ${t} min` : 'Disabled';
  const party = /^(\d+)\s*\/\s*(\d+)$/.exec(cfg.party || '');
  return [
    `**Application:** ${cfg.name ? cfg.name : NONE}${app ? ` (${code(app)})` : ''}`,
    `**Activity Type:** ${TYPE_LABEL[cfg.type] || 'Playing'}`,
    `**Line 1 (Details):** ${quote(cfg.details)}`,
    `**Line 2 (State):** ${quote(cfg.state)}`,
    `**Large Artwork:** ${cfg.large_image ? code(cfg.large_image) + (cfg.large_text ? ` (${quote(cfg.large_text)})` : '') : (cfg.type !== 'custom' && cfg.name ? 'Auto (matched by name)' : NONE)}`,
    `**Small Icon:** ${cfg.small_image ? code(cfg.small_image) + (cfg.small_text ? ` (${quote(cfg.small_text)})` : '') : NONE}`,
    `**Button 1:** ${link(cfg.b1l, cfg.b1u)}`,
    `**Button 2:** ${link(cfg.b2l, cfg.b2u)}`,
    `**Party:** ${party ? `${party[1]} of ${party[2]} in Party` : NONE}`,
    `**Timestamps:** ${timer}`,
    `**Custom Status:** ${quote(cfg.custom)}`,
    `**Presence:** ${cfg.status} on ${cfg.device}`,
  ];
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

  const e = new EmbedBuilder()
    .setColor(COLOR)
    .setTitle('Custom RPC Control Center')
    .setDescription('*Create, customize, and broadcast Discord Rich Presence in real time.*')
    .addFields(
      {
        name: 'Account and Gateway Standing',
        value: [
          `**User:** <@${uid}> | **Slot:** ${code((user && user.slot) || 'None')}`,
          `**Status:** ${code(status)}`,
          `**Active Gateway Connections Worldwide:** ${code(online + ' users')}`,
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
        btn('rpc:help', 'How to Get Token')
      ),
    ],
  };
}

function presets(uid, cat) {
  const e = new EmbedBuilder().setColor(COLOR).setTitle('Presets Library').setFooter(footer(uid));
  const catSel = new StringSelectMenuBuilder()
    .setCustomId('presets:cat')
    .setPlaceholder('Choose a category')
    .addOptions(Object.entries(PRESETS).map(([k, v]) => ({
      label: v.label, value: k, description: `${v.items.length} presets`, default: k === cat,
    })));
  const rows = [row(catSel)];
  if (cat && PRESETS[cat]) {
    e.setDescription(`Category: **${PRESETS[cat].label}**\nPick a preset to apply it instantly. Edit it afterwards in Custom Studio.`);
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
    e.setDescription('Choose a category to browse presets.');
  }
  rows.push(row(btn('rpc:home', 'Back')));
  return { embeds: [e], components: rows };
}

function studio(uid, user, note) {
  const e = new EmbedBuilder()
    .setColor(COLOR)
    .setTitle('Custom Studio')
    .setDescription((note ? `**${note}**\n\n` : '') + 'Edit each section, then press Apply to broadcast.\nArtwork and buttons need an Application ID (yours, or the host default).\n\n' + preview(cfgOf(user)).join('\n'))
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
  const e = new EmbedBuilder()
    .setColor(COLOR)
    .setTitle('Saved Profiles')
    .setDescription(
      list.length
        ? list.map((p, i) => `${i + 1}. **${p.name}** - ${TYPE_LABEL[p.cfg.type] || 'Playing'}: ${p.cfg.name || p.cfg.state || 'None'}`).join('\n')
        : 'No saved profiles yet. Build one in Custom Studio and press Save Profile.'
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
  const e = new EmbedBuilder()
    .setColor(COLOR)
    .setTitle('Link Your Account')
    .setDescription('Press the button and paste your Discord user token into the private form. It is encrypted before storage, only used to set your own presence, and deleted when you unlink.')
    .setFooter(footer(uid));
  return { embeds: [e], components: [row(btn('rpc:link', 'Link Token', ButtonStyle.Success), btn('rpc:help', 'How to Get Token'))] };
}

function tokenHelp() {
  return new EmbedBuilder()
    .setColor(COLOR)
    .setTitle('How to Get Your Token')
    .setDescription([
      '1. Open Discord in a desktop web browser and log in.',
      '2. Press F12 to open developer tools and go to the Network tab.',
      '3. Switch to any channel so requests appear, then click a request going to discord.com/api.',
      '4. Under Request Headers, copy the value of Authorization.',
      '5. Press Link Token and paste it.',
      '',
      'Never post your token in a channel. Only the private form accepts it. The token must belong to the account you are using this bot with.',
    ].join('\n'));
}

function help(uid, prefix) {
  return {
    embeds: [new EmbedBuilder().setColor(COLOR).setTitle('Custom RPC Help').setDescription([
      '**1. Link your account**',
      `Run \`${prefix}link\` or \`/link\` to connect your Discord user token securely.`,
      '',
      '**2. Choose a Rich Presence preset**',
      `Run \`${prefix}presets\` or \`/presets\` to pick from the presets library.`,
      '',
      '**3. Build a custom RPC**',
      `Run \`${prefix}custom\` or \`/custom\` to design your own status with artwork, buttons and timers.`,
      '',
      '**4. Control dashboard**',
      `Run \`${prefix}rpc\` or \`/rpc\` to open the control center.`,
      '',
      `Also available: \`${prefix}profiles\`, \`${prefix}start\`, \`${prefix}stop\`, \`${prefix}unlink\`.`,
    ].join('\n')).setFooter(footer(uid))],
  };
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
  { id: 'app_id', label: 'Application ID (optional)', value: c.app_id, ph: 'Leave empty to use the host default', max: 25 },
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
  cfgOf, dashboard, presets, studio, profiles, linkPanel, tokenHelp, help,
  linkModal, basicModal, artModal, buttonsModal, extrasModal, saveModal,
};
