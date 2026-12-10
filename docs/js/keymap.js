// Key bindings: pure data, edit freely.
// Keys are matched on e.code (the physical key), so they work on any keyboard layout.
// Switch the IME to English before flying: a Japanese/Korean/Chinese IME can swallow keys.

export const KEYMAP = {
  Space: { act: 'kill' }, Escape: { act: 'kill' },
  Enter: { act: 'arm' }, Backspace: { act: 'disarm' },
  KeyW: { act: 'throttle', dir: +1 }, KeyS: { act: 'throttle', dir: -1 },
  Digit0: { act: 'zero' },
  ArrowLeft: { act: 'servo', ch: 0, dir: -1 }, ArrowRight: { act: 'servo', ch: 0, dir: +1 },
  ArrowUp:   { act: 'servo', ch: 1, dir: +1 }, ArrowDown:  { act: 'servo', ch: 1, dir: -1 },
  KeyQ:      { act: 'servo', ch: 2, dir: -1 }, KeyE:       { act: 'servo', ch: 2, dir: +1 },
};

export const SERVO_CENTER = [1500, 1500, 1500]; // us; which servo drives which part of the
                                                // flapping mechanism depends on the airframe
export const SERVO_THROW = 400;      // us deflection while a servo key is held
export const THROTTLE_STEP = 10;     // permille per 50 ms tick while W/S is held
export const THROTTLE_FINE = 2;      // ... with Shift held

// What the key panel shows, in this order, in each interface language.
export const KEY_HELP = [
  { codes: ['Space', 'Escape'], keys: ['Space', 'Esc'],
    text: { zh: 'KILL：立即停机并上锁', en: 'KILL: stop now and disarm' } },
  { codes: ['Enter'], keys: ['Enter'],
    text: { zh: 'KILLED → SAFE；SAFE 且油门为 0 时再按一次解锁', en: 'KILLED → SAFE; press again in SAFE with throttle 0 to arm' } },
  { codes: ['Backspace'], keys: ['⌫'],
    text: { zh: '上锁（回到 SAFE）', en: 'Disarm (back to SAFE)' } },
  { codes: ['KeyW', 'KeyS'], keys: ['W', 'S'],
    text: { zh: '按住加 / 减油门，每 50 ms ±1%（按住 Shift ±0.2%）', en: 'Hold to raise / lower throttle, ±1% per 50 ms (±0.2% with Shift)' } },
  { codes: ['Digit0'], keys: ['0'],
    text: { zh: '油门归零', en: 'Throttle to 0' } },
  { codes: ['ArrowLeft', 'ArrowRight'], keys: ['←', '→'],
    text: { zh: '舵机 1 偏转 ±400 µs，松开回中', en: 'Servo 1 ±400 µs, centres on release' } },
  { codes: ['ArrowUp', 'ArrowDown'], keys: ['↑', '↓'],
    text: { zh: '舵机 2', en: 'Servo 2' } },
  { codes: ['KeyQ', 'KeyE'], keys: ['Q', 'E'],
    text: { zh: '舵机 3', en: 'Servo 3' } },
];
