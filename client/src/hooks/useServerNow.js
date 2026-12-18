import { useEffect, useState } from 'react';

// Display-only clock aligned to SERVER time (the backend remains the only authority for voting windows).
export default function useServerNow(serverTime) {
  const [offset, setOffset] = useState(0);
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { if (serverTime) setOffset(new Date(serverTime).getTime() - Date.now()); }, [serverTime]);
  useEffect(() => {
    const t = setInterval(() => setNow(new Date(Date.now() + offset)), 1000);
    setNow(new Date(Date.now() + offset));
    return () => clearInterval(t);
  }, [offset]);
  return now;
}
