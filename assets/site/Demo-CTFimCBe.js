import{r as e}from"./rolldown-runtime-XKyaHtl9.js";import{n as t,t as n}from"./jsx-runtime-C3cWAN_r.js";import{E as r,P as i,W as a,X as o,Y as s,a as c,c as l,d as u,f as d,i as f,o as p,p as m,q as h,r as g,s as _,t as v,tt as y,u as b}from"./LiveView-DOXLmoHA.js";import{n as x,t as S}from"./tinyc-Dn7QmM0n.js";import{t as C}from"./drone-CsDdZ_vC.js";var w=e(t(),1),T=`/* flight.c: keeps a drone with four rotors level.\r
 *\r
 * The timer calls flight_step() 500 times a second. Each call reads two gyros\r
 * and an accelerometer, works out which way is up, and decides how hard each\r
 * motor has to pull. Most of the file is about the moments in which something\r
 * is wrong.\r
 *\r
 * Plain C99. No dynamic memory, no recursion, no loop without a fixed end.\r
 * Axes: x forward, y left, z up. Angles in radians, heights in meters.\r
 * Thrust is a share of the most that a motor can give.\r
 */\r
#include <stdint.h>\r
#include <math.h>   /* only sqrtf(): one instruction on a chip with an FPU */\r
\r
/* ---- settings ---------------------------------------------------------- */\r
#define PERIOD_US      2000u    /* 500 runs a second, far above the motors */\r
#define DEADLINE_US    3000u    /* a run later than this counts as missed */\r
#define DT_MAX         0.02f    /* over a longer gap the result is a guess */\r
#define LATE_POINTS    20       /* for a missed run. A good run forgives one */\r
#define LATE_LIMIT     100\r
\r
#define GYRO_SCALE     0.0010652644f   /* rad/s per count, 2000 deg/s range */\r
#define ACC_SCALE      0.00048828125f  /* g per count, 16 g range */\r
#define TURN_LIMIT     750.0f   /* rad/s2. The motors reach 120, a blow 300 */\r
#define APART          0.35f    /* rad/s: healthy gyros differ by a tenth */\r
#define WRONG_LIMIT    10       /* points: 2 for a bad reading, a good one -1 */\r
#define FROZEN_LIMIT   10       /* a working gyro always shows some noise */\r
\r
#define TILT_GAIN      0.35f    /* pull of the accelerometer, per second */\r
#define TILT_GAIN_REST 4.0f     /* on the ground it can be trusted more */\r
#define BIAS_GAIN      0.02f\r
#define BIAS_LIMIT     0.1f\r
\r
#define ANGLE_GAIN     6.0f     /* rad/s of correction per radian of tilt */\r
#define RATE_LIMIT     3.5f     /* rad/s, well inside the gyro range */\r
#define RATE_P         0.13f    /* roll and pitch: the inertias are similar */\r
#define RATE_I         0.35f\r
#define RATE_D         0.0038f\r
#define TRIM_LIMIT     0.12f    /* enough to make up for one weak motor */\r
#define YAW_P          0.35f\r
#define YAW_I          0.25f\r
\r
#define HOVER          0.4f     /* first guess: thrust that carries it */\r
#define CLIMB_LIMIT    0.8f     /* m/s */\r
#define LAND_SPEED     0.5f     /* m/s, gentle enough for the landing gear */\r
#define IDLE           0.02f    /* a motor that stops restarts too slowly */\r
#define SLEW           40.0f    /* per run, of 1000: spares the electronics */\r
\r
#define RADIO_LOST_US  300000u  /* 15 messages in a row are missing */\r
#define RADIO_WAIT_US  1800000u /* most gaps are short, so it waits first */\r
\r
#define OFF   0\r
#define FLY   1\r
#define HOLD  2                 /* silent radio: level, same height, wait */\r
#define LAND  3                 /* come down slowly, then switch off */\r
\r
#define BY_RADIO    1           /* why it lands or has stopped */\r
#define BY_GYRO     2\r
#define BY_TIMING   3\r
#define BY_TIPPING  4\r
#define BY_PILOT    5\r
#define NOT_LEVEL   1           /* why it refuses to start */\r
#define THROTTLE_UP 2\r
#define BAD_SENSOR  3\r
#define NOT_AT_REST 4\r
\r
/* ---- what comes in, and what goes out ---------------------------------- */\r
static int16_t  gyro_raw[6];    /* two gyros, three axes each */\r
static int16_t  acc_raw[3];\r
static float    baro;\r
static uint8_t  baro_new;\r
static int16_t  stick_up, stick_roll, stick_pitch, stick_yaw;\r
static uint8_t  arm_switch, arm_before;\r
static uint8_t  balance_on = 1;\r
\r
uint16_t motor[4];              /* speed, 0 to 1000: FR, FL, BR, BL */\r
uint8_t  mode = OFF, reason = 0, refused = 0, weak_motor = 0;\r
uint32_t late_total = 0;\r
uint32_t alive = 0;             /* stops: the hardware watchdog resets */\r
\r
/* ---- what it remembers ------------------------------------------------- */\r
static float    rate[3], up[3] = {0.0f, 0.0f, 1.0f};\r
static float    good[6], bias[6], agreed[3];\r
static int16_t  before[6];\r
static uint8_t  gyro_ok[2] = {1, 1};\r
static int32_t  equal[2], wrong[2], in_use = 0;\r
static float    trim[3], turn[3], rate_before[2], change[2];\r
static float    height, climb, acc_error, height_goal;\r
static float    lift_sum, thrust, speed[4], effort[4];\r
static uint8_t  airborne = 0;\r
static uint32_t last_us, radio_silent_us = 60000000u;\r
static int32_t  late_points, rest_ms, down_ms, tipped_ms, weak_ms;\r
\r
static float limit(float x, float most) {\r
  return x > most ? most : x < -most ? -most : x;\r
}\r
\r
/* The drivers call these when something has arrived. A radio that falls\r
   silent simply stops calling. */\r
void sensors_in(int16_t ax, int16_t ay, int16_t az,\r
                int16_t gx, int16_t gy, int16_t gz,\r
                int16_t hx, int16_t hy, int16_t hz) {\r
  acc_raw[0] = ax; acc_raw[1] = ay; acc_raw[2] = az;\r
  gyro_raw[0] = gx; gyro_raw[1] = gy; gyro_raw[2] = gz;\r
  gyro_raw[3] = hx; gyro_raw[4] = hy; gyro_raw[5] = hz;\r
}\r
void height_in(int32_t millimeters) {\r
  baro = (float)millimeters * 0.001f;\r
  baro_new = 1;\r
}\r
void radio_in(int16_t throttle, int16_t roll, int16_t pitch, int16_t yaw,\r
              uint8_t arm) {\r
  stick_up = throttle;\r
  stick_roll = roll; stick_pitch = pitch; stick_yaw = yaw;\r
  arm_switch = arm;\r
  radio_silent_us = 0;\r
}\r
/* For the test stand only. Off: all four motors get the same power. */\r
void set_balance(uint8_t on) { balance_on = on; }\r
\r
/* ---- is the clock right? ----------------------------------------------- */\r
/* One late run does no harm, because the true time step is used. Many late\r
   runs mean that something else is eating the processor. */\r
static void watch_deadline(uint32_t elapsed) {\r
  if (elapsed > DEADLINE_US) {\r
    late_total++;\r
    if (late_points <= LATE_LIMIT) late_points += LATE_POINTS;\r
  } else if (late_points > 0) {\r
    late_points--;\r
  }\r
}\r
\r
/* ---- can the gyros be believed? ---------------------------------------- */\r
/* A gyro often dies without a word. Two signs give it away: it stops making\r
   noise, or it reports a turn that no drone could make. An impossible\r
   reading is never used, not even once. */\r
static void check_gyro(int g, float dt) {\r
  int     first = g * 3;\r
  uint8_t same = 1, impossible = 0;\r
  float   most = TURN_LIMIT * dt;\r
\r
  for (int i = first; i < first + 3; i++) {\r
    float jump = (float)gyro_raw[i] * GYRO_SCALE - good[i];\r
    if (jump > most || jump < -most) impossible = 1;\r
    if (gyro_raw[i] != before[i]) same = 0;\r
    before[i] = gyro_raw[i];\r
  }\r
  equal[g] = same ? equal[g] + 1 : 0;\r
\r
  if (impossible) {\r
    wrong[g] += 2;\r
  } else {\r
    if (wrong[g] > 0) wrong[g]--;\r
    for (int i = first; i < first + 3; i++)\r
      good[i] = (float)gyro_raw[i] * GYRO_SCALE;\r
  }\r
}\r
\r
/* The third sign: they no longer agree. The one that has moved away from\r
   the last common value is wrong, and until that is certain the other one\r
   is used. */\r
static void compare_gyros(void) {\r
  float apart = 0.0f, far_0 = 0.0f, far_1 = 0.0f;\r
  int   worse;\r
\r
  for (int i = 0; i < 3; i++) {\r
    float a = good[i] - bias[i] - agreed[i];\r
    float b = good[i + 3] - bias[i + 3] - agreed[i];\r
    far_0 += a * a; far_1 += b * b; apart += (a - b) * (a - b);\r
  }\r
  if (apart < APART * APART) {\r
    for (int i = 0; i < 3; i++)\r
      agreed[i] = (good[i] - bias[i] + good[i + 3] - bias[i + 3]) * 0.5f;\r
    return;\r
  }\r
  worse = far_0 > far_1 ? 0 : 1;\r
  wrong[worse] += 2;\r
  in_use = 1 - worse;\r
}\r
\r
static void judge_gyro(int g) {\r
  if (equal[g] < FROZEN_LIMIT && wrong[g] < WRONG_LIMIT) return;\r
  gyro_ok[g] = 0;               /* not trusted again before the next power on */\r
  if (g == in_use) in_use = 1 - g;\r
}\r
\r
/* ---- which way is up? -------------------------------------------------- */\r
/* The gyro is quick but drifts. The accelerometer feels gravity and does not\r
   drift, but every movement disturbs it. So the gyro turns the estimate, and\r
   the accelerometer slowly pulls it back. What it has to pull again and again\r
   must be the error of the gyro itself, and that is learned as \`bias\`. */\r
static void estimate_tilt(float dt) {\r
  int   g = in_use * 3;\r
  float ax = (float)acc_raw[0] * ACC_SCALE;\r
  float ay = (float)acc_raw[1] * ACC_SCALE;\r
  float az = (float)acc_raw[2] * ACC_SCALE;\r
  float size = ax * ax + ay * ay + az * az;\r
  float wx = good[g] - bias[g];\r
  float wy = good[g + 1] - bias[g + 1];\r
  float wz = good[g + 2] - bias[g + 2];\r
  float x = up[0], y = up[1], z = up[2], nx, ny, nz, fix;\r
\r
  /* a light filter against the vibration of the propellers */\r
  rate[0] += (wx - rate[0]) * 0.55f;\r
  rate[1] += (wy - rate[1]) * 0.55f;\r
  rate[2] += (wz - rate[2]) * 0.55f;\r
\r
  /* near 1 g. Anything else is a push, a fall or a landing, not gravity */\r
  if (size > 0.7f && size < 1.4f) {\r
    float gain = mode == OFF ? TILT_GAIN_REST : TILT_GAIN;\r
    float ex = ay * z - az * y, ey = az * x - ax * z, ez = ax * y - ay * x;\r
    wx += gain * ex; wy += gain * ey; wz += gain * ez;\r
    bias[g] = limit(bias[g] - BIAS_GAIN * ex * dt, BIAS_LIMIT);\r
    bias[g + 1] = limit(bias[g + 1] - BIAS_GAIN * ey * dt, BIAS_LIMIT);\r
  }\r
\r
  nx = x + (y * wz - z * wy) * dt;\r
  ny = y + (z * wx - x * wz) * dt;\r
  nz = z + (x * wy - y * wx) * dt;\r
  /* back to length 1. So close to 1 this needs no square root */\r
  fix = 1.5f - 0.5f * (nx * nx + ny * ny + nz * nz);\r
  up[0] = nx * fix; up[1] = ny * fix; up[2] = nz * fix;\r
}\r
\r
/* The barometer is slow and noisy, the accelerometer quick and never quite\r
   zero. Together they give height and climb rate, and \`acc_error\` learns the\r
   offset that would otherwise add up. */\r
static void estimate_height(float dt) {\r
  float lift = (float)acc_raw[0] * up[0] + (float)acc_raw[1] * up[1]\r
             + (float)acc_raw[2] * up[2];\r
  climb  += ((lift * ACC_SCALE - 1.0f) * 9.81f - acc_error) * dt;\r
  height += climb * dt;\r
  if (baro_new) {\r
    float error = baro - height;\r
    baro_new = 0;\r
    height    += error * 0.06f;\r
    climb     += error * 0.09f;\r
    acc_error -= error * 0.04f;\r
  }\r
}\r
\r
/* While the drone stands still, whatever a gyro reports is its own error. */\r
static void calibrate(float dt) {\r
  uint8_t still = 1;\r
  for (int i = 0; i < 6; i++) {\r
    float left = good[i] - bias[i];\r
    if (left > 0.12f || left < -0.12f) still = 0;\r
    bias[i] = limit(bias[i] + left * dt * 2.0f, BIAS_LIMIT);\r
  }\r
  if (!still)\r
    rest_ms = 0;\r
  else if (rest_ms < 60000)\r
    rest_ms += 2;\r
}\r
\r
/* ---- may it start? may it go on? --------------------------------------- */\r
static void stop(uint8_t why) { mode = OFF; reason = why; }\r
\r
/* Motors that start by surprise injure people. So every rule must hold, and\r
   after a refusal the pilot has to move the switch again. */\r
static void try_to_start(void) {\r
  refused = 0;\r
  if (stick_up > 50)                   refused = THROTTLE_UP;\r
  else if (!gyro_ok[0] || !gyro_ok[1]) refused = BAD_SENSOR;\r
  else if (up[2] < 0.966f)             refused = NOT_LEVEL;  /* 15 degrees */\r
  else if (rest_ms < 1000)             refused = NOT_AT_REST;\r
  if (refused) return;\r
\r
  for (int i = 0; i < 3; i++) trim[i] = 0.0f;\r
  for (int m = 0; m < 4; m++) effort[m] = 0.0f;\r
  lift_sum = 0.0f; airborne = 0; weak_motor = 0; reason = 0;\r
  down_ms = 0; tipped_ms = 0; weak_ms = 0;\r
  height_goal = height;\r
  mode = FLY;\r
}\r
\r
static void supervise(void) {\r
  /* On its side and not coming back: it lies on the ground, and turning\r
     propellers only do harm. */\r
  tipped_ms = up[2] < 0.2f ? tipped_ms + 2 : 0;\r
  if (tipped_ms > 400) { stop(BY_TIPPING); return; }\r
\r
  /* without any gyro nothing can be balanced */\r
  if (!gyro_ok[0] && !gyro_ok[1]) { stop(BY_GYRO); return; }\r
\r
  /* a landing for any other reason than the radio is final */\r
  if (mode == LAND && reason != BY_RADIO)\r
    return;\r
\r
  if (!gyro_ok[0] || !gyro_ok[1]) {\r
    /* no spare left: land while the last one still works */\r
    mode = LAND; reason = BY_GYRO;\r
  } else if (late_points > LATE_LIMIT) {\r
    mode = LAND; reason = BY_TIMING;\r
  } else if (radio_silent_us > RADIO_WAIT_US) {\r
    /* nobody answers */\r
    mode = LAND; reason = BY_RADIO;\r
  } else if (radio_silent_us > RADIO_LOST_US) {\r
    /* stay here, level, and give the radio some time */\r
    if (mode == FLY) height_goal = height;\r
    mode = HOLD; reason = BY_RADIO;\r
  } else if (mode != FLY) {\r
    /* the radio is back */\r
    mode = FLY; reason = 0; height_goal = height;\r
  }\r
}\r
\r
/* ---- balance ----------------------------------------------------------- */\r
/* Two loops, one inside the other. The outer one turns the tilt into a\r
   speed: turn back this fast. The inner one makes the motors reach it. */\r
static void balance(float dt) {\r
  float want[3], e[3];\r
  float dx = 0.0f, dy = 0.0f, yaw = 0.0f;\r
\r
  /* the sticks ask for 30 degrees at most. With a silent radio they no\r
     longer count, and the goal is level */\r
  if (mode == FLY) {\r
    dx = (float)stick_pitch * -0.001f;\r
    dy = (float)stick_roll * 0.001f;\r
    yaw = (float)stick_yaw * 0.003f;\r
  }\r
  /* the turn that carries \`up\` to where it should be. Its length is the\r
     sine of the angle between the two */\r
  want[0] = dy * up[2] - up[1];\r
  want[1] = up[0] - dx * up[2];\r
  if (up[2] < 0.0f) {\r
    /* upside down the sine gets smaller again: ask for the full turn */\r
    float size = sqrtf(want[0] * want[0] + want[1] * want[1]) + 0.05f;\r
    want[0] = want[0] / size;\r
    want[1] = want[1] / size;\r
  }\r
\r
  for (int i = 0; i < 2; i++) {\r
    e[i] = limit(want[i] * ANGLE_GAIN, RATE_LIMIT) - rate[i];\r
    /* derivative of the measurement, not of the error: a quick stick must\r
       not kick the motors */\r
    change[i] += ((rate[i] - rate_before[i]) / dt - change[i]) * 0.3f;\r
    rate_before[i] = rate[i];\r
    /* The integrator holds what is needed all the time, such as for a\r
       battery that sits off center. On the ground it would only push\r
       against the floor, and tip the drone over at the start. */\r
    if (airborne) trim[i] = limit(trim[i] + RATE_I * e[i] * dt, TRIM_LIMIT);\r
    turn[i] = RATE_P * e[i] + trim[i] - RATE_D * change[i];\r
  }\r
  e[2] = yaw - rate[2];\r
  if (airborne) trim[2] = limit(trim[2] + YAW_I * e[2] * dt, TRIM_LIMIT);\r
  turn[2] = YAW_P * e[2] + trim[2];\r
}\r
\r
static void no_balance(void) {\r
  turn[0] = 0.0f; turn[1] = 0.0f; turn[2] = 0.0f;\r
}\r
\r
/* ---- height ------------------------------------------------------------ */\r
static void hold_height(float dt) {\r
  float want, e, lean = up[2] > 0.6f ? up[2] : 0.6f;\r
\r
  if (mode == LAND) {\r
    want = -LAND_SPEED;\r
  } else if (mode == FLY && (stick_up > 550 || stick_up < 450)) {\r
    if (stick_up > 550) airborne = 1;\r
    want = (float)(stick_up - 500) * 0.002f;\r
    height_goal = height;\r
  } else {\r
    /* stick in the middle, or no radio: stay at this height */\r
    want = limit((height_goal - height) * 1.2f, CLIMB_LIMIT);\r
  }\r
  if (!airborne) {\r
    thrust = IDLE;\r
    if (mode == LAND) stop(reason);   /* it never left the ground */\r
    return;\r
  }\r
\r
  /* a leaning drone needs more thrust to carry itself */\r
  e = want - climb;\r
  lift_sum = limit(lift_sum + 0.12f * e * dt, 0.3f);\r
  thrust = (HOVER + 0.16f * e + lift_sum) / lean;\r
\r
  /* Down? It should sink, neither sinks nor rises, and the motors carry less\r
     than its weight. In the air that cannot last, so the ground must carry\r
     the rest. "It does not sink" alone is not enough: a drone that is pushed\r
     upward does not sink either, and an earlier version switched its motors\r
     off in the air. */\r
  if (want < -0.2f && climb > -0.15f && climb < 0.15f\r
      && thrust < HOVER * 0.75f)\r
    down_ms += 2;\r
  else\r
    down_ms = 0;\r
  if (down_ms > 400) stop(mode == LAND ? reason : BY_PILOT);\r
}\r
\r
/* ---- four motors ------------------------------------------------------- */\r
static const float ROLL[4]  = {-1.0f,  1.0f, -1.0f, 1.0f};\r
static const float PITCH[4] = {-1.0f, -1.0f,  1.0f, 1.0f};\r
static const float YAW[4]   = { 1.0f, -1.0f, -1.0f, 1.0f};\r
\r
/* When a motor reaches its limit, something has to give. First heading, then\r
   height. Never the balance: a drone that sinks can be caught again, a drone\r
   that tips over cannot. */\r
static void mix(void) {\r
  float part[4], low = 0.0f, high = 0.0f, scale = 1.0f, room = 1.0f - IDLE;\r
  float spare, yaw, lift;\r
\r
  for (int m = 0; m < 4; m++) {\r
    part[m] = turn[0] * ROLL[m] + turn[1] * PITCH[m];\r
    if (part[m] < low) low = part[m];\r
    if (part[m] > high) high = part[m];\r
  }\r
  if (high - low > room)\r
    scale = room / (high - low);\r
  spare = (room - (high - low) * scale) * 0.5f;\r
  yaw = limit(turn[2], spare);\r
  spare = yaw < 0.0f ? -yaw : yaw;\r
\r
  lift = thrust;\r
  if (lift < IDLE - low * scale + spare)\r
    lift = IDLE - low * scale + spare;\r
  if (lift > 1.0f - high * scale - spare)\r
    lift = 1.0f - high * scale - spare;\r
\r
  for (int m = 0; m < 4; m++) {\r
    /* thrust grows with the square of the speed */\r
    float share = lift + part[m] * scale + yaw * YAW[m];\r
    float goal = share > 0.0f ? sqrtf(share) * 1000.0f : 0.0f;\r
    speed[m] += limit(goal - speed[m], SLEW);\r
    if (speed[m] > 1000.0f) speed[m] = 1000.0f;\r
    motor[m] = (uint16_t)speed[m];\r
  }\r
}\r
\r
static void motors_off(void) {\r
  for (int m = 0; m < 4; m++) { motor[m] = 0; speed[m] = 0.0f; }\r
  airborne = 0;\r
}\r
\r
/* A motor that has to turn clearly faster than the others is worn, or its\r
   propeller is damaged. The balance hides that from the pilot, so the\r
   firmware has to say it. */\r
static void watch_motors(float dt) {\r
  float all = 0.0f, others;\r
  int   worst = 0;\r
  for (int m = 0; m < 4; m++) {\r
    effort[m] += (speed[m] - effort[m]) * dt;   /* average of a second */\r
    all += effort[m];\r
    if (effort[m] > effort[worst]) worst = m;\r
  }\r
  others = (all - effort[worst]) * 0.3333f;\r
  if (others > 400.0f && effort[worst] > others * 1.15f)\r
    weak_ms += 2;\r
  else\r
    weak_ms = 0;\r
  weak_motor = 0;\r
  if (weak_ms > 500)\r
    weak_motor = (uint8_t)(worst + 1);\r
}\r
\r
/* ---- one run, 500 times a second --------------------------------------- */\r
void flight_step(uint32_t now_us) {\r
  /* also right when the clock starts again from zero, every 71 minutes */\r
  uint32_t elapsed = alive == 0 ? PERIOD_US : now_us - last_us;\r
  float    dt = (float)elapsed * 0.000001f;\r
\r
  last_us = now_us;\r
  if (dt > DT_MAX) dt = DT_MAX;\r
  if (dt < 0.0005f) dt = 0.0005f;   /* it is a divisor further down */\r
  if (radio_silent_us < 60000000u) radio_silent_us += elapsed;\r
\r
  watch_deadline(elapsed);\r
  check_gyro(0, dt);\r
  check_gyro(1, dt);\r
  if (gyro_ok[0] && gyro_ok[1]) compare_gyros();\r
  judge_gyro(0);\r
  judge_gyro(1);\r
  estimate_tilt(dt);\r
  estimate_height(dt);\r
\r
  if (arm_switch && !arm_before && mode == OFF) try_to_start();\r
  if (!arm_switch && mode != OFF) stop(BY_PILOT);\r
  arm_before = arm_switch;\r
  if (mode != OFF) supervise();\r
\r
  if (mode == OFF) {\r
    calibrate(dt);\r
    motors_off();\r
  } else {\r
    if (balance_on)\r
      balance(dt);\r
    else\r
      no_balance();\r
    hold_height(dt);\r
    mix();\r
    watch_motors(dt);\r
  }\r
  alive++;   /* last of all: a run that never ends never counts */\r
}\r
`,E={uint8_t:`u8`,int8_t:`i8`,uint16_t:`u16`,int16_t:`i16`,uint32_t:`u32`,int32_t:`i32`,int:`i32`,float:`f32`,void:`void`},D={u8:`Uint8Array`,i8:`Int8Array`,u16:`Uint16Array`,i16:`Int16Array`,u32:`Uint32Array`,i32:`Int32Array`,f32:`Float32Array`},O=e=>{let t=e.split(`
`).length+2;return{run:new Uint32Array(1),seen:new Uint32Array(t),end:new Uint32Array(t)}},k={sqrtf:{type:`f32`,call:e=>Math.sqrt(e)}},A=e=>new x(e,k);function j(e){let t=e.replace(/\r/g,``),n=new Map,r=[],i=(e,t)=>{let n=[],r=/(\s+)|(\d+\.\d*(?:[eE][-+]?\d+)?[fF]?)|(0[xX][0-9a-fA-F]+[uUlL]*|\d+[uUlL]*)|([A-Za-z_]\w*)|(<<=|>>=|\+\+|--|\+=|-=|\*=|\/=|%=|&=|\|=|\^=|<<|>>|<=|>=|==|!=|&&|\|\||[-+*/%=<>!&|^~?:;,()[\]{}])/gy;for(;r.lastIndex<e.length;){let i=r.lastIndex,a=r.exec(e);if(!a)throw new S(`line ${t}: cannot read "${e.slice(i,i+10)}"`);if(a[2])n.push({t:`#`,line:t,n:{v:Math.fround(parseFloat(a[2])),t:`f32`}});else if(a[3]){let e=Number(a[3].replace(/[uUlL]+$/,``));n.push({t:`#`,line:t,n:{v:e,t:/[uU]/.test(a[3])||e>2147483647?`u32`:`i32`}})}else a[1]||n.push({t:a[0],line:t})}return n};return t.replace(/\/\*[\s\S]*?\*\//g,e=>e.replace(/[^\n]/g,` `)).split(`
`).forEach((e,t)=>{let a=e.replace(/\/\/.*$/,``),o=/^\s*#\s*define\s+(\w+)\s+(.*)$/.exec(a);if(o)n.set(o[1],i(o[2],t+1));else if(!/^\s*#/.test(a))for(let e of i(a,t+1)){let t=n.get(e.t);t?r.push(...t.map(t=>({...t,line:e.line}))):r.push(e)}}),r.push({t:`<end>`,line:t.split(`
`).length}),r}var M=e=>e===`f32`||e===`u32`?e:`i32`,N=(e,t)=>{let n=M(e),r=M(t);return n===`f32`||r===`f32`?`f32`:n===`u32`||r===`u32`?`u32`:`i32`},P={u8:[0,255],i8:[-128,127],u16:[0,65535],i16:[-32768,32767],u32:[0,4294967295],i32:[-2147483648,2147483647]};function F(e,t){let{js:n,t:r}=e;return r===t||t===`void`?n:t===`f32`?/^-?\d+$/.test(n)&&Math.fround(Number(n))===Number(n)?n:`F(${n})`:r!==`f32`&&P[r][0]>=P[t][0]&&P[r][1]<=P[t][1]?n:{u8:`(${n}&255)`,i8:`(${n}<<24>>24)`,u16:`(${n}&65535)`,i16:`(${n}<<16>>16)`,u32:`(${n}>>>0)`,i32:`(${n}|0)`}[t]}function I(e,t=!1){let n=j(e),r=[new Map],i=new Map,a=[],o=[],s=0,c=``,l=0,u=()=>n[s],d=e=>{throw new S(`line ${u().line}: ${e}`)},f=e=>u().t===e,p=e=>f(e)&&(s++,!0),m=e=>{p(e)||d(`expected "${e}", found "${u().n?.v??u().t}"`)},h=()=>{let e=u().t;return/^[A-Za-z_]\w*$/.test(e)||d(`expected a name, found "${e}"`),s++,e},g=(e=s)=>{for(;n[e].t===`static`||n[e].t===`const`;)e++;return n[e].t in E},_=()=>{let e=!1;for(;f(`static`)||f(`const`);)f(`const`)&&(e=!0),s++;let t=u().t;return t in E||d(`the type "${t}" is not supported`),s++,{t:E[t],fixed:e}},v=e=>{for(let t=r.length-1;t>=0;t--){let n=r[t].get(e);if(n)return n}return d(`"${e}" is not declared`)},y=e=>e.b??e.js,b=e=>({js:`+(${e})`,t:`i32`,b:e}),x=(e,t,n,r)=>{if(e===`<<`||e===`>>`){let r=M(t.t);return{js:F({js:`(${t.js}${e===`>>`&&r===`u32`?`>>>`:e}(${n.js}&31))`,t:`f32`},r),t:r}}let i=N(t.t,n.t),a=F(t,i),o=F(n,i);if([`==`,`!=`,`<`,`<=`,`>`,`>=`].includes(e))return b(`${a}${e===`==`?`===`:e===`!=`?`!==`:e}${o}`);if(i===`f32`)return`+-*/`.includes(e)||d(`"${e}" needs whole numbers`),{js:`F(${a}${e} ${o})`,t:i};let s=i===`u32`?`>>>0`:`|0`;return e===`*`?{js:i===`u32`?`(I(${a},${o})>>>0)`:`I(${a},${o})`,t:i}:e===`/`||e===`%`?{js:`(${a}${e}Z(${o},${r})${s})`,t:i}:{js:`(${a}${e} ${o}${s})`,t:i}};function C(){let e=u();if(e.n)return s++,{js:String(e.n.v),t:e.n.t};if(p(`(`)){if(g()){let{t:e}=_();return m(`)`),{js:F(k(),e),t:e}}let e=I();return m(`)`),{...e,js:`(${e.js})`,b:e.b&&`(${e.b})`,spot:!1}}let t=h();if(p(`(`)){let e=[];if(!p(`)`)){do e.push(I());while(p(`,`));m(`)`)}if(t===`sqrtf`)return{js:`F(Math.sqrt(${F(e[0],`f32`)}))`,t:`f32`};let n=i.get(t);return n?(t===c&&d(`a function that calls itself is not allowed here`),n.args.length!==e.length&&d(`"${t}" needs ${n.args.length} values`),{js:`f_${t}(${e.map((e,t)=>F(e,n.args[t])).join(`,`)})`,t:n.t}):d(`the function "${t}" is not declared`)}let n=v(t);if(p(`[`)){let r=I();return m(`]`),n.size||d(`"${t}" is not an array`),{js:`v_${t}[X(${r.js},${n.size},${e.line})]`,t:n.t,spot:!n.fixed}}return n.size&&d(`"${t}" is an array and needs an index`),{js:`v_${t}`,t:n.t,spot:!n.fixed}}let w=(e,t)=>(e.spot||d(`this cannot be changed`),/=[^=]/.test(e.js.replace(/[=!<>]==?/g,``))&&d(`the index is too complicated`),{js:`(${e.js}=${F(t,e.t)})`,t:e.t}),T=(e,t,n)=>w(e,x(t,e,{js:`1`,t:`i32`},n));function O(){let e=C(),t=u().t,n=u().line;return t!==`++`&&t!==`--`?e:(s++,e.t===`f32`&&d(`"${t}" is for whole numbers here`),{js:F(x(t===`++`?`-`:`+`,T(e,t[0],n),{js:`1`,t:`i32`},n),e.t),t:e.t})}function k(){let e=u().t,t=u().line;if(e===`++`||e===`--`)return s++,T(k(),e[0],t);if(e===`!`)return s++,b(`!(${y(k())})`);if(e===`-`||e===`~`||e===`+`){s++;let t=k(),n=M(t.t);return e===`-`&&/^\d[\d.e-]*$/.test(t.js)&&t.js!==`0`?{js:`-${t.js}`,t:n}:{js:e===`+`?t.js:n===`f32`?`(-${t.js})`:F({js:`(${e} ${t.js})`,t:`f32`},n),t:n}}return O()}let A=[[`||`],[`&&`],[`|`],[`^`],[`&`],[`==`,`!=`],[`<`,`<=`,`>`,`>=`],[`<<`,`>>`],[`+`,`-`],[`*`,`/`,`%`]];function P(e){if(e===A.length)return k();let t=P(e+1);for(;A[e].includes(u().t);){let{t:n,line:r}=u();s++;let i=P(e+1);t=n===`&&`||n===`||`?b(`((${y(t)})${n}(${y(i)})?true:false)`):x(n,t,i,r)}return t}function I(){let e=P(0),{t,line:n}=u();if(p(`?`)){let t=I();m(`:`);let n=I(),r=t.t===n.t?t.t:N(t.t,n.t);return{js:`(${y(e)}?${F(t,r)}:${F(n,r)})`,t:r}}return t===`=`?(s++,w(e,I())):/^(<<|>>|[-+*/%&|^])=$/.test(t)?(s++,w(e,x(t.slice(0,-1),e,I(),n))):e}function L(e){let{t,fixed:n}=_(),i=[];do{let o=h(),s=0;p(`[`)&&(s=Number(I().js),m(`]`),s>0||d(`the size of an array must be a number`));let c=`v_${o}`,u=null;if(p(`=`)){if(p(`{`)){u=[];do u.push(F(I(),t));while(p(`,`));m(`}`)}else u=[F(I(),t)]}if(s&&e){let e=`a${l++}`;a.push(`const ${e}=new ${D[t]}(${s});`),i.push(`const ${c}=${e};${c}.fill(0);${(u??[]).map((e,t)=>`${c}[${t}]=${e};`).join(``)}`)}else s?i.push(`const ${c}=new ${D[t]}(${s});${(u??[]).map((e,t)=>`${c}[${t}]=${e};`).join(``)}`):i.push(`let ${c}=${u?u[0]:e?F({js:`2779096485`,t:`f32`},t):0};`);r.at(-1).set(o,{t,size:s,fixed:n})}while(p(`,`));return m(`;`),i.join(``)}let R=e=>t?`L[${e}]=R[0];`:``,z=e=>{let r=n[s-1].line;t&&o.push([e,r])};function B(){m(`{`),r.push(new Map);let e=``;for(;!p(`}`);)f(`<end>`)&&d(`"}" is missing`),e+=H();return r.pop(),`{${e}}`}let V=()=>`{${H()}}`;function H(){let e=u().line,t=R(e);if(f(`{`))return B();if(p(`;`))return`;`;if(g()){let n=L(!0);return z(e),t+n}if(p(`if`)){m(`(`);let n=y(I());return m(`)`),z(e),`${t}if(${n})${V()}${p(`else`)?`else ${V()}`:``}`}if(p(`while`)){m(`(`);let n=y(I());return m(`)`),z(e),`${t}while(${n})${V()}`}if(p(`for`)){m(`(`),r.push(new Map);let i=g()?L(!0):(e=>`${e.js};`)(I());n[s-1].t.includes(`;`)||m(`;`);let a=y(I());m(`;`);let o=I().js;m(`)`),z(e);let c=V();return r.pop(),`${t}for(${i}${a};${o})${c}`}if(p(`return`)){let n=f(`;`)?null:I();return m(`;`),z(e),`${t}return ${n?F(n,i.get(c).t):``};`}if(f(`break`)||f(`continue`)){let e=h();return m(`;`),`${t}${e};`}let a=I();return m(`;`),z(e),`${t}${a.js};`}let ee=``,U=[],W=[];for(;!f(`<end>`);){let e=s,{t}=_(),a=h();if(!p(`(`)){s=e,ee+=`${L(!1)}\n`;continue}let o=[];if(f(`void`)&&n[s+1].t===`)`)s+=2;else if(!p(`)`)){do{let e=_();o.push({n:h(),t:e.t})}while(p(`,`));m(`)`)}i.set(a,{t,args:o.map(e=>e.t)}),c=a,r.push(new Map(o.map(e=>[e.n,{t:e.t,size:0,fixed:!1}]))),ee+=`function f_${a}(${o.map(e=>`v_${e.n}`).join(`,`)})${B()}\n`,r.pop(),c=``,U.push(`${a}(${o.map((e,t)=>`x${t}`).join(`,`)}){return f_${a}(${o.map((e,t)=>F({js:`x${t}`,t:e.t===`f32`?`i32`:`f32`},e.t)).join(`,`)})}`)}for(let[e,t]of r[0])W.push(`${e}:${t.size?`i=>v_${e}[i]`:`()=>v_${e}`}`);return{ends:o,js:`"use strict";const F=Math.fround,I=Math.imul,X=(i,n,l)=>{if(i<0||i>=n)throw new Error("line "+l+": outside the array");return i},Z=(y,l)=>{if(y===0)throw new Error("line "+l+": division by zero");return y};\n${a.join(``)}\n${ee}return{calls:{${U.join(`,`)}},reads:{${W.join(`,`)}}}`}}function L(e,t){let{js:n,ends:r}=I(e,!!t);for(let[e,n]of r)t&&(t.end[e]=Math.max(t.end[e],n));let i;try{i=Function(`L`,`R`,n)(t?.seen,t?.run)}catch(t){if(t instanceof EvalError)return A(e);throw t}return{call:(e,t=[])=>i.calls[e](...t),read:(e,t=0)=>i.reads[e](t)}}var R=1/500,z=R/2,B=9.81,V=1.2,H={mass:3.6,arm:[.41,.37],inertia:[.14,.3,.18],center:[.007,-.02,-.005],rotorHeight:.1,kf:46e-6,torque:.018,lag:.05,top:Math.sqrt(22/46e-6),inflow:6e-4,rotorDrag:.0625,area:.05,spread:[1.02,.985,1.01,.98]},ee=[[1,1,1],[1,-1,-1],[-1,1,-1],[-1,-1,1]],U=.3025,W=1.5,G=[[-.155,-.3025,.215],[.175,-.3025,.215],[-.155,-.3025,-.215],[.175,-.3025,-.215],[.41,.12,.37],[.41,.12,-.37],[-.41,.12,.37],[-.41,.12,-.37],[-.1,.15,0]],K={off:0,fly:1,hold:2,land:3},q={radio:1,gyro:2,timing:3,tipping:4,pilot:5};function J(e){let t=e>>>0||1,n=0,r=!1,i=()=>{t=t+1831565813>>>0;let e=t;return e=Math.imul(e^e>>>15,e|1),e^=e+Math.imul(e^e>>>7,e|61),((e^e>>>14)>>>0)/4294967296};return Object.assign(i,{normal(){if(r)return r=!1,n;let e,t,a;do e=i()*2-1,t=i()*2-1,a=e*e+t*t;while(a>=1||a===0);let o=Math.sqrt(-2*Math.log(a)/a);return n=t*o,r=!0,e*o}})}var Y=(e,t,n)=>e<t?t:e>n?n:e,X=e=>Y(Math.round(e),-32768,32767),Z=H,[te,ne,re]=Z.inertia,ie=Math.sqrt(Z.mass*B/4/Z.kf),ae=180/Math.PI*32768/2e3,oe=2048,se=5*Math.PI/180,ce=class{p=[0,U,0];v=[0,0,0];q=[1,0,0,0];w=[0,0,0];omega=[0,0,0,0];power=[0,0,0,0];time=0;runs=0;owed=0;chip;rnd;radio=!0;gyros=[`ok`,`ok`];strength=[1,1,1,1];broken=[!1,!1,!1,!1];stall=0;offUntil=0;shove=null;caught=null;caughtBy=`push`;noticed=0;failedAt=0;asked=[0,0];arm=!1;armAt=1/0;steer=!0;waitUntil=0;radioBack=0;bias;accBias;wind=[0,0,0];stuck=[0,0,0,0,0,0];raw=[0,0,0,0,0,0];phase=[0,1,2,3];felt=[0,B,0];drift=0;clock;constructor(e,t=1){this.chip=typeof e==`string`?L(e):e,this.rnd=J(t*7919+17);let n=this.rnd.normal;this.bias=Array.from({length:6},()=>Y(n()*.008,-.02,.02)),this.accBias=[n()*.08,n()*.08,n()*.12],this.clock=4285967296}get mode(){return this.chip.read(`mode`)}get reason(){return this.chip.read(`reason`)}get on(){return this.mode!==K.off}get tilt(){let[,e,,t]=this.q;return Math.acos(Y(1-2*(e*e+t*t),-1,1))}get miss(){let[e,t,n,r]=this.q,i=this.asked[0],a=this.asked[1],o=Math.sqrt(1-i*i-a*a);return Math.acos(Y(2*(t*n+e*r)*i+(1-2*(t*t+r*r))*o+2*(n*r-e*t)*a,-1,1))}get height(){return this.p[1]-U}get wrecked(){return this.broken.some(Boolean)}thrust(e){return Z.kf*this.omega[e]**2*Z.spread[e]*this.strength[e]*(this.broken[e]?.05:1)}takeOff(){this.arm=!1,this.armAt=this.time+.1}push(e,t,n=.1){this.shove={at:e,force:t,left:n},this.caught={since:this.time,tilt:0,calm:0,time:null},this.waitUntil=this.time+1,this.caughtBy=`push`}failGyro(e,t){this.gyros[e]=t,this.failedAt=this.time,this.noticed=0;for(let n=e*3;n<e*3+3;n++)this.stuck[n]=t===`frozen`?this.raw[n]:X(this.raw[n]+(this.rnd()<.5?-1:1)*(40+900*this.rnd()**2)*16.4)}letGo(e=.8){this.offUntil=Math.max(this.offUntil,this.time)+e,this.caught={since:this.offUntil,tilt:0,calm:0,time:null},this.caughtBy=`off`,this.waitUntil=this.offUntil+.5}update(e){for(this.owed+=e;this.owed>.001999999;)this.owed-=R,this.step()}run(e){this.update(e)}step(){for(let e=0;e<2;e++)this.move(z);let e=this.runs++;if(this.time=e*R,e%10==0&&this.fly(),this.stall>0){this.stall--;return}this.sense(e),this.chip.call(`flight_step`,[(this.clock+e*2e3)%4294967296]);for(let e=0;e<4;e++)this.power[e]=this.chip.read(`motor`,e);this.failedAt&&!this.noticed&&this.chip.read(`gyro_ok`,this.gyros[1]===`ok`?0:1)===0&&(this.noticed=this.time-this.failedAt);let t=this.caught;t&&t.time===null&&(t.tilt=Math.max(t.tilt,this.tilt),this.shove||this.time<this.offUntil||this.miss>se?t.calm=0:(t.calm+=.002)>.3&&(t.time=this.time-.3-t.since))}sense(e){let{rnd:t,w:n,felt:r,raw:i}=this,a=(this.omega[0]+this.omega[1]+this.omega[2]+this.omega[3])/4/ie,o=a*a,s=0,c=0,l=0;for(let e=0;e<4;e++){let t=this.phase[e];s+=Math.sin(t),c+=Math.cos(t),l+=Math.sin(2*t+e)}let u=n[0]+o*.012*s,d=-n[2]+o*.012*c,f=n[1]+o*.006*l;for(let e=0;e<2;e++){let n=e*3,r=this.gyros[e];if(r===`frozen`){i[n]=this.stuck[n],i[n+1]=this.stuck[n+1],i[n+2]=this.stuck[n+2];continue}let a=r===`noise`?14:.0028,o=r===`ok`?0:1;i[n]=X((u+this.bias[n]+a*t.normal())*ae*(r===`wrong`?.02:1)+(r===`wrong`?o*this.stuck[n]:0)),i[n+1]=X((d+this.bias[n+1]+a*t.normal())*ae*(r===`wrong`?.02:1)+(r===`wrong`?o*this.stuck[n+1]:0)),i[n+2]=X((f+this.bias[n+2]+a*t.normal())*ae*(r===`wrong`?.02:1)+(r===`wrong`?o*this.stuck[n+2]:0))}let p=r[0]+this.accBias[0]+o*.35*s+.03*t.normal(),m=-r[2]+this.accBias[1]+o*.35*c+.03*t.normal(),h=r[1]+this.accBias[2]+o*.5*l+.03*t.normal();this.chip.call(`sensors_in`,[X(p/B*oe),X(m/B*oe),X(h/B*oe),i[0],i[1],i[2],i[3],i[4],i[5]]),e%10==5&&(this.drift+=(-this.drift/30+.012*t.normal())*.02,this.chip.call(`height_in`,[Math.round((this.p[1]-U+this.drift+.03*t.normal())*1e3)]))}fly(){if(this.time>=this.armAt&&(this.arm=!0,this.armAt=1/0,this.waitUntil=this.time+.5),this.chip.call(`set_balance`,[this.time<this.offUntil?0:1]),!this.radio){this.asked=[0,0];return}let{p:e,v:t,q:n}=this,[r,i,a,o]=n,s=Math.atan2(2*(r*a+i*o),1-2*(a*a+o*o)),c=Math.cos(s),l=Math.sin(s),u=0,d=0,f=0,p=0;if(this.arm&&this.time>this.waitUntil-.2){let n=W-this.height;if(u=n>.25?950:Math.abs(n)>.12?500+Math.sign(n)*90:500,this.steer&&this.height>.15){let n=this.time<this.waitUntil?0:1,r=Math.hypot(e[0],e[2]),i=-.9*Math.min(1,2/Math.max(r,.01)),a=i*e[0]-1.5*t[0],o=i*e[2]-1.5*t[2],u=n*Math.min(1,3.6/Math.max(Math.hypot(a,o),.01)),m=a*u,h=o*u;f=Math.round((m*c-h*l)/B*1e3),d=Math.round((m*l+h*c)/B*1e3),p=Math.round(Y(-s*1.2,-.5,.5)/.003)}}else this.arm&&this.on&&this.height>.3&&(u=500);this.asked=[-f/1e3,-d/1e3],this.chip.call(`radio_in`,[u,Y(d,-500,500),Y(f,-500,500),Y(p,-500,500),+!!this.arm])}move(e){let{p:t,v:n,q:r,w:i,omega:a,wind:o,rnd:s,power:c}=this,l=r[0],u=r[1],d=r[2],f=r[3],p=1-2*(d*d+f*f),m=2*(u*d-l*f),h=2*(u*f+l*d),g=2*(u*d+l*f),_=1-2*(u*u+f*f),v=2*(d*f-l*u),y=2*(u*f-l*d),b=2*(d*f+l*u),x=1-2*(u*u+d*d);for(let t=0;t<3;t++)o[t]=o[t]*(1-e/1.5)+s.normal()*.25*Math.sqrt(2*e/1.5);let S=n[0]-o[0],C=n[1]-o[1]*.5,w=n[2]-o[2],T=p*S+g*C+y*w,E=m*S+_*C+b*w,D=h*S+v*C+x*w,O=0,k=0,A=0,j=0,M=0,N=0;for(let t=0;t<4;t++){let n=ee[t],r=c[t]*.001*Z.top,o=a[t];o+=(r-o)*e/Z.lag,a[t]=o,this.phase[t]=(this.phase[t]+o*e)%(2*Math.PI);let s=n[0]*Z.arm[0]-Z.center[0],l=Z.rotorHeight-Z.center[1],u=n[1]*Z.arm[1]-Z.center[2],d=Z.spread[t]*this.strength[t]*(this.broken[t]?.05:1),f=T+i[1]*u-i[2]*l,p=E+i[2]*s-i[0]*u,m=D+i[0]*l-i[1]*s,h=Math.max(0,(Z.kf*o*o-Z.inflow*o*p)*d),g=-Z.rotorDrag*f*o/ie,_=-Z.rotorDrag*m*o/ie;O+=g,k+=h,A+=_,j+=l*_-u*h,M+=u*g-s*_+n[2]*Z.torque*h,N+=s*h-l*g}let P=.5*V*Z.area*Math.hypot(T,E,D);O-=P*T,k-=P*E,A-=P*D;let F=this.shove;if(F){let[t,n,r]=F.force,i=p*t+g*n+y*r,a=m*t+_*n+b*r,o=h*t+v*n+x*r,[s,c,l]=F.at;O+=i,k+=a,A+=o,j+=c*o-l*a,M+=l*i-s*o,N+=s*a-c*i,(F.left-=e)<=0&&(this.shove=null)}if(t[1]<.75)for(let e=0;e<G.length;e++){let r=G[e],o=r[0],s=r[1],c=r[2],l=-(t[1]+g*o+_*s+v*c);if(l<0)continue;e>3&&e<8&&a[e-4]>60&&(this.broken[e-4]=!0);let u=i[1]*c-i[2]*s,d=i[2]*o-i[0]*c,f=i[0]*s-i[1]*o,S=n[0]+p*u+m*d+h*f,C=n[1]+g*u+_*d+v*f,w=n[2]+y*u+b*d+x*f,T=Math.max(0,2600*l-55*C),E=Math.hypot(S,w),D=.6*T/Math.max(E,.03),P=-D*S,F=-D*w,I=p*P+g*T+y*F,L=m*P+_*T+b*F,R=h*P+v*T+x*F;O+=I,k+=L,A+=R,j+=s*R-c*L,M+=c*I-o*R,N+=o*L-s*I}let I=1/Z.mass,L=this.felt;L[0]=O*I,L[1]=k*I,L[2]=A*I,n[0]+=(p*O+m*k+h*A)*I*e,n[1]+=((g*O+_*k+v*A)*I-B)*e,n[2]+=(y*O+b*k+x*A)*I*e,t[0]+=n[0]*e,t[1]+=n[1]*e,t[2]+=n[2]*e;let R=i[0],z=i[1],H=i[2];i[0]=R+(j-(re-ne)*z*H)/te*e,i[1]=z+(M-(te-re)*H*R)/ne*e,i[2]=H+(N-(ne-te)*R*z)/re*e;let U=i[0]*e/2,W=i[1]*e/2,K=i[2]*e/2,q=l-u*U-d*W-f*K,J=u+l*U+d*K-f*W,Y=d+l*W+f*U-u*K,X=f+l*K+u*W-d*U,ae=1/Math.sqrt(q*q+J*J+Y*Y+X*X);r[0]=q*ae,r[1]=J*ae,r[2]=Y*ae,r[3]=X*ae}};function le(e,t=1){let n=new ce(e,t);return n.run(1.4),n}function ue(e,t=1,n=4){let r=le(e,t);return r.takeOff(),r.run(n),r}var Q=n(),de=/\b(static|const|void|int|float|if|else|for|return|uint8_t|uint16_t|uint32_t|int16_t|int32_t)\b/;function fe(e,t){let n=[],r=e;for(;r;){if(t){let e=r.indexOf(`*/`);if(e<0)return n.push([`note`,r]),{parts:n,inside:t};n.push([`note`,r.slice(0,e+2)]),r=r.slice(e+2),t=!1;continue}let e=r.indexOf(`/*`),i=e<0?r:r.slice(0,e);for(let e of i.split(/(\b[A-Za-z_]\w*\b)/))e&&n.push([de.test(e)?`key`:`code`,e]);if(e<0)break;r=r.slice(e),t=!0}return{parts:n,inside:t}}function pe(e){let t=O(e);return t.run[0]=1,ue(L(e,t),1,5),t.seen}var me=[[`Which way is up`,`/* ---- which way is up`],[`Balance`,`/* ---- balance`],[`Four motors`,`/* ---- four motors`],[`Failing gyro`,`/* ---- can the gyros`],[`Silent radio`,`static void supervise`],[`Safe start`,`/* ---- may it start`],[`One run`,`/* ---- one run`]];function he({source:e,lines:t,beat:n}){let r=(0,w.useRef)(null),i=(0,w.useMemo)(()=>{let t=!1;return e.replace(/\n$/,``).split(`
`).map(e=>{let n=fe(e,t);return t=n.inside,n.parts})},[e]),a=(0,w.useMemo)(()=>pe(e),[e]),o=(e,t=!1)=>{let n=r.current,i=n?.querySelectorAll(`[data-n]`)[e-1];n&&i&&n.scrollTo({top:i.offsetTop-(t?n.clientHeight*.3:10),behavior:matchMedia(`(prefers-reduced-motion: reduce)`).matches?`auto`:`smooth`})},s=t=>e.slice(0,e.indexOf(t)).split(`
`).length;return(0,w.useEffect)(()=>{let e=[...r.current.querySelectorAll(`[data-n]`)],i=e.map(()=>``),c=r.current,l=-1e9,u=-1e9,d=()=>{l=performance.now()};for(let e of[`wheel`,`pointerdown`,`touchmove`,`keydown`])c.addEventListener(e,d,{passive:!0});c.scrollTop=Math.max(0,(e[s(`/* ---- balance`)-1]?.offsetTop??0)-12);let f=()=>{let n=t();if(!n)return;let r=n.run[0],s=e.map(()=>``),d=[];for(let t=1;t<=e.length;t++){let e=n.seen[t];if(!e)continue;let i=!a[t];if(!(r-e>(i?2400:160))){for(let e=t;e<=Math.max(t,n.end[t]);e++)s[e-1]!==`rare`&&(s[e-1]=i?`rare`:`run`);i&&d.push(t)}}s.forEach((t,n)=>{t!==i[n]&&(i[n]=t,t?e[n].dataset.s=t:delete e[n].dataset.s)});let f=performance.now(),p=e[0].offsetHeight,m=c.scrollTop/p,h=Math.floor(c.clientHeight/p)-4;if(!d.length||d.some(e=>e>m&&e<m+h)||f-l<6e3||f-u<900)return;let g=d[0],_=0;for(let e of d){let t=d.filter(t=>t>=e&&t<e+h*.7).length;t>_&&(_=t,g=e)}u=f,o(g,!0)};return f(),n(f),()=>{n(null);for(let e of[`wheel`,`pointerdown`,`touchmove`,`keydown`])c.removeEventListener(e,d)}},[]),(0,Q.jsxs)(`div`,{className:`min-w-0`,children:[(0,Q.jsxs)(`div`,{className:`flex flex-wrap items-baseline gap-x-4 gap-y-1 text-[13px]`,children:[(0,Q.jsx)(`span`,{className:`font-medium text-ink`,children:`flight.c`}),me.map(([e,t])=>(0,Q.jsx)(`button`,{type:`button`,onClick:()=>o(s(t)),className:`py-0.5 text-muted underline decoration-line-strong underline-offset-4 transition-colors hover:text-ink hover:decoration-teal`,children:e},e))]}),(0,Q.jsx)(`div`,{ref:r,tabIndex:0,role:`region`,"aria-label":`The C source of the flight controller. Lines that are running are marked.`,className:`fc-source relative mt-3 h-[280px] overflow-auto overscroll-contain border-y border-line py-3 font-mono text-[11.5px] leading-[1.62] sm:h-[600px] sm:text-[12.5px]`,children:(0,Q.jsx)(`pre`,{className:`m-0 w-max min-w-full font-[inherit]`,children:i.map((e,t)=>(0,Q.jsxs)(`div`,{"data-n":t+1,children:[(0,Q.jsx)(`span`,{className:`fc-n`,"aria-hidden":`true`,children:t+1}),e.length?e.map(([e,t],n)=>(0,Q.jsx)(`span`,{className:`fc-${e}`,children:t},n)):` `]},t))})}),(0,Q.jsxs)(`p`,{className:`mt-3 text-[13px] leading-relaxed text-muted`,children:[(0,Q.jsx)(`span`,{className:`font-medium text-teal`,children:`Teal lines`}),` are running now. `,(0,Q.jsx)(`span`,{className:`font-medium text-sand-ink`,children:`Gold lines`}),` run only because something is wrong.`]})]})}function ge({pcb:e=863019,trace:t=1862242,gold:n=13149803,led:v=5226928}={}){let x=b(e,{roughness:.38,clearcoat:.4,clearcoatRoughness:.3}),S=b(t,{roughness:.4,clearcoat:.6}),C=u(n,.26),w=u(13686233,.28),T=u(11186358,.3),E=b(1382427,{roughness:.55,clearcoat:.1}),D=b(2304045,{roughness:.6}),O=b(12166532,{roughness:.5}),k=b(15262936,{roughness:.45}),A=new h({color:v,emissive:v,emissiveIntensity:1.6}),j=new i,M=new y;M.moveTo(-2.55,-3),M.lineTo(2.55,-3),M.quadraticCurveTo(3,-3,3,-2.55),M.lineTo(3,2.55),M.quadraticCurveTo(3,3,2.55,3),M.lineTo(-2.55,3),M.quadraticCurveTo(-3,3,-3,2.55),M.lineTo(-3,-2.55),M.quadraticCurveTo(-3,-3,-2.55,-3);let N=2.54;for(let[e,t]of[[N,N],[N,-2.54],[-2.54,N],[-2.54,-2.54]]){let n=new s;n.absarc(e,t,.27,0,6.2832,!0),M.holes.push(n),j.add(f(d(.42,.265,.014,.003),C,[e,.004,t]))}j.add(f(l(M,.16,0,32),x,[0,-.16/2,0],[-Math.PI/2,0,0]));let P=(e,t,n,r,i)=>{let a=Math.hypot(n-e,r-t);a<.02||j.add(f(m(a+i,.008,i,.003,1),S,[(e+n)/2,.003,(t+r)/2],[0,-Math.atan2(r-t,n-e),0]))},F=(e,t,n,r,i=`x`,a=.028)=>{let o=n-e,s=r-t,c=Math.min(Math.abs(o),Math.abs(s)),l=Math.sign(o),u=Math.sign(s);if(i===`x`){let i=e+l*(Math.abs(o)-c)*.5;P(e,t,i,t,a),P(i,t,i+l*c,t+u*c,a),P(i+l*c,t+u*c,n,r,a),Math.abs(s)>c&&P(i+l*c,t+u*c,n,r,a)}else{let i=t+u*(Math.abs(s)-c)*.5;P(e,t,e,i,a),P(e,i,e+l*c,i+u*c,a),P(e+l*c,i+u*c,n,r,a)}j.add(f(d(.05,.022,.012,.002,20),C,[n,.005,r]))},I=[-.15,.1];j.add(f(m(1.62,.2,1.62,.03),E,[I[0],.15,I[1]]),f(_(.05,.01,.003,24),D,[I[0]-.64,.253,I[1]-.64]));for(let e=0;e<16;e++){let t=(e-7.5)*.092;for(let[e,n,r]of[[1,t,0],[-1,t,0],[t,1,1],[t,-1,1]]){let t=r?e:e*.9,i=r?n*.9:n;j.add(f(m(r?.042:.2,.03,r?.2:.042,.006,1),w,[I[0]+t,.03,I[1]+i]),f(m(r?.042:.05,.11,r?.05:.042,.006,1),w,[I[0]+(r?e:e*.825),.085,I[1]+(r?n*.825:n)]))}e%2==0&&(F(I[0]+1,I[1]+t,1.55+e%4*.13,I[1]+t*1.9,`x`),F(I[0]-1,I[1]+t,-1.65-e%4*.1,I[1]+t*1.8,`x`),F(I[0]+t,I[1]+1,I[0]+t*2.1,1.75+e%4*.1,`z`),F(I[0]+t,I[1]-1,I[0]+t*2,-1.55-e%4*.12,`z`))}let L=[1.55,-1.35],R=[1.72,1.12],z=[-1.7,-1.35];for(let[e,t]of[L,R]){j.add(f(m(.46,.14,.46,.015),D,[e,.09,t]),f(_(.03,.006,.001,20),k,[e-.15,.163,t-.15]));for(let n=0;n<4;n++)for(let r of[-1,1])j.add(f(m(.05,.02,.05,.004,1),C,[e+(n-1.5)*.11,.014,t+r*.25]),f(m(.05,.02,.05,.004,1),C,[e+r*.25,.014,t+(n-1.5)*.11]))}j.add(f(m(.5,.2,.4,.04),T,[z[0],.12,z[1]]),f(_(.035,.01,.001,20),E,[z[0]+.13,.222,z[1]-.08])),((e,t,n,r)=>{j.add(f(m(n,.2,r,.02),E,[e,.14,t]));for(let r=0;r<4;r++)for(let i of[-1,1])j.add(f(m(.06,.03,.16,.006,1),w,[e+(r-1.5)*n*.24,.03,t+i*.32]))})(-1.75,.95,.62,.5),j.add(f(m(.52,.3,.52,.07),D,[1.75,.17,.05]),f(m(.4,.01,.4,.01),b(3817542),[1.75,.323,.05]),f(m(.42,.14,.3,.05),T,[-1.72,.09,-.05]));let B=(e,t,n=0,r=O)=>j.add(c(g(f(m(.1,.075,.085,.008,2),r),f(m(.035,.08,.09,.008,2),w,[-.062,0,0]),f(m(.035,.08,.09,.008,2),w,[.062,0,0])),[e,.045,t],[0,n?Math.PI/2:0,0]));for(let e=0;e<5;e++)B(1.18+e*.2,-.72,1,e%2?D:O),B(-2.1+e*.19,-.62,1,e%3?O:D),B(-2.1+e*.19,.46,1,D),B(1.36+e*.19,.52,1,e%2?O:D);for(let e=0;e<7;e++)B(-.75+e*.2,-1.3,1,e%3?O:D);for(let e=0;e<4;e++)B(-1.15,-1.75+e*.16,0,D),B(.95,-1.85+e*.16,0,e%2?D:O);for(let e=0;e<6;e++)B(-.7+e*.22,1.42,1,e%2?O:D);let V=(e,t)=>{let n=new y,r=t/2;return n.moveTo(-e/2+r,-r),n.lineTo(e/2-r,-r),n.absarc(e/2-r,0,r,-Math.PI/2,Math.PI/2),n.lineTo(-e/2+r,r),n.absarc(-e/2+r,0,r,Math.PI/2,Math.PI*1.5),n},H=V(1.48,.52);H.holes.push(V(1.38,.42)),j.add(f(l(H,1.15,.012,24),w,[0,.27,-2.62]),f(l(V(1.46,.5),.06,.01,24),w,[0,.27,-2.08]),f(l(V(1.38,.42),.7,0,24),E,[0,.27,-2.48]),f(m(1.05,.1,.4,.02),D,[0,.27,-3]),f(m(.16,.1,.3,.02),w,[-.78,.05,-2.4]),f(m(.16,.1,.3,.02),w,[.78,.05,-2.4]));let ee=(e,t,n,r)=>{let i=n*.21+.24,a=g(f(m(i,.06,.62,.015),k,[0,.04,0]),f(m(i,.46,.07,.015),k,[0,.24,-.28]),f(m(.08,.46,.62,.015),k,[-i/2+.04,.24,0]),f(m(.08,.46,.62,.015),k,[i/2-.04,.24,0]),f(m(i,.07,.62,.015),k,[0,.46,0]));for(let e=0;e<n;e++)a.add(f(m(.05,.05,.56,.008,1),C,[(e-(n-1)/2)*.21,.25,.02]),f(m(.06,.03,.22,.005,1),w,[(e-(n-1)/2)*.21,.02,-.4]));j.add(c(a,[e,0,t],[0,r,0]))};ee(-.75,2.56,6,0),ee(1.05,2.56,5,0),ee(-2.58,.1,7,-Math.PI/2);for(let e=0;e<4;e++)for(let t=0;t<2;t++){let n=-1.55+e*.92+t*.34;j.add(f(m(.42,.016,.24,.006,2),C,[2.72,.006,n])),t||F(2.35,n,2.52,n,`x`,.05)}let U=f(m(.12,.08,.16,.015),A,[-2.35,.05,-1.85]);j.add(U,f(m(.12,.08,.16,.015),b(15262936),[-2.1,.05,-1.85]),f(m(.34,.14,.26,.03),T,[-1.55,.08,-2.35]),f(_(.07,.06,.015,24),E,[-1.55,.17,-2.35]));let W=document.createElement(`canvas`);W.width=W.height=2048;let G=W.getContext(`2d`),K=e=>(e+3)/6*2048;G.fillStyle=G.strokeStyle=`rgba(236,240,240,.92)`,G.lineWidth=5;let q=(e,t,n)=>G.strokeRect(K(e[0]-t/2),K(e[1]-n/2),t/6*2048,n/6*2048),J=(e,t,n,r=44)=>{G.font=`600 ${r}px Arial`,G.textAlign=`center`,G.textBaseline=`middle`,G.fillText(e,K(t),K(n))};q(L,.72,.72),q(R,.72,.72),q(z,.74,.6),J(`GYRO 1`,1.55,-1.88),J(`GYRO 2`,1.72,1.66),J(`BARO`,-1.7,-1.8),J(`USB`,1.12,-2.5),J(`REC`,-.75,2.05),J(`GPS`,1.05,2.05),J(`ESC`,-2.05,1.55),[`M1`,`M2`,`M3`,`M4`].forEach((e,t)=>J(e,2.28,-1.38+t*.92,40)),G.beginPath(),G.moveTo(K(0),K(-1.62)),G.lineTo(K(-.12),K(-1.44)),G.lineTo(K(.12),K(-1.44)),G.fill();let Y=new r(W);Y.anisotropy=8;let X=new a(new o(6,6),new h({map:Y,transparent:!0,roughness:.6,depthWrite:!1,polygonOffset:!0,polygonOffsetFactor:-2}));X.rotation.x=-Math.PI/2,X.position.y=.009,X.receiveShadow=!0,j.add(X);let Z=document.createElement(`canvas`);Z.width=Z.height=512;let te=Z.getContext(`2d`);te.fillStyle=`rgba(200,206,210,.75)`,te.font=`600 58px Arial`,te.fillText(`CA FC-01`,60,260),te.font=`500 44px Arial`,te.fillText(`2026`,60,325);let ne=new a(new o(1.5,1.5),new h({map:new r(Z),transparent:!0,roughness:.6,depthWrite:!1}));return ne.rotation.x=-Math.PI/2,ne.position.set(I[0],.254,I[1]),j.add(ne),p(j,[U]),j.userData={lamp:A,marks:{cpu:[I[0],.25,I[1],1.3],gyro:[L[0],.16,L[1],.46],spare:[R[0],.16,R[1],.46],baro:[z[0],.22,z[1],.46],radio:[-.75,.5,2.56,.95],power:[1.75,.32,.05,.42],motors:[2.72,.02,-.03,.5],usb:[0,.5,-2.7,.95],led:[-2.35,.1,-1.85,.22]},pads:[0,1,2,3].map(e=>[2.72,.016,-1.38+e*.92])},j}var _e={shell:15265263,cap:13149803,dark:4608347},ve=5226928,ye=14131786,$=4,be=W*$-1.75,xe={eye:[8.4,be+9.8,11.4],look:[0,be,0],fov:27,width:10.4,span:9,polar:[.4,1.5],key:[2.4,9,3.4]},Se=[[[.41,.1,-.37],[-19,-32,13]],[[-.41,.1,.37],[20,-31,-14]],[[.41,.1,.37],[-15,-34,9]],[[-.41,.1,-.37],[-13,-34,11]]];function Ce(e){let t=document.createElement(`canvas`);t.width=t.height=256;let n=t.getContext(`2d`);n.fillStyle=`#8d8d8d`,n.fillRect(0,0,256,256),n.fillStyle=`#fff`,n.fillRect(0,0,256,2.5),n.fillRect(0,0,2.5,256);let r=new e.CanvasTexture(t);return r.wrapS=r.wrapT=e.RepeatWrapping,r.anisotropy=8,r}function we(e){let t=document.createElement(`canvas`);t.width=t.height=256;let n=t.getContext(`2d`),r=n.createRadialGradient(128,128,0,128,128,128);return r.addColorStop(0,`#fff`),r.addColorStop(.3,`#b4b4b4`),r.addColorStop(.62,`#333`),r.addColorStop(.86,`#080808`),r.addColorStop(1,`#000`),n.fillStyle=r,n.fillRect(0,0,256,256),new e.CanvasTexture(t)}function Te(e,t,n,r){let{THREE:i,scene:a,camera:o,controls:s}=e,c=C(_e),l=O(t);a.add(c);let u=e=>(e?ue:le)(L(t,l),1),d=u(n),f=()=>{},p=0,m=0,h=0,g=1,_=null;n||d.takeOff();let v=10.5,y=Ce(i),b=new i.Mesh(new i.CircleGeometry(v,96),new i.MeshStandardMaterial({map:y,alphaMap:we(i),transparent:!0,roughness:.75,depthWrite:!1}));y.repeat.set(v,v),b.rotation.x=-Math.PI/2,b.receiveShadow=!0,b.renderOrder=-2,a.add(b);let x=(e,t,n,r)=>{let o=new i.Mesh(e,new i.MeshBasicMaterial({color:t,transparent:!0,opacity:n,depthWrite:!1}));return o.rotation.x=-Math.PI/2,o.position.y=r,o.renderOrder=-1,a.add(o),o};x(new i.RingGeometry(2.5,2.58,96),ve,.8,.01),x(new i.CircleGeometry(.09,32),ve,.8,.01);let S=new i.MeshBasicMaterial({color:ve}),w=new i.MeshBasicMaterial({color:ye}),T=ee.map(([e,t])=>{let n=new i.Group,r=new i.Mesh(new i.CylinderGeometry(.026,.026,1,10),S),a=new i.Mesh(new i.ConeGeometry(.095,.24,20),S);return r.geometry.translate(0,.5,0),n.add(r,a),n.position.set(e*H.arm[0]*$,.62,t*H.arm[1]*$),c.add(n),{g:n,shaft:r,tip:a,long:0}}),E=new i.Group,D=new i.MeshBasicMaterial({color:15776090,transparent:!0,opacity:0,toneMapped:!1}),k=0;{let e=new i.Mesh(new i.CylinderGeometry(.055,.055,1.5,14),D),t=new i.Mesh(new i.ConeGeometry(.2,.5,28),D);e.position.y=-1.25,t.position.y=-.25,E.add(e,t),E.visible=!1,a.add(E)}let A=new i.Vector3,j=new i.Vector3,M=new i.Quaternion,N=(e,t)=>{d.on&&(d.push(e,t),A.set(...e).multiplyScalar($).applyQuaternion(c.quaternion).add(c.position),j.set(...t).normalize(),E.position.copy(A).addScaledVector(j,-.12),E.quaternion.setFromUnitVectors(new i.Vector3(0,1,0),j),E.userData.at=e,k=1)},P=[0,0];e.canvas.addEventListener(`pointerdown`,e=>{P=[e.clientX,e.clientY]}),e.canvas.addEventListener(`pointermove`,t=>{t.pointerType===`mouse`&&!t.buttons&&(e.canvas.style.cursor=e.pick(t,[c])?`pointer`:``)}),e.canvas.addEventListener(`pointerup`,t=>{if(Math.hypot(t.clientX-P[0],t.clientY-P[1])>6)return;let n=e.pick(t,[c]);n&&(A.copy(n.point),c.worldToLocal(A),o.getWorldDirection(j),j.y=0,j.normalize().multiplyScalar(20),N([A.x/$,Math.min(.15,A.y/$),A.z/$],[j.x,-28,j.z]))});let F=new i.Vector3(0,W*$,0),I=e=>{let{p:t,q:n,omega:r}=d;c.position.set(t[0]*$,t[1]*$,t[2]*$),c.quaternion.set(n[1],n[2],n[3],n[0]),c.userData.spin(r,e),c.userData.lights(d.time,d.on?1:.15);let i=d.chip.read(`weak_motor`)-1;T.forEach((t,n)=>{let r=d.thrust(n)*.125;t.long+=(r-t.long)*Math.min(1,e*30);let a=t.long>.03;t.g.visible=a,a&&(t.shaft.scale.y=t.long,t.tip.position.y=t.long+.1,t.shaft.material=t.tip.material=n===i||d.strength[n]<1?w:S)}),b.position.set(c.position.x,0,c.position.z),y.offset.set(c.position.x/2%1-v/2%1,-(c.position.z/2)%1-v/2%1)},R=(e,t=!1)=>{let n=t?1:Math.min(1,e*1.9),r=Math.max(W*$*.62,c.position.y);A.set(c.position.x,r,c.position.z).sub(F).multiplyScalar(n),F.add(A),o.position.add(A),s.target.add(A)};I(.016),R(0,!0),e.onTick(t=>(e.dark!==_&&(_=e.dark,b.material.color.set(_?4872290:16054264)),l.run[0]=1+Math.round((m+=t)*1e3),d.update(t*g),I(t*g),R(t*g),k>0&&(k=Math.max(0,k-t*g*1.3),E.visible=k>0,D.opacity=Math.min(1,k*2.2),d.shove&&(A.set(...E.userData.at).multiplyScalar($).applyQuaternion(M.copy(c.quaternion)).add(c.position),E.position.copy(A))),(p+=t)>.11&&(p=0,f()),d.on||d.time<4||d.v[1]**2>1e-4||k>0)),r({get flight(){return d},lines:l,restart(t=!1){d=u(t),t||d.takeOff(),f(),e.touch()},shove(){let[e,t]=Se[h++%Se.length];N(e,t)},slow(e){g=e?.2:1},onBeat(e){f=e}})}var Ee={eye:[3.6,9.8,8.8],look:[0,.1,.15],fov:24,width:8.9,span:5,polar:[.12,1.45],key:[-4,9,4]},De=[[`cpu`,`Processor`,`Runs the C code 500 times a second: read the sensors, find out which way is up, set the four motors.`],[`gyro`,`Gyro 1`,`Feels how fast the drone turns around three axes. The accelerometer that feels gravity sits in the same housing.`],[`spare`,`Gyro 2`,`The same part again. It is compared with what is physically possible, and takes over when the first one fails.`],[`baro`,`Air pressure`,`Air gets thinner with height. This part measures it well enough to notice a few centimeters.`],[`radio`,`Radio`,`The receiver is connected here. Fifty messages a second. After 0.3 seconds of silence the code acts on its own.`],[`motors`,`Motor outputs`,`One pair for each motor. The lines show how fast each one is told to turn at this moment.`],[`led`,`Status light`,`Teal when everything is in order, gold when it is not.`]];function Oe(e,t,n){let{THREE:r,scene:i}=e,a=ge(),o=a.userData.marks,s=a.userData.lamp;i.add(a),a.position.y=.4;let c=new r.MeshBasicMaterial({color:ve}),l=new r.MeshBasicMaterial({color:ye}),u=e=>{let[t,n,i,s]=o[e],l=new r.Mesh(new r.TorusGeometry(s,.022,12,72),c);return l.rotation.x=Math.PI/2,l.position.set(t,n+.03,i),a.add(l),l.visible=!1,l},d=Object.fromEntries(De.map(([e])=>[e,u(e)])),f={gyro:u(`gyro`),spare:u(`spare`),radio:u(`radio`)};Object.values(f).forEach(e=>{e.material=l,e.scale.setScalar(1.12)});let p=a.userData.pads.map(([e,,t])=>{let n=new r.CylinderGeometry(.045,.045,1,12);n.translate(0,.5,0);let i=new r.Mesh(n,c);return i.position.set(e,.02,t),a.add(i),i}),m=null,h=()=>{},g=[0,0],_=0,v=t=>{let n=e.pick(t,[a]);if(!n)return null;let r=a.worldToLocal(n.point.clone()),i=null,s=1;for(let[e]of De){let[t,,n,a]=o[e],c=Math.hypot(r.x-t,r.z-n)/(a*(e===`motors`?3:1.15));c<s&&(s=c,i=e)}return i};e.canvas.addEventListener(`pointerdown`,e=>{g=[e.clientX,e.clientY]}),e.canvas.addEventListener(`pointerup`,e=>{if(Math.hypot(e.clientX-g[0],e.clientY-g[1])<6){let t=v(e);t&&h(t)}}),e.canvas.addEventListener(`pointermove`,t=>{t.pointerType===`mouse`&&!t.buttons&&(e.canvas.style.cursor=v(t)?`pointer`:``)}),e.onTick(e=>{let n=t();if(!n)return!1;_+=e;let r=n.chip,i=[r.read(`gyro_ok`,0)===1,r.read(`gyro_ok`,1)===1],a=r.read(`radio_silent_us`)>3e5,o=!i[0]||!i[1]||a||r.read(`weak_motor`)>0||r.read(`mode`)===K.off&&r.read(`reason`)>0;f.gyro.visible=!i[0],f.spare.visible=!i[1],f.radio.visible=a,s.color.set(o?ye:ve),s.emissive.set(o?ye:ve),s.emissiveIntensity=_%1<.5?2.4:.3;let u=r.read(`weak_motor`)-1;p.forEach((t,n)=>{let i=r.read(`motor`,n)*.0016;t.scale.y=Math.max(.001,t.scale.y+(i-t.scale.y)*Math.min(1,e*14)),t.visible=t.scale.y>.01,t.material=n===u?l:c});for(let e of[`gyro`,`spare`,`radio`])d[e].visible=m===e&&!f[e].visible;return!0}),n({focus(t){m=t;for(let[e]of De)d[e].visible=e===t&&e!==`motors`;e.touch()},onPick(e){h=e}})}function ke(e){let t=e.chip,n=(e,n=0)=>t.read(e,n);return{mode:n(`mode`),reason:n(`reason`),refused:n(`refused`),tilt:e.tilt,height:Math.max(0,e.height),silent:n(`radio_silent_us`)/1e6,heard:n(`radio_silent_us`)<1e5,gyros:[n(`gyro_ok`,0)===1,n(`gyro_ok`,1)===1],noticed:e.noticed,weak:n(`weak_motor`),motors:[0,1,2,3].map(e=>n(`motor`,e)),balance:n(`balance_on`)===1,started:n(`alive`)>0,airborne:e.height>.03,shoved:!!e.shove,caught:e.caught&&{tilt:e.caught.tilt,time:e.caught.time,letGo:e.caughtBy===`off`},wrecked:e.wrecked,radio:e.radio,time:e.time}}var Ae=e=>`${Math.round(e*180/Math.PI)}°`,je=e=>`${e.toFixed(1)} seconds`,Me=[`front right`,`front left`,`back right`,`back left`];function Ne(e){let t=e.gyros[0]?2:1,n=!e.gyros[0]&&!e.gyros[1];return e.mode===K.off?e.refused?{tone:`warn`,title:`It refuses to start.`,text:e.refused===1?`It is tilted by ${Ae(e.tilt)}. More than 15° is not safe.`:e.refused===3?`One gyro is broken. It does not take off without a spare.`:e.refused===4?`It has not been standing still for a full second.`:`The throttle is up. The motors would start with a jump.`}:e.reason===q.gyro&&n?{tone:`warn`,title:`No gyro left. Motors off.`,text:`Without a gyro it cannot tell which way it is turning. Falling is safer than flying off blind.`}:e.reason===q.gyro?{tone:`warn`,title:`Down safely, motors off.`,text:`It landed on gyro ${3-t}. It will not start again until gyro ${t} is repaired.`}:e.reason===q.radio?{tone:`warn`,title:`Landed, motors off.`,text:`Nobody told it to. That is what it does when the radio stays silent.`}:e.reason===q.tipping?{tone:`warn`,title:`Tipped over. Motors off.`,text:`It was lying on its side, and turning propellers would only do harm.`}:{tone:`calm`,title:`Checking itself.`,text:`The motors stay off until it stands level and still, and both gyros work.`}:e.reason===q.gyro?{tone:`warn`,title:`Gyro ${t} rejected. Landing.`,text:`Its readings stopped making sense. The code noticed after ${Math.round(e.noticed*1e3)} ms and changed to gyro ${3-t}. There is no other spare, so it lands.`}:e.reason===q.timing?{tone:`warn`,title:`Too many late runs. Landing.`,text:`Something else is keeping the processor busy.`}:e.balance?e.mode===K.hold?{tone:`warn`,title:`The radio is silent.`,text:`No message for ${je(e.silent)}. It stays level, keeps its height, and waits.`}:e.mode===K.land?{tone:`warn`,title:`Nobody answers. Landing.`,text:`The radio has been silent for ${je(e.silent)}. It comes down at half a meter per second.`}:e.caught&&e.caught.time===null?{tone:`busy`,title:`Catching itself.`,text:`Tilted by ${Ae(e.caught.tilt)}. The motors on the low side pull harder.`}:e.weak?{tone:`warn`,title:`Motor ${e.weak} is weak.`,text:`The one at the ${Me[e.weak-1]} has to turn ${Math.round((e.motors[e.weak-1]/((e.motors.reduce((e,t)=>e+t,0)-e.motors[e.weak-1])/3)-1)*100)}% faster than the others. It still flies level, and it tells the pilot.`}:e.caught?.time?{tone:`busy`,title:`Caught.`,text:e.caught.letGo?`Without the balance it tipped over by ${Ae(e.caught.tilt)} in less than a second. Back on, the code had it level again after ${je(e.caught.time)}.`:`It tilted by ${Ae(e.caught.tilt)}, and was level again after ${je(e.caught.time)}.`}:!e.airborne||e.height<1?{tone:`calm`,title:`Taking off.`,text:`Every check passed, so the motors were allowed to start.`}:{tone:`calm`,title:`Holding level.`,text:`The C code measures the tilt and corrects the motors 500 times a second.`}:{tone:`warn`,title:`Balance switched off.`,text:`All four motors get the same power, and nothing corrects them. It tips over at once.`}}var Pe=T.replace(/\r/g,``),Fe=`h-9 rounded-full px-3.5 text-[13px] ring-1 ring-inset transition-colors disabled:opacity-40`,Ie=`text-ink ring-line-strong hover:ring-teal disabled:hover:ring-line-strong`,Le=`text-sand-ink ring-sand`,Re=[[`drone`,`The drone`],[`board`,`The board`],[`code`,`The C code`]],ze=e=>`${Math.round(e*180/Math.PI)}°`;function Be({view:e}){let t=(0,w.useRef)(null),[n,r]=(0,w.useState)(`gyro`),i=e=>{r(e),t.current?.focus(e)};(0,w.useEffect)(()=>{t.current?.focus(n)},[]);let a=De.find(e=>e[0]===n);return(0,Q.jsxs)(`div`,{className:`min-w-0`,children:[(0,Q.jsx)(v,{options:Ee,setup:n=>Oe(n,()=>e()?.flight??null,e=>{t.current=e,e.onPick(i)}),poster:`/assets/images/machines/board.webp`,label:`The flight controller board. Its lights and motor outputs follow the drone.`,className:`h-[300px] sm:h-[500px]`}),(0,Q.jsx)(`div`,{className:`mt-4 flex flex-wrap gap-2`,children:De.map(([e,t])=>(0,Q.jsx)(`button`,{type:`button`,"aria-pressed":n===e,onClick:()=>i(e),className:`${Fe} ${n===e?`text-teal ring-teal`:`text-muted ring-line-strong hover:text-ink`}`,children:t},e))}),(0,Q.jsxs)(`p`,{className:`mt-4 min-h-[3.2em] max-w-[60ch] text-[16px] leading-relaxed text-ink`,"aria-live":`polite`,children:[(0,Q.jsxs)(`span`,{className:`font-medium text-teal`,children:[a[1],`. `]}),a[2]]})]})}function Ve({s:e}){let t=(e,t,n=!1)=>(0,Q.jsxs)(`li`,{className:`flex items-baseline justify-between gap-6 border-t border-line py-2.5 text-[14px]`,children:[(0,Q.jsx)(`span`,{className:`shrink-0 font-medium text-ink`,children:e}),(0,Q.jsx)(`span`,{className:`num text-right ${n?`text-sand-ink`:`text-muted`}`,children:t})]},e);return(0,Q.jsxs)(`ul`,{className:`mt-5 border-b border-line`,children:[t(`Tilt`,ze(e.tilt),e.tilt>.26),t(`Height`,`${e.height.toFixed(1)} m`),t(`Radio`,e.heard?`Connected`:`Silent for ${e.silent>59?`a minute`:`${e.silent.toFixed(1)} s`}`,!e.heard),t(`Gyros`,e.gyros[0]&&e.gyros[1]?`Both working`:e.gyros[0]||e.gyros[1]?`Gyro ${e.gyros[0]?2:1} rejected, gyro ${e.gyros[0]?1:2} in use`:`Both rejected`,!e.gyros[0]||!e.gyros[1]),t(`Motors`,e.mode===K.off?`Off`:e.weak?`Motor ${e.weak} is weak`:`On`,e.weak>0)]})}function He(){let e=(0,w.useRef)(null),[t,n]=(0,w.useState)(null),[r,i]=(0,w.useState)(`drone`),a=(0,w.useRef)(null),[o,s]=(0,w.useState)(!1),c=(0,w.useMemo)(()=>matchMedia(`(prefers-reduced-motion: reduce)`).matches,[]),l=(0,w.useCallback)(()=>{e.current&&n(ke(e.current.flight)),a.current?.()},[]),u=(0,w.useCallback)(t=>{e.current=t,t.onBeat(l),l()},[l]),d=t=>()=>{e.current&&(t(e.current),l())},f=e.current?.flight,p=!!t&&t.mode!==K.off,m=p&&t.airborne,h=t&&Ne(t),g=f?f.gyros.map(e=>e!==`ok`):[!1,!1],_=!!f&&f.strength.some(e=>e<1),y=!!t&&!p&&(t.wrecked||!t.gyros[0]||!t.gyros[1]||t.refused===1);return(0,Q.jsxs)(`div`,{children:[(0,Q.jsx)(`div`,{role:`tablist`,"aria-label":`View`,className:`mb-5 flex gap-7 border-b border-line`,children:Re.map(([e,t])=>(0,Q.jsx)(`button`,{role:`tab`,type:`button`,"aria-selected":r===e,onClick:()=>i(e),className:`-mb-px border-b-2 pb-3 text-[15px] font-medium transition-colors ${r===e?`border-teal text-ink`:`border-transparent text-muted hover:text-ink`}`,children:t},e))}),(0,Q.jsxs)(`div`,{className:`grid items-start gap-x-12 gap-y-5 ${r===`code`?`lg:grid-cols-[minmax(0,1.95fr)_minmax(0,1fr)]`:`lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]`} ${r===`drone`?``:`lg:grid-rows-[auto_1fr]`}`,children:[r!==`drone`&&(0,Q.jsx)(`div`,{className:`min-w-0 lg:col-start-1 lg:row-span-2 lg:row-start-1`,children:r===`board`?(0,Q.jsx)(Be,{view:()=>e.current}):(0,Q.jsx)(he,{source:Pe,lines:()=>e.current?.lines??null,beat:e=>{a.current=e}})}),(0,Q.jsxs)(`div`,{className:`min-w-0 ${r===`drone`?``:`lg:col-start-2 lg:row-start-1`}`,children:[(0,Q.jsx)(v,{options:xe,setup:e=>Te(e,Pe,c,u),poster:`/assets/images/machines/drone.webp`,label:`A drone with four propellers, held level by the C program. A line over each motor shows how hard it pulls.`,className:r===`drone`?`h-[380px] sm:h-[560px]`:`h-[190px] sm:h-[270px]`}),r===`drone`&&(0,Q.jsxs)(`div`,{className:`mt-2 flex flex-wrap items-center justify-between gap-x-6 gap-y-3`,children:[(0,Q.jsx)(`p`,{className:`text-[13px] text-muted`,children:`The line over each motor shows how hard it pulls. Click the drone to push it there.`}),(0,Q.jsx)(`button`,{type:`button`,"aria-pressed":o,onClick:()=>{s(!o),e.current?.slow(!o)},className:`${Fe} ${o?`text-teal ring-teal`:Ie}`,children:`Slow motion`})]})]}),(0,Q.jsxs)(`div`,{className:`min-w-0 ${r===`drone`?``:`lg:col-start-2 lg:row-start-2`}`,children:[y?(0,Q.jsx)(`button`,{type:`button`,onClick:d(e=>e.restart()),className:`h-12 rounded-xl bg-btn px-6 text-[15px] font-medium text-btn-ink`,children:`Repair it and start again`}):p||!t?.started||f&&f.time<2.2?(0,Q.jsx)(`button`,{type:`button`,disabled:!m,onClick:d(e=>e.shove()),className:`h-12 rounded-xl bg-btn px-6 text-[15px] font-medium text-btn-ink disabled:opacity-50`,children:`Push it`}):(0,Q.jsx)(`button`,{type:`button`,onClick:d(e=>{e.flight.radio=!0,e.flight.takeOff()}),className:`h-12 rounded-xl bg-btn px-6 text-[15px] font-medium text-btn-ink`,children:`Take off again`}),(0,Q.jsxs)(`div`,{"aria-live":`polite`,className:`mt-5 min-h-[6.4em]`,children:[(0,Q.jsx)(`p`,{className:`text-[19px] font-semibold tracking-[-.02em] ${h?.tone===`warn`?`text-sand-ink`:h?.tone===`busy`?`text-teal`:`text-ink`}`,children:h?.title??`Starting.`}),(0,Q.jsx)(`p`,{className:`mt-1.5 text-[15px] leading-relaxed text-muted`,children:h?.text})]}),(0,Q.jsx)(`p`,{className:`mt-4 text-[14px] font-medium text-ink`,children:`Now break something`}),(0,Q.jsxs)(`div`,{className:`mt-2.5 flex flex-wrap gap-2`,children:[(0,Q.jsx)(`button`,{type:`button`,"aria-pressed":!!t&&!t.radio,disabled:!p&&!!t?.radio,className:`${Fe} ${t&&!t.radio?Le:Ie}`,onClick:d(e=>{e.flight.radio=!e.flight.radio}),children:t&&!t.radio?`Radio on again`:`Cut the radio`}),(0,Q.jsx)(`button`,{type:`button`,disabled:!m||g[0]&&g[1],className:`${Fe} ${Ie}`,onClick:d(e=>e.flight.failGyro(e.flight.gyros[0]===`ok`?0:1,`wrong`)),children:g[0]?`Break gyro 2 as well`:`Break a gyro`}),(0,Q.jsx)(`button`,{type:`button`,"aria-pressed":_,disabled:!p,className:`${Fe} ${_?Le:Ie}`,onClick:d(e=>{e.flight.strength[1]=_?1:.6}),children:_?`Repair the motor`:`Weaken a motor`}),(0,Q.jsx)(`button`,{type:`button`,disabled:!m,className:`${Fe} ${Ie}`,onClick:d(e=>e.flight.letGo()),children:`Balance off for a moment`}),(0,Q.jsx)(`button`,{type:`button`,className:`${Fe} text-muted ring-line-strong hover:text-ink`,onClick:d(e=>e.restart()),children:`Start again`})]}),t&&(0,Q.jsx)(Ve,{s:t})]})]})]})}export{He as default};