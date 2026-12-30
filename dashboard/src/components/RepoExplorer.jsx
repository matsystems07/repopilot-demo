import { useState } from 'react';
import { StatusBadge } from './StatusBadge.jsx';
import { isValidHttpsGitHubUrl } from '../lib/constants.js';

export function RepoExplorer({ run }) {
  const [copied, setCopied] = useState(false);

  const repoPath = run?.repo_path || null;
  const githubUrl = run?.github_repo_url || null;
  const validGithub = isValidHttpsGitHubUrl(githubUrl);

  const handleCopyPath = async () => {
    if (!repoPath) return;
    try {
      await navigator.clipboard.writeText(repoPath);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // clipboard permission denied
    }
  };

  return (
    <section className="overflow-hidden rounded-lg border border-line bg-surface">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-5 py-3">
        <h2 className="text-[14px] font-semibold text-ink">03 / Repository output</h2>
        <StatusBadge status={run?.status || 'idle'} />
      </div>

      <div className="grid grid-cols-1 gap-4 border-b border-line p-5 md:grid-cols-2">
        <div className="min-w-0">
          <p className="mb-1.5 font-mono text-[11px] font-medium uppercase tracking-wider text-muted">
            Local path
          </p>
          {repoPath ? (
            <div className="flex items-center gap-2 rounded-md border border-line bg-field px-3 py-2">
              <code className="min-w-0 flex-1 truncate font-mono text-[12px] text-ink" title={repoPath}>
                {repoPath}
              </code>
              <button
                type="button"
                onClick={handleCopyPath}
                className="shrink-0 rounded border border-line bg-elevated px-2 py-0.5 font-mono text-[11px] text-secondary hover:border-muted hover:text-ink"
              >
                {copied ? 'Copied' : 'Copy'}
              </button>
            </div>
          ) : (
            <p className="font-mono text-[12px] text-muted">—</p>
          )}
        </div>

        <div className="min-w-0">
          <p className="mb-1.5 font-mono text-[11px] font-medium uppercase tracking-wider text-muted">
            GitHub repository
          </p>
          {validGithub ? (
            <a
              href={githubUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex max-w-full items-center gap-1.5 rounded-md border border-accent/30 bg-accent/10 px-3 py-2 font-mono text-[12px] text-accent transition-colors duration-150 hover:bg-accent/15"
            >
              <span className="truncate">{githubUrl}</span>
              <span aria-hidden="true">↗</span>
            </a>
          ) : (
            <p className="py-2 font-mono text-[12px] text-muted">Not published</p>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-[220px_1fr]">
        <div className="border-b border-line bg-elevated/35 p-4 md:border-b-0 md:border-r">
          <p className="mb-2 font-mono text-[11px] font-medium uppercase tracking-wider text-muted">
            Explorer
          </p>
          <p className="text-[12px] text-muted">No file data</p>
        </div>

        <div className="p-6">
          <p className="mb-1 text-[13px] font-medium text-secondary">Code preview</p>
          <p className="font-mono text-[12px] text-muted">
            Awaiting read-only backend file endpoints.
          </p>
        </div>
      </div>
    </section>
  );
}