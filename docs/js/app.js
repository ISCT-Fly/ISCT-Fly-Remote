// Wiring: buttons, keyboard, link events.

import { SerialLink, DemoLink, serialSupported } from './link.js';
import { Controller } from './control.js';
import { Hud } from './hud.js';
import { parseLine } from './protocol.js';
import { t, getLang, setLang, applyStatic, onLangChange } from './i18n.js';

const $ = (id) => document.getElementById(id);

applyStatic();
const hud = new Hud();
const ctl = new Controller((s, c) => hud.state(s, c));
let link = null;
let keysOn = true;
let showRaw = false;

if (!serialSupported) {
  $('no-serial').hidden = false;
  $('btn-connect').disabled = true;
}

// ---------------------------------------------------------------- connection

async function connect(kind, anyPort = false) {
  if (link) await disconnect();
  const l = kind === 'demo' ? new DemoLink() : new SerialLink();
  l.onLine = onLine;
  l.onClose = (reason) => {
    if (link !== l) return;          // we closed it ourselves
    link = null;
    ctl.stop();
    hud.disconnected(reason);
  };
  try {
    await l.open(anyPort);
  } catch (e) {
    if (e.name !== 'NotFoundError') hud.log(t('log.connFail', { msg: e.message }), 'err');  // NotFoundError = picker cancelled
    return;
  }
  link = l;
  hud.connected(kind);
  l.send('info');
  ctl.start(l);
}

async function disconnect() {
  const l = link;
  link = null;
  ctl.stop();
  if (l) await l.close();
  hud.disconnected(t('log.disconnected'));
}

function onLine(line) {
  const m = parseLine(line);
  if (!m) {
    if (line.trim()) hud.log(line);
    return;
  }
  if (showRaw && (m.k === 'link' || m.k === 'tel')) hud.log(line, 'raw');
  hud.update(m);
  if (m.k === 'fs') ctl.bridgeFailsafe();
}

$('btn-connect').addEventListener('click', (e) => {
  if (link && link.kind === 'serial') disconnect();
  else connect('serial', e.shiftKey);   // Shift-click: show every serial port, not only Arduino ones
});

$('btn-demo').addEventListener('click', () => {
  if (link && link.kind === 'demo') disconnect();
  else connect('demo');
});

// ---------------------------------------------------------------- on-screen controls

function press(btn, fn) {
  btn.addEventListener('click', () => {
    fn();
    btn.blur();                         // keep Space/Enter for the keyboard controls
  });
}
press($('btn-kill'), () => ctl.kill());
press($('btn-arm'), () => ctl.arm());
press($('btn-disarm'), () => ctl.disarm());

press($('btn-keys'), () => {
  keysOn = !keysOn;
  if (!keysOn) { ctl.disarm(); ctl.safe(); }
  hud.setKeysEnabled(keysOn);
  hud.log(t(keysOn ? 'log.keysOn' : 'log.keysOff'), 'sys');
});

$('cap').addEventListener('change', (e) => {
  ctl.setCap(+e.target.value * 10);
  e.target.blur();
});
ctl.setCap(+$('cap').value * 10);

$('raw').addEventListener('change', (e) => { showRaw = e.target.checked; });

// ---------------------------------------------------------------- language

press($('btn-lang'), () => setLang(getLang() === 'zh' ? 'en' : 'zh'));
onLangChange(() => {
  hud.relabel();
  hud.log(t('log.lang'), 'sys');
});

$('cmd-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const text = $('cmd').value.trim();
  if (!text || !link) return;
  hud.log('> ' + text, 'tx');
  link.send(text);
  $('cmd').value = '';
});

// ---------------------------------------------------------------- keyboard

const isTyping = (e) => {
  const t = e.target;
  return !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
};

window.addEventListener('keydown', (e) => {
  if (!ctl.running) return;
  const killKey = e.code === 'Escape' || (e.code === 'Space' && !isTyping(e));
  if (!killKey) {
    if (!keysOn || isTyping(e)) return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;   // leave browser shortcuts alone
  }
  if (ctl.keyDown(e)) e.preventDefault();
});

window.addEventListener('keyup', (e) => {
  if (ctl.keyUp(e) && !isTyping(e)) e.preventDefault();
});

// Lost focus or hidden: keyups may never arrive.  Throttle to 0, servos centred, stay armed.
window.addEventListener('blur', () => {
  if (!ctl.running) return;
  ctl.safe();
  hud.log(t('log.blur'), 'sys');
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden && ctl.running) ctl.safe();
});
// Closing the page: say so right away instead of waiting for the UNO's 300 ms timeout.
window.addEventListener('pagehide', () => { if (link) link.send('kill'); });

setInterval(() => hud.tick(performance.now(), ctl.running ? ctl.s : null), 250);
