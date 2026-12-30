import { ORCHESTRATOR_AGENT, CHILD_AGENTS } from '../lib/constants.js';
import { AgentNode } from './AgentNode.jsx';
import { StatusBadge } from './StatusBadge.jsx';
import { EventLog } from './EventLog.jsx';

export function PipelineGraph({
  overallStatus,
  agentStates,
  rounds,
  historyCount,
  runId,
  events,
  transportError,
}) {
  return (
    <section className="rounded-lg border border-line bg-surface">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-5 py-3">
        <h2 className="text-[14px] font-semibold text-ink">02 / Agent pipeline</h2>
        <StatusBadge status={overallStatus} />
      </div>

      <div className="p-5">
        <AgentNode
          label={ORCHESTRATOR_AGENT.label}
          technicalId={ORCHESTRATOR_AGENT.id}
          description={ORCHESTRATOR_AGENT.description}
          status={agentStates.orchestrator || 'idle'}
          isRoot
        />

        {/* Desktop connector lines */}
        <div className="mx-auto hidden h-6 w-px bg-line md:block" aria-hidden="true" />
        <div className="mx-auto hidden h-px w-[80%] bg-line md:block" aria-hidden="true" />

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 md:mt-0 md:grid-cols-5">
          {CHILD_AGENTS.map((agent) => (
            <div key={agent.id} className="flex flex-col items-center">
              <div className="hidden h-4 w-px bg-line md:block" aria-hidden="true" />
              <AgentNode
                label={agent.label}
                technicalId={agent.id}
                description={agent.description}
                status={agentStates[agent.id] || 'idle'}
              />
            </div>
          ))}
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4 font-mono text-[12px]">
          <div className="flex flex-wrap items-center gap-5">
            <div>
              <span className="text-muted">Rounds </span>
              <span className="text-ink">{rounds != null ? rounds : '—'}</span>
            </div>
            <div>
              <span className="text-muted">History </span>
              <span className="text-ink">{historyCount != null ? historyCount : '—'}</span>
            </div>
          </div>
          <div className="truncate text-muted">
            {runId || '—'}
          </div>
        </div>
      </div>

      <EventLog events={events} transportError={transportError} />
    </section>
  );
}