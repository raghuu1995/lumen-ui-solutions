// Stretch tests for T16-Ex1. Reported, but they do not decide pass or fail.
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { HighlightLateDirective } from '../lumen/highlight-late.directive';

@Component({
  imports: [HighlightLateDirective],
  template: `
    <p id="late" appHighlightLate="2026-03-10T08:00:00Z" eta="2026-03-10T06:00:00Z">late</p>
    <p id="early" appHighlightLate="2026-03-09T14:00:00Z" eta="2026-03-10T06:00:00Z">early</p>
  `,
})
class Host {}

describe('T16-Ex1 grading · stretch', () => {
  it('S1 HighlightLateDirective marks only events later than the ETA', () => {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('#late')?.classList.contains('late')).toBe(true);
    expect(el.querySelector('#early')?.classList.contains('late')).toBe(false);
  });
});
