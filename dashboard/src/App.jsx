import { useState } from "react";
import AuthGate from "./components/AuthGate.jsx";
import { DashboardLayout } from "./components/DashboardLayout.jsx";
import { LaunchConsole } from "./components/LaunchConsole.jsx";
import { PipelineGraph } from "./components/PipelineGraph.jsx";
import { RepoExplorer } from "./components/RepoExplorer.jsx";
import { useHealth } from "./hooks/useHealth.js";
import { useRuns } from "./hooks/useRuns.js";
import { useLaunch } from "./hooks/useLaunch.js";
import { startGitHubAuth } from "./lib/api.js";
import { createIdleAgentStates } from "./lib/constants.js";

export default function App() {
  const [selectedHistoricalRun, setSelectedHistoricalRun] = useState(null);

  const { status: healthStatus } = useHealth();
  const { runs, loading: runsLoading, error: runsError, refreshRuns } = useRuns();

  const {
    isLaunching,
    overallStatus,
    agentStates,
    events,
    activeRunId,
    liveResult,
    error: launchError,
    transportError,
    authRequired,
    launch,
    resetPipeline,
  } = useLaunch({
    onComplete: () => {
      refreshRuns();
    },
  });

  const displayedRun = selectedHistoricalRun || liveResult;
  const displayedStatus = selectedHistoricalRun
    ? selectedHistoricalRun.status || "idle"
    : overallStatus;
  const displayedAgentStates = selectedHistoricalRun
    ? { ...createIdleAgentStates(), orchestrator: selectedHistoricalRun.status || "idle" }
    : agentStates;

  const handleLaunch = (params) => {
    setSelectedHistoricalRun(null);
    launch(params);
  };

  const handleNewRun = () => {
    setSelectedHistoricalRun(null);
    resetPipeline();
  };

  return (
    <AuthGate onEnterLocalMode={handleNewRun}>
      <DashboardLayout
        healthStatus={healthStatus}
        authenticated={true}
        user={null}
        onSignIn={startGitHubAuth}
        onLogout={handleNewRun}
        runs={runs}
        runsLoading={runsLoading}
        runsError={runsError}
        selectedRunId={selectedHistoricalRun?.id || activeRunId}
        onSelectRun={(run) => setSelectedHistoricalRun(run)}
        onNewRun={handleNewRun}
        onRefreshRuns={refreshRuns}
      >
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-ink">Build workspace</h1>
            <p className="mt-1 text-[13px] text-secondary">
              From software idea to repository.
            </p>
          </div>
          <span className="rounded border border-line bg-surface px-2.5 py-1 font-mono text-[11px] text-muted">
            6 AGENTS
          </span>
        </div>

        <LaunchConsole
          authenticated={true}
          isLaunching={isLaunching}
          error={launchError}
          authRequired={authRequired}
          onLaunch={handleLaunch}
          onSignIn={startGitHubAuth}
        />

        <PipelineGraph
          overallStatus={displayedStatus}
          agentStates={displayedAgentStates}
          rounds={selectedHistoricalRun ? null : liveResult?.rounds ?? null}
          historyCount={selectedHistoricalRun ? null : liveResult?.history_count ?? null}
          runId={selectedHistoricalRun?.id || activeRunId}
          events={events}
          transportError={transportError}
        />

        <RepoExplorer run={displayedRun} />
      </DashboardLayout>
    </AuthGate>
  );
}