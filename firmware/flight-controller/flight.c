/* flight.c: keeps a drone with four rotors level.
 *
 * The timer calls flight_step() 500 times a second. Each call reads two gyros
 * and an accelerometer, works out which way is up, and decides how hard each
 * motor has to pull. Most of the file is about the moments in which something
 * is wrong.
 *
 * Plain C99. No dynamic memory, no recursion, no loop without a fixed end.
 * Axes: x forward, y left, z up. Angles in radians, heights in meters.
 * Thrust is a share of the most that a motor can give.
 */
#include <stdint.h>
#include <math.h>   /* only sqrtf(): one instruction on a chip with an FPU */

/* ---- settings ---------------------------------------------------------- */
#define PERIOD_US      2000u    /* 500 runs a second, far above the motors */
#define DEADLINE_US    3000u    /* a run later than this counts as missed */
#define DT_MAX         0.02f    /* over a longer gap the result is a guess */
#define LATE_POINTS    20       /* for a missed run. A good run forgives one */
#define LATE_LIMIT     100

#define GYRO_SCALE     0.0010652644f   /* rad/s per count, 2000 deg/s range */
#define ACC_SCALE      0.00048828125f  /* g per count, 16 g range */
#define TURN_LIMIT     750.0f   /* rad/s2. The motors reach 120, a blow 300 */
#define APART          0.35f    /* rad/s: healthy gyros differ by a tenth */
#define WRONG_LIMIT    10       /* points: 2 for a bad reading, a good one -1 */
#define FROZEN_LIMIT   10       /* a working gyro always shows some noise */

#define TILT_GAIN      0.35f    /* pull of the accelerometer, per second */
#define TILT_GAIN_REST 4.0f     /* on the ground it can be trusted more */
#define BIAS_GAIN      0.02f
#define BIAS_LIMIT     0.1f

#define ANGLE_GAIN     6.0f     /* rad/s of correction per radian of tilt */
#define RATE_LIMIT     3.5f     /* rad/s, well inside the gyro range */
#define RATE_P         0.13f    /* roll and pitch: the inertias are similar */
#define RATE_I         0.35f
#define RATE_D         0.0038f
#define TRIM_LIMIT     0.12f    /* enough to make up for one weak motor */
#define YAW_P          0.35f
#define YAW_I          0.25f

#define HOVER          0.4f     /* first guess: thrust that carries it */
#define CLIMB_LIMIT    0.8f     /* m/s */
#define LAND_SPEED     0.5f     /* m/s, gentle enough for the landing gear */
#define IDLE           0.02f    /* a motor that stops restarts too slowly */
#define SLEW           40.0f    /* per run, of 1000: spares the electronics */

#define RADIO_LOST_US  300000u  /* 15 messages in a row are missing */
#define RADIO_WAIT_US  1800000u /* most gaps are short, so it waits first */

#define OFF   0
#define FLY   1
#define HOLD  2                 /* silent radio: level, same height, wait */
#define LAND  3                 /* come down slowly, then switch off */

#define BY_RADIO    1           /* why it lands or has stopped */
#define BY_GYRO     2
#define BY_TIMING   3
#define BY_TIPPING  4
#define BY_PILOT    5
#define NOT_LEVEL   1           /* why it refuses to start */
#define THROTTLE_UP 2
#define BAD_SENSOR  3
#define NOT_AT_REST 4

/* ---- what comes in, and what goes out ---------------------------------- */
static int16_t  gyro_raw[6];    /* two gyros, three axes each */
static int16_t  acc_raw[3];
static float    baro;
static uint8_t  baro_new;
static int16_t  stick_up, stick_roll, stick_pitch, stick_yaw;
static uint8_t  arm_switch, arm_before;
static uint8_t  balance_on = 1;

uint16_t motor[4];              /* speed, 0 to 1000: FR, FL, BR, BL */
uint8_t  mode = OFF, reason = 0, refused = 0, weak_motor = 0;
uint32_t late_total = 0;
uint32_t alive = 0;             /* stops: the hardware watchdog resets */

/* ---- what it remembers ------------------------------------------------- */
static float    rate[3], up[3] = {0.0f, 0.0f, 1.0f};
static float    good[6], bias[6], agreed[3];
static int16_t  before[6];
static uint8_t  gyro_ok[2] = {1, 1};
static int32_t  equal[2], wrong[2], in_use = 0;
static float    trim[3], turn[3], rate_before[2], change[2];
static float    height, climb, acc_error, height_goal;
static float    lift_sum, thrust, speed[4], effort[4];
static uint8_t  airborne = 0;
static uint32_t last_us, radio_silent_us = 60000000u;
static int32_t  late_points, rest_ms, down_ms, tipped_ms, weak_ms;

static float limit(float x, float most) {
  return x > most ? most : x < -most ? -most : x;
}

/* The drivers call these when something has arrived. A radio that falls
   silent simply stops calling. */
void sensors_in(int16_t ax, int16_t ay, int16_t az,
                int16_t gx, int16_t gy, int16_t gz,
                int16_t hx, int16_t hy, int16_t hz) {
  acc_raw[0] = ax; acc_raw[1] = ay; acc_raw[2] = az;
  gyro_raw[0] = gx; gyro_raw[1] = gy; gyro_raw[2] = gz;
  gyro_raw[3] = hx; gyro_raw[4] = hy; gyro_raw[5] = hz;
}
void height_in(int32_t millimeters) {
  baro = (float)millimeters * 0.001f;
  baro_new = 1;
}
void radio_in(int16_t throttle, int16_t roll, int16_t pitch, int16_t yaw,
              uint8_t arm) {
  stick_up = throttle;
  stick_roll = roll; stick_pitch = pitch; stick_yaw = yaw;
  arm_switch = arm;
  radio_silent_us = 0;
}
/* For the test stand only. Off: all four motors get the same power. */
void set_balance(uint8_t on) { balance_on = on; }

/* ---- is the clock right? ----------------------------------------------- */
/* One late run does no harm, because the true time step is used. Many late
   runs mean that something else is eating the processor. */
static void watch_deadline(uint32_t elapsed) {
  if (elapsed > DEADLINE_US) {
    late_total++;
    if (late_points <= LATE_LIMIT) late_points += LATE_POINTS;
  } else if (late_points > 0) {
    late_points--;
  }
}

/* ---- can the gyros be believed? ---------------------------------------- */
/* A gyro often dies without a word. Two signs give it away: it stops making
   noise, or it reports a turn that no drone could make. An impossible
   reading is never used, not even once. */
static void check_gyro(int g, float dt) {
  int     first = g * 3;
  uint8_t same = 1, impossible = 0;
  float   most = TURN_LIMIT * dt;

  for (int i = first; i < first + 3; i++) {
    float jump = (float)gyro_raw[i] * GYRO_SCALE - good[i];
    if (jump > most || jump < -most) impossible = 1;
    if (gyro_raw[i] != before[i]) same = 0;
    before[i] = gyro_raw[i];
  }
  equal[g] = same ? equal[g] + 1 : 0;

  if (impossible) {
    wrong[g] += 2;
  } else {
    if (wrong[g] > 0) wrong[g]--;
    for (int i = first; i < first + 3; i++)
      good[i] = (float)gyro_raw[i] * GYRO_SCALE;
  }
}

/* The third sign: they no longer agree. The one that has moved away from
   the last common value is wrong, and until that is certain the other one
   is used. */
static void compare_gyros(void) {
  float apart = 0.0f, far_0 = 0.0f, far_1 = 0.0f;
  int   worse;

  for (int i = 0; i < 3; i++) {
    float a = good[i] - bias[i] - agreed[i];
    float b = good[i + 3] - bias[i + 3] - agreed[i];
    far_0 += a * a; far_1 += b * b; apart += (a - b) * (a - b);
  }
  if (apart < APART * APART) {
    for (int i = 0; i < 3; i++)
      agreed[i] = (good[i] - bias[i] + good[i + 3] - bias[i + 3]) * 0.5f;
    return;
  }
  worse = far_0 > far_1 ? 0 : 1;
  wrong[worse] += 2;
  in_use = 1 - worse;
}

static void judge_gyro(int g) {
  if (equal[g] < FROZEN_LIMIT && wrong[g] < WRONG_LIMIT) return;
  gyro_ok[g] = 0;               /* not trusted again before the next power on */
  if (g == in_use) in_use = 1 - g;
}

/* ---- which way is up? -------------------------------------------------- */
/* The gyro is quick but drifts. The accelerometer feels gravity and does not
   drift, but every movement disturbs it. So the gyro turns the estimate, and
   the accelerometer slowly pulls it back. What it has to pull again and again
   must be the error of the gyro itself, and that is learned as `bias`. */
static void estimate_tilt(float dt) {
  int   g = in_use * 3;
  float ax = (float)acc_raw[0] * ACC_SCALE;
  float ay = (float)acc_raw[1] * ACC_SCALE;
  float az = (float)acc_raw[2] * ACC_SCALE;
  float size = ax * ax + ay * ay + az * az;
  float wx = good[g] - bias[g];
  float wy = good[g + 1] - bias[g + 1];
  float wz = good[g + 2] - bias[g + 2];
  float x = up[0], y = up[1], z = up[2], nx, ny, nz, fix;

  /* a light filter against the vibration of the propellers */
  rate[0] += (wx - rate[0]) * 0.55f;
  rate[1] += (wy - rate[1]) * 0.55f;
  rate[2] += (wz - rate[2]) * 0.55f;

  /* near 1 g. Anything else is a push, a fall or a landing, not gravity */
  if (size > 0.7f && size < 1.4f) {
    float gain = mode == OFF ? TILT_GAIN_REST : TILT_GAIN;
    float ex = ay * z - az * y, ey = az * x - ax * z, ez = ax * y - ay * x;
    wx += gain * ex; wy += gain * ey; wz += gain * ez;
    bias[g] = limit(bias[g] - BIAS_GAIN * ex * dt, BIAS_LIMIT);
    bias[g + 1] = limit(bias[g + 1] - BIAS_GAIN * ey * dt, BIAS_LIMIT);
  }

  nx = x + (y * wz - z * wy) * dt;
  ny = y + (z * wx - x * wz) * dt;
  nz = z + (x * wy - y * wx) * dt;
  /* back to length 1. So close to 1 this needs no square root */
  fix = 1.5f - 0.5f * (nx * nx + ny * ny + nz * nz);
  up[0] = nx * fix; up[1] = ny * fix; up[2] = nz * fix;
}

/* The barometer is slow and noisy, the accelerometer quick and never quite
   zero. Together they give height and climb rate, and `acc_error` learns the
   offset that would otherwise add up. */
static void estimate_height(float dt) {
  float lift = (float)acc_raw[0] * up[0] + (float)acc_raw[1] * up[1]
             + (float)acc_raw[2] * up[2];
  climb  += ((lift * ACC_SCALE - 1.0f) * 9.81f - acc_error) * dt;
  height += climb * dt;
  if (baro_new) {
    float error = baro - height;
    baro_new = 0;
    height    += error * 0.06f;
    climb     += error * 0.09f;
    acc_error -= error * 0.04f;
  }
}

/* While the drone stands still, whatever a gyro reports is its own error. */
static void calibrate(float dt) {
  uint8_t still = 1;
  for (int i = 0; i < 6; i++) {
    float left = good[i] - bias[i];
    if (left > 0.12f || left < -0.12f) still = 0;
    bias[i] = limit(bias[i] + left * dt * 2.0f, BIAS_LIMIT);
  }
  if (!still)
    rest_ms = 0;
  else if (rest_ms < 60000)
    rest_ms += 2;
}

/* ---- may it start? may it go on? --------------------------------------- */
static void stop(uint8_t why) { mode = OFF; reason = why; }

/* Motors that start by surprise injure people. So every rule must hold, and
   after a refusal the pilot has to move the switch again. */
static void try_to_start(void) {
  refused = 0;
  if (stick_up > 50)                   refused = THROTTLE_UP;
  else if (!gyro_ok[0] || !gyro_ok[1]) refused = BAD_SENSOR;
  else if (up[2] < 0.966f)             refused = NOT_LEVEL;  /* 15 degrees */
  else if (rest_ms < 1000)             refused = NOT_AT_REST;
  if (refused) return;

  for (int i = 0; i < 3; i++) trim[i] = 0.0f;
  for (int m = 0; m < 4; m++) effort[m] = 0.0f;
  lift_sum = 0.0f; airborne = 0; weak_motor = 0; reason = 0;
  down_ms = 0; tipped_ms = 0; weak_ms = 0;
  height_goal = height;
  mode = FLY;
}

static void supervise(void) {
  /* On its side and not coming back: it lies on the ground, and turning
     propellers only do harm. */
  tipped_ms = up[2] < 0.2f ? tipped_ms + 2 : 0;
  if (tipped_ms > 400) { stop(BY_TIPPING); return; }

  /* without any gyro nothing can be balanced */
  if (!gyro_ok[0] && !gyro_ok[1]) { stop(BY_GYRO); return; }

  /* a landing for any other reason than the radio is final */
  if (mode == LAND && reason != BY_RADIO)
    return;

  if (!gyro_ok[0] || !gyro_ok[1]) {
    /* no spare left: land while the last one still works */
    mode = LAND; reason = BY_GYRO;
  } else if (late_points > LATE_LIMIT) {
    mode = LAND; reason = BY_TIMING;
  } else if (radio_silent_us > RADIO_WAIT_US) {
    /* nobody answers */
    mode = LAND; reason = BY_RADIO;
  } else if (radio_silent_us > RADIO_LOST_US) {
    /* stay here, level, and give the radio some time */
    if (mode == FLY) height_goal = height;
    mode = HOLD; reason = BY_RADIO;
  } else if (mode != FLY) {
    /* the radio is back */
    mode = FLY; reason = 0; height_goal = height;
  }
}

/* ---- balance ----------------------------------------------------------- */
/* Two loops, one inside the other. The outer one turns the tilt into a
   speed: turn back this fast. The inner one makes the motors reach it. */
static void balance(float dt) {
  float want[3], e[3];
  float dx = 0.0f, dy = 0.0f, yaw = 0.0f;

  /* the sticks ask for 30 degrees at most. With a silent radio they no
     longer count, and the goal is level */
  if (mode == FLY) {
    dx = (float)stick_pitch * -0.001f;
    dy = (float)stick_roll * 0.001f;
    yaw = (float)stick_yaw * 0.003f;
  }
  /* the turn that carries `up` to where it should be. Its length is the
     sine of the angle between the two */
  want[0] = dy * up[2] - up[1];
  want[1] = up[0] - dx * up[2];
  if (up[2] < 0.0f) {
    /* upside down the sine gets smaller again: ask for the full turn */
    float size = sqrtf(want[0] * want[0] + want[1] * want[1]) + 0.05f;
    want[0] = want[0] / size;
    want[1] = want[1] / size;
  }

  for (int i = 0; i < 2; i++) {
    e[i] = limit(want[i] * ANGLE_GAIN, RATE_LIMIT) - rate[i];
    /* derivative of the measurement, not of the error: a quick stick must
       not kick the motors */
    change[i] += ((rate[i] - rate_before[i]) / dt - change[i]) * 0.3f;
    rate_before[i] = rate[i];
    /* The integrator holds what is needed all the time, such as for a
       battery that sits off center. On the ground it would only push
       against the floor, and tip the drone over at the start. */
    if (airborne) trim[i] = limit(trim[i] + RATE_I * e[i] * dt, TRIM_LIMIT);
    turn[i] = RATE_P * e[i] + trim[i] - RATE_D * change[i];
  }
  e[2] = yaw - rate[2];
  if (airborne) trim[2] = limit(trim[2] + YAW_I * e[2] * dt, TRIM_LIMIT);
  turn[2] = YAW_P * e[2] + trim[2];
}

static void no_balance(void) {
  turn[0] = 0.0f; turn[1] = 0.0f; turn[2] = 0.0f;
}

/* ---- height ------------------------------------------------------------ */
static void hold_height(float dt) {
  float want, e, lean = up[2] > 0.6f ? up[2] : 0.6f;

  if (mode == LAND) {
    want = -LAND_SPEED;
  } else if (mode == FLY && (stick_up > 550 || stick_up < 450)) {
    if (stick_up > 550) airborne = 1;
    want = (float)(stick_up - 500) * 0.002f;
    height_goal = height;
  } else {
    /* stick in the middle, or no radio: stay at this height */
    want = limit((height_goal - height) * 1.2f, CLIMB_LIMIT);
  }
  if (!airborne) {
    thrust = IDLE;
    if (mode == LAND) stop(reason);   /* it never left the ground */
    return;
  }

  /* a leaning drone needs more thrust to carry itself */
  e = want - climb;
  lift_sum = limit(lift_sum + 0.12f * e * dt, 0.3f);
  thrust = (HOVER + 0.16f * e + lift_sum) / lean;

  /* Down? It should sink, neither sinks nor rises, and the motors carry less
     than its weight. In the air that cannot last, so the ground must carry
     the rest. "It does not sink" alone is not enough: a drone that is pushed
     upward does not sink either, and an earlier version switched its motors
     off in the air. */
  if (want < -0.2f && climb > -0.15f && climb < 0.15f
      && thrust < HOVER * 0.75f)
    down_ms += 2;
  else
    down_ms = 0;
  if (down_ms > 400) stop(mode == LAND ? reason : BY_PILOT);
}

/* ---- four motors ------------------------------------------------------- */
static const float ROLL[4]  = {-1.0f,  1.0f, -1.0f, 1.0f};
static const float PITCH[4] = {-1.0f, -1.0f,  1.0f, 1.0f};
static const float YAW[4]   = { 1.0f, -1.0f, -1.0f, 1.0f};

/* When a motor reaches its limit, something has to give. First heading, then
   height. Never the balance: a drone that sinks can be caught again, a drone
   that tips over cannot. */
static void mix(void) {
  float part[4], low = 0.0f, high = 0.0f, scale = 1.0f, room = 1.0f - IDLE;
  float spare, yaw, lift;

  for (int m = 0; m < 4; m++) {
    part[m] = turn[0] * ROLL[m] + turn[1] * PITCH[m];
    if (part[m] < low) low = part[m];
    if (part[m] > high) high = part[m];
  }
  if (high - low > room)
    scale = room / (high - low);
  spare = (room - (high - low) * scale) * 0.5f;
  yaw = limit(turn[2], spare);
  spare = yaw < 0.0f ? -yaw : yaw;

  lift = thrust;
  if (lift < IDLE - low * scale + spare)
    lift = IDLE - low * scale + spare;
  if (lift > 1.0f - high * scale - spare)
    lift = 1.0f - high * scale - spare;

  for (int m = 0; m < 4; m++) {
    /* thrust grows with the square of the speed */
    float share = lift + part[m] * scale + yaw * YAW[m];
    float goal = share > 0.0f ? sqrtf(share) * 1000.0f : 0.0f;
    speed[m] += limit(goal - speed[m], SLEW);
    if (speed[m] > 1000.0f) speed[m] = 1000.0f;
    motor[m] = (uint16_t)speed[m];
  }
}

static void motors_off(void) {
  for (int m = 0; m < 4; m++) { motor[m] = 0; speed[m] = 0.0f; }
  airborne = 0;
}

/* A motor that has to turn clearly faster than the others is worn, or its
   propeller is damaged. The balance hides that from the pilot, so the
   firmware has to say it. */
static void watch_motors(float dt) {
  float all = 0.0f, others;
  int   worst = 0;
  for (int m = 0; m < 4; m++) {
    effort[m] += (speed[m] - effort[m]) * dt;   /* average of a second */
    all += effort[m];
    if (effort[m] > effort[worst]) worst = m;
  }
  others = (all - effort[worst]) * 0.3333f;
  if (others > 400.0f && effort[worst] > others * 1.15f)
    weak_ms += 2;
  else
    weak_ms = 0;
  weak_motor = 0;
  if (weak_ms > 500)
    weak_motor = (uint8_t)(worst + 1);
}

/* ---- one run, 500 times a second --------------------------------------- */
void flight_step(uint32_t now_us) {
  /* also right when the clock starts again from zero, every 71 minutes */
  uint32_t elapsed = alive == 0 ? PERIOD_US : now_us - last_us;
  float    dt = (float)elapsed * 0.000001f;

  last_us = now_us;
  if (dt > DT_MAX) dt = DT_MAX;
  if (dt < 0.0005f) dt = 0.0005f;   /* it is a divisor further down */
  if (radio_silent_us < 60000000u) radio_silent_us += elapsed;

  watch_deadline(elapsed);
  check_gyro(0, dt);
  check_gyro(1, dt);
  if (gyro_ok[0] && gyro_ok[1]) compare_gyros();
  judge_gyro(0);
  judge_gyro(1);
  estimate_tilt(dt);
  estimate_height(dt);

  if (arm_switch && !arm_before && mode == OFF) try_to_start();
  if (!arm_switch && mode != OFF) stop(BY_PILOT);
  arm_before = arm_switch;
  if (mode != OFF) supervise();

  if (mode == OFF) {
    calibrate(dt);
    motors_off();
  } else {
    if (balance_on)
      balance(dt);
    else
      no_balance();
    hold_height(dt);
    mix();
    watch_motors(dt);
  }
  alive++;   /* last of all: a run that never ends never counts */
}
