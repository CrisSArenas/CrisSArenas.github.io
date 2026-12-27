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

/*WEIGHTS*/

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
