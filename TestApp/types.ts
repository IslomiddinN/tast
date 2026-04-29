// types.ts
export type Currency = 'USDT' | 'TON' | 'BTC' | 'ETH';

export interface Asset {
  currency: Currency;
  balance: number;
  usdValue: number;
  change24h: number;
}

export interface Rates {
  USDT?: number;
  TON?: number;
  BTC?: number;
  ETH?: number;
}