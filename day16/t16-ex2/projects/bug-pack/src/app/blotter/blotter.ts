import { Component, DestroyRef, OnInit, computed, effect, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { interval } from 'rxjs';
import { switchMap } from 'rxjs/operators';
import { BlotterTrade } from '../shared/models';
import { BLOTTER_TRADES } from '../shared/fixtures';
import { MmbtuPipe } from '../shared/mmbtu.pipe';
import { PriceApi } from '../shared/price.api';
import { SelectionService } from '../shared/selection.service';

@Component({
  selector: 'app-blotter',
  imports: [MmbtuPipe],
  // FIX B03: no component-level provider; SelectionService comes from root.
  templateUrl: './blotter.html',
  styleUrl: './blotter.css',
})
export class BlotterComponent implements OnInit {
  private readonly selection = inject(SelectionService);
  private readonly prices = inject(PriceApi);
  private readonly destroyRef = inject(DestroyRef);

  readonly trades = signal<BlotterTrade[]>(BLOTTER_TRADES);
  readonly tradeCount = computed(() => this.trades().length);
  readonly lastViewed = signal<string | null>(null);
  readonly latestPrice = signal<number | null>(null);

  // FIX B02: computed only derives; the side effect moves to an effect().
  readonly visibleTrades = computed(() => this.trades());

  // FIX B06: start from 0 and keep the types; no `any`.
  readonly totalQty = computed(() => this.trades().reduce((sum, t) => sum + t.quantityMmbtu, 0));

  constructor() {
    effect(() => this.lastViewed.set(this.visibleTrades()[0]?.id ?? null));
  }

  ngOnInit(): void {
    // FIX B09: end the subscription when the component is destroyed.
    interval(5000)
      .pipe(
        switchMap(() => this.prices.latest()),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((p) => this.latestPrice.set(p));
  }

  select(id: string): void {
    this.selection.selectedId.set(id);
  }

  reverse(): void {
    this.trades.update((list) => [...list].reverse());
  }
}
