import { Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { CargoApi } from '../shared/cargo.api';
import { daysBetween } from '../shared/dates';
import { SelectionService } from '../shared/selection.service';

@Component({
  selector: 'app-cargo-detail',
  // FIX B03: no component-level provider.
  templateUrl: './cargo-detail.html',
})
export class CargoDetailComponent {
  private readonly api = inject(CargoApi);
  readonly selection = inject(SelectionService);

  readonly cargo = toSignal(this.api.load('MET-26-031'));
  // FIX B07: the cargo is undefined until the API answers; no non-null assertion.
  readonly vesselName = computed(() => this.cargo()?.vessel.name ?? 'Loading…');
  readonly daysAtSea = computed(() => {
    const c = this.cargo();
    return c ? daysBetween(c.loadedAt, c.arrivedAt) : null;
  });
  readonly hasEvents = computed(() => (this.cargo()?.events.length ?? 0) > 0);
}
