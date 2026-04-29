import { useCallback, useEffect, useState } from 'react';
import { fetchLatestRates, FALLBACK_RATES_RUB, RatesSnapshot } from '../services/rates';

export const CURRENCIES = Object.keys(FALLBACK_RATES_RUB);

export const useRates = () => {
  const [snapshot, setSnapshot] = useState<RatesSnapshot>({
    rates: FALLBACK_RATES_RUB,
    updatedAt: null,
    source: 'fallback',
  });
  const [loading, setLoading] = useState(true);

  const refreshRates = useCallback(async () => {
    try {
      const latest = await fetchLatestRates();
      setSnapshot(latest);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshRates();
    const interval = setInterval(refreshRates, 5 * 60_000);
    return () => clearInterval(interval);
  }, [refreshRates]);

  return {
    rates: snapshot.rates,
    loading,
    updatedAt: snapshot.updatedAt,
    source: snapshot.source,
    refreshRates,
  };
};
