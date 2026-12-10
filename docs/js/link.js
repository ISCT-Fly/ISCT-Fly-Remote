// Transport to the UNO bridge.  Two interchangeable implementations, same interface
// as the FlapFC test bench (ISCT-Fly-Firmware docs/js/link.js):
//   open()            -> Promise
//   send(line)        -> queue one command line
//   close()           -> Promise
//   onLine(text)      -> called for every received line
//   onClose(reason)   -> called once when the link ends
//
// SerialLink talks to the UNO R4 Minima's USB serial port through Web Serial.
// DemoLink runs a model of the bridge *and* the flight controller in the browser,
// including every failsafe, so the page can be tried without hardware.

import { checkCtrl, PROTO_VERSION } from './protocol.js';
import { t } from './i18n.js';

export const serialSupported = 'serial' in navigator;

const ARDUINO_VID = 0x2341; // UNO R4 Minima enumerates as 2341:0069

export class SerialLink {
  constructor() {
    this.onLine = () => {};
    this.onClose = () => {};
    this.port = null;
    this.reader = null;
    this.writer = null;
    this.closing = false;
    this.kind = 'serial';
  }

  // anyPort: list every serial port (for clone boards with another USB vendor ID)
  async open(anyPort = false) {
    this.port = await navigator.serial.requestPort(anyPort ? {} : { filters: [{ usbVendorId: ARDUINO_VID }] });
    await this.port.open({ baudRate: 115200 });
    try {
      await this.port.setSignals({ dataTerminalReady: true, requestToSend: true });
    } catch (e) { /* not every platform lets us set the lines */ }
    this.writer = this.port.writable.getWriter();
    this.readLoop();
  }

  async readLoop() {
    const decoder = new TextDecoder();
    let pending = '';
    let reason = t('log.disconnected');
    try {
      this.reader = this.port.readable.getReader();
      for (;;) {
        const { value, done } = await this.reader.read();
        if (done) break;
        pending += decoder.decode(value, { stream: true });
        let nl;
        while ((nl = pending.indexOf('\n')) >= 0) {
          const line = pending.slice(0, nl).replace(/\r$/, '');
          pending = pending.slice(nl + 1);
          this.onLine(line);
        }
        if (pending.length > 8192) pending = ''; // garbage without line ends
      }
    } catch (e) {
      if (!this.closing) reason = t('log.lost', { msg: e.message });
    } finally {
      try { if (this.reader) this.reader.releaseLock(); } catch (e) { /* already released */ }
      if (!this.closing) await this.close(true);
      this.onClose(reason);
    }
  }

  send(line) {
    if (!this.writer) return;
    this.writer.write(new TextEncoder().encode(line + '\n')).catch(() => {});
  }

  async close(fromReader = false) {
    this.closing = true;
    try { if (!fromReader && this.reader) await this.reader.cancel(); } catch (e) { /* ignore */ }
    try { if (this.writer) await this.writer.close(); } catch (e) { /* ignore */ }
    this.writer = null;
    try { if (this.port) await this.port.close(); } catch (e) { /* ignore */ }
    this.port = null;
  }
}

// ---------------------------------------------------------------- demo

const FC_CH = 76;          // the simulated FC is built with the rf_proto.h defaults
const FC_RATE = 250;
const PC_TIMEOUT_MS = 300; // bridge/include/config.h
const SERVO_SAFE = 1500;
const ACT_TIMEOUT_MS = 600; // FC motor dead-man
const RF_LOST_MS = 1000;    // FC: no frame for this long -> safe stop

export class DemoLink {
  constructor() {
    this.onLine = () => {};
    this.onClose = () => {};
    this.kind = 'demo';
    this.loss = 0.03;       // per-attempt loss probability
    this.rfOff = false;
    this.timers = [];
  }

  async open() {
    const now = performance.now();
    this.bridge = {
      cur: { flags: 0, motor: 0, servo: [SERVO_SAFE, SERVO_SAFE, SERVO_SAFE] },
      lastPc: 0, pcSeen: false, fsActive: true, seq: 0,
      st: { tx: 0, ok: 0, lost: 0, retr: 0 }, hist: Array(5).fill({ tx: 0, ok: 0, lost: 0, retr: 0 }), histI: 0,
      lastTelOut: 0, cfg: { ch: FC_CH, pa: 1, rate: FC_RATE },
    };
    this.fc = {
      armed: false, killed: false, owner: false, motorSet: 0, motor: 0, lastLive: 0, lastRx: 0,
      lastSeq: 0, rxCnt: 0, rxPerS: 0, secT0: now, enc: 0, vbat: 3.95, servo: [0, 0, 0], lastPoll: now,
    };
    this.timers.push(setInterval(() => this.tick(performance.now()), 20));
    this.timers.push(setInterval(() => this.report(), 200));
    // like the real board, hello comes in answer to the page's 'info'
  }

  emit(obj) { this.onLine(JSON.stringify(obj)); }

  hello() {
    const c = this.bridge.cfg;
    this.emit({ k: 'hello', fw: 'ISCT-Fly-RF-Bridge', ver: '0.1', proto: PROTO_VERSION, radio: true, plus: true, ch: c.ch, pa: c.pa, rate: c.rate });
  }

  // ---- bridge model (bridge/lib/bridge_core/control.cpp + src/main.cpp)

  frame(now) {
    const b = this.bridge;
    const f = { flags: b.cur.flags, motor: b.cur.motor, servo: [...b.cur.servo], seq: b.seq };
    b.seq = (b.seq + 1) & 0xff;
    if (!b.pcSeen || now - b.lastPc > PC_TIMEOUT_MS) {
      f.flags = 2; f.motor = 0; f.servo = [SERVO_SAFE, SERVO_SAFE, SERVO_SAFE];
      if (!b.fsActive) { b.fsActive = true; this.emit({ k: 'fs', why: 'pc_timeout' }); }
    }
    return f;
  }

  sendFrame(now) {
    const b = this.bridge;
    const f = this.frame(now);
    b.st.tx++;
    const matched = b.cfg.ch === FC_CH && b.cfg.rate === FC_RATE && !this.rfOff;
    let tries = 0, ok = false;
    for (let a = 0; a < 4 && matched; a++) {
      if (Math.random() >= this.loss) { ok = true; break; }
      tries++;
    }
    if (!ok) { b.st.lost++; b.st.retr += 3; return; }
    b.st.ok++; b.st.retr += tries;
    const t = this.fcReceive(f, now);
    if (now - b.lastTelOut >= 100) { b.lastTelOut = now; this.emit(t); }
  }

  tick(now) {
    this.fcPoll(now);
    this.sendFrame(now);
  }

  report() {
    const b = this.bridge;
    const cur = { ...b.st };
    const old = b.hist[b.histI];
    b.hist[b.histI] = cur;
    b.histI = (b.histI + 1) % b.hist.length;
    this.emit({ k: 'link', tx: cur.tx - old.tx, ok: cur.ok - old.ok, lost: cur.lost - old.lost, retr: cur.retr - old.retr, radio: true, fs: b.fsActive ? 1 : 0, drop: 0 });
  }

  // ---- flight-controller model (the planned rf_link.c in ISCT-Fly-Firmware)

  fcSafeStop() { this.fc.armed = false; this.fc.motorSet = 0; }

  fcReceive(c, now) {
    const fc = this.fc;
    fc.lastRx = now; fc.lastSeq = c.seq; fc.rxCnt++; fc.owner = true;
    if (c.flags & 2) {
      this.fcSafeStop();
      fc.killed = true;
    } else {
      if (!(c.flags & 1)) {
        fc.killed = false;
        if (fc.armed) this.fcSafeStop();
      } else if (!fc.armed && !fc.killed && c.motor === 0) {
        fc.armed = true;
      }
      if (fc.armed) { fc.motorSet = Math.min(1000, c.motor); fc.lastLive = now; }
      c.servo.forEach((us, i) => { if (us === 0 || (us >= 500 && us <= 2500)) fc.servo[i] = us; });
    }
    const st = (fc.armed ? 1 : 0) | (fc.owner ? 2 : 0) | (fc.killed ? 4 : 0);
    const vb = Math.round(fc.vbat * 100) / 100;
    return { k: 'tel', seq: fc.lastSeq, st, rx: fc.rxPerS, vb, m: Math.round(fc.motor), en: fc.enc };
  }

  fcPoll(now) {
    const fc = this.fc;
    const dt = Math.max(0, (now - fc.lastPoll) / 1000);
    fc.lastPoll = now;
    if (fc.armed && now - fc.lastLive > ACT_TIMEOUT_MS) this.fcSafeStop();         // act_poll()
    if (fc.owner && now - fc.lastRx > RF_LOST_MS) { this.fcSafeStop(); fc.owner = false; }
    fc.motor += (fc.motorSet - fc.motor) * Math.min(1, dt / 0.15);
    if (fc.motor < 0.5 && fc.motorSet === 0) fc.motor = 0;
    fc.enc = ((fc.enc + Math.round(fc.motor * 2 * dt) + 32768) % 65536) - 32768;
    const sag = fc.motor * 0.0004;
    fc.vbat += ((3.95 - sag + (Math.random() - 0.5) * 0.01) - fc.vbat) * Math.min(1, dt * 4);
    if (now - fc.secT0 >= 1000) { fc.secT0 = now; fc.rxPerS = fc.rxCnt; fc.rxCnt = 0; }
  }

  // ---- host commands (bridge/lib/bridge_core/cmd_parse.cpp)

  send(line) {
    const now = performance.now();
    const argv = line.trim().split(/\s+/).filter(Boolean);
    if (!argv.length) return;
    const b = this.bridge;
    const c = argv[0];
    const err = (msg) => this.emit({ k: 'err', msg });

    if (c === 'C') {
      const e = checkCtrl(argv);
      if (e) return err(e);
      const v = argv.slice(1).map(Number);
      b.cur = { flags: v[0], motor: v[1], servo: v.slice(2) };
      b.lastPc = now; b.pcSeen = true; b.fsActive = false;
      return;
    }
    if (c === 'kill') {
      b.cur = { flags: 2, motor: 0, servo: [SERVO_SAFE, SERVO_SAFE, SERVO_SAFE] };
      b.lastPc = now; b.pcSeen = true; b.fsActive = false;
      this.sendFrame(now);
      return;
    }
    if (c === 'info') return this.hello();
    if (c === 'cfg') {
      if (argv.length === 3) {
        const v = /^\d{1,5}$/.test(argv[2]) ? +argv[2] : NaN;
        if (argv[1] === 'ch' && v >= 0 && v <= 83) b.cfg.ch = v;
        else if (argv[1] === 'pa' && v >= 0 && v <= 3) b.cfg.pa = v;
        else if (argv[1] === 'rate' && (v === 250 || v === 1000)) b.cfg.rate = v;
        else return err('cfg <ch|pa|rate> <value>');
      } else if (argv.length !== 1) {
        return err('cfg <ch|pa|rate> <value>');
      }
      this.emit({ k: 'cfg', ...b.cfg });
      return;
    }
    if (c === 'demo') {   // only in the demo: break the radio on purpose
      if (argv[1] === 'rf' && (argv[2] === 'off' || argv[2] === 'on')) {
        this.rfOff = argv[2] === 'off';
        return this.onLine(t(this.rfOff ? 'demo.rfOff' : 'demo.rfOn'));
      }
      if (argv[1] === 'loss' && /^\d{1,3}$/.test(argv[2] || '') && +argv[2] <= 100) {
        this.loss = +argv[2] / 100;
        return this.onLine(t('demo.loss', { v: +argv[2] }));
      }
      return this.onLine(t('demo.help'));
    }
    err('unknown command');
  }

  async close() {
    this.timers.forEach(clearInterval);
    this.timers = [];
    this.onClose(t('demo.stopped'));
  }
}
