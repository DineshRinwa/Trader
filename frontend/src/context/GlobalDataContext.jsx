import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { apiClient } from '@/services/apiClient';

const GlobalDataContext = createContext(null);

export function GlobalDataProvider({ children }) {
  const [serverStatus, setServerStatus] = useState('checking'); // 'checking' | 'connected' | 'degraded' | 'disconnected'
  const [serverError, setServerError] = useState(null);
  const [isOfflineMode, setIsOfflineMode] = useState(false);
  const [isRetrying, setIsRetrying] = useState(false);

  // Monitor live apiClient connection events
  useEffect(() => {
    const unsubscribe = apiClient.subscribe(({ isOnline, isDegraded, error }) => {
      if (!isOnline) {
        setServerStatus('disconnected');
        setServerError(error);
      } else if (isDegraded) {
        setServerStatus('degraded');
        setServerError(error);
      } else {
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

    const intervalId = setInterval(probe, 15000);
    document.addEventListener('visibilitychange', probe);
    return () => {
      clearInterval(intervalId);
      document.removeEventListener('visibilitychange', probe);
    };
  }, [serverStatus]);

  const checkConnection = useCallback(async () => {
    setIsRetrying(true);
    try {
      const result = await apiClient.checkHealth();
      if (result.isOnline) {
        setServerStatus(result.data?.success ? 'connected' : 'degraded');
        setServerError(null);
      } else {
        setServerStatus('disconnected');
        setServerError(new Error('Backend server is currently unreachable.'));
      }
    } catch (err) {
      setServerStatus('disconnected');
      setServerError(err);
    } finally {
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
