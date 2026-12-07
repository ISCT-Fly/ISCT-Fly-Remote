/* USB serial link to the PC: reads command lines, writes one JSON object per line.
 *
 * Output never blocks: a line that does not fit in the USB transmit buffer is
 * dropped (a stalled browser must not stall the 50 Hz radio tick). */
#pragma once
#include <stdint.h>
#include "cmd_parse.h"
#include "rf_proto.h"

void host_init(void);

/* Next complete command line, if any.  Over-long lines come back as CMD_ERROR. */
bool host_read(cmd_t *out);

void host_hello(void);                                 /* {"k":"hello",...} */
void host_cfg(void);                                   /* {"k":"cfg",...}   */
void host_error(const char *msg);                      /* {"k":"err",...}   */
void host_event_fs(const char *why);                   /* {"k":"fs",...}    */
void host_forward_tel(const rfp_telem_t *t, uint32_t now);   /* {"k":"tel",...}, max 10 Hz */
void host_report_link(uint32_t now, bool fs_active);   /* {"k":"link",...} every REPORT_MS */
