import { useCallback, useRef, useState } from 'react';
import { streamLaunchSSE } from '../lib/sse.js';
import { createIdleAgentStates, ALL_STAGE_IDS } from '../lib/constants.js';

export function useLaunch({ onComplete } = {}) {
  const [isLaunching, setIsLaunching] = useState(false);
  const [overallStatus, setOverallStatus] = useState('idle'); // idle | running | completed | failed
  const [agentStates, setAgentStates] = useState(createIdleAgentStates);
  const [events, setEvents] = useState([]);
  const [activeRunId, setActiveRunId] = useState(null);
  const [liveResult, setLiveResult] = useState(null);
  const [error, setError] = useState(null);
  const [transportError, setTransportError] = useState(null);
  const [authRequired, setAuthRequired] = useState(false);

  const abortRef = useRef(null);

  const resetPipeline = useCallback(() => {
    setOverallStatus('idle');
    setAgentStates(createIdleAgentStates());
    setEvents([]);
    setActiveRunId(null);
    setLiveResult(null);
    setError(null);
    setTransportError(null);
    setAuthRequired(false);
  }, []);

  const launch = useCallback(
    async ({ idea, pushToGithub, repoName }) => {
      if (isLaunching) return;

      const controller = new AbortController();
      abortRef.current = controller;

      setIsLaunching(true);
      setOverallStatus('running');
      setAgentStates({ ...createIdleAgentStates(), orchestrator: 'running' });
      setEvents([]);
      setActiveRunId(null);
      setLiveResult(null);
      setError(null);
      setTransportError(null);
      setAuthRequired(false);

      const observedStages = new Set();

      try {
        await streamLaunchSSE({
          payload: {
            idea: idea.trim(),
            push_to_github: Boolean(pushToGithub),
            repo_name: repoName?.trim() ? repoName.trim() : null,
          },
          signal: controller.signal,
          onEvent: (evt) => {
            const receivedAt = new Date().toISOString();
            setEvents((prev) => [...prev, { ...evt, _receivedAt: receivedAt }]);

            if (evt?.run_id) {
              setActiveRunId(evt.run_id);
            }

            if (evt?.stage && ALL_STAGE_IDS.includes(evt.stage)) {
              observedStages.add(evt.stage);
              setAgentStates((prev) => ({
                ...prev,
                orchestrator: 'running',
                [evt.stage]: evt.status === 'failed' ? 'failed' : 'running',
              }));
            }

            if (evt?.status === 'completed') {
              setOverallStatus('completed');
              setLiveResult({
                run_id: evt.run_id,
                status: 'completed',
                rounds: evt.rounds ?? null,
                repo_path: evt.repo_path ?? null,
                github_repo_url: evt.github_repo_url ?? null,
                history_count: evt.history_count ?? null,
              });
              setAgentStates((prev) => {
                const next = { ...prev, orchestrator: 'completed' };
                for (const id of observedStages) {
                  next[id] = 'completed';
                }
                return next;
              });
            } else if (evt?.status === 'failed') {
              setOverallStatus('failed');
              setError(evt.error || 'Pipeline run failed.');
              setLiveResult({
                run_id: evt.run_id,
                status: 'failed',
                rounds: null,
                repo_path: null,
                github_repo_url: null,
                history_count: null,
              });
              setAgentStates((prev) => ({
                ...prev,
                orchestrator: 'failed',
              }));
            }
          },
        });

        if (onComplete) onComplete();
      } catch (err) {
        if (err.status === 401) {
          setAuthRequired(true);
          setOverallStatus('idle');
          setAgentStates(createIdleAgentStates());
          setError(err.message);
        } else if (err.code === 'STREAM_INTERRUPTED') {
          setTransportError(err.message);
          setOverallStatus('failed');
          setAgentStates((prev) => ({ ...prev, orchestrator: 'failed' }));
          if (onComplete) onComplete();
        } else if (err.name !== 'AbortError') {
          setError(err.message || 'Unable to complete launch request.');
          setOverallStatus('failed');
          setAgentStates((prev) => ({ ...prev, orchestrator: 'failed' }));
          if (onComplete) onComplete();
        }
      } finally {
        setIsLaunching(false);
        abortRef.current = null;
      }
    },
    [isLaunching, onComplete]
  );

  return {
    isLaunching,
    overallStatus,
    agentStates,
    events,
    activeRunId,
    liveResult,
    error,
    transportError,
    authRequired,
    launch,
    resetPipeline,
  };
}