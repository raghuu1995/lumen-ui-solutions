import { Component, computed, effect, input } from '@angular/core';
import { DatePipe } from '@angular/common';
import { CargoSnapshot } from '../models';
import { UsdPerBblPipe } from '../usd-per-bbl.pipe';
import { HighlightLateDirective } from '../highlight-late.directive';

const MS_PER_HOUR = 1000 * 60 * 60;

@Component({
  selector: 'app-cargo-card',
  imports: [UsdPerBblPipe, HighlightLateDirective, DatePipe],
  templateUrl: './cargo-card.html',
  styles: `.late { border: 2px solid #c62828; }`,
})
export class CargoCardComponent {
  readonly snapshot = input.required<CargoSnapshot>();

  /** Laytime allowed minus hours from NOR tendered to discharge (or to the last event if not discharged). */
  readonly laytimeRemainingHours = computed(() => {
    const { cargo, events } = this.snapshot();
    const discharged = events.find((e) => e.type === 'Discharged');
    const until = discharged?.at ?? events[events.length - 1]?.at ?? cargo.norTenderedAt;
    const used = (Date.parse(until) - Date.parse(cargo.norTenderedAt)) / MS_PER_HOUR;
    return cargo.laytimeAllowedHours - used;
  });

  /** Sale minus purchase price, plus the hedge result, all in USD/bbl. */
  readonly pnlPerBbl = computed(() => {
    const { trade, hedge } = this.snapshot();
    return trade.sellPriceUsdPerBbl - trade.buyPriceUsdPerBbl + hedge.resultUsdPerBbl;
  });

  constructor() {
    effect(() => console.log(`Cargo ${this.snapshot().cargo.id} status: ${this.snapshot().cargo.status}`));
  }
}
