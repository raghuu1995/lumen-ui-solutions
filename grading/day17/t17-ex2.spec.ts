// Hidden grading tests for T17-Ex2 (blotter shows duplicate trades), steps 1-4.
// Copied into projects/blotter-dup/src/app/__grading__/ by grading/run.sh.
import { setup } from './t17-ex2.helpers';

const quote = (p: number, at: string) => ({ hub: 'HH', priceUsdPerMmbtu: p, at });

describe('T17-Ex2 grading', () => {
  it('Step 1 · a double-click on Capture sends one POST', () => {
    const { c, http } = setup();
    c.capture();
    c.capture();
    const posts = http.match((r) => r.method === 'POST' && r.url === '/api/trades');
    expect(posts.length).toBe(1);
    posts[0].flush({ id: 'T-27-014', counterparty: 'Hoshino Gas', volumeMmbtu: 1_200_000, priceUsdPerMmbtu: 9.7 });
    expect(c.rows().length).toBe(1);
  });

  it('Step 2 · the Capture button is disabled while a capture is pending', () => {
    const { fixture, c, http, el } = setup();
    c.capture();
    fixture.detectChanges();
    expect((el.querySelector('button.capture') as HTMLButtonElement).disabled).toBe(true);
    http.expectOne((r) => r.method === 'POST').flush({ id: 'T-27-014', counterparty: 'Hoshino Gas', volumeMmbtu: 1, priceUsdPerMmbtu: 1 });
    fixture.detectChanges();
    expect(c.pending()).toBe(false);
    expect((el.querySelector('button.capture') as HTMLButtonElement).disabled).toBe(false);
  });

  it('Step 3 · each capture sends a non-empty Idempotency-Key header', () => {
    const { c, http } = setup();
    c.capture();
    const req = http.expectOne((r) => r.method === 'POST');
    expect(req.request.headers.get('Idempotency-Key')?.length ?? 0).toBeGreaterThan(0);
    req.flush({ id: 'T-27-014', counterparty: 'x', volumeMmbtu: 1, priceUsdPerMmbtu: 1 });
  });

  it('Step 4 · only the latest refresh updates the price, even if an older response arrives last', () => {
    const { c, http } = setup();
    c.refresh();
    const first = http.expectOne('/api/prices');
    c.refresh();
    const reqs = http.match('/api/prices');
    const second = reqs[reqs.length - 1];
    expect(first.cancelled || second !== first).toBe(true);
    second.flush(quote(3.31, 'newer'));
    if (!first.cancelled) first.flush(quote(3.24, 'older'));
    expect(c.price()?.at).toBe('newer');
  });
});
