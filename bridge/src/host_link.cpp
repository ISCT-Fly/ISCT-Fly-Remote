#include <Arduino.h>
#include <stdio.h>
#include "host_link.h"
#include "radio.h"
#include "config.h"

static line_buf_t lb;
static uint32_t last_tel_out;
static uint32_t next_report;
static radio_stats_t hist[LINK_WINDOW];   /* cumulative counters at each of the last reports */
static uint8_t hist_i;
static uint32_t dropped;                  /* output lines that did not fit */

static void out_line(const char *s)
{
    size_t n = strlen(s);
    if (Serial.availableForWrite() < (int)(n + 1)) {   /* nobody reading: drop, never block */
        dropped++;
        return;
    }
    Serial.write((const uint8_t *)s, n);
    Serial.write('\n');
}

void host_init(void)
{
    Serial.begin(115200);
    line_init(&lb);
}

bool host_read(cmd_t *out)
{
    while (Serial.available() > 0) {
        line_ev_t ev = line_feed(&lb, (char)Serial.read());
        if (ev == LINE_TOO_LONG) {
            *out = cmd_parse("");
            out->kind = CMD_ERROR;
            out->err = "line too long";
            return true;
        }
        if (ev == LINE_READY) {
            *out = cmd_parse(lb.buf);
            if (out->kind == CMD_EMPTY) continue;      /* the '\n' of "\r\n" */
            return true;
        }
    }
    return false;
}

void host_hello(void)
{
    const radio_cfg_t *c = radio_cfg();
    char s[160];
    snprintf(s, sizeof s,
             "{\"k\":\"hello\",\"fw\":\"%s\",\"ver\":\"%s\",\"proto\":%d,\"radio\":%s,\"plus\":%s,"
             "\"ch\":%u,\"pa\":%u,\"rate\":%u}",
             FW_NAME, FW_VERSION, RFP_VERSION, radio_up() ? "true" : "false",
             radio_plus() ? "true" : "false", c->ch, c->pa, c->rate_kbps);
    out_line(s);
}

void host_cfg(void)
{
    const radio_cfg_t *c = radio_cfg();
    char s[64];
    snprintf(s, sizeof s, "{\"k\":\"cfg\",\"ch\":%u,\"pa\":%u,\"rate\":%u}", c->ch, c->pa, c->rate_kbps);
    out_line(s);
}

void host_error(const char *msg)
{
    char s[96];
    snprintf(s, sizeof s, "{\"k\":\"err\",\"msg\":\"%s\"}", msg);
    out_line(s);
}

void host_event_fs(const char *why)
{
    char s[48];
    snprintf(s, sizeof s, "{\"k\":\"fs\",\"why\":\"%s\"}", why);
    out_line(s);
}

void host_forward_tel(const rfp_telem_t *t, uint32_t now)
{
    if ((uint32_t)(now - last_tel_out) < TEL_MIN_MS) return;
    last_tel_out = now;
    char s[128];
    snprintf(s, sizeof s,
             "{\"k\":\"tel\",\"seq\":%u,\"st\":%u,\"rx\":%u,\"vb\":%u.%02u,\"m\":%u,\"en\":%d}",
             t->ack_seq, t->state, t->rx_per_s, t->vbat_mv / 1000u, (t->vbat_mv % 1000u) / 10u,
             t->motor_pm, (int)t->enc);
    out_line(s);
}

void host_report_link(uint32_t now, bool fs_active)
{
    if ((int32_t)(now - next_report) < 0) return;
    next_report += REPORT_MS;
    if ((int32_t)(now - next_report) > (int32_t)REPORT_MS) next_report = now + REPORT_MS;

    /* counts over the last LINK_WINDOW reports = 1 s */
    radio_stats_t cur = radio_stats();
    radio_stats_t old = hist[hist_i];
    hist[hist_i] = cur;
    hist_i = (uint8_t)((hist_i + 1) % LINK_WINDOW);

    char s[128];
    snprintf(s, sizeof s,
             "{\"k\":\"link\",\"tx\":%lu,\"ok\":%lu,\"lost\":%lu,\"retr\":%lu,\"radio\":%s,\"fs\":%d,\"drop\":%lu}",
             (unsigned long)(cur.tx - old.tx), (unsigned long)(cur.ok - old.ok),
             (unsigned long)(cur.lost - old.lost), (unsigned long)(cur.retr - old.retr),
             radio_up() ? "true" : "false", fs_active ? 1 : 0, (unsigned long)dropped);
    out_line(s);
}
