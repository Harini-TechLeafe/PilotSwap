/** Dependency-free so it can be shared by lib/receipt.ts and unit-tested without the app's config. */
function errorText(err: unknown): string {
  const parts: string[] = [];
  let cur = err;
  for (let i = 0; cur && i < 8; i++) {
    if (typeof cur !== 'object') break;
    const item = cur as { shortMessage?: string; message?: string; details?: string; reason?: string; cause?: unknown };
    parts.push(`${item.shortMessage ?? ''} ${item.message ?? ''} ${item.details ?? ''} ${item.reason ?? ''}`);
    cur = item.cause;
  }
  return parts.join(' ').toLowerCase();
}

/** True for network / RPC trouble (HTTP error, timeout, rate limit), as opposed to a real contract revert. */
export function isRpcRequestError(err: unknown): boolean {
  return /http request failed|failed to fetch|fetch failed|networkerror|network request failed|connection refused|socket hang up|timed? out|timeout/.test(errorText(err));
}
