// Hidden grading tests for T16-Ex2 (find the bug). One test per planted bug.
// Copied into projects/bug-pack/src/app/__grading__/ by grading/run.sh.
// B01 and B05 need the blotter to render, so they also fail while B02 is unfixed.
// B08 needs the cargo detail to render, so it also fails while B07 is unfixed.
import { TestBed } from '@angular/core/testing';
import { Subject, of } from 'rxjs';
import { vi } from 'vitest';
import { BlotterComponent } from '../blotter/blotter';
import { CargoDetailComponent } from '../cargo-detail/cargo-detail';
import { CargoApi } from '../shared/cargo.api';
import { daysBetween } from '../shared/dates';
import { CARGO_MET_26_031 } from '../shared/fixtures';
import { MmbtuPipe } from '../shared/mmbtu.pipe';
import { CargoView } from '../shared/models';
import { PriceApi } from '../shared/price.api';
import { SelectionService } from '../shared/selection.service';

const text = (el: Element | null) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();

function blotter() {
  const fixture = TestBed.createComponent(BlotterComponent);
  fixture.detectChanges();
  return { fixture, el: fixture.nativeElement as HTMLElement };
}

function cargoDetail(source: Subject<CargoView>) {
  TestBed.overrideProvider(CargoApi, { useValue: { load: () => source.asObservable() } });
  const fixture = TestBed.createComponent(CargoDetailComponent);
  return { fixture, el: fixture.nativeElement as HTMLElement };
}

describe('T16-Ex2 grading', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [{ provide: PriceApi, useValue: { latest: () => of(3.25) } }],
    });
  });

  it('B01 trade count shows a number (signal invoked in the template)', () => {
    const { el } = blotter();
    expect(text(el.querySelector('.count'))).toBe('Trades: 5');
  });

  it('B02 blotter renders its rows without writing a signal inside computed (NG0600)', () => {
    const { el } = blotter();
    expect(el.querySelectorAll('tbody tr').length).toBe(5);
  });

  it('B03 SelectionService is one root instance shared by blotter and cargo detail', () => {
    TestBed.overrideProvider(CargoApi, { useValue: { load: () => new Subject<CargoView>().asObservable() } });
    const fromBlotter = TestBed.createComponent(BlotterComponent).debugElement.injector.get(SelectionService);
    const fromDetail = TestBed.createComponent(CargoDetailComponent).debugElement.injector.get(SelectionService);
    const root = TestBed.inject(SelectionService);
    expect(fromBlotter).toBe(root);
    expect(fromDetail).toBe(root);
  });

  it('B04 mmbtu pipe is pure and formats with thousands separators', () => {
    const def = (MmbtuPipe as unknown as { ɵpipe: { pure: boolean } }).ɵpipe;
    expect(def.pure).toBe(true);
    expect(new MmbtuPipe().transform(4312500)).toBe('4,312,500 MMBtu');
  });

  it('B05 @for tracks by trade id, so a note stays with its trade after reverse', () => {
    const { fixture, el } = blotter();
    const firstRow = el.querySelector('tbody tr') as HTMLElement;
    const firstId = firstRow.getAttribute('data-id');
    (firstRow.querySelector('input.note') as HTMLInputElement).value = 'check confirm';
    (el.querySelector('button.reverse') as HTMLButtonElement).click();
    fixture.detectChanges();
    const sameTrade = el.querySelector(`tbody tr[data-id="${firstId}"]`) as HTMLElement;
    expect((sameTrade.querySelector('input.note') as HTMLInputElement).value).toBe('check confirm');
    expect(el.querySelector('tbody tr')?.getAttribute('data-id')).not.toBe(firstId);
  });

  it('B06 total quantity is a number, not a string', () => {
    const fixture = TestBed.createComponent(BlotterComponent);
    const total = fixture.componentInstance.totalQty();
    expect(typeof total).toBe('number');
    expect(total).toBe(4312500);
  });

  it('B07 cargo detail renders before the data arrives (no non-null assertion crash)', () => {
    const source = new Subject<CargoView>();
    const { fixture, el } = cargoDetail(source);
    expect(() => fixture.detectChanges()).not.toThrow();
    source.next(CARGO_MET_26_031);
    fixture.detectChanges();
    expect(text(el.querySelector('h2'))).toContain('Meridian Spirit');
  });

  it('B08 events are listed when the cargo has events', () => {
    const source = new Subject<CargoView>();
    const { fixture, el } = cargoDetail(source);
    fixture.detectChanges();
    source.next(CARGO_MET_26_031);
    fixture.detectChanges();
    expect(el.querySelectorAll('.events li').length).toBe(4);
    expect(el.querySelector('.no-events')).toBeNull();
  });

  it('B09 the price poll stops when the blotter is destroyed', () => {
    vi.useFakeTimers();
    try {
      const latest = vi.fn(() => of(3.25));
      TestBed.overrideProvider(PriceApi, { useValue: { latest } });
      const fixture = TestBed.createComponent(BlotterComponent);
      try {
        fixture.detectChanges();
      } catch {
        // a template error from another bug must not hide this one
      }
      vi.advanceTimersByTime(10_000);
      const callsWhileOpen = latest.mock.calls.length;
      fixture.destroy();
      vi.advanceTimersByTime(20_000);
      expect(callsWhileOpen).toBeGreaterThan(0);
      // after destroy, no more polls
      expect(latest.mock.calls.length - callsWhileOpen).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it('B10 daysBetween returns days, not hours', () => {
    expect(daysBetween('2026-02-19T00:00:00Z', '2026-03-11T00:00:00Z')).toBe(20);
  });
});
