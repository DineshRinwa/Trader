import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { apiClient } from '@/services/apiClient';
import { isLocalhostHost, runHealthCheckWithWakeRetry } from '@/utils/connectionRecovery';

const GlobalDataContext = createContext(null);

const isLocalhost =
  typeof window !== 'undefined' && isLocalhostHost(window.location.hostname);

export function GlobalDataProvider({ children }) {
  const [serverStatus, setServerStatus] = useState('checking'); // 'checking' | 'connected' | 'degraded' | 'disconnected'
  const [serverError, setServerError] = useState(null);
  const [isOfflineMode, setIsOfflineMode] = useState(false);
  const [isRetrying, setIsRetrying] = useState(false);
  const [isWakingUp, setIsWakingUp] = useState(false);
  const wakingRef = useRef(false);
  const lastErrorRef = useRef(null);
  const checkInFlightRef = useRef(false);
  const probeInFlightRef = useRef(false);
  const lastHiddenAtRef = useRef(null);
  const serverStatusRef = useRef(serverStatus);
  serverStatusRef.current = serverStatus;

  const checkConnection = useCallback(async ({ allowWakeRetry = !isLocalhost } = {}) => {
    if (checkInFlightRef.current) return false;
    checkInFlightRef.current = true;
    setIsRetrying(true);
    wakingRef.current = allowWakeRetry;
    lastErrorRef.current = null;

    try {
      const outcome = await runHealthCheckWithWakeRetry({
        checkHealth: () => apiClient.checkHealth(10000),
        allowWakeRetry,
        maxAttempts: 24, // ~84s window to cover Render free-tier 30-90s cold starts
        retryDelayMs: 3500,
        onWakingChange: (nextWaking) => {
          wakingRef.current = nextWaking;
          setIsWakingUp(nextWaking);
        },
      });

      if (outcome.status === 'connected' || outcome.status === 'degraded') {
        lastErrorRef.current = null;
        setServerStatus(outcome.status);
        setServerError(null);
        return true;
      }

      setServerStatus('disconnected');
      setServerError(
        lastErrorRef.current || outcome.error || new Error('Backend server is currently unreachable.')
      );
      return false;
    } finally {
      checkInFlightRef.current = false;
      wakingRef.current = false;
      setIsWakingUp(false);
      setIsRetrying(false);
    }
  }, []);

  // Monitor live apiClient connection events
  useEffect(() => {
    const unsubscribe = apiClient.subscribe(({ isOnline, isDegraded, error }) => {
      if (!isOnline) {
        if (wakingRef.current) {
          if (error) lastErrorRef.current = error;
          return;
        }
        // If an active session in production hits a cold-start/502/503, enter wake-up retry automatically
        const status = error?.status;
        const isWakeableFailure = status === 0 || status === 502 || status === 503 || status === 504;
        if (!isLocalhost && isWakeableFailure && serverStatusRef.current !== 'disconnected' && !checkInFlightRef.current) {
          checkConnection({ allowWakeRetry: true });
          return;
        }
        setServerStatus('disconnected');
        setServerError(error);
      } else if (isDegraded) {
        wakingRef.current = false;
        setIsWakingUp(false);
        setServerStatus('degraded');
        setServerError(error);
      } else {
        wakingRef.current = false;
        setIsWakingUp(false);
        lastErrorRef.current = null;
        setServerStatus('connected');
        setServerError(null);
      }
    });

    // Initial Health Check
    checkConnection();

    return () => unsubscribe();
  }, [checkConnection]);

  // Proactively re-verify backend when returning to an idle tab after >= 13 minutes (Render sleep threshold)
  useEffect(() => {
    if (isLocalhost) return undefined;
    const IDLE_WAKE_THRESHOLD_MS = 13 * 60 * 1000;

    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        lastHiddenAtRef.current = Date.now();
        return;
      }
      if (document.visibilityState === 'visible' && lastHiddenAtRef.current) {
        const hiddenDuration = Date.now() - lastHiddenAtRef.current;
        lastHiddenAtRef.current = null;
        if (hiddenDuration >= IDLE_WAKE_THRESHOLD_MS && !checkInFlightRef.current) {
          checkConnection({ allowWakeRetry: true });
        }
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [checkConnection]);

  // Silently probe /health when disconnected so Render wake-ups or local restarts recover automatically
  useEffect(() => {
    if (serverStatus !== 'disconnected') return;

    const probe = async () => {
      if (document.visibilityState !== 'visible' || probeInFlightRef.current || checkInFlightRef.current) {
        return;
      }
      probeInFlightRef.current = true;
      try {
        const result = await apiClient.checkHealth(10000);
        if (result.isOnline) {
          setServerStatus(result.data?.success ? 'connected' : 'degraded');
          setServerError(null);
        }
      } catch {
        // Stay disconnected until next probe
      } finally {
        probeInFlightRef.current = false;
      }
    };

    const intervalId = setInterval(probe, 4000);
    document.addEventListener('visibilitychange', probe);
    return () => {
      clearInterval(intervalId);
      document.removeEventListener('visibilitychange', probe);
    };
  }, [serverStatus]);

  const enableOfflineMode = useCallback(() => {
    setIsOfflineMode(true);
  }, []);

  const exitOfflineMode = useCallback(() => {
    setIsOfflineMode(false);
    checkConnection();
  }, [checkConnection]);

  const value = {
    serverStatus,
    serverError,
    isOfflineMode,
    isRetrying,
    isWakingUp,
    checkConnection,
    enableOfflineMode,
    exitOfflineMode,
  };

  return (
    <GlobalDataContext.Provider value={value}>
      {children}
    </GlobalDataContext.Provider>
  );
}

export function useGlobalData() {
  const ctx = useContext(GlobalDataContext);
  if (!ctx) {
    throw new Error('useGlobalData must be used within a GlobalDataProvider');
  }
  return ctx;
}
