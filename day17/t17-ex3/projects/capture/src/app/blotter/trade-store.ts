import { Injectable, signal } from '@angular/core';
import { ApplyResult, BlotterTrade, IncomingTrade } from '../models';

/**
 * Duplicate = same broker fill ID as a trade already on the blotter (and not an amendment).
 * The server must repeat this check from Day 18: a client-side check alone is not enough.
 */
@Injectable({ providedIn: 'root' })
export class TradeStore {
  readonly trades = signal<BlotterTrade[]>([]);

  load(existing: BlotterTrade[]): void {
    this.trades.set(existing);
  }

  applyIncoming(incoming: IncomingTrade[]): ApplyResult {
    const result: ApplyResult = { accepted: [], amended: [], rejected: [] };
    for (const t of incoming) {
      const { ref, amends, ...trade } = t;
      const list = this.trades();

      if (amends) {
        const current = list.find((x) => x.id === amends);
        if (!current) {
          result.rejected.push({ ref, reason: `Amendment of unknown trade ${amends}` });
          continue;
        }
        this.trades.set(list.map((x) => (x.id === amends ? { ...trade, id: amends, version: current.version + 1 } : x)));
        result.amended.push(ref);
        continue;
      }

      const duplicate = list.find((x) => x.brokerFillId === trade.brokerFillId);
      if (duplicate) {
        result.rejected.push({ ref, reason: `Duplicate of ${duplicate.id} (broker fill ${trade.brokerFillId})` });
        continue;
      }

      this.trades.set([...list, { ...trade, version: 1 }]);
      result.accepted.push(ref);
    }
    return result;
  }
}
