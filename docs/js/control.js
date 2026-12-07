// Pilot intent: the keyboard only changes this state; tick() sends it to the bridge
// as a C line every 50 ms.  The 50 Hz radio tick itself lives on the UNO, so a
// stalled or backgrounded page simply stops the heartbeat and the UNO sends KILL.
//
// mode: safe   - disarmed, motor 0 (servos still follow the keys, for bench checks)
//       armed  - the FC runs the motor at s.motor
//       killed - motor 0 + KILL flag; Enter goes back to safe

import { KEYMAP, SERVO_CENTER, SERVO_THROW, THROTTLE_STEP, THROTTLE_FINE } from './keymap.js';
import { ctrlLine, FLAG_ARM, FLAG_KILL } from './protocol.js';

export const TICK_MS = 50;

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export class Controller {
  constructor(onState) {
    this.onState = onState;
    this.link = null;
    this.timer = null;
    this.held = new Set();     // throttle / servo keys being held
    this.pressed = new Set();  // every mapped key that is down, for the key panel
    this.fine = false;
    this.cap = 300;            // throttle limit, permille
    this.s = this.initial();
  }

  initial() { return { mode: 'safe', motor: 0, servo: [...SERVO_CENTER] }; }

  get running() { return this.timer !== null; }

  start(link) {
    this.stop();
    this.link = link;
    this.s = this.initial();
    this.tick();
    this.timer = setInterval(() => this.tick(), TICK_MS);
  }

  stop() {
    clearInterval(this.timer);
    this.timer = null;
    this.link = null;
    this.held.clear();
    this.pressed.clear();
    this.s = this.initial();
    this.emit();
  }

  emit() { this.onState(this.s, this); }

  // Returns true when the key belongs to us (the caller then calls preventDefault,
  // so arrows do not scroll and Space does not press a focused button).
  keyDown(e) {
    this.fine = e.shiftKey;
    const k = KEYMAP[e.code];
    if (!k) return false;
    this.pressed.add(e.code);
    if (e.repeat && k.act !== 'throttle' && k.act !== 'servo') return true;
    switch (k.act) {
      case 'kill': this.kill(); break;
      case 'arm': this.arm(); break;
      case 'disarm': this.disarm(); break;
      case 'zero': this.s.motor = 0; break;
      default: this.held.add(e.code);
    }
    this.emit();
    return true;
  }

  keyUp(e) {
    this.fine = e.shiftKey;
    this.held.delete(e.code);
    const mine = this.pressed.delete(e.code);
    if (mine) this.emit();
    return !!KEYMAP[e.code];
  }

  arm() {
    if (this.s.mode === 'killed') this.s.mode = 'safe';                    // first press: leave kill
    else if (this.s.mode === 'safe' && this.s.motor === 0) this.s.mode = 'armed';
    this.emit();
  }

  disarm() {
    this.s.mode = 'safe';
    this.s.motor = 0;
    this.emit();
  }

  kill() {
    this.held.clear();
    this.s = { mode: 'killed', motor: 0, servo: [...SERVO_CENTER] };
    if (this.link) this.link.send('kill');                                 // do not wait for the tick
    this.emit();
  }

  // The bridge reports it stopped hearing us (tab in background, page hung).
  // The FC is now latched in KILL; make the pilot re-arm on purpose.
  bridgeFailsafe() {
    if (this.s.mode === 'armed') {
      this.held.clear();
      this.s = { mode: 'killed', motor: 0, servo: [...SERVO_CENTER] };
      this.emit();
    }
  }

  // Window lost focus or the tab was hidden: keys may be released without us seeing
  // the keyup, so drop throttle to 0 and centre the servos.  Stay armed.
  safe() {
    this.held.clear();
    this.pressed.clear();
    this.s.motor = 0;
    this.s.servo = [...SERVO_CENTER];
    this.emit();
  }

  setCap(permille) {
    this.cap = clamp(permille, 0, 1000);
    this.s.motor = Math.min(this.s.motor, this.cap);
    this.emit();
  }

  tick() {
    const servo = [...SERVO_CENTER];
    for (const code of this.held) {
      const k = KEYMAP[code];
      if (!k) continue;
      if (k.act === 'throttle' && this.s.mode === 'armed') {
        const step = this.fine ? THROTTLE_FINE : THROTTLE_STEP;
        this.s.motor = clamp(this.s.motor + k.dir * step, 0, this.cap);
      } else if (k.act === 'servo' && this.s.mode !== 'killed') {
        servo[k.ch] += k.dir * SERVO_THROW;
      }
    }
    if (this.s.mode !== 'armed') this.s.motor = 0;
    this.s.motor = Math.min(this.s.motor, this.cap);
    this.s.servo = servo.map((us) => (us === 0 ? 0 : clamp(us, 500, 2500)));
    const flags = (this.s.mode === 'armed' ? FLAG_ARM : 0) | (this.s.mode === 'killed' ? FLAG_KILL : 0);
    if (this.link) this.link.send(ctrlLine(flags, this.s.motor, this.s.servo));
    this.emit();
  }
}
