// Hidden grading tests for JS-P8 (boil-off variance). Copied into practice/javascript/boiloff/__grading__/.
import { describe, expect, it } from 'vitest';
import { expectedBoilOff, flagCargo, formatMmbtu, variance } from '../boiloff.js';

describe('JS-P8 grading', () => {
  it('Step 1 · expected boil-off is 105,840 MMBtu (4,410,000 × 0.15% × 16 days)', () => {
    expect(expectedBoilOff(4_410_000, 0.15, 16)).toBe(105_840);
  });
  it('Step 2 · 118,000 actual vs 105,840 expected is a 12,160 variance (11.49%)', () => {
    expect(variance(105_840, 118_000)).toEqual({ variance: 12_160, pct: 11.49 });
  });
  it('Step 3 · volumes are shown as "105,840 MMBtu"', () => {
    expect(formatMmbtu(105_840)).toBe('105,840 MMBtu');
    expect(formatMmbtu(4_312_500)).toBe('4,312,500 MMBtu');
  });
  it('Step 4 · within 5% is OK, more is INVESTIGATE', () => {
    expect(flagCargo(105_840, 118_000)).toBe('INVESTIGATE');
    expect(flagCargo(105_840, 110_000)).toBe('OK');
    expect(flagCargo(105_840, 118_000, 15)).toBe('OK');
  });
  it('Step 5 · strings, negatives and NaN are rejected with a TypeError', () => {
    expect(() => expectedBoilOff('4410000', 0.15, 16)).toThrow(TypeError);
    expect(() => variance(105_840, -1)).toThrow(TypeError);
    expect(() => formatMmbtu(Number.NaN)).toThrow(TypeError);
  });
});
