// Everything the page shows.  No control decisions are made here.

import { decodeState, PA_NAMES, PROTO_VERSION } from './protocol.js';
import { KEY_HELP, SERVO_CENTER, SERVO_THROW } from './keymap.js';
import { t, getLang } from './i18n.js';

const $ = (id) => document.getElementById(id);

const MODE_NAME = { safe: 'SAFE', armed: 'ARMED', killed: 'KILLED' };
const MODE_HINT = { off: 'mode.offHint', safe: 'mode.safeHint', armed: 'mode.armedHint', killed: 'mode.killedHint' };

const TEL_FRESH_MS = 500;
const TEL_STALE_MS = 1500;
const LINK_STALE_MS = 1000;
const MAX_LOG = 600;

const pct = (permille) => (permille / 10).toFixed(1) + '%';
const rateText = (kbps) => (kbps === 1000 ? '1 Mbps' : `${kbps} kbps`);
const paText = (pa) => PA_NAMES[pa] || pa;

export class Hud {
  constructor() {
    this.connectedKind = null;
    this.stale = false;
    this.lastLink = 0;
    this.lastTel = 0;
    this.linkMsg = null;
    this.tel = null;
    this.hello = null;
    this.cfg = null;
    this.mode = 'off';
    this.followSince = 0;
    this.keysOn = true;
    this.lastS = null;
    this.lastCtl = null;
    this.lastWarnKey = null;
    this.relabel();
  }

  // Redraw every piece of text after a language change (static text is done by i18n.js).
  relabel() {
    this.buildKeys();
    this.renderConn();
    this.renderFw();
    this.setKeysEnabled(this.keysOn);
    this.state(this.lastS, this.lastCtl);
    this.renderLink();
    this.renderTel(performance.now());
    if (this.lastWarnKey) this.warn(...this.lastWarnKey);
  }

  // ---------------------------------------------------------------- connection

  connected(kind) {
    this.connectedKind = kind;
    this.stale = false;
    this.lastLink = performance.now();
    this.lastTel = 0;
    this.tel = null;
    this.linkMsg = null;
    this.hello = null;
    $('cmd').disabled = false;
    $('cmd-send').disabled = false;
    this.renderConn();
    this.renderFw();
    this.log(t(kind === 'demo' ? 'log.demo' : 'log.serial'), 'sys');
  }

  disconnected(reason) {
    this.connectedKind = null;
    this.stale = false;
    $('cmd').disabled = true;
    $('cmd-send').disabled = true;
    this.linkMsg = null;
    this.tel = null;
    this.hello = null;
    this.cfg = null;
    this.renderConn();
    this.renderFw();
    this.renderLink();
    this.renderTel(performance.now());
    this.warn(null);
    if (reason) this.log(reason, 'sys');
  }

  renderConn() {
    const kind = this.connectedKind;
    const dot = $('conn-dot');
    if (!kind) {
      dot.dataset.state = 'off';
      $('conn-text').textContent = t('conn.off');
    } else if (this.stale) {
      dot.dataset.state = 'stale';
      $('conn-text').textContent = t('conn.stale');
    } else {
      dot.dataset.state = kind === 'demo' ? 'demo' : 'on';
      $('conn-text').textContent = t(kind === 'demo' ? 'conn.demo' : 'conn.serial');
    }
    $('btn-connect').textContent = t(kind === 'serial' ? 'btn.disconnect' : 'btn.connect');
    $('btn-demo').textContent = t(kind === 'demo' ? 'btn.demoStop' : 'btn.demo');
  }

  renderFw() {
    const m = this.hello;
    if (!m) {
      $('fw-info').textContent = this.connectedKind ? '' : t('conn.off');
      return;
    }
    const c = this.cfg || m;
    const fw = m.fw + (this.connectedKind === 'demo' ? t('fw.demoTag') : '');
    $('fw-info').textContent = t('fw.info', { fw, ver: m.ver, ch: c.ch, rate: rateText(c.rate), pa: paText(c.pa) });
  }

  // ---------------------------------------------------------------- pilot state

  state(s, ctl) {
    this.lastS = s;
    this.lastCtl = ctl;
    const mode = s && ctl && ctl.running ? s.mode : 'off';
    if (mode !== this.mode) {
      if (mode !== 'off' && this.mode !== 'off') {
        this.log(t('log.mode', { a: MODE_NAME[this.mode], b: MODE_NAME[mode] }), mode === 'killed' ? 'err' : 'sys');
      }
      this.mode = mode;
      this.followSince = 0;
    }
    $('mode').dataset.mode = mode;
    $('mode-name').textContent = mode === 'off' ? t('mode.off') : MODE_NAME[mode];
    $('mode-hint').textContent = t(MODE_HINT[mode]);

    const live = mode !== 'off';
    $('btn-kill').disabled = !live;
    $('btn-arm').disabled = !live || mode === 'armed';
    $('btn-arm-label').textContent = t(mode === 'killed' ? 'btn.clearKill' : 'btn.arm');
    $('btn-disarm').disabled = !live || mode !== 'armed';

    const motor = s ? s.motor : 0;
    const cap = ctl ? ctl.cap : 300;
    $('thr-val').textContent = pct(motor);
    $('thr-bar').querySelector('.fill').style.width = motor / 10 + '%';
    $('thr-bar').querySelector('.cap-mark').style.left = cap / 10 + '%';
    $('thr-bar').dataset.mode = mode;
    $('thr-cap-label').textContent = t('thr.cap', { v: pct(cap).replace('.0%', '%') });

    const servo = s ? s.servo : SERVO_CENTER;
    servo.forEach((us, i) => {
      const span = SERVO_THROW * 1.25;
      const off = Math.max(-1, Math.min(1, (us - SERVO_CENTER[i]) / span));
      const fill = $('sv-bar-' + i).querySelector('.fill');
      fill.style.left = (50 + Math.min(0, off) * 50) + '%';
      fill.style.width = Math.abs(off) * 50 + '%';
      $('sv-name-' + i).textContent = t('servo.n', { n: i + 1 });
      $('sv-val-' + i).textContent = us + ' µs';
    });

    const pressed = ctl ? ctl.pressed : new Set();
    for (const row of this.keyRows) row.el.classList.toggle('on', row.codes.some((c) => pressed.has(c)));
  }

  setKeysEnabled(on) {
    this.keysOn = on;
    const b = $('btn-keys');
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
    b.textContent = t(on ? 'btn.keysOn' : 'btn.keysOff');
    $('card-keys').classList.toggle('dim', !on);
  }

  buildKeys() {
    const body = $('keys').querySelector('tbody');
    body.textContent = '';
    const lang = getLang();
    this.keyRows = KEY_HELP.map((k) => {
      const tr = document.createElement('tr');
      const td1 = document.createElement('td');
      td1.className = 'k';
      for (const name of k.keys) {
        const kbd = document.createElement('kbd');
        kbd.textContent = name;
        td1.append(kbd, ' ');
      }
      const td2 = document.createElement('td');
      td2.textContent = typeof k.text === 'string' ? k.text : (k.text[lang] || k.text.zh);
      tr.append(td1, td2);
      body.append(tr);
      return { el: tr, codes: k.codes };
    });
  }

  // ---------------------------------------------------------------- bridge messages

  update(m) {
    const now = performance.now();
    switch (m.k) {
      case 'hello': {
        this.hello = m;
        this.cfg = { ch: m.ch, pa: m.pa, rate: m.rate };
        this.renderFw();
        const radio = !m.radio ? t('log.radioDown') : t(m.plus ? 'log.radioPlus' : 'log.radioNoPlus');
        this.log(t('log.hello', { fw: m.fw, ver: m.ver, radio, ch: m.ch, rate: rateText(m.rate) }), m.radio ? 'sys' : 'err');
        if (m.proto !== undefined && m.proto !== PROTO_VERSION) this.log(t('log.proto', { a: m.proto, b: PROTO_VERSION }), 'err');
        this.renderLink();
        break;
      }
      case 'cfg':
        this.cfg = { ch: m.ch, pa: m.pa, rate: m.rate };
        this.renderFw();
        this.log(t('log.cfg', { ch: m.ch, rate: rateText(m.rate), pa: paText(m.pa) }), 'sys');
        this.renderLink();
        break;
      case 'link':
        this.linkMsg = m;
        this.lastLink = now;
        this.renderLink();
        break;
      case 'tel':
        this.tel = m;
        this.lastTel = now;
        this.renderTel(now);
        break;
      case 'fs':
        this.log(m.why === 'pc_timeout' ? t('log.fsPc') : t('log.fsOther', { why: m.why }), 'err');
        break;
      case 'err':
        this.log(t('log.err', { msg: m.msg }), 'err');
        break;
      default:
        this.log(JSON.stringify(m));
    }
  }

  renderLink() {
    const m = this.linkMsg;
    const c = this.cfg;
    $('v-rfcfg').textContent = c ? `${c.ch} / ${rateText(c.rate)} / ${paText(c.pa)}` : '–';
    if (!m) {
      ['v-okrate', 'v-retr', 'v-txok', 'v-radio', 'v-fs'].forEach((id) => { $(id).textContent = '–'; });
      this.badge('link-badge', 'unknown', t('badge.noData'));
      this.meter('link-meter', 0, 'none');
      return;
    }
    const rate = m.tx ? m.ok / m.tx : 0;
    $('v-okrate').textContent = m.tx ? Math.round(rate * 100) + '%' : '–';
    $('v-retr').textContent = m.tx ? (m.retr / m.tx).toFixed(2) : '–';
    $('v-txok').textContent = `${m.tx} / ${m.ok} / ${m.lost}`;
    $('v-radio').textContent = t(m.radio ? 'link.radioOk' : 'link.radioDown');
    $('v-fs').textContent = t(m.fs ? 'link.fsOn' : 'link.fsOff');
    let s = 'good', label = 'badge.good';
    if (!m.radio) { s = 'critical'; label = 'badge.radioDown'; }
    else if (!m.tx) { s = 'unknown'; label = 'badge.idle'; }
    else if (rate < 0.5) { s = 'critical'; label = m.ok ? 'badge.poor' : 'badge.noAck'; }
    else if (rate < 0.9) { s = 'warning'; label = 'badge.fair'; }
    this.badge('link-badge', s, t(label));
    this.meter('link-meter', rate, s === 'good' ? 'ok' : s === 'unknown' ? 'none' : s);
  }

  renderTel(now) {
    const tel = this.tel;
    const age = tel ? now - this.lastTel : Infinity;
    if (!tel || age > 5000) {
      ['v-fcstate', 'v-fcmotor', 'v-vbat', 'v-owner', 'v-killed', 'v-enc', 'v-seq', 'v-rx', 'thr-actual'].forEach((id) => { $(id).textContent = '–'; });
      this.badge('fc-badge', 'unknown', t('badge.noData'));
      this.meter('bat-meter', 0, 'none');
      $('thr-bar').querySelector('.actual').hidden = true;
      return;
    }
    const st = decodeState(tel.st);
    $('v-fcstate').textContent = st.killed ? 'KILLED' : st.armed ? 'ARMED' : 'SAFE';
    $('v-fcstate').dataset.mode = st.killed ? 'killed' : st.armed ? 'armed' : 'safe';
    $('v-fcmotor').textContent = pct(tel.m);
    $('thr-actual').textContent = pct(tel.m);
    const mark = $('thr-bar').querySelector('.actual');
    mark.hidden = false;
    mark.style.left = tel.m / 10 + '%';
    $('v-vbat').textContent = tel.vb.toFixed(2) + ' V';
    const lvl = tel.vb < 3.5 ? 'critical' : tel.vb < 3.7 ? 'warning' : 'ok';
    this.meter('bat-meter', (tel.vb - 3.0) / 1.2, lvl);
    $('v-owner').textContent = st.owner ? t('yes') : t('fc.ownerNo');
    $('v-killed').textContent = t(st.killed ? 'yes' : 'no');
    $('v-enc').textContent = tel.en;
    $('v-seq').textContent = tel.seq;
    $('v-rx').textContent = tel.rx + ' /s';
    if (age < TEL_FRESH_MS) this.badge('fc-badge', 'good', t('badge.live'));
    else if (age < TEL_STALE_MS) this.badge('fc-badge', 'warning', t('badge.ago', { s: (age / 1000).toFixed(1) }));
    else this.badge('fc-badge', 'critical', t('badge.stale', { s: Math.round(age / 1000) }));
  }

  // Runs every 250 ms: ageing data and the one warning that matters most right now.
  tick(now, s) {
    if (!this.connectedKind) return;
    this.renderTel(now);
    const linkAge = now - this.lastLink;
    const stale = linkAge > LINK_STALE_MS;
    if (stale !== this.stale) {
      this.stale = stale;
      this.renderConn();
    }

    const telAge = this.tel ? now - this.lastTel : Infinity;
    const fc = this.tel ? decodeState(this.tel.st) : null;
    let key = null, vars;
    if (stale) {
      key = 'warn.unoStale';
    } else if (this.linkMsg && !this.linkMsg.radio) {
      key = 'warn.radioDown';
    } else if (this.linkMsg && this.linkMsg.tx && !this.linkMsg.ok) {
      key = 'warn.noAck';
      this.followSince = 0;
    } else if (s && s.mode === 'armed') {
      if (telAge > TEL_STALE_MS) {
        key = 'warn.noTel';
        this.followSince = 0;
      } else if (fc && !fc.armed) {
        if (!this.followSince) this.followSince = now;
        if (now - this.followSince > 700) {
          key = 'warn.follow';
          vars = { st: fc.killed ? 'KILLED' : 'SAFE' };
        }
      } else {
        this.followSince = 0;
      }
    } else if (fc && !fc.owner && telAge < TEL_STALE_MS) {
      key = 'warn.usbOwner';
    }
    this.warn(key, vars);
  }

  warn(key, vars) {
    this.lastWarnKey = key ? [key, vars] : null;
    const el = $('warn');
    el.hidden = !key;
    const msg = key ? t(key, vars) : '';
    if (key && el.textContent !== msg) el.textContent = msg;
  }

  // ---------------------------------------------------------------- bits

  badge(id, s, text) {
    const el = $(id);
    el.dataset.s = s;
    el.textContent = text;
  }

  meter(id, frac, level) {
    const el = $(id);
    el.dataset.level = level;
    el.querySelector('span').style.width = Math.max(0, Math.min(1, frac)) * 100 + '%';
  }

  log(text, cls) {
    const el = $('log');
    const atBottom = el.scrollTop + el.clientHeight >= el.scrollHeight - 4;
    const line = document.createElement('div');
    if (cls) line.className = cls;
    const d = new Date();
    const ts = d.toTimeString().slice(0, 8) + '.' + String(d.getMilliseconds()).padStart(3, '0');
    line.textContent = `${ts}  ${text}`;
    el.append(line);
    while (el.childElementCount > MAX_LOG) el.firstElementChild.remove();
    if (atBottom) el.scrollTop = el.scrollHeight;
  }
}
