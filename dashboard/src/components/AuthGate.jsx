import React, { useEffect, useState } from "react";

const API_BASE = import.meta.env.VITE_API_URL || "http://localhost:8000";

export function SessionsDrawer({ open, onClose, onSessionRevoked }) {
  const [sessions, setSessions] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) return;
    setLoading(true);
    fetch(`${API_BASE}/api/sessions`, { credentials: "include" })
      .then((r) => (r.ok ? r.json() : { sessions: [] }))
      .then((data) => setSessions(data.sessions || []))
      .finally(() => setLoading(false));
  }, [open]);

  async function revokeSession(sessionId, isCurrent) {
    const res = await fetch(`${API_BASE}/api/sessions/${sessionId}`, {
      method: "DELETE",
      credentials: "include",
    });
    if (res.ok) {
      setSessions((prev) => prev.filter((s) => s.id !== sessionId));
      if (isCurrent) onSessionRevoked();
    }
  }

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/70 backdrop-blur-xs">
      <div className="flex h-full w-full max-w-md flex-col border-l border-zinc-800 bg-zinc-950 p-6 text-zinc-100">
        <div className="flex items-center justify-between border-b border-zinc-800 pb-4">
          <div>
            <h2 className="text-base font-semibold">Active & Recent Sessions</h2>
            <p className="text-xs text-zinc-400">Encrypted GitHub OAuth sessions</p>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg border border-zinc-800 px-3 py-1.5 text-xs text-zinc-300 hover:bg-zinc-900"
          >
            Close
          </button>
        </div>

        <div className="mt-4 flex-1 space-y-3 overflow-y-auto">
          {loading ? (
            <p className="text-sm text-zinc-400">Loading sessions…</p>
          ) : sessions.length === 0 ? (
            <p className="text-sm text-zinc-400">No sessions recorded yet.</p>
          ) : (
            sessions.map((s) => (
              <div
                key={s.id}
                className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-4 text-xs"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-zinc-200">
                    {s.id.slice(0, 8)}… {s.is_current && "(current)"}
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 ${
                      s.revoked_at
                        ? "bg-red-950 text-red-300"
                        : "bg-emerald-950 text-emerald-300"
                    }`}
                  >
                    {s.revoked_at ? "Revoked" : "Active"}
                  </span>
                </div>
                <div className="mt-2 space-y-1 text-zinc-400">
                  <div>Created: {new Date(s.created_at).toLocaleString()}</div>
                  <div>Last seen: {new Date(s.last_seen_at).toLocaleString()}</div>
                  {s.token_expires_at && (
                    <div>Token expires: {new Date(s.token_expires_at).toLocaleString()}</div>
                  )}
                </div>
                {!s.revoked_at && (
                  <button
                    onClick={() => revokeSession(s.id, s.is_current)}
                    className="mt-3 rounded-lg border border-red-900/70 bg-red-950/40 px-3 py-1.5 text-red-200 hover:bg-red-900/50"
                  >
                    Revoke session
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

export default function AuthGate({ onEnterLocalMode, children }) {
  const [session, setSession] = useState(null);
  const [localBypass, setLocalBypass] = useState(false);
  const [checking, setChecking] = useState(true);
  const [drawerOpen, setDrawerOpen] = useState(false);

  async function loadSession() {
    setChecking(true);
    try {
      const res = await fetch(`${API_BASE}/api/session`, { credentials: "include" });
      if (res.ok) {
        setSession(await res.json());
      } else {
        setSession(null);
      }
    } finally {
      setChecking(false);
    }
  }

  useEffect(() => {
    loadSession();
  }, []);

  async function logout() {
    await fetch(`${API_BASE}/api/auth/logout`, {
      method: "POST",
      credentials: "include",
    });
    setSession(null);
  }

  if (checking) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-zinc-950 text-zinc-400">
        Checking GitHub session…
      </div>
    );
  }

  if (!session?.authenticated && !localBypass) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-zinc-950 px-4 text-zinc-100">
        <div className="w-full max-w-md rounded-2xl border border-zinc-800 bg-zinc-900/60 p-8 shadow-2xl">
          <div className="inline-flex items-center gap-2 rounded-full border border-zinc-700 bg-zinc-950 px-3 py-1 text-xs text-zinc-300">
            RepoPilot · 6-Agent Launcher
          </div>
          <h1 className="mt-4 text-2xl font-semibold tracking-tight">
            Sign in with GitHub
          </h1>
          <p className="mt-2 text-sm text-zinc-400">
            Authenticate your own GitHub account before creating or syncing generated
            repositories. Your session is tracked server-side with encrypted tokens.
          </p>

          <a
            href={`${API_BASE}/api/auth/github/start`}
            className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-white px-4 py-3 text-sm font-medium text-zinc-950 transition hover:bg-zinc-200"
          >
            Continue with GitHub
          </a>

          <div className="mt-6 border-t border-zinc-800 pt-5">
            <button
              type="button"
              onClick={() => {
                setLocalBypass(true);
                onEnterLocalMode?.();
              }}
              className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-4 py-2.5 text-xs text-zinc-300 hover:bg-zinc-900"
            >
              Continue locally without GitHub push (scaffold + docs only)
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100">
      <header className="flex items-center justify-between border-b border-zinc-800 px-6 py-3">
        <div className="flex items-center gap-3">
          <span className="font-semibold tracking-tight">RepoPilot</span>
          {session?.authenticated ? (
            <span className="flex items-center gap-2 rounded-full border border-zinc-800 bg-zinc-900 px-3 py-1 text-xs text-zinc-300">
              {session.user.avatar_url && (
                <img
                  src={session.user.avatar_url}
                  alt={session.user.login}
                  className="h-4 w-4 rounded-full"
                />
              )}
              @{session.user.login}
            </span>
          ) : (
            <span className="rounded-full border border-amber-800/60 bg-amber-950/40 px-3 py-1 text-xs text-amber-300">
              Local-only mode (no GitHub push)
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {session?.authenticated && (
            <>
              <button
                onClick={() => setDrawerOpen(true)}
                className="rounded-lg border border-zinc-800 px-3 py-1.5 text-xs text-zinc-300 hover:bg-zinc-900"
              >
                Sessions
              </button>
              <button
                onClick={logout}
                className="rounded-lg border border-zinc-800 px-3 py-1.5 text-xs text-zinc-300 hover:bg-zinc-900"
              >
                Sign out
              </button>
            </>
          )}
          {!session?.authenticated && (
            <a
              href={`${API_BASE}/api/auth/github/start`}
              className="rounded-lg bg-white px-3 py-1.5 text-xs font-medium text-zinc-950"
            >
              Connect GitHub
            </a>
          )}
        </div>
      </header>

      <main>{children}</main>

      <SessionsDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        onSessionRevoked={() => {
          setDrawerOpen(false);
          loadSession();
        }}
      />
    </div>
  );
}