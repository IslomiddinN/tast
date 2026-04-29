import AsyncStorage from '@react-native-async-storage/async-storage';

export type RateMap = Record<string, number>;

export type RatesSnapshot = {
  rates: RateMap;
  updatedAt: string | null;
  source: 'live' | 'cache' | 'fallback';
};

const CACHE_KEY = 'rates.latest.v1';
const FIAT_API = 'https://open.er-api.com/v6/latest/USD';
const CRYPTO_IDS: Record<string, string> = {
  USDT: 'tether',
  USDC: 'usd-coin',
  TON: 'toncoin',
  BTC: 'bitcoin',
  ETH: 'ethereum',
  BNB: 'binancecoin',
  XRP: 'ripple',
  ADA: 'cardano',
  DOGE: 'dogecoin',
  SOL: 'solana',
  TRX: 'tron',
};

export const FALLBACK_RATES_RUB: RateMap = {
  RUB: 1,
  USD: 92,
  EUR: 99,
  KZT: 0.2,
  TRY: 2.85,
  AED: 25,
  CNY: 12.7,
  TJS: 8.4,
  USDT: 92,
  USDC: 92,
  TON: 290,
  BTC: 8_800_000,
  ETH: 295_000,
  BNB: 55_000,
  XRP: 205,
  ADA: 65,
  DOGE: 15,
  SOL: 13_500,
  TRX: 23,
};

let memorySnapshot: RatesSnapshot | null = null;

function isFresh(snapshot: RatesSnapshot, maxAgeMs = 5 * 60_000) {
  if (!snapshot.updatedAt) return false;
  return Date.now() - new Date(snapshot.updatedAt).getTime() < maxAgeMs;
}

async function fetchJson<T>(url: string, timeoutMs = 10_000): Promise<T> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    return await response.json();
  } finally {
    clearTimeout(timeout);
  }
}

function fiatToRubRates(conversionRates: RateMap | undefined): RateMap {
  if (!conversionRates || typeof conversionRates !== 'object') {
    throw new Error('Ответ фиатного API не содержит курсов');
  }

  const usdToRub = conversionRates.RUB;
  if (!Number.isFinite(usdToRub) || usdToRub <= 0) {
    throw new Error('В ответе фиатного API отсутствует курс RUB');
  }

  const rates: RateMap = { RUB: 1, USD: usdToRub };

  Object.entries(conversionRates).forEach(([code, usdToCurrency]) => {
    if (Number.isFinite(usdToCurrency) && usdToCurrency > 0) {
      rates[code] = usdToRub / usdToCurrency;
    }
  });

  return rates;
}

async function readCachedSnapshot(): Promise<RatesSnapshot | null> {
  try {
    const raw = await AsyncStorage.getItem(CACHE_KEY);
    if (!raw) return null;

    const cached = JSON.parse(raw) as RatesSnapshot;
    if (!cached.rates || typeof cached.rates !== 'object') return null;

    return { ...cached, source: 'cache' };
  } catch {
    return null;
  }
}

async function writeCachedSnapshot(snapshot: RatesSnapshot) {
  try {
    await AsyncStorage.setItem(CACHE_KEY, JSON.stringify(snapshot));
  } catch {
    // Cache is best-effort; live rates are still returned to the UI.
  }
}

export async function fetchLatestRates(): Promise<RatesSnapshot> {
  if (memorySnapshot && isFresh(memorySnapshot)) return memorySnapshot;

  try {
    const cryptoIds = Object.values(CRYPTO_IDS).join(',');
    const cryptoUrl =
      `https://api.coingecko.com/api/v3/simple/price?ids=${cryptoIds}` +
      '&vs_currencies=usd,rub&include_last_updated_at=true';

    const [fiatData, cryptoData] = await Promise.all([
      fetchJson<{ result: string; rates?: RateMap; conversion_rates?: RateMap; time_last_update_utc?: string }>(FIAT_API),
      fetchJson<Record<string, { usd?: number; rub?: number; last_updated_at?: number }>>(cryptoUrl),
    ]);

    if (fiatData.result !== 'success') {
      throw new Error('Фиатный API вернул не success');
    }

    const fiatRates = fiatData.rates ?? fiatData.conversion_rates;
    const rates = { ...FALLBACK_RATES_RUB, ...fiatToRubRates(fiatRates) };
    const usdToRub = rates.USD;

    Object.entries(CRYPTO_IDS).forEach(([code, id]) => {
      const item = cryptoData[id];
      const rub = item?.rub ?? (item?.usd && usdToRub ? item.usd * usdToRub : undefined);
      if (Number.isFinite(rub) && rub! > 0) {
        rates[code] = rub!;
      }
    });

    const snapshot: RatesSnapshot = {
      rates,
      updatedAt: new Date().toISOString(),
      source: 'live',
    };

    memorySnapshot = snapshot;
    await writeCachedSnapshot(snapshot);
    return snapshot;
  } catch (error) {
    const cached = await readCachedSnapshot();
    if (cached) {
      memorySnapshot = cached;
      console.warn('Живые курсы недоступны, используем кэш:', error);
      return cached;
    }

    console.warn('Живые курсы недоступны, используем фолбэк:', error);
    return {
      rates: FALLBACK_RATES_RUB,
      updatedAt: null,
      source: 'fallback',
    };
  }
}

export function convertCurrency(amount: number, from: string, to: string, rates: RateMap) {
  const fromRub = rates[from] ?? FALLBACK_RATES_RUB[from];
  const toRub = rates[to] ?? FALLBACK_RATES_RUB[to];

  if (!Number.isFinite(amount) || !fromRub || !toRub) return 0;
  return (amount * fromRub) / toRub;
}

export function getPairRate(from: string, to: string, rates: RateMap) {
  return convertCurrency(1, from, to, rates);
}
