/* Current set-point and the PC-timeout failsafe.
 *
 * Pure C++ (time is passed in), so the failsafe rules are covered by the native
 * unit tests.  The bridge transmits control_frame() at 50 Hz no matter what the
 * PC does; when the PC goes quiet the frames turn into motor=0 + KILL.
 */
#pragma once
#include <stdint.h>
#include "rf_proto.h"

struct control_t {
    rfp_ctrl_t cur;
    uint32_t   last_pc;     /* millis() of the last valid line from the PC */
    uint8_t    seq;
    bool       pc_seen;     /* false until the first valid C line or kill */
    bool       fs_active;   /* the PC-timeout failsafe is overriding the set-point */
};

void control_init(control_t *c);

/* A valid 'C' line.  Also the heartbeat. */
void control_set(control_t *c, uint8_t flags, uint16_t motor, const uint16_t servo[3], uint32_t now);

/* 'kill' line: KILL + motor 0 + servos to SERVO_SAFE_US until the next 'C' line. */
void control_kill(control_t *c, uint32_t now);

/* Next frame to transmit.  *fs_event is set on the one frame where the PC-timeout
 * failsafe engages (to report it once). */
rfp_ctrl_t control_frame(control_t *c, uint32_t now, bool *fs_event);
