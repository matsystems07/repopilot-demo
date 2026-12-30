/**
 * Streams POST /api/launch SSE frames using fetch + ReadableStream.
 * Preserves incomplete frames across chunks, decodes UTF-8 incrementally,
 * supports CRLF and multiline `data:` fields, and detects premature EOF.
 */
export async function streamLaunchSSE({ payload, signal, onEvent }) {
  const res = await fetch('/api/launch', {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'text/event-stream',
    },
    body: JSON.stringify(payload),
    signal,
  });

  if (res.status === 401) {
    const err = new Error('GitHub authentication is required to push repositories.');
    err.status = 401;
    throw err;
  }

  if (!res.ok) {
    let detail = `Launch failed (${res.status})`;
    try {
      const body = await res.json();
      if (body?.detail) detail = String(body.detail);
    } catch {
      // ignore non-JSON error body
    }
    const err = new Error(detail);
    err.status = res.status;
    throw err;
  }

  if (!res.body) {
    throw new Error('Streaming response body is unavailable in this browser.');
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';
  let sawTerminal = false;

  const processBlock = (rawBlock) => {
    const lines = rawBlock.split('\n');
    const dataLines = [];
    for (const line of lines) {
      if (line.startsWith(':')) continue; // SSE comment / keepalive
      if (line.startsWith('data:')) {
        dataLines.push(line.slice(5).trimStart());
      }
    }
    if (dataLines.length === 0) return;

    const rawData = dataLines.join('\n');
    let parsed;
    try {
      parsed = JSON.parse(rawData);
    } catch {
      onEvent({ type: 'raw', raw: rawData });
      return;
    }

    if (parsed?.status === 'completed' || parsed?.status === 'failed') {
      sawTerminal = true;
    }
    onEvent(parsed);
  };

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) {
        buffer += decoder.decode();
        break;
      }
      buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, '\n');

      let boundary;
      while ((boundary = buffer.indexOf('\n\n')) !== -1) {
        const block = buffer.slice(0, boundary);
        buffer = buffer.slice(boundary + 2);
        if (block.trim()) processBlock(block);
      }
    }

    if (buffer.trim()) {
      processBlock(buffer.replace(/\r\n/g, '\n'));
    }
  } finally {
    reader.releaseLock();
  }

  if (!sawTerminal) {
    const err = new Error('Event stream ended before receiving a terminal run status.');
    err.code = 'STREAM_INTERRUPTED';
    throw err;
  }
}