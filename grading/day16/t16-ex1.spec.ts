// Hidden grading tests for T16-Ex1 (TypeScript models and Angular signals).
// Copied into projects/starter/src/app/__grading__/ by grading/run.sh.
import { TestBed } from '@angular/core/testing';
import snapshot from '../../../../../shared/data/met-26-031.json';
import malformed from '../../../../../shared/data/malformed-payloads.json';
import expected from './expected.json';
import { isCargo, parseEvent } from '../lumen/guards';
import { UsdPerBblPipe } from '../lumen/usd-per-bbl.pipe';
import { CargoCardComponent } from '../lumen/cargo-card/cargo-card';

describe('T16-Ex1 grading · Part A guards', () => {
  it('A1 parseEvent accepts all 6 events of MET-26-031 and keeps their type', () => {
    const parsed = snapshot.events.map((e) => parseEvent(e) as { type: string });
    expect(parsed.map((e) => e.type)).toEqual(['Loaded', 'Delayed', 'Delayed', 'Discharged', 'Invoiced', 'Invoiced']);
  });

  it('A2 parseEvent rejects the malformed Delayed event with an error naming the field', () => {
    expect(() => parseEvent(malformed[0].payload)).toThrowError(/hours/);
  });

  it('A3 parseEvent rejects an unknown type and a non-object', () => {
    expect(() => parseEvent({ type: 'Sunk', at: '2026-03-01T00:00:00Z' })).toThrow();
    expect(() => parseEvent(null)).toThrow();
  });

  it('A4 isCargo accepts the real cargo', () => {
    expect(isCargo(snapshot.cargo)).toBe(true);
  });

  it('A5 isCargo checks nested fields: an empty vessel object is rejected', () => {
    expect(isCargo(malformed[1].payload)).toBe(false);
  });

  it('A6 isCargo rejects null, arrays and plain strings', () => {
    expect(isCargo(null)).toBe(false);
    expect(isCargo([])).toBe(false);
    expect(isCargo('MET-26-031')).toBe(false);
  });
});

describe('T16-Ex1 grading · Part B component and pipe', () => {
  function card() {
    const fixture = TestBed.createComponent(CargoCardComponent);
    fixture.componentRef.setInput('snapshot', snapshot);
    fixture.detectChanges();
    return fixture;
  }

  it('B1 laytime remaining matches the case sheet', () => {
    expect(card().componentInstance.laytimeRemainingHours()).toBeCloseTo(expected.laytimeRemainingHours, 2);
  });

  it('B2 P&L per bbl matches the case sheet', () => {
    expect(card().componentInstance.pnlPerBbl()).toBeCloseTo(expected.pnlPerBbl, 2);
  });

  it('B3 laytime recomputes when the input changes (computed, not a stored value)', () => {
    const fixture = card();
    const longer = { ...snapshot, cargo: { ...snapshot.cargo, laytimeAllowedHours: 48 } };
    fixture.componentRef.setInput('snapshot', longer);
    expect(fixture.componentInstance.laytimeRemainingHours()).toBeCloseTo(expected.laytimeRemainingHours + 12, 2);
  });

  it('B4 UsdPerBblPipe formats positive, negative and missing values', () => {
    const pipe = new UsdPerBblPipe();
    expect(pipe.transform(2.15)).toBe('$2.15/bbl');
    expect(pipe.transform(-0.6)).toBe('-$0.60/bbl');
    expect(pipe.transform(null)).toBe('–');
  });

  it('B5 UsdPerBblPipe is pure', () => {
    expect((UsdPerBblPipe as unknown as { ɵpipe: { pure: boolean } }).ɵpipe.pure).toBe(true);
  });
});
