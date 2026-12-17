import { Pipe, PipeTransform } from '@angular/core';

@Pipe({ name: 'usdPerBbl' })
export class UsdPerBblPipe implements PipeTransform {
  transform(value: number | null | undefined): string {
    if (value === null || value === undefined || Number.isNaN(value)) return '–';
    const sign = value < 0 ? '-' : '';
    return `${sign}$${Math.abs(value).toFixed(2)}/bbl`;
  }
}
