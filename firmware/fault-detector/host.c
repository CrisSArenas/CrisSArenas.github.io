/* Runs the detector on this computer: reads recordings, prints the 52 inputs, the scores and the decision. */
#include <stdio.h>
#include DETECTOR
int main(int argc, char **argv) {
  static int16_t x[2048]; float h[5];
  FILE *a = fopen(argv[1], "rb"), *b = fopen(argv[2], "rb"); (void)argc;
  while (fread(h, sizeof(float), 5, a) == 5 && fread(x, 2, 2048, b) == 2048) {
    int i, best; restart(); last = 0.0f; loudness = 0.0f; slow = 0.0f;
    for (i = 0; i < 2048; i++) push(x[i]);
    best = decide(h[2]);
    for (i = 0; i < INPUTS; i++) printf("%d ", inputs[i]);
    printf("%d %d %d %d %d\n", (int)scores[0], (int)scores[1], (int)scores[2], (int)scores[3], best);
  }
  return 0;
}
