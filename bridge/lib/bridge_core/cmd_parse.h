/* Host (PC) text protocol: line splitting and command parsing.
 *
 * Pure C++ with no Arduino dependency so it runs in the native unit tests.
 *
 *   C <flags> <motor> <s1> <s2> <s3>   set-point + heartbeat (flags 0..3, motor 0..1000,
 *                                      servo 0 = off or 500..2500 us)
 *   kill                               send a KILL frame now
 *   info                               reply with hello
 *   cfg                                show radio settings
 *   cfg ch <0..83> | cfg pa <0..3> | cfg rate <250|1000>
 */
#pragma once
#include <stdint.h>

#define LINE_MAX_LEN 64

enum cmd_kind_t { CMD_EMPTY, CMD_CTRL, CMD_KILL, CMD_INFO, CMD_CFG, CMD_ERROR };
enum cfg_key_t { CFG_SHOW, CFG_CH, CFG_PA, CFG_RATE };

struct cmd_t {
    cmd_kind_t kind;
    uint8_t    flags;       /* CMD_CTRL */
    uint16_t   motor;
    uint16_t   servo[3];
    cfg_key_t  cfg;         /* CMD_CFG */
    uint16_t   value;
    const char *err;        /* CMD_ERROR: short static reason, safe to print inside JSON */
};

cmd_t cmd_parse(const char *line);

/* Byte-by-byte line splitter: '\r' or '\n' ends a line, so "\r\n" also yields an
 * empty line, which cmd_parse() reports as CMD_EMPTY. */
enum line_ev_t { LINE_NONE, LINE_READY, LINE_TOO_LONG };

struct line_buf_t {
    char    buf[LINE_MAX_LEN + 1];
    uint8_t len;
    bool    overflow;
};

void      line_init(line_buf_t *lb);
line_ev_t line_feed(line_buf_t *lb, char c);   /* LINE_READY: lb->buf holds the line */
