export interface Hedge {
  cargoId: string;
  lots: number;
  lotSizeMmbtu: number;
  exposureMmbtu: number;
}

export interface Fill {
  fillId: string;
  lots: number;
}

export function lotsForFullHedge(exposureMmbtu: number, lotSizeMmbtu: number): number {
  return Math.round(exposureMmbtu / lotSizeMmbtu);
}

export function hedgeRatio(lots: number, lotSizeMmbtu: number, exposureMmbtu: number): number {
  return (lots * lotSizeMmbtu) / exposureMmbtu;
}

export function formatPct(ratio: number): string {
  return `${(ratio * 100).toFixed(1)}%`;
}

export function missingLots(exposureMmbtu: number, lotSizeMmbtu: number, bookedLots: number): number {
  return Math.max(0, lotsForFullHedge(exposureMmbtu, lotSizeMmbtu) - bookedLots);
}

export function bookedLots(fills: Fill[]): number {
  const byFill = new Map<string, number>();
  for (const f of fills) if (!byFill.has(f.fillId)) byFill.set(f.fillId, f.lots);
  return [...byFill.values()].reduce((sum, lots) => sum + lots, 0);
}

const isPositive = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0;

export function parseHedge(value: unknown): Hedge {
  if (typeof value !== 'object' || value === null) throw new Error('Hedge must be an object');
  const o = value as Record<string, unknown>;
  if (typeof o['cargoId'] !== 'string' || o['cargoId'] === '') throw new Error('Hedge "cargoId" must be a non-empty string');
  for (const field of ['lots', 'lotSizeMmbtu', 'exposureMmbtu'] as const) {
    if (!isPositive(o[field])) throw new Error(`Hedge "${field}" must be a positive number, got ${JSON.stringify(o[field])}`);
  }
  return { cargoId: o['cargoId'], lots: o['lots'] as number, lotSizeMmbtu: o['lotSizeMmbtu'] as number, exposureMmbtu: o['exposureMmbtu'] as number };
}
