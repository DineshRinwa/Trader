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

  // Monitor live apiClient connection events
  useEffect(() => {
    const unsubscribe = apiClient.subscribe(({ isOnline, isDegraded, error }) => {
      if (!isOnline) {
        if (wakingRef.current) {
          if (error) lastErrorRef.current = error;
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
  }, []);

  // Silently probe /health when disconnected so Render wake-ups or local restarts recover automatically
  useEffect(() => {
    if (serverStatus !== 'disconnected') return;

    const probe = async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        const result = await apiClient.checkHealth();
        if (result.isOnline) {
          setServerStatus(result.data?.success ? 'connected' : 'degraded');
          setServerError(null);
        }
      } catch {
        // Stay disconnected until next probe
      }
    };

    const intervalId = setInterval(probe, 4000);
    document.addEventListener('visibilitychange', probe);
    return () => {
      clearInterval(intervalId);
      document.removeEventListener('visibilitychange', probe);
    };
  }, [serverStatus]);

  const checkConnection = useCallback(async ({ allowWakeRetry = !isLocalhost } = {}) => {
    setIsRetrying(true);
    wakingRef.current = allowWakeRetry;
    lastErrorRef.current = null;

    try {
      const outcome = await runHealthCheckWithWakeRetry({
        checkHealth: () => apiClient.checkHealth(),
        allowWakeRetry,
        maxAttempts: 15,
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
      wakingRef.current = false;
      setIsWakingUp(false);
      setIsRetrying(false);
    }
  }, []);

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
