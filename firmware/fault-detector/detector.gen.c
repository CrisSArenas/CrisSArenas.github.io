#include <stdint.h>

// Machine fault detector: listens to a motor and says what is wrong with it.
//
// A damaged ball bearing knocks. Each knock makes the housing ring far above the frequencies of the machine itself,
// and the rhythm of the knocks tells which part is damaged. So the code follows the loudness of the ringing (its
// envelope), measures the rhythm at multiples of the shaft speed, and lets a small neural network judge the pattern.
//
// Written for a microcontroller: no libraries, no dynamic memory, about 3 KB of working memory.

#define DECIMATE 8       // 8000 samples a second in, 1000 a second kept
#define LENGTH   256     // kept samples for one decision: a quarter of a second
#define ORDERS   48      // rhythms measured, from 0.25 to 12 knocks for each turn of the shaft
#define INPUTS   52
#define HIDDEN   16
#define CLASSES  4       // healthy, out of balance, outer ring, inner ring
#define TWO_PI   6.2831853f

static float envelope[LENGTH];   // how loud the ringing is
static float motion[LENGTH];     // the slow movement of the housing
static float window[LENGTH];
static uint16_t count = 0;
static uint8_t phase = 0;
static float last = 0.0f;
static float loudness = 0.0f;
static float slow = 0.0f;

int8_t inputs[INPUTS];
int32_t scores[CLASSES];

void restart(void) {
  count = 0;
  phase = 0;
}

// Called for each sample. The difference between neighbors keeps the ringing and removes the hum.
void push(int16_t sample) {
  float x = sample;
  float edge = x - last;
  last = x;
  if (edge < 0.0f) edge = -edge;
  loudness += (edge - loudness) * 0.2f;
  slow += (x - slow) * 0.2f;
  phase++;
  if (phase == DECIMATE) {
    phase = 0;
    if (count < LENGTH) {
      envelope[count] = loudness;
      motion[count] = slow;
      count++;
    }
  }
}

uint8_t is_ready(void) { return count == LENGTH; }

// Cosine for 0 to two pi, with an error below 0.00002.
static float cosine(float x) {
  float sign = 1.0f;
  if (x > 3.1415927f) x = TWO_PI - x;
  if (x > 1.5707963f) { x = 3.1415927f - x; sign = -1.0f; }
  float q = x * x;
  return sign * (1.0f - q * (0.49999997f - q * (0.04166650f - q * (0.0013885f - q * 0.0000243f))));
}

// Logarithm to base 2, accurate to about 0.01: enough for a feature that becomes one byte.
static float logarithm(float x) {
  float e = 0.0f;
  if (x < 0.0000001f) x = 0.0000001f;
  while (x >= 2.0f) { x = x * 0.5f; e += 1.0f; }
  while (x < 1.0f) { x = x * 2.0f; e -= 1.0f; }
  x -= 1.0f;
  return e + x * (1.4354f - x * (0.6803f - x * 0.2449f));
}

static int8_t to_byte(float x) {
  if (x > 127.0f) return 127;
  if (x < -127.0f) return -127;
  return (int8_t)x;
}

// Energy of one rhythm in `window`, with Goertzel's method: one multiplication and two additions for each sample.
static float rhythm(float hertz) {
  float c = 2.0f * cosine(TWO_PI * hertz * 0.001f);
  float a = 0.0f;
  float b = 0.0f;
  for (uint16_t i = 0; i < LENGTH; i++) {
    float t = window[i] + c * a - b;
    b = a;
    a = t;
  }
  return (a * a + b * b - c * a * b) / 4096.0f;
}

// Turns a quarter of a second of vibration into 52 bytes that no longer depend on speed or loudness.
static void describe(float turns_per_second) {
  float mean = 0.0f;
  float middle = 0.0f;
  float power = 0.0f;
  uint16_t i;
  for (i = 0; i < LENGTH; i++) { mean += envelope[i]; middle += motion[i]; }
  mean = mean / 256.0f;
  middle = middle / 256.0f;
  if (mean < 1.0f) mean = 1.0f;

  for (i = 0; i < LENGTH; i++) {
    float shape = 0.5f - 0.5f * cosine(TWO_PI * (float)i / 256.0f);   // fades in and out, so that the ends do not click
    window[i] = (envelope[i] / mean - 1.0f) * shape;
    motion[i] = (motion[i] - middle) * shape;
    power += motion[i] * motion[i];
  }
  for (i = 0; i < ORDERS; i++) inputs[i] = to_byte(12.0f * (logarithm(rhythm(turns_per_second * 0.25f * (float)(i + 1))) + 6.0f));

  for (i = 0; i < LENGTH; i++) window[i] = motion[i] * 0.002f;
  for (i = 0; i < 3; i++) inputs[ORDERS + i] = to_byte(8.0f * logarithm(rhythm(turns_per_second * (float)(i + 1))));
  inputs[ORDERS + 3] = to_byte(8.0f * (logarithm(mean) - 7.0f));
}

// Learned by build.py from simulated motors. Do not edit by hand.
#define SHIFT 7
static const int8_t WEIGHT1[INPUTS * HIDDEN] = {
  -4, -5, 1, -37, 0, 6, -1, 2, 5, 1, 5, -58, -4, -1, -9, -16, -5, 6, -5, -40,
  0, -4, -6, -33, -8, 1, 4, 1, -6, 10, 6, 13, 5, 2, -12, -7, -5, -3, -4, -9,
  6, 1, 1, 0, -4, 9, 3, 0, 127, -12, -21, -127, 1, -5, 4, 7, 0, -1, 3, -1,
  -6, -6, 9, -76, 3, -1, -10, 10, -10, -5, -2, 9, -8, -3, -5, -1, 1, 0, -5, 4,
  2, -9, 6, 4, -4, 0, -11, 15, -10, -4, 2, 1, 2, -5, -9, -5, -9, -4, 0, 1,
  127, -23, -14, -82, -3, -3, -2, -12, 0, -2, -3, -2, -2, 1, -3, 41, 10, -5, -4, -13,
  -3, -3, 1, -20, 3, -2, -3, 7, 16, 2, -3, -4, -4, 0, -2, -3, 3, -1, -3, 1,
  13, 2, -6, -3, 0, -4, -2, 0, 4, -2, -8, 8, -127, 2, -6, 32, -6, -6, -7, 26,
  -10, -3, 1, 0, -7, 0, 0, 11, -15, 0, -4, 22, 2, -4, 1, 37, -10, -6, -3, 21,
  -5, -3, -2, -2, 3, 1, -5, 0, -2, -6, -3, 10, -5, 0, 5, 2, 1, -5, 9, -4,
  -3, -2, 1, -5, -127, -5, 0, 94, -3, -6, 4, -15, -3, 0, -4, -1, -2, -5, -8, 66,
  1, -3, 2, -13, 0, -1, 3, -20, 7, -6, 1, 22, 22, -4, -4, 1, -5, -2, -1, -5,
  5, 2, -6, 4, 11, 4, -5, -6, 1, 0, 5, -1, -1, 1, -1, -3, 127, 3, -5, 33,
  -1, 1, 1, -30, 8, -4, 2, -7, 6, -4, 2, -49, -2, 5, -6, -14, -9, 4, -10, -33,
  1, -1, -2, -23, -6, -1, -5, 4, -4, 3, 4, 0, 4, 8, -7, -7, -12, -2, -6, -4,
  1, 1, -3, 1, -6, 0, -1, 3, 121, -6, -14, -127, -6, -1, 8, -7, -1, 8, 8, 6,
  1, 2, 1, -1, 6, -1, -3, 4, -4, 1, 7, 5, 10, -4, 2, 0, -3, -3, 5, 4,
  -2, -4, -5, 11, 1, 0, -1, -2, -6, -3, 8, 4, -1, -1, 8, 9, 11, 5, 7, 2,
  -7, -6, 8, -4, -4, -3, -3, -30, 4, 1, -5, -4, -5, 4, 1, 20, 5, -2, 0, -9,
  -5, -1, 0, -31, 0, 0, 1, 1, 13, -1, -3, -7, -1, -4, -1, -4, -2, 4, 0, 2,
  10, 3, -1, -7, -1, -2, -5, 1, -2, 2, 1, 8, -127, -5, -7, -42, -11, 1, -5, 18,
  -6, 3, -4, 4, 1, -2, 2, -2, 7, 0, -4, 8, -1, -5, 5, 21, 0, 4, 0, 19,
  2, 1, -8, 4, 0, -1, -1, 0, -1, -8, 3, -3, 6, 4, 12, 6, -4, -7, 3, 6,
  -5, -8, 1, -2, 127, 1, -5, 48, 2, -2, 0, -6, 11, 10, 11, 10, -6, 6, 6, -3,
  7, -2, 4, 3, 10, -2, -4, 6, 6, 7, 6, 0, 8, -5, 4, 7, 9, -2, -3, 6,
  -4, -5, -5, -2, 1, -3, -1, -6, 8, 0, -3, 4, -4, 9, 8, -6, -4, -3, -2, -2,
  -7, -5, -1, -15, -1, -2, 0, -1, -5, 2, 0, 19, 3, -4, -3, -10, 0, -1, -1, -14,
  5, -4, -1, 5, 4, 0, -3, -1, -4, 0, -4, -3, 0, -3, 1, 0, 12, -1, -3, -4,
  1, -2, -3, 2, -2, 1, -3, 1, -127, 1, 3, 17, -13, 0, -14, 24, -2, -6, -10, -1,
  -1, -7, -13, 85, 8, 6, -6, 7, -5, -2, -8, 23, 1, 7, 9, 64, 20, -1, -5, 5,
  -16, -12, -3, 6, -6, -3, 1, 34, 18, 8, 5, 8, -11, -6, -4, 3, -8, -5, -6, 9,
  -63, -11, 9, 91, 1, -1, 0, -9, 1, 5, 2, -1, -1, 1, 2, -18, -2, -5, -8, -4,
  -1, 1, 0, -4, 4, 2, -2, -10, -7, 2, -2, 1, -1, -1, -4, 3, -2, 7, 1, -6,
  -6, 3, -2, -2, 1, 0, 1, 1, -6, 0, 4, -1, -127, -1, -4, -54, -2, -4, 9, -2,
  9, 10, -4, -2, 3, -6, 5, -2, -2, -5, 6, -3, -5, 0, -3, -7, 6, -1, 9, 9,
  -4, -3, -1, 8, 2, -1, 8, 11, 9, -5, 0, 1, 10, -2, -3, 2, 0, 6, 3, -3,
  9, 8, 4, -6, 6, 9, 5, -6, -3, -11, -10, 75, -5, -9, -4, -1, -3, -8, 9, -47,
  -18, 0, 5, 66, -12, -11, 19, 127, -15, -3, -3, 34, -23, -12, -4, 6, 0, 5, -6, 6,
  -6, 3, 4, 8, -12, 17, 20, 23, -4, 0, 5, 16, 0, 2, -1, -14, -95, -11, -10, 64,
  2, -2, -6, 13, -4, 2, -3, 2, -4, -4, 4, -51, -4, 0, 1, 17, -8, -3, 9, 24,
  -1, -2, 6, 2, -16, -1, 0, 6, 0, -4, 0, 6, -3, 1, -1, -3, -12, -1, 8, 15,
  0, 0, -1, 9, -7, -1, -4, -8, -127, -10, -10, -21
};
static const int32_t BIAS1[HIDDEN] = {
  -1132, -472, 969, 1427, 1014, -1615, -232, 295,
  1549, -403, -115, 1601, -178, -571, 876, 509
};
static const int8_t WEIGHT2[CLASSES * HIDDEN] = {
  8, 14, 9, -2, -64, 15, -6, 32, -96, -9, 25, -92, 56, 0, -55, 39,
  30, 50, -107, -127, 85, 40, -17, -55, 90, 0, -114, -51, -93, 3, -69, -87,
  -46, -92, 40, 8, 50, -54, 5, 41, -21, 4, 45, 75, -2, 4, -53, -53,
  -40, -5, -16, 38, -110, -44, 0, -25, 24, -12, -7, 42, 8, 7, 62, 56
};
static const int32_t BIAS2[CLASSES] = {
  1092, 524, -936, -113
};


// Two layers, whole numbers only. Returns the class with the highest score.
uint8_t decide(float turns_per_second) {
  int16_t hidden[HIDDEN];
  uint8_t best = 0;
  uint16_t i;
  uint8_t j;
  uint8_t k;
  describe(turns_per_second);
  for (j = 0; j < HIDDEN; j++) {
    int32_t sum = BIAS1[j];
    for (i = 0; i < INPUTS; i++) sum += (int32_t)WEIGHT1[j * INPUTS + i] * inputs[i];
    sum = sum >> SHIFT;
    if (sum < 0) sum = 0;
    if (sum > 255) sum = 255;
    hidden[j] = (int16_t)sum;
  }
  for (k = 0; k < CLASSES; k++) {
    int32_t sum = BIAS2[k];
    for (j = 0; j < HIDDEN; j++) sum += (int32_t)WEIGHT2[k * HIDDEN + j] * hidden[j];
    scores[k] = sum;
    if (scores[k] > scores[best]) best = k;
  }
  restart();
  return best;
}
