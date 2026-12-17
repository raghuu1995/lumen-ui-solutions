import { Component, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormArray, FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Subject } from 'rxjs';
import { TradeApi } from '../api/trade.api';
import { BlotterTrade, TradeDraft } from '../models';
import { counterpartySearch } from './counterparty-search';
import { laycanValidator, minLegs } from './laycan.validator';

@Component({
  selector: 'app-trade-capture',
  imports: [ReactiveFormsModule],
  templateUrl: './trade-capture.html',
})
export class TradeCaptureComponent {
  private readonly fb = inject(FormBuilder);
  private readonly api = inject(TradeApi);

  readonly form = this.fb.nonNullable.group(
    {
      counterparty: ['', Validators.required],
      // Validators.min(1) because min is inclusive and volume must be > 0
      volumeMmbtu: [0, [Validators.required, Validators.min(1)]],
      laycanStart: ['', Validators.required],
      laycanEnd: ['', Validators.required],
      pricingLegs: this.fb.array([this.newLeg()], minLegs(1)),
    },
    { validators: laycanValidator },
  );

  readonly terms = new Subject<string>();
  readonly suggestions = toSignal(counterpartySearch(this.terms, (t) => this.api.searchCounterparties(t)), {
    initialValue: [],
  });
  readonly lastCaptured = signal<BlotterTrade | null>(null);

  get pricingLegs(): FormArray {
    return this.form.controls.pricingLegs;
  }

  newLeg() {
    return this.fb.nonNullable.group({ indexName: ['HH', Validators.required], premiumUsdPerMmbtu: [0] });
  }

  addLeg(): void {
    this.pricingLegs.push(this.newLeg());
  }

  removeLeg(i: number): void {
    this.pricingLegs.removeAt(i);
  }

  submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.api.capture(this.form.getRawValue() as TradeDraft).subscribe((t) => this.lastCaptured.set(t));
  }
}
