import { AbstractControl, FormArray, ValidationErrors, ValidatorFn } from '@angular/forms';

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const MAX_LAYCAN_DAYS = 30;

/** Cross-field rule, so it lives on the FormGroup. Compares dates, not strings. */
export const laycanValidator: ValidatorFn = (group: AbstractControl): ValidationErrors | null => {
  const start = group.get('laycanStart')?.value as string | undefined;
  const end = group.get('laycanEnd')?.value as string | undefined;
  if (!start || !end) return null;
  const from = Date.parse(start);
  const to = Date.parse(end);
  if (Number.isNaN(from) || Number.isNaN(to)) return null;
  if (from >= to) return { laycanOrder: true };
  if ((to - from) / MS_PER_DAY > MAX_LAYCAN_DAYS) return { laycanTooLong: true };
  return null;
};

export function minLegs(min: number): ValidatorFn {
  return (array: AbstractControl): ValidationErrors | null =>
    array instanceof FormArray && array.length < min ? { minLegs: true } : null;
}
