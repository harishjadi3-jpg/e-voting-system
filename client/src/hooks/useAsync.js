import { useCallback, useEffect, useRef, useState } from 'react';
import { errorMessage } from '../services/api.js';

/** Runs an async loader on mount (and when deps change); exposes { data, error, loading, reload }. */
export default function useAsync(fn, deps = []) {
  const [state, setState] = useState({ data: null, error: '', loading: true });
  const alive = useRef(true);
  const run = useCallback(async () => {
    setState((s) => ({ ...s, loading: true, error: '' }));
    try {
      const data = await fn();
      if (alive.current) setState({ data, error: '', loading: false });
    } catch (e) {
      if (alive.current) setState({ data: null, error: errorMessage(e), loading: false, code: e.response?.data?.code });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  useEffect(() => { alive.current = true; run(); return () => { alive.current = false; }; }, [run]);
  return { ...state, reload: run };
}
