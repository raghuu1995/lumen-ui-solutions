import { Component, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { toSignal } from '@angular/core/rxjs-interop';
import { map } from 'rxjs/operators';
import { CargoSnapshot } from '../lumen/models';
import { isCargo, parseEvent } from '../lumen/guards';
import { CargoCardComponent } from '../lumen/cargo-card/cargo-card';

// Shared models only: no local copies of Trade, Hedge, Cargo or CargoEvent here.
@Component({
  selector: 'app-slice',
  imports: [CargoCardComponent],
  template: `
    @if (snapshot(); as s) {
      <app-cargo-card [snapshot]="s" />
    } @else {
      <p>Loading cargo…</p>
    }
  `,
})
export class Slice {
  private readonly http = inject(HttpClient);

  readonly snapshot = toSignal(
    this.http.get<unknown>('data/met-26-031.json').pipe(map((raw) => toSnapshot(raw))),
  );
}

function toSnapshot(raw: unknown): CargoSnapshot {
  const data = raw as { trade: CargoSnapshot['trade']; hedge: CargoSnapshot['hedge']; cargo: unknown; events: unknown[] };
  if (!isCargo(data.cargo)) throw new Error('Cargo payload failed validation');
  return { trade: data.trade, hedge: data.hedge, cargo: data.cargo, events: data.events.map(parseEvent) };
}
