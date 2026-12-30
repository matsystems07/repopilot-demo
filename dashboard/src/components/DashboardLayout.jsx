import { useState } from 'react';
import { TopBar } from './TopBar.jsx';
import { RunsRail } from './RunsRail.jsx';

export function DashboardLayout({
  healthStatus,
  authenticated,
  user,
  onSignIn,
  onLogout,
  runs,
  runsLoading,
  runsError,
  selectedRunId,
  onSelectRun,
  onNewRun,
  onRefreshRuns,
  children,
}) {
  const [mobileRailOpen, setMobileRailOpen] = useState(false);

  return (
    <div className="flex min-h-screen flex-col bg-canvas text-ink">
      <TopBar
        healthStatus={healthStatus}
        authenticated={authenticated}
        user={user}
        onSignIn={onSignIn}
        onLogout={onLogout}
        onOpenMobileRail={() => setMobileRailOpen(true)}
      />

      <div className="flex min-h-0 flex-1">
        <RunsRail
          runs={runs}
          loading={runsLoading}
          error={runsError}
          selectedRunId={selectedRunId}
          onSelectRun={onSelectRun}
          onNewRun={onNewRun}
          onRetry={onRefreshRuns}
          isMobileOpen={mobileRailOpen}
          onCloseMobile={() => setMobileRailOpen(false)}
        />

        <main className="min-w-0 flex-1 overflow-x-hidden p-4 sm:p-6">
          <div className="mx-auto max-w-[1120px] space-y-5">{children}</div>
        </main>
      </div>
    </div>
  );
}