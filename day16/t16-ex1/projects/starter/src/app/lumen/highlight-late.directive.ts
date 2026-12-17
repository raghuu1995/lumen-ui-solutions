import { Directive, computed, input } from '@angular/core';

@Directive({
  selector: '[appHighlightLate]',
  host: { '[class.late]': 'isLate()' },
})
export class HighlightLateDirective {
  readonly appHighlightLate = input.required<string>();
  readonly eta = input.required<string>();
  readonly isLate = computed(() => Date.parse(this.appHighlightLate()) > Date.parse(this.eta()));
}
