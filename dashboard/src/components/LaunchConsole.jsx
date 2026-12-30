import { useState } from 'react';

export function LaunchConsole({
  authenticated,
  isLaunching,
  error,
  authRequired,
  onLaunch,
  onSignIn,
}) {
  const [idea, setIdea] = useState('');
  const [repoName, setRepoName] = useState('');
  const [pushToGithub, setPushToGithub] = useState(false);

  const canSubmit = idea.trim().length > 0 && !isLaunching;

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!canSubmit) return;
    onLaunch({
      idea,
      pushToGithub: authenticated ? pushToGithub : false,
      repoName,
    });
  };

  return (
    <section className="rounded-lg border border-line bg-surface">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-5 py-3">
        <h2 className="text-[14px] font-semibold text-ink">01 / Launch console</h2>
        <span className="font-mono text-[11px] text-muted">POST /api/launch</span>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4 p-5">
        <div>
          <label htmlFor="repopilot-idea" className="mb-1.5 block font-mono text-[11px] font-medium uppercase tracking-wider text-secondary">
            Project idea
          </label>
          <textarea
            id="repopilot-idea"
            rows={4}
            value={idea}
            onChange={(e) => setIdea(e.target.value)}
            placeholder="Describe the software you want to build..."
            className="min-h-[100px] w-full resize-y rounded-md border border-line bg-field px-3.5 py-2.5 text-[13px] leading-relaxed text-ink placeholder:text-muted focus:border-accent"
          />
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-1 flex-col gap-3 sm:flex-row sm:items-center">
            <div className="w-full sm:max-w-[240px]">
              <label htmlFor="repopilot-repo-name" className="sr-only">
                Repository name (optional)
              </label>
              <input
                id="repopilot-repo-name"
                type="text"
                value={repoName}
                onChange={(e) => setRepoName(e.target.value)}
                placeholder="Repository name (optional)"
                className="h-9 w-full rounded-md border border-line bg-field px-3 font-mono text-[12px] text-ink placeholder:text-muted focus:border-accent"
              />
            </div>

            <label
              className={`inline-flex items-center gap-2 text-[13px] ${
                authenticated ? 'cursor-pointer text-ink' : 'cursor-not-allowed text-muted'
              }`}
              title={
                authenticated
                  ? 'Push the generated repository to your GitHub account'
                  : 'Sign in with GitHub to enable publishing'
              }
            >
              <input
                type="checkbox"
                checked={authenticated && pushToGithub}
                disabled={!authenticated}
                onChange={(e) => setPushToGithub(e.target.checked)}
                className="h-4 w-4 rounded border-line bg-field accent-accent disabled:opacity-50"
              />
              <span>Push to GitHub</span>
              {!authenticated ? (
                <span className="font-mono text-[11px] text-muted" aria-label="Sign in required">
                  🔒 Sign in required
                </span>
              ) : null}
            </label>
          </div>

          <button
            type="submit"
            disabled={!canSubmit}
            className="inline-flex h-9 w-full shrink-0 items-center justify-center gap-2 rounded-md bg-accent px-4 text-[13px] font-semibold text-[#052E24] transition-colors duration-150 hover:bg-[#5ee0ab] disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
          >
            {isLaunching ? (
              <>
                <span
                  className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-[#052E24]/30 border-t-[#052E24]"
                  aria-hidden="true"
                />
                Running…
              </>
            ) : (
              <>
                <span aria-hidden="true">▶</span>
                Launch run
              </>
            )}
          </button>
        </div>

        {error ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-danger/30 bg-danger/10 px-3.5 py-2.5 text-[12px] text-danger">
            <span>{error}</span>
            {authRequired ? (
              <button
                type="button"
                onClick={onSignIn}
                className="rounded border border-danger/40 px-2.5 py-1 font-mono text-[11px] font-medium hover:bg-danger/15"
              >
                Sign in with GitHub
              </button>
            ) : null}
          </div>
        ) : null}
      </form>
    </section>
  );
}