import { describe, expect, it } from 'vitest';
import { WRAPS } from './spec.ts';

describe('the check of the cause', () => {
  it('accepts an explanation of the timer, not the digits 65 somewhere in the text', () => {
    for (const t of ['The 16-bit timer wraps after 65,535 ms.', 'After 65.5 seconds the timer starts again from zero, and the difference turns negative.', 'The timer overflows, and now is smaller than last_ms.', 'now rolls over to 0']) expect(WRAPS.test(t), t).toBe(true);
    for (const t of ['The filter divides by 8, so it creeps 363,364,365,366.', 'The filter is too slow.', 'The pump is late by 65 percent.']) expect(WRAPS.test(t), t).toBe(false);
  });
});
