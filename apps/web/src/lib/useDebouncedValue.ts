import { useEffect, useRef, useState } from 'preact/hooks';

export function useDebouncedValue<T>(
  value: T,
  delayMs: number,
  immediateKey: number,
): T {
  const [debounced, setDebounced] = useState<T>(value);
  const lastImmediateKey = useRef(immediateKey);

  useEffect(() => {
    if (immediateKey !== lastImmediateKey.current) {
      lastImmediateKey.current = immediateKey;
      setDebounced(value);
      return;
    }

    const id = setTimeout(() => {
      setDebounced(value);
    }, delayMs);

    return () => {
      clearTimeout(id);
    };
  }, [value, delayMs, immediateKey]);

  return debounced;
}
