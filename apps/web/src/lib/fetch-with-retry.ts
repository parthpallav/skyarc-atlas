const RETRYABLE_STATUS = new Set([502, 503, 504]);
const READ_METHODS = new Set(["GET", "HEAD"]);

interface RetryOptions {
  fetcher?: typeof fetch;
  /** Wait before the second attempt. */
  delayMs?: number;
  /** Give up on a single attempt after this long. */
  timeoutMs?: number;
}

/**
 * Reads are tried twice when the connection drops or the server answers with a
 * gateway error. Writes are tried once, so nothing is ever saved twice.
 */
export async function fetchWithRetry(
  url: string,
  init: RequestInit,
  { fetcher = fetch, delayMs = 400, timeoutMs = 25_000 }: RetryOptions = {}
): Promise<Response> {
  const attempts = READ_METHODS.has((init.method ?? "GET").toUpperCase()) ? 2 : 1;
  let lastError: unknown;

  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      const res = await fetcher(url, { ...init, signal: AbortSignal.timeout(timeoutMs) });
      if (attempt < attempts && RETRYABLE_STATUS.has(res.status)) {
        await res.body?.cancel();
      } else {
        return res;
      }
    } catch (error) {
      lastError = error;
      if (attempt === attempts) throw error;
    }
    if (delayMs > 0) await new Promise((resolve) => setTimeout(resolve, delayMs));
  }
  throw lastError;
}
