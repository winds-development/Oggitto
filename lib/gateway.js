const WebSocket = require('ws');

const PROPS = {
  desktop: { os: 'Windows', browser: 'Discord Client', device: '' },
  mobile: { os: 'Android', browser: 'Discord Android', device: 'Android' },
  web: { os: 'Windows', browser: 'Chrome', device: '' },
};
const FATAL = [4004, 4010, 4011, 4012, 4013, 4014];

class UserGateway {
  constructor(userId, token, getPresence, hooks = {}) {
    this.userId = userId;
    this.token = token;
    this.getPresence = getPresence; // async () => ({ presence, device })
    this.hooks = hooks;
    this.ready = false;
    this.stopped = false;
    this.seq = null;
    this.sid = null;
    this.resumeUrl = null;
    this.username = null;
    this.device = 'desktop';
    this.retry = 0;
    this.waiters = [];
  }

  start() { this.stopped = false; this.connect(); }

  stop() {
    this.stopped = true;
    this.ready = false;
    clearTimeout(this.hbT); clearInterval(this.hbI); clearTimeout(this.rc);
    if (this.ws) {
      this.ws.removeAllListeners();
      this.ws.on('error', () => {});
      try { this.ws.close(1000); } catch {}
    }
  }

  send(o) { if (this.ws && this.ws.readyState === 1) this.ws.send(JSON.stringify(o)); }

  async push() {
    if (!this.ready) return;
    const { presence } = await this.getPresence();
    this.send({ op: 3, d: presence });
  }

  waitReady(ms) {
    return new Promise(res => {
      if (this.ready) return res(true);
      const t = setTimeout(() => res(false), ms);
      this.waiters.push(() => { clearTimeout(t); res(true); });
    });
  }

  async identify() {
    try {
      const { presence, device } = await this.getPresence();
      this.device = device || 'desktop';
      this.send({
        op: 2,
        d: {
          token: this.token,
          capabilities: 16381,
          properties: { ...(PROPS[this.device] || PROPS.desktop), system_locale: 'en-US' },
          presence,
          compress: false,
          client_state: { guild_versions: {} },
        },
      });
    } catch { if (this.ws) this.ws.close(4000); }
  }

  startHeartbeat(ms) {
    clearTimeout(this.hbT); clearInterval(this.hbI);
    this.hbT = setTimeout(() => {
      this.send({ op: 1, d: this.seq });
      this.hbI = setInterval(() => this.send({ op: 1, d: this.seq }), ms);
    }, ms * Math.random());
  }

  connect() {
    const base = this.sid && this.resumeUrl ? this.resumeUrl : 'wss://gateway.discord.gg';
    this.ws = new WebSocket(`${base}/?v=10&encoding=json`);

    this.ws.on('message', raw => {
      let p;
      try { p = JSON.parse(raw); } catch { return; }
      if (p.s) this.seq = p.s;
      switch (p.op) {
        case 10:
          this.startHeartbeat(p.d.heartbeat_interval);
          if (this.sid) this.send({ op: 6, d: { token: this.token, session_id: this.sid, seq: this.seq } });
          else this.identify();
          break;
        case 1: this.send({ op: 1, d: this.seq }); break;
        case 7: this.ws.close(4000); break;
        case 9: this.sid = null; this.seq = null; this.ws.close(4000); break;
        case 0:
          if (p.t === 'READY') {
            this.sid = p.d.session_id;
            this.resumeUrl = p.d.resume_gateway_url;
            this.username = p.d.user && p.d.user.username;
            this.ready = true; this.retry = 0;
            this.waiters.splice(0).forEach(f => f());
          } else if (p.t === 'RESUMED') {
            this.ready = true; this.retry = 0;
            this.waiters.splice(0).forEach(f => f());
          }
          break;
      }
    });

    this.ws.on('close', code => {
      this.ready = false;
      clearTimeout(this.hbT); clearInterval(this.hbI);
      if (this.stopped) return;
      if (FATAL.includes(code)) {
        this.stopped = true;
        if (this.hooks.onFatal) this.hooks.onFatal(code);
        return;
      }
      const delay = Math.min(30000, 3000 * (this.retry + 1));
      this.retry++;
      this.rc = setTimeout(() => this.connect(), delay);
    });

    this.ws.on('error', () => {});
  }
}

module.exports = { UserGateway };
