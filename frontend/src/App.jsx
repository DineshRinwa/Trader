import React, { useState, useEffect, useMemo, useCallback, useRef, lazy, Suspense } from 'react';
import { AnimatePresence, motion, MotionConfig } from 'framer-motion';
import { FilterProvider, useFilters } from '@/context/FilterContext';
import { ThemeProvider } from '@/context/ThemeContext';
import { ToastProvider, useToast } from '@/context/ToastContext';
import { AuthProvider, useAuth } from '@/context/AuthContext';
import { GlobalDataProvider, useGlobalData } from '@/context/GlobalDataContext';
import { GlobalErrorBoundary } from '@/components/feedback/GlobalErrorBoundary';
import { ServerFailureView } from '@/components/feedback/ServerFailureView';
import { TopHeader } from '@/components/layout/TopHeader';
import { Dropdown } from '@/components/ui/Dropdown';
import { ChartCardSkeleton, KpiStripSkeleton } from '@/components/ui/Skeleton';
import { PERIOD_FILTERS, PERIOD_LABELS } from '@/constants/timeframes';
import { WinRateCurveCard } from '@/features/dashboard/WinRateCurveCard';
import { CalendarView } from '@/features/calendar/CalendarView';
import { LiveOrdersCard } from '@/features/dashboard/LiveOrdersCard';
import { KpiOverview } from '@/features/dashboard/KpiOverview';
import { GuardrailAlertBanner } from '@/features/risk/GuardrailAlertBanner';
import { PatternFormModal } from '@/features/patterns/PatternFormModal';

const AnalyticsView = lazy(() =>
  import('@/features/analytics/AnalyticsView').then((m) => ({ default: m.AnalyticsView }))
);
const StrategiesHubView = lazy(() =>
  import('@/features/patterns/StrategiesHubView').then((m) => ({ default: m.StrategiesHubView }))
);
const ProfileView = lazy(() =>
  import('@/features/profile/ProfileView').then((m) => ({ default: m.ProfileView }))
);
const NotesMacroView = lazy(() =>
  import('@/features/notes/NotesMacroView').then((m) => ({ default: m.NotesMacroView }))
);
const DayDetailView = lazy(() =>
  import('@/features/day/DayDetailView').then((m) => ({ default: m.DayDetailView }))
);
const TradeJournalView = lazy(() =>
  import('@/features/journal/TradeJournalView').then((m) => ({ default: m.TradeJournalView }))
);
import { Button } from '@/components/ui/Button';
import { patternService } from '@/services/patternService';
import { tradeService } from '@/services/tradeService';
import { bybitService } from '@/services/bybitService';
import { riskGuardrailsService } from '@/services/riskGuardrailsService';
import { evaluateGuardrailStatus } from '@/features/risk/DailyRiskGuardrailsCard';
import { calculatePerformanceMetrics } from '@/utils/calculations';
import { shouldShowFailureView, shouldShowWakingView } from '@/utils/connectionRecovery';
import { useDisclosure } from '@/hooks/useDisclosure';
import { WifiOff, RefreshCw, Layers, Clock } from 'lucide-react';
import { driveService } from '@/services/driveService';

function MainAppLayout() {
  const [activeTab, setActiveTab] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    const tab = params.get('tab') || 'dashboard';
    return tab === 'risk' ? 'patterns' : tab;
  });
  const [patterns, setPatterns] = useState([]);
  const [trades, setTrades] = useState([]);
  const [selectedDayDate, setSelectedDayDate] = useState(() => {
    const dateParam = new URLSearchParams(window.location.search).get('date');
    return dateParam && /^\d{4}-\d{2}-\d{2}$/.test(dateParam)
      ? dateParam
      : new Date().toISOString().split('T')[0];
  });
  const toast = useToast();
  const { isAdmin } = useAuth();
  const [isLoading, setIsLoading] = useState(true);
  const [patternToEdit, setPatternToEdit] = useState(null);
  const [selectedJournalOrder, setSelectedJournalOrder] = useState(null);
  const [selectedJournalTrade, setSelectedJournalTrade] = useState(null);
  const [notesFilterDate, setNotesFilterDate] = useState(null);
  const [driveStatus, setDriveStatus] = useState({ connected: false, checking: true, folderId: null });
  const [isAutoSyncing, setIsAutoSyncing] = useState(false);
  const [lastSyncAt, setLastSyncAt] = useState(null);
  const tradesSignatureRef = useRef('');
  const refreshInFlightRef = useRef(false);
  const [riskRules, setRiskRules] = useState(null);
  const lastGuardrailToastRef = useRef('');
  const mainRef = useRef(null);
  const [launchState, setLaunchState] = useState({ x: 0, y: -120, scale: 0.94 });

  const handleSelectTab = useCallback((nextTab, sourceRect = null) => {
    if (sourceRect && typeof window !== 'undefined') {
      const mainRect = mainRef.current?.getBoundingClientRect();
      const btnCenterX = sourceRect.left + sourceRect.width / 2;
      const btnCenterY = sourceRect.top + sourceRect.height / 2;
      const anchorX = mainRect ? mainRect.left + mainRect.width / 2 : window.innerWidth / 2;
      const anchorY = mainRect ? mainRect.top + 220 : window.innerHeight * 0.4;
      setLaunchState({
        x: Math.round(btnCenterX - anchorX),
        y: Math.round(btnCenterY - anchorY),
        scale: 0.08,
      });
    } else {
      setLaunchState({ x: 0, y: -24, scale: 0.94 });
    }
    setActiveTab(nextTab);
  }, []);

  // Preload lazy tab chunks quietly when idle so tab switches have zero skeleton flash
  useEffect(() => {
    const preload = () => {
      import('@/features/analytics/AnalyticsView').catch(() => {});
      import('@/features/patterns/StrategiesHubView').catch(() => {});
      import('@/features/notes/NotesMacroView').catch(() => {});
      import('@/features/day/DayDetailView').catch(() => {});
      import('@/features/journal/TradeJournalView').catch(() => {});
      if (isAdmin) {
        import('@/features/profile/ProfileView').catch(() => {});
      }
    };
    if (typeof window !== 'undefined' && typeof window.requestIdleCallback === 'function') {
      const id = window.requestIdleCallback(preload, { timeout: 1500 });
      return () => window.cancelIdleCallback(id);
    }
    const timer = setTimeout(preload, 900);
    return () => clearTimeout(timer);
  }, [isAdmin]);

  const patternModal = useDisclosure();

  // Detect Google Drive OAuth redirect in URL
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('drive_connected') === 'true') {
      toast.success({
        title: 'Google Drive Connected',
        message: 'Charts will now sync to your folder.',
        duration: 6000,
      });
      window.history.replaceState({}, document.title, window.location.pathname);
    } else if (params.get('auth_error')) {
      toast.error({
        title: 'Google OAuth Error',
        message: params.get('auth_error'),
      });
      window.history.replaceState({}, document.title, window.location.pathname);
    }

    // Check Drive status (Owner only)
    if (isAdmin) {
      driveService.getStatus().then((st) => {
        setDriveStatus({ connected: Boolean(st.connected), checking: false, folderId: st.folderId });
      });
    } else {
      setDriveStatus({ connected: false, checking: false, folderId: null });
    }
  }, [isAdmin]);

  useEffect(() => {
    riskGuardrailsService
      .get()
      .then((rules) => {
        if (rules) setRiskRules(rules);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!riskRules || !riskRules.enabled || trades.length === 0) return;
    const status = evaluateGuardrailStatus(trades, [], riskRules);
    const dailyBreaches = status.breaches.filter((b) => !b.startsWith('Strategy drawdown'));
    if (dailyBreaches.length > 0) {
      const sig = `${status.todayKey}:${dailyBreaches.join('|')}`;
      if (lastGuardrailToastRef.current !== sig) {
        lastGuardrailToastRef.current = sig;
        toast.error({
          title: 'Daily Risk Guardrail Breached',
          message: dailyBreaches[0],
          duration: 8000,
        });
      }
    }
  }, [trades, riskRules, toast]);

  useEffect(() => {
    if (!isAdmin && activeTab === 'profile') {
      setActiveTab('dashboard');
    }
  }, [isAdmin, activeTab]);

  // Sync activeTab & selectedDayDate with URL query params for refresh and Back/Forward
  useEffect(() => {
    const handlePopState = () => {
      const params = new URLSearchParams(window.location.search);
      const tab = params.get('tab') || 'dashboard';
      const date = params.get('date');
      setActiveTab(tab);
      if (date && /^\d{4}-\d{2}-\d{2}$/.test(date)) {
        setSelectedDayDate(date);
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.has('drive_connected') || params.has('auth_error')) return;
    const next = new URLSearchParams();
    if (activeTab && activeTab !== 'dashboard') next.set('tab', activeTab);
    if (activeTab === 'day-detail' && selectedDayDate) next.set('date', selectedDayDate);
    if (activeTab === 'calendar' && params.get('month')) next.set('month', params.get('month'));
    if (activeTab === 'patterns' && (params.get('view') === 'risk' || params.get('tab') === 'risk')) {
      next.set('view', 'risk');
    }
    const nextSearch = next.toString() ? `?${next.toString()}` : '';
    const nextUrl = `${window.location.pathname}${nextSearch}`;
    if (`${window.location.pathname}${window.location.search}` !== nextUrl) {
      window.history.pushState({}, '', nextUrl);
    }
  }, [activeTab, selectedDayDate]);

  const { selectedPatternId, setSelectedPatternId, selectedPeriod, setSelectedPeriod } = useFilters();
  const {
    serverStatus,
    serverError,
    isOfflineMode,
    isRetrying,
    isWakingUp,
    checkConnection,
    enableOfflineMode,
  } = useGlobalData();

  // Load production patterns & trades (merging database with permanent Bybit archive)
  const loadData = useCallback(async () => {
    setIsLoading(true);
    try {
      const [loadedPatterns, loadedTrades, archiveRes] = await Promise.all([
        patternService.getAll().catch(() => []),
        tradeService.getAll().catch(() => []),
        bybitService.getAllArchived().catch(() => ({ data: [] })),
      ]);

      const archivedList = (archiveRes?.data || []).map((t) => ({
        id: t.id,
        patternId: t.patternId || null,
        symbol: t.symbol,
        direction: t.side || t.direction || 'LONG',
        dateClosed: t.dateClosed,
        entry: t.entryPrice || t.entry,
        exit: t.exitPrice || t.exit,
        quantity: t.qty || t.quantity,
        fees: t.fee || t.fees || 0,
        stopLoss: t.stopLoss ?? null,
        rMultiple: t.rMultiple ?? null,
        netPnL: Number(t.netPnL) || 0,
        roi: t.roi || 0,
        openTime: t.openTime || null,
        closedTime: t.closedTime || t.updatedTime || null,
        createdAt: t.createdAt || null,
        source: t.source || 'bybit_archive',
      }));

      // Combine database trades and archived trades, deduplicating by ID
      const tradeMap = new Map();
      archivedList.forEach((t) => tradeMap.set(t.id, t));
      (loadedTrades || []).forEach((t) => tradeMap.set(t.id, t)); // DB trades take precedence

      const mergedTrades = Array.from(tradeMap.values());
      tradesSignatureRef.current = mergedTrades
        .map((t) => `${t.id}:${t.patternId ?? ''}:${t.netPnL}:${t.rMultiple ?? ''}`)
        .join('|');

      setPatterns(loadedPatterns && loadedPatterns.length > 0 ? loadedPatterns : []);
      setTrades(mergedTrades);
    } catch (err) {
      console.error('[App] Failed to load data:', err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  const prevServerStatusRef = useRef(serverStatus);
  useEffect(() => {
    const prev = prevServerStatusRef.current;
    prevServerStatusRef.current = serverStatus;
    if (prev === 'disconnected' && serverStatus === 'connected') {
      toast.success('Backend connection restored');
      loadData();
    }
  }, [serverStatus, toast, loadData]);

  // Silent refresh for trades without flashing global loading state
  const refreshTradesSilently = useCallback(async () => {
    if (refreshInFlightRef.current) return;
    refreshInFlightRef.current = true;
    try {
      const [loadedTrades, archiveRes] = await Promise.all([
        tradeService.getAll().catch(() => []),
        bybitService.getAllArchived().catch(() => ({ data: [] })),
      ]);

      const archivedList = (archiveRes?.data || []).map((t) => ({
        id: t.id,
        patternId: t.patternId || null,
        symbol: t.symbol,
        direction: t.side || t.direction || 'LONG',
        dateClosed: t.dateClosed,
        entry: t.entryPrice || t.entry,
        exit: t.exitPrice || t.exit,
        quantity: t.qty || t.quantity,
        fees: t.fee || t.fees || 0,
        stopLoss: t.stopLoss ?? null,
        rMultiple: t.rMultiple ?? null,
        netPnL: Number(t.netPnL) || 0,
        roi: t.roi || 0,
        openTime: t.openTime || null,
        closedTime: t.closedTime || t.updatedTime || null,
        createdAt: t.createdAt || null,
        source: t.source || 'bybit_archive',
      }));

      const tradeMap = new Map();
      archivedList.forEach((t) => tradeMap.set(t.id, t));
      (loadedTrades || []).forEach((t) => tradeMap.set(t.id, t));

      const merged = Array.from(tradeMap.values());
      const nextSig = merged
        .map((t) => `${t.id}:${t.patternId ?? ''}:${t.netPnL}:${t.rMultiple ?? ''}`)
        .join('|');

      if (nextSig !== tradesSignatureRef.current) {
        const prevCount = tradesSignatureRef.current ? tradesSignatureRef.current.split('|').length : 0;
        const diff = merged.length - prevCount;
        tradesSignatureRef.current = nextSig;
        setTrades(merged);
        setLastSyncAt(new Date().toISOString());

        if (prevCount > 0 && diff > 0) {
          toast.success(`Auto-synced ${diff} new trade${diff > 1 ? 's' : ''} from Bybit`);
        }
      }
    } catch (err) {
      console.warn('[App] Silent trade refresh failed:', err);
    } finally {
      refreshInFlightRef.current = false;
    }
  }, []);

  // Manual or initial exchange trade sync (Owner only)
  const runAutoExchangeSync = useCallback(async () => {
    if (!isAdmin) return;
    try {
      setIsAutoSyncing(true);
      const status = await bybitService.getStatus();
      if (!status?.connected) {
        return;
      }

      await bybitService.syncArchive(6);
      setLastSyncAt(new Date().toISOString());
      await refreshTradesSilently();
    } catch (err) {
      console.debug('[App] Auto-sync skipped:', err.message);
    } finally {
      setIsAutoSyncing(false);
    }
  }, [isAdmin, refreshTradesSilently]);

  useEffect(() => {
    loadData().then(() => {
      runAutoExchangeSync();
    });

    // Poll backend every 1 second for newly auto-synced Bybit trades
    const intervalId = setInterval(() => {
      if (document.visibilityState === 'visible') {
        refreshTradesSilently();
      }
    }, 1000);

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        refreshTradesSilently();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [loadData, runAutoExchangeSync, refreshTradesSilently]);

  // Filter trades based on active strategy and period selection
  const filteredTrades = useMemo(() => {
    let result = selectedPatternId === 'ALL'
      ? trades
      : trades.filter((t) => t.patternId === selectedPatternId);

    if (selectedPeriod && selectedPeriod !== 'ALL') {
      const lookbackDays = {
        [PERIOD_FILTERS.DAY]: 1,
        [PERIOD_FILTERS.WEEKLY]: 7,
        [PERIOD_FILTERS.MONTHLY]: 30,
        [PERIOD_FILTERS.QUARTERLY]: 90,
        [PERIOD_FILTERS.SIX_MONTH]: 180,
        [PERIOD_FILTERS.YEAR]: 365,
      }[selectedPeriod];

      if (lookbackDays) {
        const cutoffDate = new Date();
        cutoffDate.setDate(cutoffDate.getDate() - (lookbackDays - 1));
        const yyyy = cutoffDate.getFullYear();
        const mm = String(cutoffDate.getMonth() + 1).padStart(2, '0');
        const dd = String(cutoffDate.getDate()).padStart(2, '0');
        const cutoffKey = `${yyyy}-${mm}-${dd}`;
        result = result.filter((t) => t.dateClosed && t.dateClosed >= cutoffKey);
      }
    }

    return result;
  }, [trades, selectedPatternId, selectedPeriod]);

  // Aggregate metrics using strict formulas
  const metrics = useMemo(() => {
    return calculatePerformanceMetrics(filteredTrades);
  }, [filteredTrades]);

  // Find active strategy name
  const activeStrategyName = useMemo(() => {
    if (selectedPatternId === 'ALL') return 'All Strategies';
    const found = patterns.find((p) => p.id === selectedPatternId);
    return found ? found.name : 'All Strategies';
  }, [patterns, selectedPatternId]);

  const strategyOptions = useMemo(() => [
    { value: 'ALL', label: 'All Strategies', icon: Layers, badge: `${patterns.length}` },
    ...patterns.map((pat) => ({
      value: pat.id,
      label: pat.name,
      badge: pat.isArchived ? 'Archived' : pat.timeframe || pat.category,
    })),
  ], [patterns]);

  const timeframeOptions = useMemo(() => [
    { value: 'ALL', label: 'All Time', badge: 'All' },
    ...PERIOD_LABELS.map((item) => ({
      value: item.value,
      label: item.label,
      badge: item.bucket,
    })),
  ], []);

  // Handlers for Pattern CRUD (Create, Read, Update, Delete, Archive)
  const handleOpenAddPattern = () => {
    setPatternToEdit(null);
    patternModal.open();
  };

  const handleOpenEditPattern = (pat) => {
    setPatternToEdit(pat);
    patternModal.open();
  };

  const handleSaveOrUpdatePattern = async (formData, isEdit, id) => {
    try {
      if (isEdit && id) {
        const updated = await patternService.update(id, formData);
        setPatterns((prev) =>
          prev.map((p) => (p.id === id ? { ...p, ...formData, ...updated } : p))
        );
        toast.success('Strategy updated');
      } else {
        const saved = await patternService.create(formData);
        setPatterns((prev) => [...prev, saved]);
        toast.success('Strategy created');
      }
      setPatternToEdit(null);
    } catch (err) {
      console.error('[Pattern] Save/Update failed:', err);
      toast.error(`Failed to save strategy: ${err.message}`);
    }
  };

  const handleDeletePattern = async (id) => {
    try {
      await patternService.delete(id);
      setPatterns((prev) => prev.filter((p) => p.id !== id));
      toast.success('Strategy deleted');
      if (selectedPatternId === id) {
        window.location.reload();
      }
    } catch (err) {
      console.error('[Pattern] Delete failed:', err);
      toast.error(`Failed to delete strategy: ${err.message}`);
    }
  };

  const handleToggleArchive = async (id, isArchived) => {
    try {
      if (isArchived) {
        await patternService.unarchive(id);
        setPatterns((prev) => prev.map((p) => (p.id === id ? { ...p, isArchived: false } : p)));
        toast.info('Strategy restored');
      } else {
        await patternService.archive(id);
        setPatterns((prev) => prev.map((p) => (p.id === id ? { ...p, isArchived: true } : p)));
        toast.info('Strategy archived');
      }
    } catch (err) {
      console.error('[Pattern] Archive toggle failed:', err);
      toast.error(`Failed to update pattern: ${err.message}`);
    }
  };

  // Handlers for Trade CRUD with error handling
  const handleSaveTrade = async (newTrd) => {
    try {
      const saved = await tradeService.create(newTrd);
      setTrades((prev) => [saved, ...prev]);
      toast.success('Trade logged');
    } catch (err) {
      console.error('[Trade] Save failed:', err);
      toast.error(`Failed to log trade: ${err.message}`);
    }
  };

  // Calendar Day click -> opens Day Detail & Multi-timeframe Market View
  const handleOpenDayDetail = (dateString) => {
    setSelectedDayDate(dateString);
    setActiveTab('day-detail');
  };

  const handleOpenJournalForOrder = (order) => {
    setSelectedJournalOrder({ ...order, _openedAt: Date.now() });
    setActiveTab('journal');
  };

  const handleOpenJournalForTrade = (trade, subPage = 'COMPLETED') => {
    setSelectedJournalTrade({ trade, subPage, _openedAt: Date.now() });
    setActiveTab('journal');
  };

  // Show friendly cold-start screen while waking a sleeping Render backend
  if (
    shouldShowWakingView({
      isWakingUp,
      serverStatus,
      isOfflineMode,
      tradesCount: trades.length,
      patternsCount: patterns.length,
    })
  ) {
    return (
      <div className="min-h-screen w-screen flex items-center justify-center p-4 bg-background font-sans">
        <div className="max-w-md w-full rounded-xl p-6 sm:p-8 space-y-5 border border-border bg-card shadow-sm text-center">
          <div className="w-10 h-10 mx-auto rounded-full border-2 border-primary border-t-transparent animate-spin" />
          <div className="space-y-1.5">
            <h1 className="text-lg font-semibold text-foreground tracking-tight">
              Waking up backend server...
            </h1>
            <p className="text-xs text-muted-foreground leading-relaxed">
              The server went to sleep after inactivity. Connecting automatically — this usually takes 30–50 seconds.
            </p>
          </div>
          <Button
            variant="secondary"
            size="sm"
            onClick={enableOfflineMode}
            className="mx-auto"
          >
            Work in Offline Mode
          </Button>
        </div>
      </div>
    );
  }

  // If server is unreachable and no offline mode chosen
  if (
    shouldShowFailureView({
      serverStatus,
      isWakingUp,
      isOfflineMode,
      tradesCount: trades.length,
      patternsCount: patterns.length,
      isLoading,
    })
  ) {
    return (
      <ServerFailureView
        error={serverError}
        onRetry={async () => {
          await checkConnection();
          await loadData();
        }}
        onEnableOffline={enableOfflineMode}
        isRetrying={isRetrying}
      />
    );
  }

  const activeTabTitles = {
    dashboard: 'Dashboard',
    'day-detail': `Day View: ${selectedDayDate}`,
    calendar: 'Calendar View',
    journal: 'Trade Journal',
    'notes-macro': 'Notes & Macro',
    analytics: 'Performance Analytics',
    patterns: 'Setups & Risk',
    profile: 'Profile & Integrations',
  };

  return (
    <div className="min-h-screen w-full bg-background text-foreground font-sans relative transition-colors duration-150">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-50 focus:px-4 focus:py-2 focus:rounded-full focus:bg-primary focus:text-primary-foreground focus:text-xs focus:font-semibold"
      >
        Skip to main content
      </a>

      <div className="max-w-[1360px] mx-auto px-4 md:px-6 pt-0 pb-24 lg:pb-8 flex flex-col gap-6">
        <TopHeader
          activeTab={activeTab}
          setActiveTab={handleSelectTab}
          lastSyncAt={lastSyncAt}
        />

        {/* Offline / Toast Banners */}
        {serverStatus === 'disconnected' && (
          <div className="rounded-lg bg-card border border-border px-4 py-2.5 flex items-center justify-between text-xs text-foreground shadow-card animate-fade-in">
            <div className="flex items-center gap-2">
              <WifiOff className="w-3.5 h-3.5 text-warning shrink-0" />
              <span className="text-muted-foreground">Backend server is offline. Running in local mode.</span>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={async () => {
                await checkConnection();
                await loadData();
              }}
              isLoading={isRetrying}
              icon={RefreshCw}
            >
              Reconnect
            </Button>
          </div>
        )}

        <main ref={mainRef} id="main-content" className="overflow-x-clip focus:outline-none focus-visible:outline-none">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={activeTab}
              style={{ transformOrigin: '50% 220px' }}
              initial={{
                opacity: 0.15,
                scale: launchState.scale,
                x: launchState.x,
                y: launchState.y,
                borderRadius: '28px',
              }}
              animate={{
                opacity: 1,
                scale: 1,
                x: 0,
                y: 0,
                borderRadius: '0px',
              }}
              exit={{
                opacity: 0,
                scale: 0.96,
                transition: { duration: 0.12, ease: [0.4, 0, 1, 1] },
              }}
              transition={{ type: 'spring', stiffness: 250, damping: 27, mass: 0.85 }}
              className="flex flex-col gap-6"
            >
          {/* 1. DASHBOARD TAB */}
          {activeTab === 'dashboard' && (
            <div className="flex flex-col gap-6">
              {/* Page Header & Filter Row */}
              <section className="flex flex-col md:flex-row md:items-end justify-between gap-4">
                <div className="flex flex-col gap-1">
                  <h1 className="text-[28px] md:text-[40px] leading-[34px] md:leading-[46px] font-bold tracking-[-0.025em] text-foreground">
                    Dashboard
                  </h1>
                  <p className="text-[13px] leading-[19px] text-muted-foreground tabular-nums">
                    {metrics.totalTrades} closed trades · {metrics.winRate.toFixed(1)}% win rate · {activeStrategyName}
                  </p>
                </div>

                <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2">
                  <Dropdown
                    label="Strategy"
                    value={selectedPatternId}
                    onChange={setSelectedPatternId}
                    options={strategyOptions}
                    icon={Layers}
                    placeholder="All Strategies"
                    className="w-full sm:w-auto sm:min-w-[195px]"
                    listClassName="max-h-[204px]"
                  />
                  <Dropdown
                    label="Period"
                    align="right"
                    value={selectedPeriod}
                    onChange={setSelectedPeriod}
                    options={timeframeOptions}
                    icon={Clock}
                    placeholder="Select Period"
                    className="w-full sm:w-auto sm:min-w-[165px]"
                    listClassName="max-h-[204px]"
                  />
                </div>
              </section>

              <GuardrailAlertBanner trades={trades} />

              <KpiOverview metrics={metrics} isLoading={isLoading} selectedPeriod={selectedPeriod} />

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
                <div className="lg:col-span-5 flex flex-col">
                  <WinRateCurveCard
                    metrics={metrics}
                    trades={filteredTrades}
                    strategyName={activeStrategyName}
                    isLoading={isLoading}
                  />
                </div>

                <div className="lg:col-span-7 flex flex-col">
                  <CalendarView
                    trades={filteredTrades}
                    onSelectDate={handleOpenDayDetail}
                    isLoading={isLoading}
                  />
                </div>
              </div>

              <LiveOrdersCard onOpenJournal={handleOpenJournalForOrder} />
            </div>
          )}

          {/* 2. DAY DETAIL & MULTI-TIMEFRAME VIEW */}
          {activeTab === 'day-detail' && (
            <Suspense fallback={<ChartCardSkeleton />}>
              <DayDetailView
                dateString={selectedDayDate}
                trades={trades}
                patterns={patterns}
                onBack={() => setActiveTab('calendar')}
                onOpenTradeJournal={handleOpenJournalForTrade}
              />
            </Suspense>
          )}

          {/* 3. CALENDAR TAB */}
          {activeTab === 'calendar' && (
            <div className="font-sans">
              <CalendarView
                trades={filteredTrades}
                onSelectDate={handleOpenDayDetail}
                variant="full"
                isLoading={isLoading}
                headerExtra={
                  <>
                    <Dropdown
                      label="Strategy"
                      value={selectedPatternId}
                      onChange={setSelectedPatternId}
                      options={strategyOptions}
                      icon={Layers}
                      placeholder="All Strategies"
                      className="col-span-2 sm:col-span-1 w-full sm:w-auto sm:min-w-[195px]"
                      listClassName="max-h-[204px]"
                    />
                    <Dropdown
                      label="Period"
                      value={selectedPeriod}
                      onChange={setSelectedPeriod}
                      options={timeframeOptions}
                      icon={Clock}
                      placeholder="Select Period"
                      className="w-full sm:w-auto sm:min-w-[165px]"
                      listClassName="max-h-[204px]"
                    />
                  </>
                }
              />
            </div>
          )}

          {/* 3B. FULL TRADE JOURNAL TAB */}
          {activeTab === 'journal' && (
            <Suspense fallback={<ChartCardSkeleton />}>
              <TradeJournalView
                patterns={patterns}
                trades={trades}
                initialOrder={selectedJournalOrder}
                initialTradeTarget={selectedJournalTrade}
                onJournalSaved={refreshTradesSilently}
                readOnly={!isAdmin}
              />
            </Suspense>
          )}

          {/* 3C. NOTES & MACRO TAB */}
          {activeTab === 'notes-macro' && (
            <Suspense fallback={<ChartCardSkeleton />}>
              <NotesMacroView
                trades={trades}
                patterns={patterns}
                initialDate={notesFilterDate}
                onClearInitialDate={() => setNotesFilterDate(null)}
                readOnly={!isAdmin}
              />
            </Suspense>
          )}

          {/* 4. ANALYTICS TAB */}
          {activeTab === 'analytics' && (
            <div className="animate-fade-in font-sans">
              <Suspense
                fallback={
                  <div className="space-y-8">
                    <KpiStripSkeleton count={4} />
                    <ChartCardSkeleton showStats={false} />
                  </div>
                }
              >
                <AnalyticsView
                  trades={filteredTrades}
                  patterns={patterns}
                  isLoading={isLoading}
                  headerExtra={
                    <>
                      <Dropdown
                        label="Strategy"
                        align="right"
                        value={selectedPatternId}
                        onChange={setSelectedPatternId}
                        options={strategyOptions}
                        icon={Layers}
                        placeholder="All Strategies"
                        className="w-full sm:w-auto sm:min-w-[195px]"
                        listClassName="max-h-[204px]"
                      />
                      <Dropdown
                        label="Period"
                        value={selectedPeriod}
                        onChange={setSelectedPeriod}
                        options={timeframeOptions}
                        icon={Clock}
                        placeholder="Select Period"
                        className="w-full sm:w-auto sm:min-w-[165px]"
                        listClassName="max-h-[204px]"
                      />
                    </>
                  }
                />
              </Suspense>
            </div>
          )}

          {/* 5. PATTERNS & RISK HUB TAB */}
          {(activeTab === 'patterns' || activeTab === 'risk') && (
            <Suspense fallback={<ChartCardSkeleton />}>
              <StrategiesHubView
                patterns={patterns}
                trades={trades}
                isLoading={isLoading}
                readOnly={!isAdmin}
                onAddPattern={handleOpenAddPattern}
                onEditPattern={handleOpenEditPattern}
                onDeletePattern={handleDeletePattern}
                onToggleArchive={handleToggleArchive}
                onSelectStrategyAnalytics={(patternId) => {
                  setSelectedPatternId(patternId);
                  setActiveTab('analytics');
                }}
              />
            </Suspense>
          )}

          {/* 7. PROFILE TAB (Owner Only) */}
          {activeTab === 'profile' && isAdmin && (
            <Suspense fallback={<ChartCardSkeleton />}>
              <ProfileView
                driveStatus={driveStatus}
                onDriveStatusChange={setDriveStatus}
                tradesCount={trades.length}
                patternsCount={patterns.length}
                onArchiveUpdated={loadData}
              />
            </Suspense>
          )}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      {/* Modals */}
      <PatternFormModal
        isOpen={patternModal.isOpen}
        onClose={() => {
          patternModal.close();
          setPatternToEdit(null);
        }}
        onSave={handleSaveOrUpdatePattern}
        patternToEdit={patternToEdit}
        existingNames={patterns.map((p) => p.name)}
      />
    </div>
  );
}

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <GlobalErrorBoundary>
        <ThemeProvider>
          <ToastProvider>
            <AuthProvider>
              <GlobalDataProvider>
                <FilterProvider>
                  <MainAppLayout />
                </FilterProvider>
              </GlobalDataProvider>
            </AuthProvider>
          </ToastProvider>
        </ThemeProvider>
      </GlobalErrorBoundary>
    </MotionConfig>
  );
}
