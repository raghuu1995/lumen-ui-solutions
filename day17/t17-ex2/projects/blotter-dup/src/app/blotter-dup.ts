import { HttpClient } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { Subject } from 'rxjs';
import { exhaustMap, finalize, switchMap } from 'rxjs/operators';
import { CapturedTrade, PriceQuote } from './dup.models';

const DRAFT = { counterparty: 'Hoshino Gas', volumeMmbtu: 1_200_000, priceUsdPerMmbtu: 9.7 };

@Component({
  selector: 'app-blotter-dup',
  imports: [DecimalPipe],
  template: `
    <h2>Blotter</h2>
    <p class="price">HH: {{ price()?.priceUsdPerMmbtu ?? '–' }} <small>{{ price()?.at }}</small></p>
    <!-- FIX step 2: no second click while a capture is in flight -->
    <button type="button" class="capture" [disabled]="pending()" (click)="capture()">Capture</button>
    <button type="button" class="refresh" (click)="refresh()">Refresh price</button>
    <table>
      <tbody>
        @for (t of rows(); track t.id) {
          <tr><td>{{ t.id }}</td><td>{{ t.counterparty }}</td><td class="num">{{ t.volumeMmbtu | number }}</td></tr>
        }
      </tbody>
    </table>
  `,
})
export class BlotterDupComponent {
  private readonly http = inject(HttpClient);

  readonly rows = signal<CapturedTrade[]>([]);
  readonly price = signal<PriceQuote | null>(null);
  readonly pending = signal(false);

  private readonly captureClicks = new Subject<void>();
  private readonly refreshClicks = new Subject<void>();

  constructor() {
    // FIX step 1: exhaustMap ignores clicks while a capture is in flight.
    // FIX step 3: an idempotency key lets the server return the first result for a retried POST.
    this.captureClicks
      .pipe(
        exhaustMap(() =>
          this.http
            .post<CapturedTrade>('/api/trades', DRAFT, { headers: { 'Idempotency-Key': crypto.randomUUID() } })
            .pipe(finalize(() => this.pending.set(false))),
        ),
      )
      .subscribe((t) => this.rows.update((r) => [...r, t]));

    // FIX step 4: switchMap cancels the older request, so an old price can never win.
    this.refreshClicks.pipe(switchMap(() => this.http.get<PriceQuote>('/api/prices'))).subscribe((p) => this.price.set(p));
  }

  capture(): void {
    if (this.pending()) return;
    this.pending.set(true);
    this.captureClicks.next();
  }

  refresh(): void {
    this.refreshClicks.next();
  }
}
