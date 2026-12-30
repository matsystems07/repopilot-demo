const JSON_HEADERS = {
  'Content-Type': 'application/json',
  Accept: 'application/json',
};

export async function fetchHealth(signal) {
  const res = await fetch('/api/health', {
    method: 'GET',
    credentials: 'include',
    signal,
  });
  if (!res.ok) throw new Error(`Health check failed (${res.status})`);
  return res.json();
}

export async function fetchSession(signal) {
  const res = await fetch('/api/session', {
    method: 'GET',
    credentials: 'include',
    signal,
  });
  if (!res.ok) throw new Error(`Session check failed (${res.status})`);
  return res.json();
}

export async function logoutSession() {
  const res = await fetch('/api/auth/logout', {
    method: 'POST',
    credentials: 'include',
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) throw new Error(`Logout failed (${res.status})`);
  return res.json();
}

export async function fetchRuns(signal) {
  const res = await fetch('/api/runs', {
    method: 'GET',
    credentials: 'include',
    signal,
  });
  if (!res.ok) throw new Error(`Failed to load runs (${res.status})`);
  const data = await res.json();
  return Array.isArray(data?.runs) ? data.runs : [];
}

export function startGitHubAuth() {
  window.location.assign('/api/auth/github/start');
}

export { JSON_HEADERS };