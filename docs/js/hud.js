// Everything the page shows.  No control decisions are made here.

import { decodeState, PA_NAMES, PROTO_VERSION } from './protocol.js';
import { KEY_HELP, SERVO_CENTER, SERVO_THROW } from './keymap.js';

const $ = (id) => document.getElementById(id);

const MODE_TEXT = {
  off: ['未连接', '连接 UNO，或打开演示模式先熟悉键位'],
  safe: ['SAFE', '已上锁，电机不转。油门为 0 时按 Enter 解锁'],
  armed: ['ARMED', '电机受控：按住 W / S 调油门，Space 或 Esc 立即停机'],
  killed: ['KILLED', '已停机并上锁。按 Enter 回到 SAFE'],
};

const TEL_FRESH_MS = 500;
const TEL_STALE_MS = 1500;
const LINK_STALE_MS = 1000;
const MAX_LOG = 600;

const pct = (permille) => (permille / 10).toFixed(1) + '%';

export class Hud {
  constructor() {
    this.connectedKind = null;
    this.lastLink = 0;
    this.lastTel = 0;
    this.linkMsg = null;
    this.tel = null;
    this.mode = 'off';
    this.followSince = 0;
    this.buildKeys();
    this.state(null, null);
  }

  // ---------------------------------------------------------------- connection

  connected(kind) {
    this.connectedKind = kind;
    this.lastLink = performance.now();
    this.lastTel = 0;
    this.tel = null;
    this.linkMsg = null;
    $('conn-dot').dataset.state = kind === 'demo' ? 'demo' : 'on';
    $('conn-text').textContent = kind === 'demo' ? '演示模式' : '已连接 UNO';
    $('btn-connect').textContent = kind === 'serial' ? '断开' : '连接 UNO';
    $('btn-demo').textContent = kind === 'demo' ? '停止演示' : '演示模式';
    $('cmd').disabled = false;
    $('cmd-send').disabled = false;
    this.log(kind === 'demo' ? '演示模式：网页里模拟了 UNO 和飞控，含全部失控保护。' : '已连接 UNO。', 'sys');
  }

  disconnected(reason) {
    this.connectedKind = null;
    $('conn-dot').dataset.state = 'off';
    $('conn-text').textContent = '未连接';
    $('fw-info').textContent = '未连接';
    $('btn-connect').textContent = '连接 UNO';
    $('btn-demo').textContent = '演示模式';
    $('cmd').disabled = true;
    $('cmd-send').disabled = true;
    this.linkMsg = null;
    this.tel = null;
    this.renderLink();
    this.renderTel(performance.now());
    this.warn(null);
    if (reason) this.log(reason, 'sys');
  }

  // ---------------------------------------------------------------- pilot state

  state(s, ctl) {
    const mode = s && ctl && ctl.running ? s.mode : 'off';
    if (mode !== this.mode) {
      if (mode !== 'off' && this.mode !== 'off') this.log(`模式 ${this.mode.toUpperCase()} → ${mode.toUpperCase()}`, mode === 'killed' ? 'err' : 'sys');
      this.mode = mode;
      this.followSince = 0;
    }
    const [name, hint] = MODE_TEXT[mode];
    $('mode').dataset.mode = mode;
    $('mode-name').textContent = name;
    $('mode-hint').textContent = hint;

    const live = mode !== 'off';
    $('btn-kill').disabled = !live;
    $('btn-arm').disabled = !live || mode === 'armed';
    $('btn-arm').firstChild.textContent = mode === 'killed' ? '解除 KILL ' : '解锁 ';
    $('btn-disarm').disabled = !live || mode !== 'armed';

    const motor = s ? s.motor : 0;
    const cap = ctl ? ctl.cap : 300;
    $('thr-val').textContent = pct(motor);
    $('thr-bar').querySelector('.fill').style.width = motor / 10 + '%';
    $('thr-bar').querySelector('.cap-mark').style.left = cap / 10 + '%';
    $('thr-bar').dataset.mode = mode;
    $('thr-cap-label').textContent = '上限 ' + pct(cap).replace('.0%', '%');

    const servo = s ? s.servo : SERVO_CENTER;
    servo.forEach((us, i) => {
      const span = SERVO_THROW * 1.25;
      const off = Math.max(-1, Math.min(1, (us - SERVO_CENTER[i]) / span));
      const fill = $('sv-bar-' + i).querySelector('.fill');
      fill.style.left = (50 + Math.min(0, off) * 50) + '%';
      fill.style.width = Math.abs(off) * 50 + '%';
      $('sv-val-' + i).textContent = us + ' µs';
    });

    const pressed = ctl ? ctl.pressed : new Set();
    for (const row of this.keyRows) row.el.classList.toggle('on', row.codes.some((c) => pressed.has(c)));
  }

  setKeysEnabled(on) {
    const b = $('btn-keys');
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
    b.textContent = on ? '键盘控制：开' : '键盘控制：关';
    $('card-keys').classList.toggle('dim', !on);
  }

  buildKeys() {
    const body = $('keys').querySelector('tbody');
    this.keyRows = KEY_HELP.map((k) => {
      const tr = document.createElement('tr');
      const td1 = document.createElement('td');
      td1.className = 'k';
      td1.innerHTML = k.keys.map((x) => `<kbd>${x}</kbd>`).join(' ');
      const td2 = document.createElement('td');
      td2.textContent = k.text;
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
        const rate = m.rate === 1000 ? '1 Mbps' : `${m.rate} kbps`;
        $('fw-info').textContent = `${m.fw} ${m.ver} · 频道 ${m.ch} · ${rate} · 功率 ${PA_NAMES[m.pa] || m.pa}`;
        this.cfg = { ch: m.ch, pa: m.pa, rate: m.rate };
        this.radioPlus = m.plus;
        this.log(`UNO：${m.fw} ${m.ver}，nRF24 ${m.radio ? (m.plus ? '正常（nRF24L01+）' : '正常（非 + 版，已退回 1 Mbps）') : '未响应'}，频道 ${m.ch}，${rate}`, m.radio ? 'sys' : 'err');
        if (m.proto !== undefined && m.proto !== PROTO_VERSION) this.log(`协议版本不一致：UNO 是 ${m.proto}，网页是 ${PROTO_VERSION}。请更新其中一端。`, 'err');
        this.renderLink();
        break;
      }
      case 'cfg':
        this.cfg = { ch: m.ch, pa: m.pa, rate: m.rate };
        this.log(`射频参数：频道 ${m.ch}，速率 ${m.rate} kbps，功率 ${PA_NAMES[m.pa] || m.pa}（飞控端要同步修改）`, 'sys');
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
        this.log(m.why === 'pc_timeout'
          ? 'UNO 失控保护：300 ms 没收到网页指令，已改发 KILL。重新解锁需要先按 Enter。'
          : `UNO 失控保护：${m.why}`, 'err');
        break;
      case 'err':
        this.log('UNO 报错：' + m.msg, 'err');
        break;
      default:
        this.log(JSON.stringify(m));
    }
  }

  renderLink() {
    const m = this.linkMsg;
    const c = this.cfg;
    $('v-rfcfg').textContent = c ? `${c.ch} / ${c.rate === 1000 ? '1 Mbps' : c.rate + ' kbps'} / ${PA_NAMES[c.pa] || c.pa}` : '–';
    if (!m) {
      ['v-okrate', 'v-retr', 'v-txok', 'v-radio', 'v-fs'].forEach((id) => { $(id).textContent = '–'; });
      this.badge('link-badge', 'unknown', '无数据');
      this.meter('link-meter', 0, 'none');
      return;
    }
    const rate = m.tx ? m.ok / m.tx : 0;
    $('v-okrate').textContent = m.tx ? Math.round(rate * 100) + '%' : '–';
    $('v-retr').textContent = m.tx ? (m.retr / m.tx).toFixed(2) : '–';
    $('v-txok').textContent = `${m.tx} / ${m.ok} / ${m.lost}`;
    $('v-radio').textContent = m.radio ? '正常' : '未响应';
    $('v-fs').textContent = m.fs ? '已触发（在发 KILL）' : '未触发';
    let s = 'good', label = '良好';
    if (!m.radio) { s = 'critical'; label = '模块未响应'; }
    else if (!m.tx) { s = 'unknown'; label = '未发送'; }
    else if (rate < 0.5) { s = 'critical'; label = m.ok ? '很差' : '无应答'; }
    else if (rate < 0.9) { s = 'warning'; label = '一般'; }
    this.badge('link-badge', s, label);
    this.meter('link-meter', rate, s === 'good' ? 'ok' : s === 'unknown' ? 'none' : s);
  }

  renderTel(now) {
    const t = this.tel;
    const age = t ? now - this.lastTel : Infinity;
    if (!t || age > 5000) {
      ['v-fcstate', 'v-fcmotor', 'v-vbat', 'v-owner', 'v-killed', 'v-enc', 'v-seq', 'v-rx', 'thr-actual'].forEach((id) => { $(id).textContent = '–'; });
      this.badge('fc-badge', 'unknown', '无数据');
      this.meter('bat-meter', 0, 'none');
      $('thr-bar').querySelector('.actual').hidden = true;
      return;
    }
    const st = decodeState(t.st);
    $('v-fcstate').textContent = st.killed ? 'KILLED' : st.armed ? 'ARMED' : 'SAFE';
    $('v-fcstate').dataset.mode = st.killed ? 'killed' : st.armed ? 'armed' : 'safe';
    $('v-fcmotor').textContent = pct(t.m);
    $('thr-actual').textContent = pct(t.m);
    const mark = $('thr-bar').querySelector('.actual');
    mark.hidden = false;
    mark.style.left = t.m / 10 + '%';
    $('v-vbat').textContent = t.vb.toFixed(2) + ' V';
    const lvl = t.vb < 3.5 ? 'critical' : t.vb < 3.7 ? 'warning' : 'ok';
    this.meter('bat-meter', (t.vb - 3.0) / 1.2, lvl);
    $('v-owner').textContent = st.owner ? '是' : '否（USB 在控制）';
    $('v-killed').textContent = st.killed ? '是' : '否';
    $('v-enc').textContent = t.en;
    $('v-seq').textContent = t.seq;
    $('v-rx').textContent = t.rx + ' /s';
    if (age < TEL_FRESH_MS) this.badge('fc-badge', 'good', '实时');
    else if (age < TEL_STALE_MS) this.badge('fc-badge', 'warning', `${(age / 1000).toFixed(1)} s 前`);
    else this.badge('fc-badge', 'critical', `${Math.round(age / 1000)} s 无回传`);
  }

  // Runs every 250 ms: ageing data and the one warning that matters most right now.
  tick(now, s) {
    if (!this.connectedKind) return;
    this.renderTel(now);
    const linkAge = now - this.lastLink;
    const dot = $('conn-dot');
    if (linkAge > LINK_STALE_MS) {
      dot.dataset.state = 'stale';
      $('conn-text').textContent = 'UNO 无响应';
    } else {
      dot.dataset.state = this.connectedKind === 'demo' ? 'demo' : 'on';
      $('conn-text').textContent = this.connectedKind === 'demo' ? '演示模式' : '已连接 UNO';
    }

    const telAge = this.tel ? now - this.lastTel : Infinity;
    const fc = this.tel ? decodeState(this.tel.st) : null;
    let msg = null;
    if (linkAge > LINK_STALE_MS) {
      msg = 'UNO 超过 1 秒没有消息：检查 USB 线，或者 UNO 上的固件是否在运行。';
    } else if (this.linkMsg && !this.linkMsg.radio) {
      msg = 'UNO 上的 nRF24 模块没有响应：检查接线和 3.3 V 供电（带 PA+LNA 的模块要用转接底板）。';
    } else if (this.linkMsg && this.linkMsg.tx && !this.linkMsg.ok) {
      msg = 'UNO 发出的帧都没有应答：飞控没上电或没烧 rf_link 固件、两端频道 / 速率不一致，或者超出距离。';
      this.followSince = 0;
    } else if (s && s.mode === 'armed') {
      if (telAge > TEL_STALE_MS) {
        msg = '收不到飞控回传，电机可能没有响应：检查飞控电源，以及两端的频道和速率是否一致。';
        this.followSince = 0;
      } else if (fc && !fc.armed) {
        if (!this.followSince) this.followSince = now;
        if (now - this.followSince > 700) {
          msg = `飞控没有跟随解锁（回传 ${fc.killed ? 'KILLED' : 'SAFE'}）。按 ⌫ 上锁，确认油门为 0 后再按 Enter。`;
        }
      } else {
        this.followSince = 0;
      }
    } else if (fc && !fc.owner && telAge < TEL_STALE_MS) {
      msg = '飞控当前由 USB 控制，没有接受射频指令。';
    }
    this.warn(msg);
  }

  warn(msg) {
    const el = $('warn');
    el.hidden = !msg;
    if (msg && el.textContent !== msg) el.textContent = msg;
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
    const t = new Date();
    const ts = t.toTimeString().slice(0, 8) + '.' + String(t.getMilliseconds()).padStart(3, '0');
    line.textContent = `${ts}  ${text}`;
    el.append(line);
    while (el.childElementCount > MAX_LOG) el.firstElementChild.remove();
    if (atBottom) el.scrollTop = el.scrollHeight;
  }
}
