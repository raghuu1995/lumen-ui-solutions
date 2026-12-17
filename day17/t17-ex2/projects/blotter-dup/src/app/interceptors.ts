import { HttpInterceptorFn, HttpResponse } from '@angular/common/http';
import { of, tap } from 'rxjs';

const cache = new Map<string, HttpResponse<unknown>>();

// FIX step 5 (twist): prices change all the time, so they must never come from a cache.
const NEVER_CACHE = ['/api/prices'];

export const cacheInterceptor: HttpInterceptorFn = (req, next) => {
  if (req.method !== 'GET' || NEVER_CACHE.some((p) => req.url.startsWith(p))) return next(req);
  const hit = cache.get(req.urlWithParams);
  if (hit) return of(hit.clone());
  return next(req).pipe(
    tap((event) => {
      if (event instanceof HttpResponse) cache.set(req.urlWithParams, event.clone());
    }),
  );
};

export function clearHttpCache(): void {
  cache.clear();
}

export const interceptors: HttpInterceptorFn[] = [cacheInterceptor];
