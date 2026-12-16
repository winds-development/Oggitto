const store = require('./store');
const { dec } = require('./crypto');
const { UserGateway } = require('./gateway');
const { buildPresence } = require('./rpc');

const gws = new Map();

const get = id => gws.get(id);
const activeIds = () => [...gws.keys()];
const count = () => [...gws.values()].filter(g => g.ready).length;

function halt(id) {
  const g = gws.get(id);
  if (g) { g.stop(); gws.delete(id); }
}

async function start(id, { wait = true } = {}) {
  const u = await store.get(id);
  if (!u || !u.tokenEnc) return null;
  halt(id);
  const token = dec(u.tokenEnc);
  const gw = new UserGateway(
    id, token,
    async () => {
      const cu = await store.get(id);
      return { presence: await buildPresence(cu.cfg, token, cu.startAt), device: cu.cfg && cu.cfg.device };
    },
    {
      onFatal: async () => {
        gws.delete(id);
        const cu = await store.get(id);
        if (cu) { cu.invalid = true; cu.active = false; await store.set(cu); }
      },
    }
  );
  gws.set(id, gw);
  gw.start();
  u.active = true; u.invalid = false;
  await store.set(u);
  if (wait) await gw.waitReady(6000);
  return gw;
}

async function apply(id) {
  const u = await store.get(id);
  if (!u || !u.tokenEnc) return false;
  u.startAt = Date.now();
  await store.set(u);
  const g = gws.get(id);
  if (g && g.ready && g.device === ((u.cfg && u.cfg.device) || 'desktop')) await g.push();
  else await start(id);
  return true;
}

async function stopUser(id) {
  halt(id);
  const u = await store.get(id);
  if (u) { u.active = false; await store.set(u); }
}

async function unlink(id) {
  halt(id);
  const u = await store.get(id);
  if (u) { delete u.tokenEnc; u.active = false; u.invalid = false; await store.set(u); }
}

module.exports = { get, count, activeIds, start, apply, stopUser, unlink };
