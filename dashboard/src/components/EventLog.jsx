import { useEffect, useRef, useState } from 'react';
import { formatShortTime } from '../lib/constants.js';

export function EventLog({ events, transportError }) {
  const [open, setOpen] = useState(true);
  const scrollRef = useRef(null);

  useEffect(() => {
    if (!open || !scrollRef.current) return;
    const el = scrollRef.current;
    const isNearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 64;
    if (isNearBottom) {
      el.scrollTop = el.scrollHeight;
    }
  }, [events, transportError, open]);

  return (
    <div className="border-t border-line">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="flex w-full items-center justify-between px-5 py-2.5 text-left font-mono text-[12px] text-secondary transition-colors duration-150 hover:bg-elevated/60 hover:text-ink"
        aria-expanded={open}
      >
        <span className="inline-flex items-center gap-2">
          <span aria-hidden="true">{open ? '▾' : '▸'}</span>
          <span>Live event log</span>
        </span>
        <span className="rounded border border-line bg-field px-1.5 py-0.5 text-[10px] text-muted">
          {events.length} events
        </span>
      </button>

      {open ? (
        <div
          ref={scrollRef}
          className="max-h-[240px] overflow-y-auto border-t border-line bg-field px-5 py-3 font-mono text-[11px] leading-relaxed"
        >
          {events.length === 0 && !transportError ? (
            <p className="text-muted">Waiting for launch events…</p>
          ) : (
            <ul className="space-y-1">
              {events.map((evt, idx) => (
                <li key={`${evt._receivedAt || idx}-${idx}`} className="flex flex-wrap gap-2">
                  <span className="text-muted">[{formatShortTime(evt._receivedAt)}]</span>
                  {evt.stage ? <span className="text-accent">{evt.stage}</span> : null}
                  {evt.status ? (
                    <span
                      className={
                        evt.status === 'running'
                          ? 'text-running'
                          : evt.status === 'completed'
                          ? 'text-success'
                          : evt.status === 'failed'
                          ? 'text-danger'
                          : 'text-secondary'
                      }
                    >
                      {evt.status}
                    </span>
                  ) : null}
                  {evt.error ? <span className="text-danger">{String(evt.error)}</span> : null}
                  {evt.raw ? <span className="text-secondary">{String(evt.raw)}</span> : null}
                </li>
              ))}
            </ul>
          )}

          {transportError ? (
            <p className="mt-2 rounded border border-danger/30 bg-danger/10 px-2.5 py-1.5 text-danger">
              Transport interrupted: {transportError}
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}