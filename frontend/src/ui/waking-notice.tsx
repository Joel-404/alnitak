import { useEffect, useState } from 'react';

const SLOW_AFTER_MS = 4_000;

// The API sleeps after 15 minutes without visits. Without this, the first visitor of the day
// would look at a silent screen for up to a minute and leave.
export const WakingNotice = ({ active }: { active: boolean }) => {
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    if (!active) {
      return;
    }
    const timer = setTimeout(() => setSlow(true), SLOW_AFTER_MS);
    return () => {
      clearTimeout(timer);
      setSlow(false);
    };
  }, [active]);

  return (
    <p role="status" className="text-sm text-muted">
      {active && slow && 'The server was asleep and is starting. This can take up to a minute.'}
    </p>
  );
};
