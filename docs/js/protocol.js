// Text protocol between this page and the UNO bridge (see bridge/src/host_link.cpp).
//
//   page -> UNO   C <flags> <motor> <s1> <s2> <s3>   set-point + heartbeat, 20 Hz
//                 kill | info | cfg | cfg ch <0..83> | cfg pa <0..3> | cfg rate <250|1000>
//   UNO -> page   one JSON object per line, "k" says which:
//                 hello, link (every 200 ms), tel (FC telemetry, <= 10 Hz), fs, cfg, err

export const PROTO_VERSION = 1;

export const FLAG_ARM = 0x01;
export const FLAG_KILL = 0x02;

export const ST_ARMED = 0x01;
export const ST_OWNER = 0x02;
export const ST_KILLED = 0x04;

export const PA_NAMES = ['MIN', 'LOW', 'HIGH', 'MAX'];

export function ctrlLine(flags, motor, servo) {
  return `C ${flags} ${Math.round(motor)} ${servo.map((v) => Math.round(v)).join(' ')}`;
}

// A JSON line from the bridge, or null for plain text.
export function parseLine(line) {
  const t = line.trim();
  if (!t.startsWith('{')) return null;
  try {
    const m = JSON.parse(t);
    return m && typeof m === 'object' && typeof m.k === 'string' ? m : null;
  } catch (e) {
    return null;
  }
}

export function decodeState(st) {
  return { armed: !!(st & ST_ARMED), owner: !!(st & ST_OWNER), killed: !!(st & ST_KILLED) };
}

// Same validation as the bridge firmware (bridge/lib/bridge_core/cmd_parse.cpp).
// Returns null when valid, otherwise the error text the bridge would send.
export function checkCtrl(argv) {
  if (argv.length !== 6) return 'C needs 5 numbers';
  const v = argv.slice(1).map((s) => (/^\d{1,5}$/.test(s) ? +s : NaN));
  if (v.some((x) => !Number.isFinite(x))) return 'C: not a number';
  if (v[0] > 3) return 'C: flags 0..3';
  if (v[1] > 1000) return 'C: motor 0..1000';
  if (v.slice(2).some((us) => !(us === 0 || (us >= 500 && us <= 2500)))) return 'C: servo 0 or 500..2500';
  return null;
}
