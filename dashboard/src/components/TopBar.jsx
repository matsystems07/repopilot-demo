import { StatusBadge } from './StatusBadge.jsx';

export function TopBar({
  healthStatus,
  authenticated,
  user,
  onSignIn,
  onLogout,
  onOpenMobileRail,
}) {
  return (
    <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-line bg-surface px-4 lg:px-6">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onOpenMobileRail}
          className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-line text-secondary hover:bg-elevated hover:text-ink lg:hidden"
          aria-label="Open recent runs"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="M4 6h16M4 12h16M4 18h16" />
          </svg>
        </button>

        <div className="flex items-center gap-2.5">
          <div className="flex h-7 w-7 items-center justify-center rounded border border-accent/30 bg-accent/10 text-accent">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
              <path d="M12 2L2 12l10 10 10-10L12 2z" />
              <circle cx="12" cy="12" r="2.5" fill="currentColor" />
            </svg>
          </div>
          <span className="text-[15px] font-semibold tracking-tight text-ink">RepoPilot</span>
        </div>
      </div>

      <div className="flex items-center gap-2.5 sm:gap-3">
        <StatusBadge
          status={healthStatus}
          label={
            healthStatus === 'online'
              ? 'API online'
              : healthStatus === 'offline'
              ? 'API offline'
              : 'Checking API'
          }
          className="hidden sm:inline-flex"
        />

        {authenticated ? (
          <div className="flex items-center gap-2.5">
            <span className="hidden items-center gap-1.5 rounded border border-success/30 bg-success/10 px-2 py-0.5 font-mono text-[11px] font-medium text-success md:inline-flex">
              GitHub Connected
            </span>
            {user?.avatar_url ? (
              <img
                src={user.avatar_url}
                alt={user.login || 'GitHub user'}
                className="h-6 w-6 rounded-full border border-line"
              />
            ) : null}
            <span className="hidden font-mono text-[12px] text-secondary sm:inline">
              {user?.login || 'github'}
            </span>
            <button
              type="button"
              onClick={onLogout}
              className="rounded-md border border-line bg-elevated px-2.5 py-1.5 text-[12px] font-medium text-secondary transition-colors duration-150 hover:border-muted hover:text-ink"
            >
              Sign out
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-2">
            <span className="rounded border border-line bg-elevated px-2 py-0.5 font-mono text-[11px] text-secondary">
              Local-only
            </span>
            <button
              type="button"
              onClick={onSignIn}
              className="inline-flex items-center gap-1.5 rounded-md border border-line bg-elevated px-2.5 py-1.5 text-[12px] font-medium text-ink transition-colors duration-150 hover:border-accent/50 hover:text-accent"
            >
              <span>GitHub</span>
              <span aria-hidden="true">↗</span>
            </button>
          </div>
        )}
      </div>
    </header>
  );
}