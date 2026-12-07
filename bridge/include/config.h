/* Bridge settings: pins, radio defaults, timing. */
#pragma once
#include "rf_proto.h"

/* nRF24 wiring on the UNO R4 Minima (hardware SPI: D11 MOSI, D12 MISO, D13 SCK) */
#define PIN_CE            9
#define PIN_CSN           10
#define SPI_HZ            4000000UL   /* 4 MHz: safe with jumper wires; the chip takes up to 10 MHz */

/* radio defaults; the flight controller must use the same values */
#define DEFAULT_PA        1           /* 0 MIN, 1 LOW, 2 HIGH, 3 MAX; LOW for bench work */
#define DEFAULT_RATE_KBPS 250         /* falls back to 1000 when the module is not a genuine '+' */

/* timing */
#define TX_PERIOD_MS      (1000 / RFP_TX_HZ)   /* 20 ms */
#define PC_TIMEOUT_MS     300         /* no 'C' line for this long -> send KILL frames */
#define SERVO_SAFE_US     1500        /* servo position used by every failsafe */
#define REPORT_MS         200         /* {"k":"link"} period */
#define LINK_WINDOW       5           /* link statistics cover LINK_WINDOW * REPORT_MS = 1 s */
#define TEL_MIN_MS        100         /* forward FC telemetry at most at 10 Hz */
#define RADIO_CHECK_MS    250         /* look for a module that reset or vanished */
#define RADIO_RETRY_MS    1000        /* retry radio_init() while the module is missing */
#define LINES_PER_LOOP    4           /* host lines handled per loop pass, keeps the 50 Hz tick on time */

#define FW_NAME           "ISCT-Fly-RF-Bridge"
#define FW_VERSION        "0.1"
