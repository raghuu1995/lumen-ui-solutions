const requireAmount = (value, name) => {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw new TypeError(`${name} must be a finite number >= 0, got ${JSON.stringify(value)}`);
  }
  return value;
};

/** @param {number} loadedMmbtu @param {number} ratePctPerDay @param {number} days @returns {number} */
export function expectedBoilOff(loadedMmbtu, ratePctPerDay, days) {
  requireAmount(loadedMmbtu, 'loadedMmbtu');
  requireAmount(ratePctPerDay, 'ratePctPerDay');
  requireAmount(days, 'days');
  return Math.round(loadedMmbtu * (ratePctPerDay / 100) * days);
}

/** @param {number} expected @param {number} actual @returns {{variance: number, pct: number}} */
export function variance(expected, actual) {
  requireAmount(expected, 'expected');
  requireAmount(actual, 'actual');
  const diff = actual - expected;
  return { variance: diff, pct: expected === 0 ? 0 : Math.round((diff / expected) * 10_000) / 100 };
}

/** @param {number} value @returns {string} */
export function formatMmbtu(value) {
  requireAmount(value, 'value');
  return `${value.toLocaleString('en-US', { maximumFractionDigits: 0 })} MMBtu`;
}

/** @param {number} expected @param {number} actual @param {number} [tolerancePct] @returns {'OK' | 'INVESTIGATE'} */
export function flagCargo(expected, actual, tolerancePct = 5) {
  requireAmount(tolerancePct, 'tolerancePct');
  return Math.abs(variance(expected, actual).pct) <= tolerancePct ? 'OK' : 'INVESTIGATE';
}
