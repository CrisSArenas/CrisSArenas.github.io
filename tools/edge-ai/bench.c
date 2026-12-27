/* The digit network in plain C, twice: 32-bit floating point, and 8-bit integers with no floating point at all.
   infer_int8 uses only integer arithmetic, no heap and about 1.6 KB of working memory, so the same function runs
   on a microcontroller without a floating-point unit. The program checks every output against the Python
   reference, then times both versions on one core.
   Build (from a Visual Studio prompt): cl /O2 /W4 bench.c      or: gcc -O2 bench.c -lm */
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include "model_data.h"
#ifdef _WIN32
#include <windows.h>
static double now_us(void) { LARGE_INTEGER f, t; QueryPerformanceFrequency(&f); QueryPerformanceCounter(&t); return 1e6 * (double)t.QuadPart / (double)f.QuadPart; }
#else
#include <time.h>
static double now_us(void) { struct timespec t; clock_gettime(CLOCK_MONOTONIC, &t); return 1e6 * t.tv_sec + t.tv_nsec / 1e3; }
#endif

static int32_t requant(int32_t acc, int32_t m, uint8_t s) { return (int32_t)(((int64_t)acc * m + ((int64_t)1 << (s - 1))) >> s); }
static uint8_t clamp_u8(int32_t v) { return (uint8_t)(v < 0 ? 0 : v > 255 ? 255 : v); }

/* 3 x 3 convolution with a one-pixel border of zeros on an 8 x 8 grid, followed by ReLU (the clamp at zero) */
static void conv_int8(const uint8_t *x, int ci, uint8_t *y, int co, const int8_t *w, const int32_t *b, const int32_t *m, const uint8_t *s) {
    for (int o = 0; o < co; o++) for (int r = 0; r < 8; r++) for (int c = 0; c < 8; c++) {
        int32_t acc = b[o];
        for (int i = 0; i < ci; i++) for (int dr = 0; dr < 3; dr++) for (int dc = 0; dc < 3; dc++) {
            int rr = r + dr - 1, cc = c + dc - 1;
            if (rr < 0 || rr > 7 || cc < 0 || cc > 7) continue;
            acc += w[((o * ci + i) * 3 + dr) * 3 + dc] * x[(i * 8 + rr) * 8 + cc];
        }
        y[(o * 8 + r) * 8 + c] = clamp_u8(requant(acc, m[o], s[o]));
    }
}
static void infer_int8(const uint8_t *img, int32_t out[10]) {
    static uint8_t a1[8 * 64], a2[16 * 64], a3[32];
    conv_int8(img, 1, a1, 8, c1_w, c1_b, c1_m, c1_s);
    conv_int8(a1, 8, a2, 16, c2_w, c2_b, c2_m, c2_s);
    for (int o = 0; o < 16; o++) for (int r = 0; r < 4; r++) for (int c = 0; c < 4; c++) { /* 2 x 2 max pooling, in place */
        const uint8_t *p = a2 + (o * 8 + 2 * r) * 8 + 2 * c; uint8_t v = p[0];
        if (p[1] > v) v = p[1]; if (p[8] > v) v = p[8]; if (p[9] > v) v = p[9];
        a2[(o * 4 + r) * 4 + c] = v;
    }
    for (int k = 0; k < 32; k++) { int32_t acc = f1_b[k]; for (int i = 0; i < 256; i++) acc += f1_w[k * 256 + i] * a2[i]; a3[k] = clamp_u8(requant(acc, f1_m[k], f1_s[k])); }
    for (int k = 0; k < 10; k++) { int32_t acc = f2_b[k]; for (int i = 0; i < 32; i++) acc += f2_w[k * 32 + i] * a3[i]; out[k] = requant(acc, f2_m[k], f2_s[k]); }
}

static void conv_f32(const float *x, int ci, float *y, int co, const float *w, const float *b) {
    for (int o = 0; o < co; o++) for (int r = 0; r < 8; r++) for (int c = 0; c < 8; c++) {
        float acc = b[o];
        for (int i = 0; i < ci; i++) for (int dr = 0; dr < 3; dr++) for (int dc = 0; dc < 3; dc++) {
            int rr = r + dr - 1, cc = c + dc - 1;
            if (rr < 0 || rr > 7 || cc < 0 || cc > 7) continue;
            acc += w[((o * ci + i) * 3 + dr) * 3 + dc] * x[(i * 8 + rr) * 8 + cc];
        }
        y[(o * 8 + r) * 8 + c] = acc > 0 ? acc : 0;
    }
}
static void infer_f32(const uint8_t *img, float out[10]) {
    static float x[64], a1[8 * 64], a2[16 * 64], a3[32];
    for (int i = 0; i < 64; i++) x[i] = img[i] / 16.0f;
    conv_f32(x, 1, a1, 8, f_c1_weight, f_c1_bias); conv_f32(a1, 8, a2, 16, f_c2_weight, f_c2_bias);
    for (int o = 0; o < 16; o++) for (int r = 0; r < 4; r++) for (int c = 0; c < 4; c++) {
        const float *p = a2 + (o * 8 + 2 * r) * 8 + 2 * c; float v = p[0];
        if (p[1] > v) v = p[1]; if (p[8] > v) v = p[8]; if (p[9] > v) v = p[9];
        a2[(o * 4 + r) * 4 + c] = v;
    }
    for (int k = 0; k < 32; k++) { float acc = f_f1_bias[k]; for (int i = 0; i < 256; i++) acc += f_f1_weight[k * 256 + i] * a2[i]; a3[k] = acc > 0 ? acc : 0; }
    for (int k = 0; k < 10; k++) { float acc = f_f2_bias[k]; for (int i = 0; i < 32; i++) acc += f_f2_weight[k * 32 + i] * a3[i]; out[k] = acc; }
}

static int cmp(const void *a, const void *b) { double d = *(const double *)a - *(const double *)b; return (d > 0) - (d < 0); }
#define ROUNDS 4000
static double med[ROUNDS];
int main(void) {
    int32_t q[10]; float f[10]; int same = 0, right8 = 0, right32 = 0; volatile int sink = 0;
    for (int n = 0; n < N_TEST; n++) {
        infer_int8(test_x + n * 64, q); infer_f32(test_x + n * 64, f);
        same += !memcmp(q, test_out + n * 10, sizeof q);
        int b8 = 0, b32 = 0; for (int k = 1; k < 10; k++) { if (q[k] > q[b8]) b8 = k; if (f[k] > f[b32]) b32 = k; }
        right8 += b8 == test_y[n]; right32 += b32 == test_y[n];
    }
#ifdef _WIN32
    SetPriorityClass(GetCurrentProcess(), HIGH_PRIORITY_CLASS); SetThreadAffinityMask(GetCurrentThread(), 4);
#endif
    double t8, t32;
    for (int warm = 0; warm < 20000; warm++) { infer_int8(test_x + (warm % N_TEST) * 64, q); sink += q[0]; }
    for (int r = 0; r < ROUNDS; r++) { double t = now_us(); for (int i = 0; i < 50; i++) { infer_int8(test_x + ((r * 50 + i) % N_TEST) * 64, q); sink += q[0]; } med[r] = (now_us() - t) / 50; }
    qsort(med, ROUNDS, sizeof *med, cmp); t8 = med[ROUNDS / 2]; double t8hi = med[ROUNDS * 99 / 100];
    for (int warm = 0; warm < 20000; warm++) { infer_f32(test_x + (warm % N_TEST) * 64, f); sink += (int)f[0]; }
    for (int r = 0; r < ROUNDS; r++) { double t = now_us(); for (int i = 0; i < 50; i++) { infer_f32(test_x + ((r * 50 + i) % N_TEST) * 64, f); sink += (int)f[0]; } med[r] = (now_us() - t) / 50; }
    qsort(med, ROUNDS, sizeof *med, cmp); t32 = med[ROUNDS / 2]; double t32hi = med[ROUNDS * 99 / 100];
    printf("{\"tests\": %d, \"bitExact\": %d, \"int8Right\": %d, \"floatRight\": %d, \"int8Us\": %.2f, \"int8P99\": %.2f, \"floatUs\": %.2f, \"floatP99\": %.2f}\n", N_TEST, same, right8, right32, t8, t8hi, t32, t32hi);
    return same == N_TEST ? 0 : 1;
}
