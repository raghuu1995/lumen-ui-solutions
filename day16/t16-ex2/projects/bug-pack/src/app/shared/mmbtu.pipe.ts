import { Pipe, PipeTransform } from '@angular/core';

// FIX B04: pure (the default). The output depends only on the input value.
@Pipe({ name: 'mmbtu' })
export class MmbtuPipe implements PipeTransform {
  transform(value: number): string {
    return `${value.toLocaleString('en-US')} MMBtu`;
  }
}
