# ISCT-Fly-Remote：地面站射频遥控（UNO R4 Minima + nRF24 + 网页）

用电脑键盘遥控 ISCT-Fly 扑翼机。网页把按键变成控制意图，经 USB 交给 Arduino UNO R4 Minima；UNO 用 nRF24L01+ 以 50 Hz 发给飞控板上的 nRF24L01+；飞控的状态搭在 nRF24 的 ACK 里带回来，显示在网页上。

```
键盘 → 网页（Web Serial，20 Hz 文本行）→ UNO R4 Minima（50 Hz 射频节拍）→ nRF24 → 飞控 rf_link
                                         ←──────── ACK payload：状态、电池、电机、编码器 ────────
```

本仓库包含两部分：

| 目录 | 内容 |
|---|---|
| [`bridge/`](bridge) | UNO R4 Minima 桥接固件（PlatformIO）；[`bridge/include/rf_proto.h`](bridge/include/rf_proto.h) 是射频帧格式的唯一来源 |
| [`docs/`](docs) | 网页地面站（纯静态，GitHub Pages 直接托管） |

飞控端的接收代码（`rf_link.c`）属于 [ISCT-Fly-Firmware](https://github.com/ISCT-Fly/ISCT-Fly-Firmware)，见文末“飞控端需要的改动”。

> 状态：桥接固件已编译通过，`pio test -e native` 14 项单元测试全部通过；网页已用内置演示模式（模拟 UNO + 飞控，含全部失控保护）测过。**尚未在实物上运行过**；飞控端 `rf_link.c` 尚未实现，在那之前 UNO 发出的帧不会有应答。

## 硬件接线：UNO R4 Minima ↔ nRF24 模块

nRF24 走 UNO 的硬件 SPI（D11 / D12 / D13），CE 接 D9、CSN 接 D10。模块电源必须是 3.3 V；信号脚耐 5 V，UNO 的 5 V 逻辑可以直接连。

| nRF24 引脚 | UNO R4 Minima | 说明 |
|---|---|---|
| GND | GND | 先接地 |
| VCC | 3.3 V（经 nRF24 转接底板或外置 3.3 V LDO） | **不要接 5 V** |
| CE | D9 | 收发使能 |
| CSN | D10 | SPI 片选 |
| SCK | D13 | 也可用 ICSP 排针 |
| MOSI | D11 | |
| MISO | D12 | |
| IRQ | 不接 | 桥接端用轮询 |

- **供电**：R4 Minima 板载 3.3 V 的电流余量有限，带 PA+LNA 的模块发射时电流会冲高，表现为偶发丢包、模块复位。最省事的是用 5 V→3.3 V 的 nRF24 转接底板，插在 UNO 的 5 V 上。固件每 250 ms 回读一次寄存器，发现模块复位或掉线会自动重新初始化，并在网页上提示。
- **电容**：模块 VCC–GND 就近并一个 10–100 µF 电解 + 0.1 µF 瓷片。
- **天线**：外置 SMA 天线的版本，上电前先拧好天线；桌面联调时功率用 LOW（默认）。
- **模块型号**：请对照丝印确认是 nRF24L01+（或兼容的 PA+LNA 版）。不是 nRF24 系列（如 433 MHz、CC1101）就无法和飞控通信。

## 桥接固件（`bridge/`）

标准 [PlatformIO](https://platformio.org/install) 工程，射频用 [RF24](https://github.com/nRF24/RF24) 库（第一次编译时自动下载）。

```sh
cd bridge
pio run                  # 编译
pio run -t upload        # 经 USB 烧录；找不到端口时双击 UNO 的 RESET 进入 bootloader 再试
pio device monitor       # 串口控制台，115200
pio test -e native       # 在电脑上跑解析器 / 失控保护 / 帧格式的单元测试
```

| 文件 | 作用 |
|---|---|
| `include/rf_proto.h` | 射频帧定义（12 B 控制帧、10 B 遥测帧），飞控仓库原样拷贝这一份 |
| `include/config.h` | 引脚、默认功率 / 速率、各种超时 |
| `lib/bridge_core/cmd_parse.*` | 电脑发来的文本行：切行、解析、范围校验（不依赖 Arduino，可单元测试） |
| `lib/bridge_core/control.*` | 当前设定值、300 ms 电脑超时失控保护、组帧（同上） |
| `src/radio.*` | RF24 封装：初始化、发送、读 ACK payload、统计、掉线检测 |
| `src/host_link.*` | USB 串口：读命令行、输出 JSON；USB 发送缓冲满时丢弃输出行，绝不阻塞射频节拍 |
| `src/main.cpp` | 50 Hz 发射调度 |

### 射频参数（两端必须一致）

| 参数 | 取值 | 备注 |
|---|---|---|
| 频道 | 76（2476 MHz） | 先在飞控上跑 `rfscan` 挑安静频道；只用 0–83 |
| 速率 | 250 kbps | 模块不是真 “+” 版时桥接端自动退回 1 Mbps，并在 hello 里报 `"plus":false,"rate":1000`，飞控端要同步改 |
| 地址 | 5 字节 `{'F','L','Y','0','1'}` | 两端都按数组顺序写入 |
| CRC | 16 位 | 硬件校验，帧里不再加校验和 |
| 自动应答 | 开，重发间隔 1500 µs，3 次 | |
| 动态长度 + ACK payload | 开 | 飞控寄存器 FEATURE=0x06，DYNPD=0x01 |
| 发送频率 | 50 Hz（UNO 自己定时） | |

### 电脑 ↔ UNO 文本行协议（USB，115200，`\r` 或 `\n` 结尾）

| 方向 | 行 | 含义 |
|---|---|---|
| 电脑→UNO | `C <flags> <motor> <s1> <s2> <s3>` | 当前设定值，网页 20 Hz 发送，同时当心跳。flags：bit0 ARM、bit1 KILL；motor 0–1000‰；舵机 0（关）或 500–2500 µs |
| 电脑→UNO | `kill` | 立刻发 KILL 帧，不等下一拍 |
| 电脑→UNO | `info` | 返回 hello |
| 电脑→UNO | `cfg` / `cfg ch <0..83>` / `cfg pa <0..3>` / `cfg rate <250\|1000>` | 查看 / 修改射频参数（不保存，重新上电恢复默认；飞控端要同步改） |
| UNO→电脑 | `{"k":"hello","fw":"ISCT-Fly-RF-Bridge","ver":"0.1","proto":1,"radio":true,"plus":true,"ch":76,"pa":1,"rate":250}` | 上电和 `info` 时 |
| UNO→电脑 | `{"k":"link","tx":50,"ok":49,"lost":1,"retr":3,"radio":true,"fs":0,"drop":0}` | 每 200 ms 一次，统计最近 1 s；`fs`=1 表示正在因电脑超时发 KILL；`drop` 是因 USB 缓冲满而丢弃的输出行累计数 |
| UNO→电脑 | `{"k":"tel","seq":17,"st":3,"rx":50,"vb":3.92,"m":300,"en":-12}` | 飞控 ACK 回传，限 10 Hz。`st`：bit0 armed、bit1 射频掌控、bit2 killed |
| UNO→电脑 | `{"k":"fs","why":"pc_timeout"}` | 桥接端触发失控保护（只报一次） |
| UNO→电脑 | `{"k":"cfg",...}` / `{"k":"err","msg":"..."}` | `cfg` 的回应 / 命令不合法等 |

不接网页也能测：串口助手里每隔 100 ms 手发 `C 0 0 1500 1500 1500` 即可。

## 网页地面站（`docs/`）

用电脑版 **Chrome 或 Edge** 打开页面（Safari、Firefox 不支持 Web Serial），点“连接 UNO”，选 UNO 的串口。克隆板的 USB 厂商 ID 不是 Arduino 的话，按住 Shift 点“连接 UNO”可以列出所有串口。没有硬件时点“演示模式”：网页里模拟了 UNO 和飞控（含全部失控保护），控制台输入 `demo rf off` / `demo rf on` 可以模拟射频中断，`demo loss 30` 设置丢包率。

右上角的 **English / 中文** 按钮切换界面语言，选择会记在浏览器里；链接后加 `?lang=en` 或 `?lang=zh` 可以直接指定语言（例如 `https://isct-fly.github.io/ISCT-Fly-Remote/?lang=en`）。控制台里已经打印出的行保持原来的语言。

### 默认键位

| 键 | 动作 |
|---|---|
| Space / Esc | KILL：停机 + 上锁，界面变红（键盘控制关闭时、在输入框里时 Esc 也有效） |
| Enter | KILLED 时先回到 SAFE；SAFE 且油门 = 0 时再按一次才解锁 |
| Backspace | 上锁 |
| W / S（按住） | 油门每 50 ms ±1%；按住 Shift 为 ±0.2% |
| 0 | 油门归零 |
| ← / → | 舵机 1 偏转 ±400 µs，松开回中 |
| ↑ / ↓ | 舵机 2 |
| Q / E | 舵机 3 |

三个舵机各对应扑翼机构的哪一路，按实际机构改 [`docs/js/keymap.js`](docs/js/keymap.js)。键位用物理键位（`e.code`），日文 / 韩文 / 中文输入法开着时按键可能被吃掉，控制前切到英文输入。页面上还有“油门上限”（默认 30%）和“键盘控制”开关。

| 文件 | 作用 |
|---|---|
| `js/keymap.js` | 键位表、步长和键位说明（纯数据，可改；说明有中英两份） |
| `js/control.js` | 控制状态机：SAFE / ARMED / KILLED、油门斜坡、舵机回中、每 50 ms 发一行 `C` |
| `js/protocol.js` | 组 `C` 行、解析 JSON 行 |
| `js/link.js` | `SerialLink`（Web Serial，接口同 ISCT-Fly-Firmware 的测试台）+ `DemoLink`（模拟 UNO + 飞控） |
| `js/hud.js` | 模式、油门条（含飞控实际输出）、舵机、链路质量、飞控回传、电池、告警、控制台 |
| `js/app.js` | 按钮、键盘、窗口失焦等事件接线 |
| `js/i18n.js` | 界面文字的中文 / 英文对照表和语言切换；新增界面文字时两种语言都要加 |

### 挂到 GitHub Pages

1. 仓库 Settings → Pages → Source 选 “Deploy from a branch”，分支 `main`，目录 `/docs`，保存。
2. 一两分钟后打开 `https://isct-fly.github.io/ISCT-Fly-Remote/`。github.io 自带 HTTPS，满足 Web Serial 的安全上下文要求。

本地预览（localhost 也允许 Web Serial）：

```sh
python3 -m http.server 8000 --directory docs
```

## 失控保护链

三层各自独立兜底：任何一层断掉，电机都会在 1 s 内停下。

| 层 | 触发条件 | 动作 | 最慢停机时间 |
|---|---|---|---|
| 网页 | 按 Space 或 Esc | 发 `kill`，界面变红 | 一帧（≈20 ms） |
| 网页 | 窗口失焦（`blur`）或标签页隐藏 | 油门归零、舵机回中，保持 armed | 50 ms |
| 网页 | 收到 UNO 的 `fs` 事件 | 网页也进入 KILLED，必须按 Enter 两次才能重新解锁 | — |
| UNO | 300 ms 没收到 `C` 行（关网页、拔 USB、浏览器卡死或在后台） | 继续 50 Hz 发帧，但内容换成 motor=0 + KILL | 300 ms |
| 飞控 | 没收到新的油门设定 | 现有 `act_poll()` 关电机 | 600 ms |
| 飞控 | 射频掌控中且 1 s 没有有效帧（UNO 掉电、出射程） | `act_safe_stop()`：电机关 + 上锁 | 1 s |
| 飞控 | 收到 ARM 0→1 但 motor_pm ≠ 0 | 拒绝解锁 | — |

- 浏览器后台标签页的定时器会被降到约 1 Hz，所以 50 Hz 节拍放在 UNO 上，网页只负责“意图”；切到后台 → UNO 300 ms 后发 KILL，这是有意的。
- UNO 上电但网页没连时，UNO 一直在发 KILL 帧，飞控会处于“射频掌控 + KILL”，USB 测试台的电机 / 舵机指令会被拒绝。要用 USB 测试台控制执行器，先拔掉 UNO。
- 射频中断恢复后，飞控已经自行上锁，而网页仍是 ARMED：网页会提示“飞控没有跟随解锁”，按 ⌫ 上锁、油门归零后再按 Enter。
- 舵机失控时默认回中（1500 µs）；保持、回中还是关脉冲取决于扑翼机构，改 `bridge/include/config.h` 的 `SERVO_SAFE_US` 和 `docs/js/keymap.js` 的 `SERVO_CENTER`。

## 飞控端需要的改动（ISCT-Fly-Firmware，尚未实现）

飞控现在的 `rf.c` 只做自检。要加一个常驻接收模块 `rf_link.c`（nRF24 作 PRX，ACK payload 回传状态），收到的帧直接调用已有的 `act_arm()` / `act_motor_live()` / `servo_set_us()`，这样解锁规则和 600 ms 看门狗对 USB 和射频两种控制源是同一套。

| 文件 | 改动 |
|---|---|
| `include/rf_proto.h` | 新增，从本仓库 `bridge/include/rf_proto.h` 原样拷贝 |
| `include/rf_drv.h`、`src/rf_drv.c` | 新增：把 `rf.c` 里的 `rf_xfer/rf_cmd/rf_rreg/rf_wreg/rf_wbuf/rf_rbuf/rf_ce` 从 `static` 拆出来共用 |
| `src/rf.c` | 改用 `rf_drv`，自检逻辑不变 |
| `src/rf_link.c` | 新增：PRX 初始化、收帧、解码、ACK 回传、1 s 失联保护 |
| `include/app.h` | 声明 `rf_link_init()` / `rf_link_poll()` / `rf_link_owner()` |
| `src/main.c` | 自检之后调 `rf_link_init()`；主循环 `act_poll()` 后加 `rf_link_poll()` |
| `src/cli.c` | 射频掌控时拒绝 USB 的 `M` / `S` / `arm`；自检、`t rf`、`rfscan` 之后重新 `rf_link_init()` |

必须处理的三个坑：`rf_wbuf` / `rf_rbuf` 的 SPI 缓冲只有 8 字节，12 字节的控制帧会越界，拆到 `rf_drv.c` 时改成 33；自检和 `rfscan` 会改频道并把射频掉电，之后要重新 `rf_link_init()`；USB 测试台和射频会抢油门，规则是 1 s 内收到过有效射频帧就由射频掌控。

## 联调步骤

每步只引入一个新东西，电机和翼传动机构在第 6 步之前一直断开。

1. **飞控射频确认**：烧现有固件，`t rf` 看是否报 “nRF24L01+”，再 `rfscan` 选一个 0–83 里安静的频道，写进 `rf_proto.h`（两个仓库都改）。
2. **桥接端单独上电**：接线后烧桥接固件，网页连接后应看到 hello 里 nRF24 正常；飞控关着时链路成功率应为 0、网页提示“没有应答”。
3. **空中握手**：飞控烧入 `rf_link`，两边都上电，成功率应接近 100%，“飞控回传”里有电池电压。
4. **网页演示模式**：先用演示模式熟悉键位和告警，再连真 UNO。
5. **失控测试（只接舵机）**：逐条触发失控保护链表里的每个条件——按 Space、关网页、切到其他标签页、拔 UNO 的 USB、拔 UNO 电源——确认飞控状态都在表中时间内归零。
6. **接电机**：先低油门（上限 10–20%）、机体固定，重做一遍第 5 步。
7. **距离测试**：用 `cfg pa` 把功率从 LOW 往上调，记录不同距离下的成功率和平均重发次数。

## 风险

| 风险 | 影响 | 对策 |
|---|---|---|
| 模块型号未核实 | 不是 nRF24 系列就无法和飞控通信 | 对照丝印确认是 nRF24L01+ |
| 引脚兼容的仿制芯片 | 250 kbps 或 ACK payload 不工作 | 桥接端自动退回 1 Mbps（飞控端同步改）；飞控写 FEATURE 失败时先发 ACTIVATE（0x50, 0x73） |
| PA+LNA 模块供电不足 | 偶发丢包、模块复位 | 转接底板 + 大电容；固件会检测复位并重新初始化 |
| 日本技適（技術基準適合証明） | 网购的 nRF24 模块一般没有技適标识 | 户外或公开场合使用前先确认合规路径；室内联调用最低功率 |
| 飞控 CLI 阻塞命令（`imu`、`motor`、`sweep`） | 阻塞期间不收射频 | 飞行时 USB 只用 `stream` |
