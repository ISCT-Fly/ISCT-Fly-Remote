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

// What the key panel shows, in this order.
export const KEY_HELP = [
  { codes: ['Space', 'Escape'], keys: ['Space', 'Esc'], text: 'KILL：立即停机并上锁' },
  { codes: ['Enter'], keys: ['Enter'], text: 'KILLED → SAFE；SAFE 且油门为 0 时再按一次解锁' },
  { codes: ['Backspace'], keys: ['⌫'], text: '上锁（回到 SAFE）' },
  { codes: ['KeyW', 'KeyS'], keys: ['W', 'S'], text: '按住加 / 减油门，每 50 ms ±1%（按住 Shift ±0.2%）' },
  { codes: ['Digit0'], keys: ['0'], text: '油门归零' },
  { codes: ['ArrowLeft', 'ArrowRight'], keys: ['←', '→'], text: '舵机 1 偏转 ±400 µs，松开回中' },
  { codes: ['ArrowUp', 'ArrowDown'], keys: ['↑', '↓'], text: '舵机 2' },
  { codes: ['KeyQ', 'KeyE'], keys: ['Q', 'E'], text: '舵机 3' },
];
