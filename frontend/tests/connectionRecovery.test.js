import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isLocalhostHost,
  runHealthCheckWithWakeRetry,
  shouldShowWakingView,
  shouldShowFailureView,
} from '../src/utils/connectionRecovery.js';

test('isLocalhostHost distinguishes local dev from deployed hosts', () => {
  assert.equal(isLocalhostHost('localhost'), true);
  assert.equal(isLocalhostHost('127.0.0.1'), true);
  assert.equal(isLocalhostHost('tradern.onrender.com'), false);
});

test('runHealthCheckWithWakeRetry recovers after Render cold-start failures', async () => {
  let calls = 0;
  const wakingStates = [];
  const delays = [];

  const res = await runHealthCheckWithWakeRetry({
    allowWakeRetry: true,
    maxAttempts: 5,
    retryDelayMs: 3500,
    onWakingChange: (val) => wakingStates.push(val),
    sleep: async (ms) => {
      delays.push(ms);
    },
    checkHealth: async () => {
      calls += 1;
      if (calls < 3) {
        return { isOnline: false, status: 503, error: 'Service starting' };
      }
      return { isOnline: true, data: { success: true } };
    },
  });

  assert.equal(res.status, 'connected');
  assert.equal(res.attempts, 3);
  assert.equal(res.error, null);
  assert.deepEqual(delays, [3500, 3500]);
  assert.deepEqual(wakingStates, [true, false]);
});

test('runHealthCheckWithWakeRetry marks disconnected after exhausting cold-start retries', async () => {
  const wakingStates = [];

  const res = await runHealthCheckWithWakeRetry({
    allowWakeRetry: true,
    maxAttempts: 3,
    retryDelayMs: 100,
    onWakingChange: (val) => wakingStates.push(val),
    sleep: async () => {},
    checkHealth: async () => ({ isOnline: false, error: 'Failed to fetch' }),
  });

  assert.equal(res.status, 'disconnected');
  assert.equal(res.attempts, 3);
  assert.equal(res.error?.message, 'Failed to fetch');
  assert.deepEqual(wakingStates, [true, false]);
});

test('runHealthCheckWithWakeRetry fails immediately on localhost without wake retries', async () => {
  let calls = 0;
  const wakingStates = [];

  const res = await runHealthCheckWithWakeRetry({
    allowWakeRetry: false,
    maxAttempts: 15,
    onWakingChange: (val) => wakingStates.push(val),
    sleep: async () => {
      throw new Error('Should not sleep when allowWakeRetry is false');
    },
    checkHealth: async () => {
      calls += 1;
      return { isOnline: false, error: 'ECONNREFUSED' };
    },
  });

  assert.equal(calls, 1);
  assert.equal(res.status, 'disconnected');
  assert.deepEqual(wakingStates, [false]);
});

test('runHealthCheckWithWakeRetry returns degraded when backend responds with success: false', async () => {
  const res = await runHealthCheckWithWakeRetry({
    allowWakeRetry: true,
    maxAttempts: 5,
    sleep: async () => {},
    checkHealth: async () => ({ isOnline: true, data: { success: false } }),
  });

  assert.equal(res.status, 'degraded');
  assert.equal(res.attempts, 1);
});

test('shouldShowWakingView and shouldShowFailureView control cold-start vs failure screens', () => {
  assert.equal(
    shouldShowWakingView({
      isWakingUp: true,
      serverStatus: 'checking',
      isOfflineMode: false,
      tradesCount: 0,
      patternsCount: 0,
    }),
    true
  );

  assert.equal(
    shouldShowFailureView({
      serverStatus: 'disconnected',
      isWakingUp: true,
      isOfflineMode: false,
      tradesCount: 0,
      patternsCount: 0,
      isLoading: false,
    }),
    false
  );

  assert.equal(
    shouldShowFailureView({
      serverStatus: 'disconnected',
      isWakingUp: false,
      isOfflineMode: false,
      tradesCount: 0,
      patternsCount: 0,
      isLoading: false,
    }),
    true
  );

  assert.equal(
    shouldShowFailureView({
      serverStatus: 'disconnected',
      isWakingUp: false,
      isOfflineMode: true,
      tradesCount: 0,
      patternsCount: 0,
      isLoading: false,
    }),
    false
  );
});
