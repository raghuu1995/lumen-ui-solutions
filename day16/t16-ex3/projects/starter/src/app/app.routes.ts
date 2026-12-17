import { Routes } from '@angular/router';
import { Home } from './home/home';

export const routes: Routes = [
  { path: '', component: Home },
  // Lazy: the slice is its own chunk, loaded only when the route is visited.
  { path: 'slice', loadComponent: () => import('./slice/slice').then((m) => m.Slice) },
];
