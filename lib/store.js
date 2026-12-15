const fs = require('fs');
const path = require('path');

let backend = null;

async function init() {
  // 1) Upstash Redis (REST)
  const upUrl = (process.env.UPSTASH_REDIS_REST_URL || '').replace(/\/+$/, '');
  const upTok = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (upUrl && upTok) {
    const KEY = 'rpc:users';
    const cmd = async args => {
      const r = await fetch(upUrl, {
        method: 'POST',
        headers: { Authorization: `Bearer ${upTok}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(args),
      });
      const j = await r.json();
      if (j.error) throw new Error('Upstash: ' + j.error);
      return j.result;
    };
    await cmd(['PING']);
    backend = {
      get: async id => { const v = await cmd(['HGET', KEY, id]); return v ? JSON.parse(v) : null; },
      set: u => cmd(['HSET', KEY, u._id, JSON.stringify(u)]),
      all: async () => ((await cmd(['HVALS', KEY])) || []).map(v => JSON.parse(v)),
    };
    console.log('Storage: Upstash Redis');
    return;
  }

  // 2) MongoDB
  if (process.env.MONGO_URI) {
    const { MongoClient } = require('mongodb');
    const client = new MongoClient(process.env.MONGO_URI);
    await client.connect();
    const col = client.db(process.env.MONGO_DB || 'rpcbot').collection('users');
    backend = {
      get: id => col.findOne({ _id: id }),
      set: u => col.replaceOne({ _id: u._id }, u, { upsert: true }),
      all: () => col.find({}).toArray(),
    };
    console.log('Storage: MongoDB');
    return;
  }

  // 3) Local file
  const dir = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, 'users.json');
  let db = {};
  try { db = JSON.parse(fs.readFileSync(file, 'utf8')); } catch {}
  let t = null;
  const flush = () => {
    clearTimeout(t);
    t = setTimeout(() => fs.writeFileSync(file, JSON.stringify(db)), 300);
  };
  backend = {
    get: async id => (db[id] ? structuredClone(db[id]) : null),
    set: async u => { db[u._id] = structuredClone(u); flush(); },
    all: async () => Object.values(db).map(u => structuredClone(u)),
  };
  console.log('Storage: local file (wiped on Render restarts, set UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN to keep links)');
}

module.exports = {
  init,
  get: id => backend.get(id),
  set: u => backend.set(u),
  all: () => backend.all(),
};
