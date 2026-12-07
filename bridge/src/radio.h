/* nRF24L01+ as primary transmitter (PTX): sends control frames, reads the FC's
 * telemetry from the ACK payload, keeps link statistics. */
#pragma once
#include <stdint.h>
#include "rf_proto.h"

struct radio_cfg_t {
    uint8_t  ch;         /* 0..83 */
    uint8_t  pa;         /* 0 MIN .. 3 MAX */
    uint16_t rate_kbps;  /* 250 or 1000 */
};

struct radio_stats_t {   /* cumulative since boot */
    uint32_t tx, ok, lost, retr;
};

bool radio_init(const radio_cfg_t *cfg);  /* false: nothing answers on SPI */
bool radio_up(void);
bool radio_plus(void);                    /* genuine nRF24L01+ (250 kbps capable) */
const radio_cfg_t *radio_cfg(void);       /* what is actually programmed */

/* Change one setting at runtime.  false: rejected (e.g. 250 kbps on a non-'+' chip). */
bool radio_set_channel(uint8_t ch);
bool radio_set_pa(uint8_t pa);
bool radio_set_rate(uint16_t kbps);

/* Blocks until ACK or MAX_RT (about 10 ms worst case at 250 kbps).
 * *got is set when a telemetry frame came back in the ACK payload. */
bool radio_send(const rfp_ctrl_t *f, rfp_telem_t *tel, bool *got);

/* Cheap register read-back; false when the module vanished or reset itself
 * (brown-out on PA+LNA boards).  The caller then re-runs radio_init(). */
bool radio_check(void);

radio_stats_t radio_stats(void);
