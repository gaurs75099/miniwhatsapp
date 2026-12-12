/**
 * @file Ephemeral bottom toast notification hook with automatic timeout cleanup.
 */
import { useState, useRef, useCallback, useEffect } from 'react';

/** Manages a transient toast message that auto-clears after `durationMs`. */
export function useToast(durationMs = 2800) {
  const [toast, setToast] = useState('');
  const timerRef = useRef(null);

  const showToast = useCallback(
    (msg) => {
      setToast(msg);
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => setToast(''), durationMs);
    },
    [durationMs]
  );

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  return { toast, showToast };
}
