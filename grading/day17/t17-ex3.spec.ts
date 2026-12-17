// Hidden grading tests for T17-Ex3 (mega case: capture and blotter tab). One test per TODO step.
// Copied into projects/capture/src/app/__grading__/ by grading/run.sh.
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import day17 from '../../../../../shared/data/day17-new-trades.json';
import { TradeStore } from '../blotter/trade-store';
import { authInterceptor, errorInterceptor } from '../interceptors';
import { BlotterTrade, IncomingTrade } from '../models';

const existing = day17.existing as BlotterTrade[];
const incoming = day17.incoming as IncomingTrade[];

function http() {
  TestBed.configureTestingModule({
    providers: [provideHttpClient(withInterceptors([authInterceptor, errorInterceptor])), provideHttpClientTesting()],
  });
  return { client: TestBed.inject(HttpClient), ctrl: TestBed.inject(HttpTestingController) };
}

function store() {
  const s = TestBed.inject(TradeStore);
  s.load(structuredClone(existing));
  return { s, result: s.applyIncoming(structuredClone(incoming)) };
}

describe('T17-Ex3 grading', () => {
  it('Step 1 · the auth interceptor sends Authorization: Bearer dummy-token', () => {
    const { client, ctrl } = http();
    client.get('/api/trades').subscribe();
    const req = ctrl.expectOne('/api/trades');
    expect(req.request.headers.get('Authorization')).toBe('Bearer dummy-token');
    req.flush([]);
  });

  it('Step 2 · the error interceptor turns a 500 into "Request failed (500): /api/trades"', () => {
    const { client, ctrl } = http();
    let message = '';
    client.post('/api/trades', {}).subscribe({ error: (e: unknown) => (message = e instanceof Error ? e.message : String(e)) });
    ctrl.expectOne('/api/trades').flush({ error: 'boom' }, { status: 500, statusText: 'Server Error' });
    expect(message).toBe('Request failed (500): /api/trades');
  });

  it('Step 3 · the three new trades are accepted (version 1)', () => {
    const { s, result } = store();
    expect(result.accepted).toEqual(['N-1', 'N-2', 'N-3']);
    for (const id of ['T-26-036', 'T-26-037', 'T-26-038']) {
      expect(s.trades().find((t) => t.id === id)?.version).toBe(1);
    }
  });

  it('Step 4 · the duplicate N-4 is rejected with a clear message naming the broker fill', () => {
    const { s, result } = store();
    expect(result.rejected.map((r) => r.ref)).toEqual(['N-4']);
    expect(result.rejected[0].reason).toMatch(/duplicate/i);
    expect(result.rejected[0].reason).toContain('F-960');
    expect(s.trades().some((t) => t.id === 'T-26-039')).toBe(false);
  });

  it('Step 5 · the amendment N-5 keeps trade ID T-26-032, bumps the version and adds no row', () => {
    const { s, result } = store();
    expect(result.amended).toEqual(['N-5']);
    const amended = s.trades().filter((t) => t.id === 'T-26-032');
    expect(amended.length).toBe(1);
    expect(amended[0].version).toBe(2);
    expect(amended[0].volumeMmbtu).toBe(1_250_000);
    expect(s.trades().length).toBe(6);
  });
});
