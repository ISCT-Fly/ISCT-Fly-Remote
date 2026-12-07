/* pio test -e native : host-side tests for the parts of the bridge with no hardware. */
#include <unity.h>
#include <string.h>
#include <stddef.h>
#include "rf_proto.h"
#include "config.h"
#include "cmd_parse.h"
#include "control.h"

void setUp(void) {}
void tearDown(void) {}

/* ---------------------------------------------------------------- frames */

static void test_frame_layout(void)
{
    TEST_ASSERT_EQUAL(12, sizeof(rfp_ctrl_t));
    TEST_ASSERT_EQUAL(10, sizeof(rfp_telem_t));
    TEST_ASSERT_EQUAL(4, offsetof(rfp_ctrl_t, motor_pm));
    TEST_ASSERT_EQUAL(6, offsetof(rfp_ctrl_t, servo_us));
    TEST_ASSERT_EQUAL(4, offsetof(rfp_telem_t, vbat_mv));
    TEST_ASSERT_EQUAL(8, offsetof(rfp_telem_t, enc));
}

static void test_ctrl_bytes_little_endian(void)
{
    rfp_ctrl_t f = { RFP_T_CTRL, 2, RFP_F_ARM, 0, 300, { 1500, 1500, 0 } };
    const uint8_t want[12] = { 0x01, 0x02, 0x01, 0x00, 0x2C, 0x01, 0xDC, 0x05, 0xDC, 0x05, 0x00, 0x00 };
    TEST_ASSERT_EQUAL_HEX8_ARRAY(want, (const uint8_t *)&f, 12);
}

static void test_telem_decode(void)
{
    const uint8_t raw[10] = { 0x81, 17, 0x03, 50, 0x50, 0x0F, 0x2C, 0x01, 0xF4, 0xFF };
    rfp_telem_t t;
    memcpy(&t, raw, sizeof t);
    TEST_ASSERT_EQUAL(RFP_T_TELEM, t.type);
    TEST_ASSERT_EQUAL(17, t.ack_seq);
    TEST_ASSERT_EQUAL(RFP_S_ARMED | RFP_S_OWNER, t.state);
    TEST_ASSERT_EQUAL(3920, t.vbat_mv);
    TEST_ASSERT_EQUAL(300, t.motor_pm);
    TEST_ASSERT_EQUAL(-12, t.enc);
}

/* ---------------------------------------------------------------- parser */

static void test_parse_ctrl(void)
{
    cmd_t c = cmd_parse("C 1 300 1500 1100 0");
    TEST_ASSERT_EQUAL(CMD_CTRL, c.kind);
    TEST_ASSERT_EQUAL(1, c.flags);
    TEST_ASSERT_EQUAL(300, c.motor);
    TEST_ASSERT_EQUAL(1500, c.servo[0]);
    TEST_ASSERT_EQUAL(1100, c.servo[1]);
    TEST_ASSERT_EQUAL(0, c.servo[2]);

    c = cmd_parse("  C\t0  0 500 2500 1500  ");
    TEST_ASSERT_EQUAL(CMD_CTRL, c.kind);
    TEST_ASSERT_EQUAL(500, c.servo[0]);
    TEST_ASSERT_EQUAL(2500, c.servo[1]);
}

static void test_parse_ctrl_rejects(void)
{
    const char *bad[] = {
        "C 1 300 1500 1500",            /* 4 numbers */
        "C 1 300 1500 1500 1500 9",     /* 6 numbers */
        "C 4 0 1500 1500 1500",         /* unknown flag bits */
        "C 1 1001 1500 1500 1500",      /* motor > 1000 */
        "C 1 -5 1500 1500 1500",        /* negative */
        "C 1 300 499 1500 1500",        /* servo below range */
        "C 1 300 1500 2501 1500",       /* servo above range */
        "C 1 300 1500 1500 15x0",       /* junk */
        "C 1 300 1500 1500 150000",     /* too many digits */
        "c 1 300 1500 1500 1500",       /* lower-case command */
    };
    for (size_t i = 0; i < sizeof bad / sizeof bad[0]; i++) {
        cmd_t c = cmd_parse(bad[i]);
        TEST_ASSERT_EQUAL_MESSAGE(CMD_ERROR, c.kind, bad[i]);
        TEST_ASSERT_NOT_NULL(c.err);
    }
}

static void test_parse_other(void)
{
    TEST_ASSERT_EQUAL(CMD_KILL, cmd_parse("kill").kind);
    TEST_ASSERT_EQUAL(CMD_ERROR, cmd_parse("kill now").kind);
    TEST_ASSERT_EQUAL(CMD_INFO, cmd_parse("info").kind);
    TEST_ASSERT_EQUAL(CMD_EMPTY, cmd_parse("").kind);
    TEST_ASSERT_EQUAL(CMD_EMPTY, cmd_parse("   ").kind);
    TEST_ASSERT_EQUAL(CMD_ERROR, cmd_parse("arm").kind);

    cmd_t c = cmd_parse("cfg");
    TEST_ASSERT_EQUAL(CMD_CFG, c.kind);
    TEST_ASSERT_EQUAL(CFG_SHOW, c.cfg);

    c = cmd_parse("cfg ch 83");
    TEST_ASSERT_EQUAL(CMD_CFG, c.kind);
    TEST_ASSERT_EQUAL(CFG_CH, c.cfg);
    TEST_ASSERT_EQUAL(83, c.value);
    TEST_ASSERT_EQUAL(CMD_ERROR, cmd_parse("cfg ch 84").kind);

    c = cmd_parse("cfg pa 3");
    TEST_ASSERT_EQUAL(CFG_PA, c.cfg);
    TEST_ASSERT_EQUAL(CMD_ERROR, cmd_parse("cfg pa 4").kind);

    c = cmd_parse("cfg rate 1000");
    TEST_ASSERT_EQUAL(CFG_RATE, c.cfg);
    TEST_ASSERT_EQUAL(1000, c.value);
    TEST_ASSERT_EQUAL(CMD_ERROR, cmd_parse("cfg rate 2000").kind);
    TEST_ASSERT_EQUAL(CMD_ERROR, cmd_parse("cfg power 1").kind);
    TEST_ASSERT_EQUAL(CMD_ERROR, cmd_parse("cfg ch").kind);
}

static int feed(line_buf_t *lb, const char *s, char out[][LINE_MAX_LEN + 1], int max, int *too_long)
{
    int n = 0;
    for (; *s; s++) {
        line_ev_t ev = line_feed(lb, *s);
        if (ev == LINE_READY && n < max) strcpy(out[n++], lb->buf);
        if (ev == LINE_TOO_LONG) (*too_long)++;
    }
    return n;
}

static void test_line_splitting(void)
{
    line_buf_t lb;
    line_init(&lb);
    char lines[4][LINE_MAX_LEN + 1];
    int too_long = 0;
    int n = feed(&lb, "info\r\nC 0 0 1500 1500 1500\rki", lines, 4, &too_long);
    TEST_ASSERT_EQUAL(3, n);
    TEST_ASSERT_EQUAL_STRING("info", lines[0]);
    TEST_ASSERT_EQUAL_STRING("", lines[1]);
    TEST_ASSERT_EQUAL_STRING("C 0 0 1500 1500 1500", lines[2]);
    n = feed(&lb, "ll\n", lines, 4, &too_long);
    TEST_ASSERT_EQUAL(1, n);
    TEST_ASSERT_EQUAL_STRING("kill", lines[0]);
    TEST_ASSERT_EQUAL(0, too_long);
}

static void test_line_overflow(void)
{
    line_buf_t lb;
    line_init(&lb);
    char lines[2][LINE_MAX_LEN + 1];
    int too_long = 0;
    char big[LINE_MAX_LEN + 20];
    memset(big, 'x', sizeof big - 2);
    big[sizeof big - 2] = '\n';
    big[sizeof big - 1] = '\0';
    int n = feed(&lb, big, lines, 2, &too_long);
    TEST_ASSERT_EQUAL(0, n);
    TEST_ASSERT_EQUAL(1, too_long);
    n = feed(&lb, "info\n", lines, 2, &too_long);   /* recovers on the next line */
    TEST_ASSERT_EQUAL(1, n);
    TEST_ASSERT_EQUAL_STRING("info", lines[0]);
}

/* ---------------------------------------------------------------- control / failsafe */

static void test_boot_sends_kill_without_event(void)
{
    control_t c;
    control_init(&c);
    bool ev = true;
    rfp_ctrl_t f = control_frame(&c, 5, &ev);
    TEST_ASSERT_FALSE(ev);
    TEST_ASSERT_EQUAL(RFP_F_KILL, f.flags);
    TEST_ASSERT_EQUAL(0, f.motor_pm);
    TEST_ASSERT_EQUAL(SERVO_SAFE_US, f.servo_us[0]);
    TEST_ASSERT_TRUE(c.fs_active);
}

static void test_setpoint_and_seq(void)
{
    control_t c;
    control_init(&c);
    const uint16_t s[3] = { 1100, 1500, 0 };
    control_set(&c, RFP_F_ARM, 250, s, 1000);
    bool ev;
    rfp_ctrl_t f1 = control_frame(&c, 1010, &ev);
    rfp_ctrl_t f2 = control_frame(&c, 1030, &ev);
    TEST_ASSERT_FALSE(ev);
    TEST_ASSERT_EQUAL(RFP_T_CTRL, f1.type);
    TEST_ASSERT_EQUAL(RFP_F_ARM, f1.flags);
    TEST_ASSERT_EQUAL(250, f1.motor_pm);
    TEST_ASSERT_EQUAL(1100, f1.servo_us[0]);
    TEST_ASSERT_EQUAL(0, f1.servo_us[2]);
    TEST_ASSERT_EQUAL((uint8_t)(f1.seq + 1), f2.seq);
    TEST_ASSERT_FALSE(c.fs_active);
}

static void test_pc_timeout_failsafe(void)
{
    control_t c;
    control_init(&c);
    const uint16_t s[3] = { 1900, 1900, 1900 };
    control_set(&c, RFP_F_ARM, 400, s, 1000);
    bool ev;

    rfp_ctrl_t f = control_frame(&c, 1000 + PC_TIMEOUT_MS, &ev);   /* exactly at the limit: still live */
    TEST_ASSERT_FALSE(ev);
    TEST_ASSERT_EQUAL(400, f.motor_pm);

    f = control_frame(&c, 1001 + PC_TIMEOUT_MS, &ev);
    TEST_ASSERT_TRUE(ev);                                         /* reported once */
    TEST_ASSERT_EQUAL(RFP_F_KILL, f.flags);
    TEST_ASSERT_EQUAL(0, f.motor_pm);
    TEST_ASSERT_EQUAL(SERVO_SAFE_US, f.servo_us[1]);

    f = control_frame(&c, 1500, &ev);
    TEST_ASSERT_FALSE(ev);
    TEST_ASSERT_EQUAL(RFP_F_KILL, f.flags);

    control_set(&c, 0, 0, s, 1600);                               /* PC back */
    f = control_frame(&c, 1610, &ev);
    TEST_ASSERT_FALSE(ev);
    TEST_ASSERT_EQUAL(0, f.flags);
    TEST_ASSERT_FALSE(c.fs_active);
}

static void test_timeout_across_millis_wrap(void)
{
    control_t c;
    control_init(&c);
    const uint16_t s[3] = { 1500, 1500, 1500 };
    control_set(&c, RFP_F_ARM, 100, s, 0xFFFFFF00u);
    bool ev;
    rfp_ctrl_t f = control_frame(&c, 0x00000010u, &ev);           /* 272 ms later, after the wrap */
    TEST_ASSERT_FALSE(ev);
    TEST_ASSERT_EQUAL(100, f.motor_pm);
    f = control_frame(&c, 0x00000040u, &ev);                      /* 320 ms later */
    TEST_ASSERT_TRUE(ev);
}

static void test_kill(void)
{
    control_t c;
    control_init(&c);
    const uint16_t s[3] = { 1900, 1100, 1500 };
    control_set(&c, RFP_F_ARM, 600, s, 100);
    control_kill(&c, 120);
    bool ev;
    rfp_ctrl_t f = control_frame(&c, 121, &ev);
    TEST_ASSERT_FALSE(ev);
    TEST_ASSERT_EQUAL(RFP_F_KILL, f.flags);
    TEST_ASSERT_EQUAL(0, f.motor_pm);
    TEST_ASSERT_EQUAL(SERVO_SAFE_US, f.servo_us[0]);
    TEST_ASSERT_EQUAL(SERVO_SAFE_US, f.servo_us[1]);
}

static void test_motor_clamped(void)
{
    control_t c;
    control_init(&c);
    const uint16_t s[3] = { 0, 0, 0 };
    control_set(&c, RFP_F_ARM, 5000, s, 10);
    bool ev;
    TEST_ASSERT_EQUAL(1000, control_frame(&c, 11, &ev).motor_pm);
}

int main(int, char **)
{
    UNITY_BEGIN();
    RUN_TEST(test_frame_layout);
    RUN_TEST(test_ctrl_bytes_little_endian);
    RUN_TEST(test_telem_decode);
    RUN_TEST(test_parse_ctrl);
    RUN_TEST(test_parse_ctrl_rejects);
    RUN_TEST(test_parse_other);
    RUN_TEST(test_line_splitting);
    RUN_TEST(test_line_overflow);
    RUN_TEST(test_boot_sends_kill_without_event);
    RUN_TEST(test_setpoint_and_seq);
    RUN_TEST(test_pc_timeout_failsafe);
    RUN_TEST(test_timeout_across_millis_wrap);
    RUN_TEST(test_kill);
    RUN_TEST(test_motor_clamped);
    return UNITY_END();
}
