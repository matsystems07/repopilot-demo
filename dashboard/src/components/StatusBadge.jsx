const STYLES = {
  idle: 'border-line bg-elevated text-muted',
  checking: 'border-line bg-elevated text-secondary',
  online: 'border-success/30 bg-success/10 text-success',
  offline: 'border-danger/30 bg-danger/10 text-danger',
  running: 'border-running/40 bg-running/10 text-running',
  completed: 'border-success/30 bg-success/10 text-success',
  failed: 'border-danger/30 bg-danger/10 text-danger',
};

const DOT_STYLES = {
  idle: 'bg-muted',
  checking: 'bg-secondary animate-pulse',
  online: 'bg-success',
  offline: 'bg-danger',
  running: 'bg-running animate-pulse',
  completed: 'bg-success',
  failed: 'bg-danger',
};

const LABELS = {
  idle: 'Idle',
  checking: 'Checking',
  online: 'Online',
  offline: 'Offline',
  running: 'Running',
  completed: 'Completed',
  failed: 'Failed',
};

export function StatusBadge({ status = 'idle', label, className = '' }) {
  const key = status in STYLES ? status : 'idle';
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded border px-2 py-0.5 font-mono text-[11px] font-medium ${STYLES[key]} ${className}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${DOT_STYLES[key]}`} aria-hidden="true" />
      <span>{label || LABELS[key]}</span>
    </span>
  );
}