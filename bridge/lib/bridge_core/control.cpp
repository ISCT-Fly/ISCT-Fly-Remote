#include "control.h"
#include "config.h"
#include <string.h>

static void safe_servos(rfp_ctrl_t *f)
{
    for (int i = 0; i < 3; i++) f->servo_us[i] = SERVO_SAFE_US;
}

void control_init(control_t *c)
{
    memset(c, 0, sizeof *c);
    c->cur.type = RFP_T_CTRL;
    safe_servos(&c->cur);
    c->fs_active = true;        /* no PC yet: transmit KILL frames, but do not report it */
}

void control_set(control_t *c, uint8_t flags, uint16_t motor, const uint16_t servo[3], uint32_t now)
{
    c->cur.flags = flags & (RFP_F_ARM | RFP_F_KILL);
    c->cur.motor_pm = motor > 1000 ? 1000 : motor;
    for (int i = 0; i < 3; i++) c->cur.servo_us[i] = servo[i];
    c->last_pc = now;
    c->pc_seen = true;
    c->fs_active = false;
}

void control_kill(control_t *c, uint32_t now)
{
    c->cur.flags = RFP_F_KILL;
    c->cur.motor_pm = 0;
    safe_servos(&c->cur);
    c->last_pc = now;
    c->pc_seen = true;
    c->fs_active = false;
}

rfp_ctrl_t control_frame(control_t *c, uint32_t now, bool *fs_event)
{
    *fs_event = false;
    rfp_ctrl_t f = c->cur;
    bool timeout = !c->pc_seen || (uint32_t)(now - c->last_pc) > PC_TIMEOUT_MS;
    if (timeout) {
        f.flags = RFP_F_KILL;
        f.motor_pm = 0;
        safe_servos(&f);
        if (!c->fs_active) {
            c->fs_active = true;
            *fs_event = true;
        }
    }
    f.type = RFP_T_CTRL;
    f.rsv = 0;
    f.seq = c->seq++;
    return f;
}
