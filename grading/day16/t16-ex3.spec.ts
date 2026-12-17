// Hidden grading tests for T16-Ex3 (mega case, UI shell tab).
// Copied into projects/starter/src/app/__grading__/ by grading/run.sh.
import { Type } from '@angular/core';
import { Route } from '@angular/router';
import { routes } from '../app.routes';

function lazyRoutes(list: Route[]): Route[] {
  return list.flatMap((r) => [
    ...(typeof r.loadComponent === 'function' || typeof r.loadChildren === 'function' ? [r] : []),
    ...lazyRoutes(r.children ?? []),
  ]);
}

describe('T16-Ex3 grading', () => {
  it('M1 the shell has at least one lazy route (loadComponent or loadChildren)', () => {
    expect(lazyRoutes(routes).length).toBeGreaterThan(0);
  });

  it('M2 the lazy route resolves to a component or routes', async () => {
    const route = lazyRoutes(routes)[0];
    const loaded = route.loadComponent ? await route.loadComponent() : await route.loadChildren!();
    expect(loaded).toBeTruthy();
    void (loaded as Type<unknown> | Route[]);
  });
});
