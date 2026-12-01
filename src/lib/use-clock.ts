import { useEffect, useState } from "react";

export function useClock(period = 1000) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), period);
    return () => clearInterval(interval);
  }, [period]);
  return now;
}
