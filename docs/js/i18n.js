// Interface language (Chinese / English).
//
// Static text in index.html carries data-i18n (textContent), data-i18n-html (our own
// strings with <code>/<kbd>), data-i18n-title, data-i18n-placeholder or
// data-i18n-aria (aria-label).  Code calls t('key', { var: value }).
// Choice order: ?lang=en|zh in the URL, then the saved choice, then Chinese.

const STORE_KEY = 'isct-fly-ground-lang';

const zh = {
  'doc.title': 'ISCT-Fly 地面站',
  'doc.desc': 'ISCT-Fly 扑翼机键盘遥控：网页 → USB → UNO R4 Minima → nRF24 → 飞控，飞控状态经 ACK 回传。',
  'lang.button': 'English',
  'lang.aria': 'Switch the interface to English',
  'brand': 'ISCT-Fly 地面站',

  'conn.off': '未连接',
  'conn.serial': '已连接 UNO',
  'conn.demo': '演示模式',
  'conn.stale': 'UNO 无响应',
  'btn.demo': '演示模式',
  'btn.demoStop': '停止演示',
  'btn.connect': '连接 UNO',
  'btn.disconnect': '断开',
  'btn.connectTitle': '按住 Shift 点击可以列出所有串口（非 Arduino 原厂的板子）',
  'notice.noSerial': '当前浏览器不支持 Web Serial，无法连接 UNO。请用电脑版 Chrome 或 Edge 打开本页；“演示模式”仍可使用。',

  'control.aria': '控制',
  'mode.off': '未连接',
  'mode.offHint': '连接 UNO，或打开演示模式先熟悉键位',
  'mode.safeHint': '已上锁，电机不转。油门为 0 时按 Enter 解锁',
  'mode.armedHint': '电机受控：按住 W / S 调油门，Space 或 Esc 立即停机',
  'mode.killedHint': '已停机并上锁。按 Enter 回到 SAFE',
  'btn.arm': '解锁',
  'btn.clearKill': '解除 KILL',
  'btn.disarm': '上锁',
  'btn.keysOn': '键盘控制：开',
  'btn.keysOff': '键盘控制：关',
  'cap.label': '油门上限',

  'thr.title': '油门设定',
  'thr.cap': '上限 {v}',
  'thr.capTitle': '油门上限',
  'thr.actual': '飞控实际输出：',
  'thr.actualTitle': '飞控实际输出',
  'thr.legend': '为实际输出位置',
  'servo.title': '舵机',
  'servo.n': '舵机 {n}',
  'servo.hint': '松开按键自动回中（1500 µs）。三路舵机对应扑翼机构的哪一路，按实际机构改 <code>js/keymap.js</code>。',

  'link.title': '射频链路（UNO → 飞控）',
  'link.okrate': '成功率',
  'link.retr': '平均重发',
  'link.rx': '飞控收帧',
  'link.meter': '链路成功率',
  'link.txok': '发送 / 应答 / 丢失（近 1 s）',
  'link.radio': 'nRF24 模块',
  'link.fs': 'UNO 失控保护',
  'link.cfg': '频道 / 速率 / 功率',
  'link.radioOk': '正常',
  'link.radioDown': '未响应',
  'link.fsOn': '已触发（在发 KILL）',
  'link.fsOff': '未触发',

  'badge.noData': '无数据',
  'badge.good': '良好',
  'badge.radioDown': '模块未响应',
  'badge.idle': '未发送',
  'badge.poor': '很差',
  'badge.noAck': '无应答',
  'badge.fair': '一般',
  'badge.live': '实时',
  'badge.ago': '{s} s 前',
  'badge.stale': '{s} s 无回传',

  'fc.title': '飞控回传',
  'fc.state': '飞控状态',
  'fc.motor': '电机输出',
  'fc.vbat': '电池',
  'fc.batMeter': '电池电压',
  'fc.owner': '射频掌控',
  'fc.killed': 'KILL 锁存',
  'fc.enc': '编码器计数',
  'fc.seq': '最近应答序号',
  'fc.ownerNo': '否（USB 在控制）',
  'yes': '是',
  'no': '否',

  'keys.title': '键位',
  'keys.hint': '按物理键位识别；控制前把输入法切到英文。在控制台输入框里打字时只有 Esc 生效。',

  'console.title': '控制台',
  'console.raw': '显示链路 / 遥测原始行',
  'console.send': '发送',
  'console.hint': '改频道或速率后，飞控端的 <code>rf_proto.h</code> 也要同步修改，否则链路会断。演示模式下可以输入 <code>demo rf off</code> 模拟射频中断。',
  'footer': '网页只发送“意图”（模式、油门、舵机），每 50 ms 一行；50 Hz 射频节拍由 UNO 负责。网页 300 ms 不说话，UNO 改发 KILL；射频 1 s 中断，飞控自行停机上锁。',

  'fw.info': '{fw} {ver} · 频道 {ch} · {rate} · 功率 {pa}',
  'fw.demoTag': '（演示）',

  'log.lang': '界面语言：中文',
  'log.demo': '演示模式：网页里模拟了 UNO 和飞控，含全部失控保护。',
  'log.serial': '已连接 UNO。',
  'log.mode': '模式 {a} → {b}',
  'log.hello': 'UNO：{fw} {ver}，nRF24 {radio}，频道 {ch}，{rate}',
  'log.radioPlus': '正常（nRF24L01+）',
  'log.radioNoPlus': '正常（非 + 版，已退回 1 Mbps）',
  'log.radioDown': '未响应',
  'log.proto': '协议版本不一致：UNO 是 {a}，网页是 {b}。请更新其中一端。',
  'log.cfg': '射频参数：频道 {ch}，速率 {rate}，功率 {pa}（飞控端要同步修改）',
  'log.fsPc': 'UNO 失控保护：300 ms 没收到网页指令，已改发 KILL。重新解锁需要先按 Enter。',
  'log.fsOther': 'UNO 失控保护：{why}',
  'log.err': 'UNO 报错：{msg}',
  'log.connFail': '连接失败：{msg}',
  'log.disconnected': '已断开',
  'log.lost': '连接中断：{msg}',
  'log.keysOn': '键盘控制已开启。',
  'log.keysOff': '键盘控制已关闭（Space / Esc 仍然可以 KILL）。',
  'log.blur': '窗口失去焦点：油门归零、舵机回中。',

  'demo.stopped': '演示已停止',
  'demo.rfOff': '(演示) 射频链路已切断',
  'demo.rfOn': '(演示) 射频链路已恢复',
  'demo.loss': '(演示) 单次发送丢包率 {v}%',
  'demo.help': '(演示) demo rf off|on 切断/恢复射频；demo loss <0..100> 设置丢包率',

  'warn.unoStale': 'UNO 超过 1 秒没有消息：检查 USB 线，或者 UNO 上的固件是否在运行。',
  'warn.radioDown': 'UNO 上的 nRF24 模块没有响应：检查接线和 3.3 V 供电（带 PA+LNA 的模块要用转接底板）。',
  'warn.noAck': 'UNO 发出的帧都没有应答：飞控没上电或没烧 rf_link 固件、两端频道 / 速率不一致，或者超出距离。',
  'warn.noTel': '收不到飞控回传，电机可能没有响应：检查飞控电源，以及两端的频道和速率是否一致。',
  'warn.follow': '飞控没有跟随解锁（回传 {st}）。按 ⌫ 上锁，确认油门为 0 后再按 Enter。',
  'warn.usbOwner': '飞控当前由 USB 控制，没有接受射频指令。',
};

const en = {
  'doc.title': 'ISCT-Fly Ground Station',
  'doc.desc': 'Keyboard remote control for the ISCT-Fly flapping-wing aircraft: web page → USB → UNO R4 Minima → nRF24 → flight controller, with FC status returned in the ACK.',
  'lang.button': '中文',
  'lang.aria': '把界面切换为中文',
  'brand': 'ISCT-Fly Ground Station',

  'conn.off': 'Not connected',
  'conn.serial': 'UNO connected',
  'conn.demo': 'Demo mode',
  'conn.stale': 'UNO not responding',
  'btn.demo': 'Demo',
  'btn.demoStop': 'Stop demo',
  'btn.connect': 'Connect UNO',
  'btn.disconnect': 'Disconnect',
  'btn.connectTitle': 'Shift-click to list every serial port (boards that are not genuine Arduino)',
  'notice.noSerial': 'This browser has no Web Serial, so it cannot connect to the UNO. Open this page in desktop Chrome or Edge; Demo still works here.',

  'control.aria': 'Control',
  'mode.off': 'Not connected',
  'mode.offHint': 'Connect the UNO, or try Demo first to learn the keys',
  'mode.safeHint': 'Disarmed, motor off. Press Enter to arm while throttle is 0',
  'mode.armedHint': 'Motor live: hold W / S for throttle, Space or Esc stops at once',
  'mode.killedHint': 'Stopped and disarmed. Press Enter to return to SAFE',
  'btn.arm': 'Arm',
  'btn.clearKill': 'Clear KILL',
  'btn.disarm': 'Disarm',
  'btn.keysOn': 'Keyboard: on',
  'btn.keysOff': 'Keyboard: off',
  'cap.label': 'Throttle cap',

  'thr.title': 'Throttle set-point',
  'thr.cap': 'cap {v}',
  'thr.capTitle': 'Throttle cap',
  'thr.actual': 'FC actual output: ',
  'thr.actualTitle': 'FC actual output',
  'thr.legend': 'marks the actual output',
  'servo.title': 'Servos',
  'servo.n': 'Servo {n}',
  'servo.hint': 'Servos return to centre (1500 µs) when the key is released. Which servo drives which part of the flapping mechanism is set in <code>js/keymap.js</code>.',

  'link.title': 'Radio link (UNO → FC)',
  'link.okrate': 'Success',
  'link.retr': 'Avg retries',
  'link.rx': 'FC frames',
  'link.meter': 'Link success rate',
  'link.txok': 'Sent / acked / lost (last 1 s)',
  'link.radio': 'nRF24 module',
  'link.fs': 'UNO failsafe',
  'link.cfg': 'Channel / rate / power',
  'link.radioOk': 'OK',
  'link.radioDown': 'Not responding',
  'link.fsOn': 'Active (sending KILL)',
  'link.fsOff': 'Inactive',

  'badge.noData': 'No data',
  'badge.good': 'Good',
  'badge.radioDown': 'Module down',
  'badge.idle': 'Not sending',
  'badge.poor': 'Poor',
  'badge.noAck': 'No ACK',
  'badge.fair': 'Fair',
  'badge.live': 'Live',
  'badge.ago': '{s} s ago',
  'badge.stale': 'No data for {s} s',

  'fc.title': 'FC telemetry',
  'fc.state': 'FC state',
  'fc.motor': 'Motor output',
  'fc.vbat': 'Battery',
  'fc.batMeter': 'Battery voltage',
  'fc.owner': 'Radio in control',
  'fc.killed': 'KILL latched',
  'fc.enc': 'Encoder count',
  'fc.seq': 'Last acked seq',
  'fc.ownerNo': 'No (USB in control)',
  'yes': 'Yes',
  'no': 'No',

  'keys.title': 'Keys',
  'keys.hint': 'Keys are matched by physical position; switch the IME to English before flying. While typing in the console box only Esc works.',

  'console.title': 'Console',
  'console.raw': 'Show raw link / telemetry lines',
  'console.send': 'Send',
  'console.hint': 'After changing channel or rate, change <code>rf_proto.h</code> on the flight controller too, or the link drops. In Demo, type <code>demo rf off</code> to simulate a radio cut.',
  'footer': 'The page only sends intent (mode, throttle, servos), one line every 50 ms; the UNO owns the 50 Hz radio tick. If the page goes quiet for 300 ms the UNO sends KILL; if the radio drops for 1 s the flight controller stops and disarms by itself.',

  'fw.info': '{fw} {ver} · ch {ch} · {rate} · PA {pa}',
  'fw.demoTag': ' (demo)',

  'log.lang': 'Interface language: English',
  'log.demo': 'Demo mode: the UNO and the flight controller are simulated in the page, failsafes included.',
  'log.serial': 'UNO connected.',
  'log.mode': 'Mode {a} → {b}',
  'log.hello': 'UNO: {fw} {ver}, nRF24 {radio}, channel {ch}, {rate}',
  'log.radioPlus': 'OK (nRF24L01+)',
  'log.radioNoPlus': 'OK (not a "+" part, fell back to 1 Mbps)',
  'log.radioDown': 'not responding',
  'log.proto': 'Protocol version mismatch: UNO is {a}, page is {b}. Update one of them.',
  'log.cfg': 'Radio settings: channel {ch}, rate {rate}, power {pa} (change the flight controller to match)',
  'log.fsPc': 'UNO failsafe: no command from the page for 300 ms, now sending KILL. Press Enter before arming again.',
  'log.fsOther': 'UNO failsafe: {why}',
  'log.err': 'UNO error: {msg}',
  'log.connFail': 'Connection failed: {msg}',
  'log.disconnected': 'Disconnected',
  'log.lost': 'Connection lost: {msg}',
  'log.keysOn': 'Keyboard control on.',
  'log.keysOff': 'Keyboard control off (Space / Esc still KILL).',
  'log.blur': 'Window lost focus: throttle to 0, servos centred.',

  'demo.stopped': 'Demo stopped',
  'demo.rfOff': '(demo) radio link cut',
  'demo.rfOn': '(demo) radio link restored',
  'demo.loss': '(demo) per-attempt loss {v}%',
  'demo.help': '(demo) demo rf off|on cuts/restores the radio; demo loss <0..100> sets packet loss',

  'warn.unoStale': 'Nothing from the UNO for over 1 s: check the USB cable and that the bridge firmware is running.',
  'warn.radioDown': 'The nRF24 module on the UNO is not responding: check the wiring and the 3.3 V supply (PA+LNA modules need an adapter board).',
  'warn.noAck': 'No frame from the UNO is acknowledged: the flight controller is off or lacks the rf_link firmware, channel / rate differ, or it is out of range.',
  'warn.noTel': 'No telemetry from the flight controller, the motor may not be responding: check FC power and that both ends use the same channel and rate.',
  'warn.follow': 'The flight controller did not arm (it reports {st}). Press ⌫ to disarm, make sure throttle is 0, then press Enter.',
  'warn.usbOwner': 'The flight controller is under USB control and is ignoring radio commands.',
};

const DICT = { zh, en };
const listeners = [];

function initial() {
  try {
    const q = new URLSearchParams(location.search).get('lang');
    if (q === 'en' || q === 'zh') return q;
    const saved = localStorage.getItem(STORE_KEY);
    if (saved === 'en' || saved === 'zh') return saved;
  } catch (e) { /* storage blocked: fall through */ }
  return 'zh';
}

let lang = initial();

export function getLang() { return lang; }

export function t(key, vars) {
  let s = DICT[lang][key] ?? DICT.zh[key] ?? key;
  if (vars) s = s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m));
  return s;
}

export function applyStatic(root = document) {
  document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en';
  document.title = t('doc.title');
  const meta = document.querySelector('meta[name="description"]');
  if (meta) meta.content = t('doc.desc');
  root.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });
  root.querySelectorAll('[data-i18n-html]').forEach((el) => { el.innerHTML = t(el.dataset.i18nHtml); });
  root.querySelectorAll('[data-i18n-title]').forEach((el) => { el.title = t(el.dataset.i18nTitle); });
  root.querySelectorAll('[data-i18n-placeholder]').forEach((el) => { el.placeholder = t(el.dataset.i18nPlaceholder); });
  root.querySelectorAll('[data-i18n-aria]').forEach((el) => { el.setAttribute('aria-label', t(el.dataset.i18nAria)); });
}

export function setLang(next) {
  if (next !== 'zh' && next !== 'en') return;
  lang = next;
  try { localStorage.setItem(STORE_KEY, next); } catch (e) { /* not saved; still switches */ }
  applyStatic();
  listeners.forEach((fn) => fn(lang));
}

export function onLangChange(fn) { listeners.push(fn); }
