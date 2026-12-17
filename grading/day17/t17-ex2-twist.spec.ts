// T17-Ex2 step 5: the twist. Only graded once the trainer releases it (grading/targets.json "releasedTwists").
import { HttpTestingController } from '@angular/common/http/testing';
import { setup } from './t17-ex2.helpers';

describe('T17-Ex2 grading · twist', () => {
  it('Step 5 · twist: every Refresh fetches a fresh price (no cached /api/prices response)', () => {
    const { c, http } = setup();
    c.refresh();
    http.expectOne('/api/prices').flush({ hub: 'HH', priceUsdPerMmbtu: 3.24, at: 'first' });
    c.refresh();
    const again = http.match('/api/prices');
    expect(again.length).toBe(1);
    again[0].flush({ hub: 'HH', priceUsdPerMmbtu: 3.31, at: 'second' });
    expect(c.price()?.at).toBe('second');
    (http as HttpTestingController).verify();
  });
});
