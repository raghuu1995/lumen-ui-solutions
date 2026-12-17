import { Injectable, signal } from '@angular/core';

// FIX B03: one instance for the whole app, so the selection survives navigation.
@Injectable({ providedIn: 'root' })
export class SelectionService {
  readonly selectedId = signal<string | null>(null);
}
