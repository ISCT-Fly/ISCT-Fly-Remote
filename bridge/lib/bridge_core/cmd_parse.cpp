#include "cmd_parse.h"
#include <string.h>

#define MAX_TOKENS 8

static bool is_space(char c) { return c == ' ' || c == '\t'; }

/* Unsigned decimal, digits only, at most 5 of them. */
static bool parse_u16(const char *s, uint16_t *out)
{
    uint32_t v = 0;
    int n = 0;
    if (!*s) return false;
    for (; *s; s++, n++) {
        if (*s < '0' || *s > '9' || n >= 5) return false;
        v = v * 10 + (uint32_t)(*s - '0');
    }
    if (v > 0xFFFF) return false;
    *out = (uint16_t)v;
    return true;
}

static cmd_t error(const char *why)
{
    cmd_t c;
    memset(&c, 0, sizeof c);
    c.kind = CMD_ERROR;
    c.err = why;
    return c;
}

static bool servo_ok(uint16_t us) { return us == 0 || (us >= 500 && us <= 2500); }

cmd_t cmd_parse(const char *line)
{
    cmd_t c;
    memset(&c, 0, sizeof c);

    /* split into tokens in a local copy */
    char buf[LINE_MAX_LEN + 1];
    strncpy(buf, line, LINE_MAX_LEN);
    buf[LINE_MAX_LEN] = '\0';

    char *tok[MAX_TOKENS];
    int n = 0;
    char *p = buf;
    for (;;) {
        while (is_space(*p)) p++;
        if (!*p) break;
        if (n == MAX_TOKENS) return error("too many fields");
        tok[n++] = p;
        while (*p && !is_space(*p)) p++;
        if (*p) *p++ = '\0';
    }

    if (n == 0) {
        c.kind = CMD_EMPTY;
        return c;
    }

    if (strcmp(tok[0], "C") == 0) {
        if (n != 6) return error("C needs 5 numbers");
        uint16_t v[5];
        for (int i = 0; i < 5; i++) {
            if (!parse_u16(tok[i + 1], &v[i])) return error("C: not a number");
        }
        if (v[0] > 3) return error("C: flags 0..3");
        if (v[1] > 1000) return error("C: motor 0..1000");
        for (int i = 0; i < 3; i++) {
            if (!servo_ok(v[2 + i])) return error("C: servo 0 or 500..2500");
        }
        c.kind = CMD_CTRL;
        c.flags = (uint8_t)v[0];
        c.motor = v[1];
        for (int i = 0; i < 3; i++) c.servo[i] = v[2 + i];
        return c;
    }

    if (strcmp(tok[0], "kill") == 0) {
        if (n != 1) return error("kill takes no arguments");
        c.kind = CMD_KILL;
        return c;
    }

    if (strcmp(tok[0], "info") == 0) {
        if (n != 1) return error("info takes no arguments");
        c.kind = CMD_INFO;
        return c;
    }

    if (strcmp(tok[0], "cfg") == 0) {
        c.kind = CMD_CFG;
        if (n == 1) {
            c.cfg = CFG_SHOW;
            return c;
        }
        if (n != 3) return error("cfg <ch|pa|rate> <value>");
        uint16_t v;
        if (!parse_u16(tok[2], &v)) return error("cfg: not a number");
        if (strcmp(tok[1], "ch") == 0) {
            if (v > 83) return error("cfg ch 0..83");
            c.cfg = CFG_CH;
        } else if (strcmp(tok[1], "pa") == 0) {
            if (v > 3) return error("cfg pa 0..3");
            c.cfg = CFG_PA;
        } else if (strcmp(tok[1], "rate") == 0) {
            if (v != 250 && v != 1000) return error("cfg rate 250 or 1000");
            c.cfg = CFG_RATE;
        } else {
            return error("cfg <ch|pa|rate> <value>");
        }
        c.value = v;
        return c;
    }

    return error("unknown command");
}

void line_init(line_buf_t *lb)
{
    lb->len = 0;
    lb->overflow = false;
    lb->buf[0] = '\0';
}

line_ev_t line_feed(line_buf_t *lb, char c)
{
    if (c == '\r' || c == '\n') {
        bool was_long = lb->overflow;
        lb->buf[lb->len] = '\0';
        lb->len = 0;
        lb->overflow = false;
        return was_long ? LINE_TOO_LONG : LINE_READY;
    }
    if (lb->overflow) return LINE_NONE;             /* drop the rest of an over-long line */
    if (lb->len >= LINE_MAX_LEN) {
        lb->overflow = true;
        return LINE_NONE;
    }
    lb->buf[lb->len++] = c;
    return LINE_NONE;
}
