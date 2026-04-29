import { useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

export function usePersistedState<T>(key: string, initialValue: T) {
  const [value, setValue] = useState<T>(initialValue);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    let mounted = true;

    AsyncStorage.getItem(key)
      .then(saved => {
        if (!mounted || saved === null) return;
        setValue(JSON.parse(saved) as T);
      })
      .catch(error => {
        console.warn(`Failed to load persisted state: ${key}`, error);
      })
      .finally(() => {
        if (mounted) setHydrated(true);
      });

    return () => {
      mounted = false;
    };
  }, [key]);

  useEffect(() => {
    if (!hydrated) return;

    AsyncStorage.setItem(key, JSON.stringify(value)).catch(error => {
      console.warn(`Failed to save persisted state: ${key}`, error);
    });
  }, [hydrated, key, value]);

  return [value, setValue] as const;
}
