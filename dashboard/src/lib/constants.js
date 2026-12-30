export const ORCHESTRATOR_AGENT = {
  id: 'orchestrator',
  label: 'Orchestrator',
  description: 'Coordinates the multi-agent pipeline execution',
};

export const CHILD_AGENTS = [
  { id: 'project_spec_agent', label: 'Project spec', description: 'Generates structured project specification' },
  { id: 'code_scaffold_agent', label: 'Code scaffold', description: 'Builds repository file structure and code' },
  { id: 'documentation_agent', label: 'Documentation', description: 'Writes README and setup docs' },
  { id: 'github_repo_agent', label: 'GitHub repo', description: 'Creates and pushes repository to GitHub' },
  { id: 'issue_feedback_agent', label: 'Issue feedback', description: 'Evaluates output and logs feedback' },
];

export const ALL_STAGE_IDS = CHILD_AGENTS.map((a) => a.id);

export function createIdleAgentStates() {
  const map = { orchestrator: 'idle' };
  for (const a of CHILD_AGENTS) {
    map[a.id] = 'idle';
  }
  return map;
}

export function isValidHttpsGitHubUrl(url) {
  if (!url || typeof url !== 'string') return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' && parsed.hostname.endsWith('github.com');
  } catch {
    return false;
  }
}

export function formatShortTime(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

export function formatRunTimestamp(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString([], {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}