/* ISCT-Fly RF bridge (Arduino UNO R4 Minima + nRF24L01+).
 *
 * The PC sends the pilot's intent as text lines over USB; this board owns the
 * 50 Hz radio tick, so a browser that stalls or closes can never freeze the last
 * set-point in the air: after PC_TIMEOUT_MS the frames turn into motor 0 + KILL.
 */
#include <Arduino.h>
#include "config.h"
#include "rf_proto.h"
#include "cmd_parse.h"
#include "control.h"
#include "radio.h"
#include "host_link.h"

static control_t ctl;
static radio_cfg_t want = { RFP_CHANNEL, DEFAULT_PA, DEFAULT_RATE_KBPS };

static void send_frame(uint32_t now)
{
    bool fs_event = false;
    rfp_ctrl_t f = control_frame(&ctl, now, &fs_event);
    if (fs_event) host_event_fs("pc_timeout");
    rfp_telem_t tel;
    bool got = false;
    radio_send(&f, &tel, &got);                 /* no-op while the module is missing */
    if (got) host_forward_tel(&tel, now);
}

static void handle(const cmd_t *c, uint32_t now)
{
    switch (c->kind) {
    case CMD_CTRL:
        control_set(&ctl, c->flags, c->motor, c->servo, now);
        break;
    case CMD_KILL:
        control_kill(&ctl, now);
        send_frame(now);                        /* do not wait for the next tick */
        break;
    case CMD_INFO:
        host_hello();
        break;
    case CMD_CFG: {
        bool ok = true;
        if (c->cfg == CFG_CH) ok = radio_set_channel((uint8_t)c->value);
        else if (c->cfg == CFG_PA) ok = radio_set_pa((uint8_t)c->value);
        else if (c->cfg == CFG_RATE) ok = radio_set_rate(c->value);
        if (!ok) host_error("cfg rejected by the module");
        else if (c->cfg != CFG_SHOW) want = *radio_cfg();   /* survive a module re-init */
        host_cfg();
        break;
    }
    case CMD_ERROR:
        host_error(c->err);
        break;
    case CMD_EMPTY:
        break;
    }
}

void setup()
{
    host_init();
    control_init(&ctl);
    radio_init(&want);
    host_hello();               /* usually lost before the PC opens the port; the page sends 'info' */
}

void loop()
{
    uint32_t now = millis();

    cmd_t cmd;
    for (int i = 0; i < LINES_PER_LOOP && host_read(&cmd); i++) handle(&cmd, now);

    static uint32_t next_tx = 0;
    if ((int32_t)(now - next_tx) >= 0) {
        next_tx += TX_PERIOD_MS;
        if ((int32_t)(now - next_tx) > (int32_t)TX_PERIOD_MS) next_tx = now;   /* fell behind: realign */
        send_frame(now);
    }

    /* a module that browned out or was unplugged: find out, then keep trying to bring it back */
    static uint32_t next_check = 0;
    if ((int32_t)(now - next_check) >= 0) {
        if (radio_up()) {
            next_check = now + RADIO_CHECK_MS;
            if (!radio_check()) host_error("radio module stopped answering");
        } else {
            next_check = now + RADIO_RETRY_MS;
            if (radio_init(&want)) host_hello();
        }
    }

    host_report_link(now, ctl.fs_active);
}
