import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { BlotterDupComponent } from '../blotter-dup';
import { clearHttpCache, interceptors } from '../interceptors';

// Shared setup for the T17-Ex2 grading tests.
export function setup() {
  clearHttpCache();
  TestBed.configureTestingModule({
    providers: [provideHttpClient(withInterceptors(interceptors)), provideHttpClientTesting()],
  });
  const fixture = TestBed.createComponent(BlotterDupComponent);
  fixture.detectChanges();
  return { fixture, c: fixture.componentInstance, http: TestBed.inject(HttpTestingController), el: fixture.nativeElement as HTMLElement };
}

