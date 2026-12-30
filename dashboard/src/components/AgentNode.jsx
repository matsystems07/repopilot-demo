export function AgentNode({ label, technicalId, status = 'idle', description, isRoot = false }) {
  const borderClass =
    status === 'running'
      ? 'border-running/60 bg-running/10'
      : status === 'completed'
      ? 'border-success/40 bg-success/5'
      : status === 'failed'
      ? 'border-danger/45 bg-danger/10'
      : 'border-line bg-elevated';

  const statusText =
    status === 'running'
      ? 'Running'
      : status === 'completed'
      ? 'Completed'
      : status === 'failed'
      ? 'Failed'
      : 'Idle';

  const icon =
    status === 'running' ? (
      <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-running/30 border-t-running" aria-hidden="true" />
    ) : status === 'completed' ? (
      <span className="text-[13px] font-bold text-success" aria-hidden="true">✓</span>
    ) : status === 'failed' ? (
      <span className="text-[13px] font-bold text-danger" aria-hidden="true">✕</span>
    ) : (
      <span className="text-[13px] text-muted" aria-hidden="true">○</span>
    );

  return (
    <div
      title={`${technicalId} — ${description}`}
      aria-label={`${label} (${technicalId}): ${statusText}`}
      className={`rounded-md border px-3 py-2.5 transition-colors duration-150 ${borderClass} ${
        isRoot ? 'mx-auto w-full max-w-[220px]' : 'w-full'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="truncate text-[13px] font-medium text-ink">{label}</span>
        {icon}
      </div>
      <div className="mt-1 flex items-center justify-between gap-2">
        <span className="truncate font-mono text-[10px] text-muted">{technicalId}</span>
        <span
          className={`font-mono text-[10px] ${
            status === 'running'
              ? 'text-running'
              : status === 'completed'
              ? 'text-success'
              : status === 'failed'
              ? 'text-danger'
              : 'text-muted'
          }`}
        >
          {statusText}
        </span>
      </div>
    </div>
  );
}