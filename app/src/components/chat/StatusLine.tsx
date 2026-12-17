import { useEffect, useState } from 'react';
import type { ResponseStatus } from './types';
import './StatusLine.css';

/** "6s": at least 1s once something has taken any time at all. */
function formatSeconds(seconds: number): string {
  return `${Math.max(1, Math.round(seconds))}s`;
}

/**
 * One status line ("Thinking 3s"). While it's under way a soft highlight
 * glosses over it every few seconds and the seconds count up; once done it
 * shows how long it took, in the muted colour.
 */
export function StatusLine({ status, className = '' }: { status: ResponseStatus; className?: string }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (status.done) return;
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(id);
  }, [status.done]);

  let time: string | null = null;
  if (status.done && status.seconds != null) time = formatSeconds(status.seconds);
  else if (!status.done && status.startedAt != null) {
    const s = Math.floor((now - status.startedAt) / 1000);
    if (s >= 1) time = `${s}s`;
  }

  return (
    <div className={`sd-status${status.done ? '' : ' sd-status--active'} ${className}`}>
      <span className="sd-status__body">
        <span className="sd-status__label">{status.label}</span>
        {time && <span className="sd-status__time">{time}</span>}
      </span>
    </div>
  );
}
