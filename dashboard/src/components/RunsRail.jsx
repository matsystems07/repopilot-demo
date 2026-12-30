import { StatusBadge } from './StatusBadge.jsx';
import { formatRunTimestamp } from '../lib/constants.js';

export function RunsRail({
  runs,
  loading,
  error,
  selectedRunId,
  onSelectRun,
  onNewRun,
  onRetry,
  isMobileOpen,
  onCloseMobile,
}) {
  const content = (
    <div className="flex h-full flex-col bg-surface">
      <div className="border-b border-line p-4">
        <p className="mb-3 font-mono text-[11px] font-medium uppercase tracking-wider text-muted">
          Workspace
        </p>
        <button
          type="button"
          onClick={() => {
            onNewRun();
            onCloseMobile?.();
          }}
          className="inline-flex h-9 w-full items-center justify-center gap-2 rounded-md border border-accent/35 bg-accent/10 px-3 text-[13px] font-medium text-accent transition-colors duration-150 hover:bg-accent/15"
        >
          <span aria-hidden="true">+</span>
          New run
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-3">
        <div className="mb-2 flex items-center justify-between px-1">
          <p className="font-mono text-[11px] font-medium uppercase tracking-wider text-muted">
            Recent runs
          </p>
          <button
            type="button"
            onClick={onRetry}
            className="font-mono text-[11px] text-secondary hover:text-ink"
            title="Refresh runs"
          >
            Refresh
          </button>
        </div>

        {loading ? (
          <div className="space-y-2 px-1 py-2">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-16 animate-pulse rounded-md border border-line bg-elevated/60" />
            ))}
          </div>
        ) : error ? (
          <div className="rounded-md border border-danger/30 bg-danger/10 p-3 text-[12px] text-danger">
            <p className="mb-2">{error}</p>
            <button
              type="button"
              onClick={onRetry}
              className="rounded border border-danger/40 px-2 py-1 font-mono text-[11px] hover:bg-danger/15"
            >
              Retry
            </button>
          </div>
        ) : runs.length === 0 ? (
          <p className="px-1 py-4 text-[12px] text-muted">
            No runs yet. Launch an idea to populate history.
          </p>
        ) : (
          <ul className="space-y-1.5">
            {runs.map((run) => {
              const selected = run.id === selectedRunId;
              return (
                <li key={run.id}>
                  <button
                    type="button"
                    onClick={() => {
                      onSelectRun(run);
                      onCloseMobile?.();
                    }}
                    className={`w-full rounded-md border p-2.5 text-left transition-colors duration-150 ${
                      selected
                        ? 'border-accent/40 bg-accent/10'
                        : 'border-transparent bg-transparent hover:border-line hover:bg-elevated'
                    }`}
                  >
                    <p className="truncate text-[13px] font-medium text-ink">
                      {run.idea || 'Untitled run'}
                    </p>
                    <div className="mt-1.5 flex items-center justify-between gap-2">
                      <StatusBadge status={run.status || 'idle'} />
                      <span className="truncate font-mono text-[11px] text-muted">
                        {run.id}
                      </span>
                    </div>
                    {run.created_at ? (
                      <p className="mt-1 font-mono text-[10px] text-muted">
                        {formatRunTimestamp(run.created_at)}
                      </p>
                    ) : null}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <div className="border-t border-line px-4 py-3 font-mono text-[11px] text-muted">
        <p className="mb-1 uppercase tracking-wider text-muted/80">Environment</p>
        <p className="text-secondary">FastAPI / Same origin</p>
        <p className="text-muted">SSE transport</p>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop persistent rail */}
      <aside className="hidden w-[240px] shrink-0 border-r border-line lg:block">
        {content}
      </aside>

      {/* Mobile slide-over drawer */}
      {isMobileOpen ? (
        <div className="fixed inset-0 z-40 flex lg:hidden" role="dialog" aria-modal="true" aria-label="Recent runs">
          <div className="fixed inset-0 bg-black/60" onClick={onCloseMobile} />
          <aside className="relative z-50 flex h-full w-[260px] flex-col border-r border-line bg-surface">
            <div className="flex h-12 items-center justify-between border-b border-line px-4">
              <span className="font-mono text-[11px] font-medium uppercase tracking-wider text-secondary">
                Runs
              </span>
              <button
                type="button"
                onClick={onCloseMobile}
                className="rounded p-1 text-secondary hover:bg-elevated hover:text-ink"
                aria-label="Close drawer"
              >
                ✕
              </button>
            </div>
            <div className="min-h-0 flex-1">{content}</div>
          </aside>
        </div>
      ) : null}
    </>
  );
}