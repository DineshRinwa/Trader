const defaultSleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export function isLocalhostHost(hostname = '') {
  return hostname === 'localhost' || hostname === '127.0.0.1';
}

/**
 * Retries /health checks during cloud cold-starts (e.g. Render sleep wake-ups)
 * before marking the backend disconnected.
 */
export async function runHealthCheckWithWakeRetry({
  checkHealth,
  onWakingChange,
  allowWakeRetry = false,
  maxAttempts = 15,
  retryDelayMs = 3500,
  sleep = defaultSleep,
  isDisposed = () => false,
}) {
  const attemptsLimit = allowWakeRetry ? Math.max(1, maxAttempts) : 1;
  let fallbackError = null;

  if (allowWakeRetry) {
    onWakingChange?.(true);
  }

  try {
    for (let attempt = 1; attempt <= attemptsLimit; attempt += 1) {
      if (isDisposed()) {
        return { status: 'aborted', error: null, attempts: attempt - 1 };
      }

      try {
        const result = await checkHealth();
        if (result?.isOnline) {
          return {
            status: result.data?.success ? 'connected' : 'degraded',
            error: null,
            attempts: attempt,
          };
        }
        if (result?.error) {
          fallbackError = new Error(
            typeof result.error === 'string'
              ? result.error
              : 'Backend server is currently unreachable.'
          );
        }
      } catch (err) {
        fallbackError = err;
      }

      if (attempt < attemptsLimit && !isDisposed()) {
        await sleep(retryDelayMs);
      }
    }

    return {
      status: 'disconnected',
      error: fallbackError,
      attempts: attemptsLimit,
    };
  } finally {
    onWakingChange?.(false);
  }
}

export function shouldShowWakingView({
  isWakingUp,
  serverStatus,
  isOfflineMode,
  tradesCount,
  patternsCount,
}) {
  return Boolean(
    isWakingUp &&
      serverStatus !== 'connected' &&
      !isOfflineMode &&
      tradesCount === 0 &&
      patternsCount === 0
  );
}

export function shouldShowFailureView({
  serverStatus,
  isWakingUp,
  isOfflineMode,
  tradesCount,
  patternsCount,
  isLoading,
}) {
  return Boolean(
    serverStatus === 'disconnected' &&
      !isWakingUp &&
      !isOfflineMode &&
      tradesCount === 0 &&
      patternsCount === 0 &&
      !isLoading
  );
}
