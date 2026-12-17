export type TradeStatus = 'New' | 'Approved' | 'Cancelled';
export type CargoStatus = 'Scheduled' | 'Loading' | 'AtSea' | 'Discharging' | 'Closed';

export interface Trade {
  id: string;
  cargoId: string;
  counterparty: string;
  buyPriceUsdPerBbl: number;
  sellPriceUsdPerBbl: number;
  volumeMmbtu: number;
  status: TradeStatus;
}

export interface Hedge {
  id: string;
  cargoId: string;
  instrument: string;
  lots: number;
  lotSizeMmbtu: number;
  exposureMmbtu: number;
  resultUsdPerBbl: number;
}

export interface Vessel {
  name: string;
  imo: string;
}

export interface Cargo {
  id: string;
  vessel: Vessel;
  status: CargoStatus;
  eta: string;
  norTenderedAt: string;
  laytimeAllowedHours: number;
}

interface EventBase {
  at: string;
}
export interface LoadedEvent extends EventBase {
  type: 'Loaded';
  volumeMmbtu: number;
}
export interface DelayedEvent extends EventBase {
  type: 'Delayed';
  hours: number;
  reason: string;
}
export interface DischargedEvent extends EventBase {
  type: 'Discharged';
  volumeMmbtu: number;
}
export interface InvoicedEvent extends EventBase {
  type: 'Invoiced';
  invoiceId: string;
  amountUsd: number;
}

/** Discriminated union: switch on the literal `type` field. */
export type CargoEvent = LoadedEvent | DelayedEvent | DischargedEvent | InvoicedEvent;

export interface CargoSnapshot {
  trade: Trade;
  hedge: Hedge;
  cargo: Cargo;
  events: CargoEvent[];
}
