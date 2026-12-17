import { Cargo, CargoEvent, CargoStatus } from './models';

type Json = Record<string, unknown>;

const CARGO_STATUSES: readonly CargoStatus[] = ['Scheduled', 'Loading', 'AtSea', 'Discharging', 'Closed'];

function isObject(value: unknown): value is Json {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isIsoDate(value: unknown): value is string {
  return typeof value === 'string' && !Number.isNaN(Date.parse(value));
}

function requireField<T>(obj: Json, field: string, check: (v: unknown) => v is T, expected: string): T {
  const value = obj[field];
  if (!check(value)) {
    throw new Error(`Invalid cargo event: "${field}" must be ${expected}, got ${JSON.stringify(value)}`);
  }
  return value;
}

const isNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isString = (v: unknown): v is string => typeof v === 'string' && v.length > 0;

export function isCargo(value: unknown): value is Cargo {
  if (!isObject(value)) return false;
  const vessel = value['vessel'];
  return (
    isString(value['id']) &&
    isObject(vessel) &&
    isString(vessel['name']) &&
    isString(vessel['imo']) &&
    CARGO_STATUSES.includes(value['status'] as CargoStatus) &&
    isIsoDate(value['eta']) &&
    isIsoDate(value['norTenderedAt']) &&
    isNumber(value['laytimeAllowedHours'])
  );
}

export function parseEvent(value: unknown): CargoEvent {
  if (!isObject(value)) throw new Error('Invalid cargo event: not an object');
  const at = requireField(value, 'at', isIsoDate, 'an ISO date');
  switch (value['type']) {
    case 'Loaded':
      return { type: 'Loaded', at, volumeMmbtu: requireField(value, 'volumeMmbtu', isNumber, 'a number') };
    case 'Delayed':
      return {
        type: 'Delayed',
        at,
        hours: requireField(value, 'hours', isNumber, 'a number'),
        reason: requireField(value, 'reason', isString, 'a non-empty string'),
      };
    case 'Discharged':
      return { type: 'Discharged', at, volumeMmbtu: requireField(value, 'volumeMmbtu', isNumber, 'a number') };
    case 'Invoiced':
      return {
        type: 'Invoiced',
        at,
        invoiceId: requireField(value, 'invoiceId', isString, 'a non-empty string'),
        amountUsd: requireField(value, 'amountUsd', isNumber, 'a number'),
      };
    default:
      throw new Error(`Invalid cargo event: unknown "type" ${JSON.stringify(value['type'])}`);
  }
}
