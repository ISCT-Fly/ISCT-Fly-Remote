#include <Arduino.h>
#include <SPI.h>
#include <RF24.h>
#include <string.h>
#include "radio.h"
#include "config.h"

static RF24 radio(PIN_CE, PIN_CSN, SPI_HZ);
static const uint8_t ADDR[5] = RFP_ADDR;
static radio_cfg_t cfg;
static radio_stats_t st;
static bool up = false;
static bool plus = false;

static rf24_pa_dbm_e pa_level(uint8_t pa)
{
    switch (pa) {
    case 0: return RF24_PA_MIN;
    case 1: return RF24_PA_LOW;
    case 2: return RF24_PA_HIGH;
    default: return RF24_PA_MAX;
    }
}

bool radio_init(const radio_cfg_t *want)
{
    cfg = *want;
    up = false;
    if (!radio.begin()) return false;          /* no SPI answer: wiring or 3.3 V supply */
    radio.failureDetected = 0;
    plus = radio.isPVariant();

    radio.setChannel(cfg.ch);
    radio.setPALevel(pa_level(cfg.pa));        /* LNA stays enabled */
    if (cfg.rate_kbps == 250 && !radio.setDataRate(RF24_250KBPS)) {
        cfg.rate_kbps = 1000;                  /* not a genuine '+': the FC must use 1 Mbps too */
    }
    if (cfg.rate_kbps == 1000) radio.setDataRate(RF24_1MBPS);
    radio.setCRCLength(RF24_CRC_16);
    radio.setAddressWidth(5);
    radio.setAutoAck(true);
    radio.enableDynamicPayloads();
    radio.enableAckPayload();
    radio.setRetries(5, 3);                    /* (5+1)*250 = 1500 us apart, 3 retries */
    radio.openWritingPipe(ADDR);               /* also sets RX_ADDR_P0 for the ACK */
    radio.stopListening();
    radio.flush_rx();
    radio.flush_tx();
    up = true;
    return true;
}

bool radio_up(void) { return up; }
bool radio_plus(void) { return plus; }
const radio_cfg_t *radio_cfg(void) { return &cfg; }

bool radio_set_channel(uint8_t ch)
{
    if (ch > 83) return false;
    cfg.ch = ch;
    if (up) radio.setChannel(ch);
    return true;
}

bool radio_set_pa(uint8_t pa)
{
    if (pa > 3) return false;
    cfg.pa = pa;
    if (up) radio.setPALevel(pa_level(pa));
    return true;
}

bool radio_set_rate(uint16_t kbps)
{
    if (kbps != 250 && kbps != 1000) return false;
    if (up) {
        if (!radio.setDataRate(kbps == 250 ? RF24_250KBPS : RF24_1MBPS)) {
            radio.setDataRate(cfg.rate_kbps == 250 ? RF24_250KBPS : RF24_1MBPS);
            return false;
        }
    }
    cfg.rate_kbps = kbps;
    return true;
}

bool radio_send(const rfp_ctrl_t *f, rfp_telem_t *tel, bool *got)
{
    *got = false;
    if (!up) return false;

    bool ok = radio.write(f, sizeof *f);
    if (radio.failureDetected) {               /* timed out: the module stopped answering */
        radio.failureDetected = 0;
        up = false;
        ok = false;
    }
    st.tx++;
    if (!ok) {
        st.lost++;
        st.retr += 3;
        return false;
    }
    st.retr += radio.getARC();
    st.ok++;

    while (radio.available()) {
        uint8_t n = radio.getDynamicPayloadSize();   /* 0 means it flushed a corrupt one */
        if (n == 0) break;
        uint8_t buf[32];
        radio.read(buf, n);
        if (n == sizeof(rfp_telem_t) && buf[0] == RFP_T_TELEM) {
            memcpy(tel, buf, sizeof *tel);
            *got = true;
        }
    }
    return true;
}

bool radio_check(void)
{
    if (!up) return false;
    /* A reset chip reads back channel 2 and 8-bit CRC; an absent one fails SETUP_AW. */
    if (!radio.isChipConnected() || radio.getChannel() != cfg.ch ||
        radio.getCRCLength() != RF24_CRC_16) {
        up = false;
    }
    return up;
}

radio_stats_t radio_stats(void) { return st; }
