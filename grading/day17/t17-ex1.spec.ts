// Hidden grading tests for T17-Ex1 (reactive forms, RxJS, HTTP). One test per TODO step.
// Copied into projects/capture/src/app/__grading__/ by grading/run.sh.
import { TestBed } from '@angular/core/testing';
import { Observable, Subject, of, throwError, timer } from 'rxjs';
import { map } from 'rxjs/operators';
import { vi } from 'vitest';
import { TradeApi } from '../api/trade.api';
import { counterpartySearch } from '../capture/counterparty-search';
import { TradeCaptureComponent } from '../capture/trade-capture';
import { Counterparty } from '../models';

const HOSHINO: Counterparty[] = [{ id: 'CP-009', name: 'Hoshino Gas' }];

function form() {
  const capture = vi.fn(() => of({ id: 'T-27-001' }));
  TestBed.configureTestingModule({
    providers: [{ provide: TradeApi, useValue: { capture, searchCounterparties: () => of([]) } }],
  });
  const c = TestBed.createComponent(TradeCaptureComponent).componentInstance;
  return { c, f: c.form, capture };
}

function fillValid(f: ReturnType<typeof form>['f']) {
  f.patchValue({ counterparty: 'Hoshino Gas', volumeMmbtu: 1_200_000, laycanStart: '2027-03-10', laycanEnd: '2027-03-20' });
}

describe('T17-Ex1 grading', () => {
  it('Step 1 · counterparty is required and volume must be greater than 0', () => {
    const { f } = form();
    fillValid(f);
    expect(f.valid).toBe(true);
    f.controls.counterparty.setValue('');
    expect(f.controls.counterparty.valid).toBe(false);
    f.controls.counterparty.setValue('Hoshino Gas');
    f.controls.volumeMmbtu.setValue(0);
    expect(f.controls.volumeMmbtu.valid).toBe(false);
    f.controls.volumeMmbtu.setValue(-5);
    expect(f.controls.volumeMmbtu.valid).toBe(false);
    f.controls.volumeMmbtu.setValue(1);
    expect(f.controls.volumeMmbtu.valid).toBe(true);
  });

  it('Step 2 · laycan start must be before the end, within 30 days (group validator)', () => {
    const { f } = form();
    fillValid(f);
    f.patchValue({ laycanStart: '2027-03-20', laycanEnd: '2027-03-10' });
    expect(f.errors?.['laycanOrder']).toBe(true);
    f.patchValue({ laycanStart: '2027-03-01', laycanEnd: '2027-04-01' });
    expect(f.errors?.['laycanTooLong']).toBe(true);
    f.patchValue({ laycanStart: '2027-03-01', laycanEnd: '2027-03-31' });
    expect(f.errors).toBeNull();
    f.patchValue({ laycanStart: '2027-03-09', laycanEnd: '2027-03-10' });
    expect(f.errors).toBeNull();
  });

  it('Step 3 · at least one pricing leg', () => {
    const { c, f } = form();
    fillValid(f);
    c.removeLeg(0);
    expect(c.pricingLegs.errors?.['minLegs']).toBe(true);
    expect(f.valid).toBe(false);
    c.addLeg();
    expect(f.valid).toBe(true);
  });

  it('Step 4 · an invalid form cannot submit; a valid one submits once', () => {
    const { c, f, capture } = form();
    c.submit();
    expect(capture).not.toHaveBeenCalled();
    fillValid(f);
    c.submit();
    expect(capture).toHaveBeenCalledTimes(1);
  });

  describe('typeahead', () => {
    beforeEach(() => vi.useFakeTimers());
    afterEach(() => vi.useRealTimers());

    it('Step 5 · typing fast sends only the last request (debounce 300 ms, skip repeats)', () => {
      const terms = new Subject<string>();
      const search = vi.fn((t: string) => of(HOSHINO.filter((c) => c.name.toLowerCase().includes(t.toLowerCase()))));
      counterpartySearch(terms, search).subscribe();
      terms.next('H');
      vi.advanceTimersByTime(100);
      terms.next('Ho');
      vi.advanceTimersByTime(100);
      terms.next('Hos');
      vi.advanceTimersByTime(300);
      expect(search).toHaveBeenCalledTimes(1);
      expect(search).toHaveBeenCalledWith('Hos');
      terms.next('Hos');
      vi.advanceTimersByTime(300);
      expect(search).toHaveBeenCalledTimes(1);
    });

    it('Step 6 · a slow old response never overwrites a newer one (switchMap)', () => {
      const terms = new Subject<string>();
      const slow = (t: string, ms: number): Observable<Counterparty[]> => timer(ms).pipe(map(() => [{ id: t, name: t }]));
      const search = (t: string) => slow(t, t === 'Ho' ? 3000 : 500);
      const seen: string[] = [];
      counterpartySearch(terms, search).subscribe((r) => seen.push(r[0]?.id ?? ''));
      terms.next('Ho');
      vi.advanceTimersByTime(400);
      terms.next('Hos');
      vi.advanceTimersByTime(5000);
      expect(seen).toEqual(['Hos']);
    });

    it('Step 7 · an API error retries twice, then shows an empty list instead of crashing', () => {
      const terms = new Subject<string>();
      let calls = 0;
      const failing = () =>
        new Observable<Counterparty[]>((sub) => {
          calls++;
          sub.error(new Error('500'));
        });
      const results: Counterparty[][] = [];
      let errored = false;
      counterpartySearch(terms, failing).subscribe({ next: (r) => results.push(r), error: () => (errored = true) });
      terms.next('Hos');
      vi.advanceTimersByTime(300);
      expect(calls).toBe(3);
      expect(results).toEqual([[]]);
      expect(errored).toBe(false);
      void throwError;
    });
  });
});
