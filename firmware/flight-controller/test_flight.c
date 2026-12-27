/* test_flight.c: checks the flight controller on an ordinary computer, one rule at a time.
 *     cl /W4 test_flight.c        or        cc -Wall test_flight.c -lm
 * It includes the source file itself, so that it can look at everything inside.
 */
#include <stdio.h>
#include "flight.c"

static int      checks = 0, failures = 0;
static uint32_t now = 4294967296u - 300000u;  /* the clock overflows during the first test */
static uint32_t noise = 1;

static void check(int ok, const char *what) {
  checks++;
  if (!ok) { failures++; printf("FAILED: %s\n", what); }
}

/* a few counts of noise, as every real sensor has */
static int16_t shake(void) { noise = noise * 1103515245u + 12345u; return (int16_t)((noise >> 16) % 5u) - 2; }

static void put_back(void) {                  /* the state after switching the power on */
  for (int i = 0; i < 3; i++) { rate[i] = 0; agreed[i] = 0; up[i] = 0; trim[i] = 0; turn[i] = 0; }
  for (int i = 0; i < 6; i++) { good[i] = 0; bias[i] = 0; before[i] = 0; }
  for (int g = 0; g < 2; g++) { gyro_ok[g] = 1; equal[g] = 0; wrong[g] = 0; rate_before[g] = 0; change[g] = 0; }
  for (int m = 0; m < 4; m++) { speed[m] = 0; effort[m] = 0; motor[m] = 0; }
  up[2] = 1.0f; in_use = 0; mode = OFF; reason = refused = weak_motor = 0; arm_switch = arm_before = 0; balance_on = 1;
  height = climb = acc_error = height_goal = lift_sum = thrust = 0; airborne = 0; baro_new = 0;
  late_total = alive = 0; late_points = rest_ms = down_ms = tipped_ms = weak_ms = 0; radio_silent_us = 60000000u;
}

/* run for a while with fixed inputs. Accelerations in g, turning speeds in rad/s; dead: 0 none, 1 or 2 a frozen gyro */
static void run(int ms, float ax, float ay, float az, float wx, float wy, int throttle, int arm, int radio, int dead) {
  for (int t = 0; t < ms; t += 2) {
    int16_t x = (int16_t)(ax / ACC_SCALE), y = (int16_t)(ay / ACC_SCALE), z = (int16_t)(az / ACC_SCALE);
    int16_t gx = (int16_t)(wx / GYRO_SCALE), gy = (int16_t)(wy / GYRO_SCALE);
    now += PERIOD_US;
    sensors_in(x, y, z,
      (int16_t)(gx + (dead == 1 ? 0 : shake())), (int16_t)(gy + (dead == 1 ? 0 : shake())), (int16_t)(dead == 1 ? 0 : shake()),
      (int16_t)(gx + (dead == 2 ? 0 : shake())), (int16_t)(gy + (dead == 2 ? 0 : shake())), (int16_t)(dead == 2 ? 0 : shake()));
    if (radio && t % 20 == 0) radio_in((int16_t)throttle, 0, 0, 0, (uint8_t)arm);
    if (t % 20 == 0) height_in((int32_t)(height * 1000.0f));
    flight_step(now);
  }
}
static void take_off(void) {
  put_back();
  run(1500, 0, 0, 1, 0, 0, 0, 0, 1, 0); run(100, 0, 0, 1, 0, 0, 0, 1, 1, 0); run(400, 0, 0, 1, 0, 0, 900, 1, 1, 0);
}
static int all_off(void) { return motor[0] == 0 && motor[1] == 0 && motor[2] == 0 && motor[3] == 0; }

int main(void) {
  take_off();
  check(mode == FLY && !all_off(), "starts when everything is in order, also while the clock overflows");
  check(late_total == 0, "an overflow of the clock is not a missed deadline");

  put_back(); run(1500, 0, 0, 1, 0, 0, 300, 0, 1, 0); run(100, 0, 0, 1, 0, 0, 300, 1, 1, 0);
  check(mode == OFF && refused == THROTTLE_UP && all_off(), "refuses to start with the throttle up");
  put_back(); run(1500, 0.5f, 0, 0.866f, 0, 0, 0, 0, 1, 0); run(100, 0.5f, 0, 0.866f, 0, 0, 0, 1, 1, 0);
  check(mode == OFF && refused == NOT_LEVEL, "refuses to start at 30 degrees");
  put_back(); run(1500, 0, 0, 1, 0, 0, 0, 0, 1, 2); run(100, 0, 0, 1, 0, 0, 0, 1, 1, 2);
  check(mode == OFF && refused == BAD_SENSOR, "refuses to start when the spare gyro is dead");
  put_back(); run(600, 0, 0, 1, 0, 0, 0, 0, 1, 0); run(100, 0, 0, 1, 0, 0, 0, 1, 1, 0);
  check(mode == OFF && refused == NOT_AT_REST, "refuses to start before it has rested for a second");
  run(2000, 0, 0, 1, 0, 0, 0, 1, 1, 0);
  check(mode == OFF, "a switch that was on too early does not start it later");

  take_off(); run(40, 0, 0, 1, 1.0f, 0, 500, 1, 1, 0);
  check(motor[0] > motor[1] && motor[2] > motor[3], "turning to the right: the right motors pull harder");
  take_off(); run(40, 0, 0, 1, 0, 1.0f, 500, 1, 1, 0);
  check(motor[0] > motor[2] && motor[1] > motor[3], "nose going down: the front motors pull harder");

  take_off(); run(200, 0, 0, 1, 0, 0, 500, 1, 0, 0);
  check(mode == FLY, "a gap of 0.2 seconds in the radio changes nothing");
  run(200, 0, 0, 1, 0, 0, 500, 1, 0, 0);
  check(mode == HOLD && reason == BY_RADIO, "after 0.3 seconds it holds");
  run(1600, 0, 0, 1, 0, 0, 500, 1, 0, 0);
  check(mode == LAND, "after 1.8 seconds it lands");
  run(3000, 0, 0, 1, 0, 0, 500, 1, 0, 0);
  check(mode == OFF && reason == BY_RADIO && all_off(), "on the ground the motors stop");
  run(1000, 0, 0, 1, 0, 0, 0, 1, 1, 0);
  check(mode == OFF && all_off(), "when the radio comes back, they do not start again by themselves");

  take_off(); run(18, 0, 0, 1, 0, 0, 500, 1, 1, 1);
  check(gyro_ok[0], "nine equal readings are not yet a frozen gyro");
  run(4, 0, 0, 1, 0, 0, 500, 1, 1, 1);
  check(!gyro_ok[0] && gyro_ok[1] && in_use == 1 && mode == LAND && reason == BY_GYRO, "ten are: it changes to the other one and lands");
  take_off();
  for (int i = 0; i < 5; i++) { now += PERIOD_US; sensors_in(0, 0, 2048, 9000, shake(), shake(), shake(), shake(), shake()); flight_step(now); check(rate[0] < 0.05f, "an impossible reading is never used"); }
  check(!gyro_ok[0] && gyro_ok[1], "five impossible readings and the gyro is out");

  take_off();                                 /* 40 degrees per second too much: possible, but not true */
  for (int i = 0; i < 12; i++) { now += PERIOD_US; sensors_in(0, 0, 2048, (int16_t)(656 + shake()), shake(), shake(), shake(), shake(), shake()); flight_step(now); }
  check(!gyro_ok[0] && gyro_ok[1] && rate[0] < 0.05f && rate[0] > -0.05f, "when they disagree, the one that has moved away is out, and its reading had no effect");

  take_off(); now += 18000u; run(100, 0, 0, 1, 0, 0, 500, 1, 1, 0);
  check(late_total == 1 && mode == FLY, "one late run does no harm");
  for (int i = 0; i < 8; i++) { now += 6000u; run(4, 0, 0, 1, 0, 0, 500, 1, 1, 0); }
  check(mode == LAND && reason == BY_TIMING, "many late runs: it lands");

  /* every combination of thrust and turn, far beyond what can be asked for */
  take_off();
  {
    int range = 1, order = 1;
    for (int a = -10; a <= 10; a++) for (int b = -10; b <= 10; b++) for (int c = -4; c <= 4; c++) for (int t = 0; t <= 10; t++) {
      turn[0] = (float)a * 0.1f; turn[1] = (float)b * 0.1f; turn[2] = (float)c * 0.1f; thrust = (float)t * 0.15f;
      for (int k = 0; k < 26; k++) mix();
      for (int m = 0; m < 4; m++) if (motor[m] > 1000 || motor[m] < 140) range = 0;
      if (a > 0 && (int)motor[1] + motor[3] <= (int)motor[0] + motor[2]) order = 0;
      if (b > 0 && (int)motor[2] + motor[3] <= (int)motor[0] + motor[1]) order = 0;
    }
    check(range, "no motor ever leaves its range or stops in the air");
    check(order, "at any limit the balance still gets its turn");
  }
  printf("%d checks, %d failed\n", checks, failures);
  return failures != 0;
}
