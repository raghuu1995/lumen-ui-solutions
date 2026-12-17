// Hidden grading tests for TS-P7 (hedge lots). Copied into practice/typescript/hedge/__grading__/.
import { describe, expect, it } from 'vitest';
import { bookedLots, formatPct, hedgeRatio, lotsForFullHedge, missingLots, parseHedge } from '../hedge';

describe('TS-P7 grading', () => {
  it('Step 1 · 4,312,500 MMBtu needs 431 lots of 10,000 for a 100% hedge', () => {
    expect(lotsForFullHedge(4_312_500, 10_000)).toBe(431);
    expect(lotsForFullHedge(4_316_000, 10_000)).toBe(432);
  });
  it('Step 2 · 375 lots is an 87.0% hedge', () => {
    expect(hedgeRatio(375, 10_000, 4_312_500)).toBeCloseTo(0.8696, 4);
    expect(formatPct(hedgeRatio(375, 10_000, 4_312_500))).toBe('87.0%');
  });
  it('Step 3 · 56 more lots are needed, and never a negative number', () => {
    expect(missingLots(4_312_500, 10_000, 375)).toBe(56);
    expect(missingLots(4_312_500, 10_000, 500)).toBe(0);
  });
  it('Step 4 · a fill that arrives twice counts once (375 + 56 = 431, not 806)', () => {
    expect(bookedLots([{ fillId: 'F-901', lots: 375 }, { fillId: 'F-901', lots: 375 }, { fillId: 'F-960', lots: 56 }])).toBe(431);
  });
  it('Step 5 · parseHedge accepts a good hedge and names the bad field otherwise', () => {
    const good = { cargoId: 'MET-26-031', lots: 375, lotSizeMmbtu: 10_000, exposureMmbtu: 4_312_500 };
    expect(parseHedge(good)).toEqual(good);
    expect(() => parseHedge({ ...good, lots: '375' })).toThrowError(/lots/);
    expect(() => parseHedge({ ...good, lotSizeMmbtu: 0 })).toThrowError(/lotSizeMmbtu/);
    expect(() => parseHedge(null)).toThrow();
  });
});
