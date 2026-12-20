import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { authService } from '@/services/authService';

const AuthContext = createContext(null);
const AUTH_CHANNEL = 'nag_auth_sync';

export function AuthProvider({ children }) {
  const [status, setStatus] = useState('checking'); // 'checking' | 'authenticated' | 'unauthenticated'
  const [role, setRole] = useState(null); // 'admin' | 'viewer' | null
  const [label, setLabel] = useState(null);
  const channelRef = useRef(null);

  const checkSession = useCallback(async () => {
    try {
      const data = await authService.getSession();
      if (data?.authenticated && data?.role) {
        setRole(data.role);
        setLabel(data.label || (data.role === 'admin' ? 'Dinesh' : 'Viewer'));
        setStatus('authenticated');
      } else {
        setRole(null);
        setLabel(null);
        setStatus('unauthenticated');
      }
    } catch {
      setRole(null);
      setLabel(null);
      setStatus('unauthenticated');
    }
  }, []);

  useEffect(() => {
    checkSession();

    const handleUnauthorized = () => {
      setRole(null);
      setLabel(null);
      setStatus('unauthenticated');
    };
    window.addEventListener('nag:unauthorized', handleUnauthorized);

    if (typeof BroadcastChannel !== 'undefined') {
      const ch = new BroadcastChannel(AUTH_CHANNEL);
      channelRef.current = ch;
      ch.onmessage = (event) => {
        if (event.data?.type === 'login' || event.data?.type === 'logout') {
          checkSession();
        }
      };
    }

    return () => {
      window.removeEventListener('nag:unauthorized', handleUnauthorized);
      channelRef.current?.close();
    };
  }, [checkSession]);

  const login = useCallback(async (password) => {
    const data = await authService.login(password);
    setRole(data.role);
    setLabel(data.label || (data.role === 'admin' ? 'Dinesh' : 'Viewer'));
    setStatus('authenticated');
    channelRef.current?.postMessage({ type: 'login', role: data.role });
    return data;
  }, []);

  const logout = useCallback(async () => {
    try {
      await authService.logout();
    } catch {
      // Clear local state even if network fails
    }
    setRole(null);
    setLabel(null);
    setStatus('unauthenticated');
    channelRef.current?.postMessage({ type: 'logout' });
  }, []);

  return (
    <AuthContext.Provider
      value={{
        status,
        role,
        label,
        isAdmin: role === 'admin',
        isViewer: role === 'viewer',
        login,
        logout,
        checkSession,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
