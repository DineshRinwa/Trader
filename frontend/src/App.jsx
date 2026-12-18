import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { FilterProvider, useFilters } from '@/context/FilterContext';
import { ThemeProvider } from '@/context/ThemeContext';
import { GlobalDataProvider, useGlobalData } from '@/context/GlobalDataContext';
import { GlobalErrorBoundary } from '@/components/feedback/GlobalErrorBoundary';
import { ServerFailureView } from '@/components/feedback/ServerFailureView';
import { TopHeader } from '@/components/layout/TopHeader';
import { Dropdown } from '@/components/ui/Dropdown';
import { PERIOD_FILTERS, PERIOD_LABELS } from '@/constants/timeframes';
import { WinRateCurveCard } from '@/features/dashboard/WinRateCurveCard';
import { CalendarView } from '@/features/calendar/CalendarView';
import { AnalyticsView } from '@/features/analytics/AnalyticsView';
import { LiveOrdersCard } from '@/features/dashboard/LiveOrdersCard';
import { KpiOverview } from '@/features/dashboard/KpiOverview';
import { PatternFilterBar } from '@/features/dashboard/PatternFilterBar';
import { StrategiesHubView } from '@/features/patterns/StrategiesHubView';
import { ProfileView } from '@/features/profile/ProfileView';
import { NotesMacroView } from '@/features/notes/NotesMacroView';
import { DayDetailView } from '@/features/day/DayDetailView';
import { TradeJournalView } from '@/features/journal/TradeJournalView';
import { PatternFormModal } from '@/features/patterns/PatternFormModal';
import { Button } from '@/components/ui/Button';
import { patternService } from '@/services/patternService';
import { tradeService } from '@/services/tradeService';
import { bybitService } from '@/services/bybitService';
import { calculatePerformanceMetrics } from '@/utils/calculations';
import { useDisclosure } from '@/hooks/useDisclosure';
import { WifiOff, RefreshCw, AlertCircle, CheckCircle2, Layers, Clock, Download } from 'lucide-react';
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
  const [isLoading, setIsLoading] = useState(true);
  const [actionError, setActionError] = useState(null);
  const [patternToEdit, setPatternToEdit] = useState(null);
  const [selectedJournalOrder, setSelectedJournalOrder] = useState(null);
  const [selectedJournalTrade, setSelectedJournalTrade] = useState(null);
  const [notesFilterDate, setNotesFilterDate] = useState(null);
  const [driveStatus, setDriveStatus] = useState({ connected: false, checking: true, folderId: null });
  const [driveSuccessToast, setDriveSuccessToast] = useState(null);
  const [autoSyncToast, setAutoSyncToast] = useState(null);
  const [isAutoSyncing, setIsAutoSyncing] = useState(false);
  const [lastSyncAt, setLastSyncAt] = useState(null);
  const tradesSignatureRef = useRef('');
  const refreshInFlightRef = useRef(false);

  const patternModal = useDisclosure();

  // Detect Google Drive OAuth redirect in URL
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('drive_connected') === 'true') {
      setDriveSuccessToast('Google Drive connected successfully! Charts will now sync to your folder.');
      window.history.replaceState({}, document.title, window.location.pathname);
      setTimeout(() => setDriveSuccessToast(null), 6000);
    } else if (params.get('auth_error')) {
      setActionError(`Google OAuth Error: ${params.get('auth_error')}`);
      window.history.replaceState({}, document.title, window.location.pathname);
    }

    // Check Drive status
    driveService.getStatus().then((st) => {
      setDriveStatus({ connected: Boolean(st.connected), checking: false, folderId: st.folderId });
    });
  }, []);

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
    checkConnection,
    enableOfflineMode,
  } = useGlobalData();

  // Load production patterns & trades (merging database with permanent Bybit archive)
  const loadData = useCallback(async () => {
    setIsLoading(true);
    setActionError(null);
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
        source: t.source || 'bybit_archive',
      }));

      // Combine database trades and archived trades, deduplicating by ID
      const tradeMap = new Map();
      archivedList.forEach((t) => tradeMap.set(t.id, t));
      (loadedTrades || []).forEach((t) => tradeMap.set(t.id, t)); // DB trades take precedence

      const mergedTrades = Array.from(tradeMap.values());
      tradesSignatureRef.current = mergedTrades
        .map((t) => `${t.id}:${t.netPnL}:${t.rMultiple ?? ''}`)
        .join('|');

      setPatterns(loadedPatterns && loadedPatterns.length > 0 ? loadedPatterns : []);
      setTrades(mergedTrades);
    } catch (err) {
      console.error('[App] Failed to load data:', err);
    } finally {
      setIsLoading(false);
    }
  }, []);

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
        source: t.source || 'bybit_archive',
      }));

      const tradeMap = new Map();
      archivedList.forEach((t) => tradeMap.set(t.id, t));
      (loadedTrades || []).forEach((t) => tradeMap.set(t.id, t));

      const merged = Array.from(tradeMap.values());
      const nextSig = merged
        .map((t) => `${t.id}:${t.netPnL}:${t.rMultiple ?? ''}`)
        .join('|');

      if (nextSig !== tradesSignatureRef.current) {
        const prevCount = tradesSignatureRef.current ? tradesSignatureRef.current.split('|').length : 0;
        const diff = merged.length - prevCount;
        tradesSignatureRef.current = nextSig;
        setTrades(merged);
        setLastSyncAt(new Date().toISOString());

        if (prevCount > 0 && diff > 0) {
          setAutoSyncToast(`Auto-synced ${diff} new trade${diff > 1 ? 's' : ''} from Bybit`);
          setTimeout(() => setAutoSyncToast(null), 5000);
        }
      }
    } catch (err) {
      console.warn('[App] Silent trade refresh failed:', err);
    } finally {
      refreshInFlightRef.current = false;
    }
  }, []);

  // Manual or initial exchange trade sync
  const runAutoExchangeSync = useCallback(async () => {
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
  }, [refreshTradesSilently]);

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
        const cutoff = new Date(Date.now() - lookbackDays * 24 * 60 * 60 * 1000);
        result = result.filter((t) => {
          if (!t.dateClosed) return false;
          const d = new Date(t.dateClosed);
          return !Number.isNaN(d.getTime()) && d >= cutoff;
        });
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

  const handleExportCsv = useCallback(() => {
    const headers = ['Date', 'Symbol', 'Direction', 'Entry', 'Exit', 'Quantity', 'Net PnL', 'R Multiple'];
    const rows = filteredTrades.map((t) => [
      t.dateClosed,
      t.symbol,
      t.direction || t.side || '',
      t.entry ?? '',
      t.exit ?? '',
      t.quantity ?? '',
      t.netPnL ?? 0,
      t.rMultiple ?? '',
    ]);
    const csv = [headers, ...rows].map((r) => r.map((v) => `"${String(v).replaceAll('"', '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `nag-funds-trades-${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }, [filteredTrades]);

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
      setActionError(null);
      if (isEdit && id) {
        const updated = await patternService.update(id, formData);
        setPatterns((prev) =>
          prev.map((p) => (p.id === id ? { ...p, ...formData, ...updated } : p))
        );
      } else {
        const saved = await patternService.create(formData);
        setPatterns((prev) => [...prev, saved]);
      }
      setPatternToEdit(null);
    } catch (err) {
      console.error('[Pattern] Save/Update failed:', err);
      setActionError(`Failed to save strategy: ${err.message}`);
    }
  };

  const handleDeletePattern = async (id) => {
    try {
      setActionError(null);
      await patternService.delete(id);
      setPatterns((prev) => prev.filter((p) => p.id !== id));
      if (selectedPatternId === id) {
        window.location.reload();
      }
    } catch (err) {
      console.error('[Pattern] Delete failed:', err);
      setActionError(`Failed to delete strategy: ${err.message}`);
    }
  };

  const handleToggleArchive = async (id, isArchived) => {
    try {
      setActionError(null);
      if (isArchived) {
        await patternService.unarchive(id);
        setPatterns((prev) => prev.map((p) => (p.id === id ? { ...p, isArchived: false } : p)));
      } else {
        await patternService.archive(id);
        setPatterns((prev) => prev.map((p) => (p.id === id ? { ...p, isArchived: true } : p)));
      }
    } catch (err) {
      console.error('[Pattern] Archive toggle failed:', err);
      setActionError(`Failed to update pattern: ${err.message}`);
    }
  };

  // Handlers for Trade CRUD with error handling
  const handleSaveTrade = async (newTrd) => {
    try {
      setActionError(null);
      const saved = await tradeService.create(newTrd);
      setTrades((prev) => [saved, ...prev]);
    } catch (err) {
      console.error('[Trade] Save failed:', err);
      setActionError(`Failed to log trade: ${err.message}`);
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

  // If server is unreachable and no offline mode chosen
  if (serverStatus === 'disconnected' && !isOfflineMode && trades.length === 0 && patterns.length === 0 && !isLoading) {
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
          setActiveTab={setActiveTab}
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

        {actionError && (
          <div role="alert" className="rounded-lg bg-loss-surface border border-loss/20 px-4 py-2.5 flex items-center justify-between text-xs text-on-loss-surface animate-fade-in">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              <span className="font-medium">{actionError}</span>
            </div>
            <button type="button" onClick={() => setActionError(null)} className="hover:underline cursor-pointer font-semibold">
              Dismiss
            </button>
          </div>
        )}

        {driveSuccessToast && (
          <div role="status" className="rounded-lg bg-profit-surface border border-profit/20 px-4 py-2.5 flex items-center justify-between text-xs text-on-profit-surface animate-fade-in">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span className="font-medium">{driveSuccessToast}</span>
            </div>
            <button type="button" onClick={() => setDriveSuccessToast(null)} className="hover:underline cursor-pointer font-semibold">
              Dismiss
            </button>
          </div>
        )}

        {autoSyncToast && (
          <div role="status" className="rounded-lg bg-profit-surface border border-profit/20 px-4 py-2.5 flex items-center justify-between text-xs text-on-profit-surface animate-fade-in">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span className="font-medium">{autoSyncToast}</span>
            </div>
            <button type="button" onClick={() => setAutoSyncToast(null)} className="hover:underline cursor-pointer font-semibold">
              Dismiss
            </button>
          </div>
        )}

        <main id="main-content" className="flex flex-col gap-6 focus:outline-none focus-visible:outline-none">
          {/* 1. DASHBOARD TAB */}
          {activeTab === 'dashboard' && (
            <div className="flex flex-col gap-6 animate-fade-in">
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

                <div className="flex flex-wrap items-center gap-2">
                  <Dropdown
                    label="Strategy"
                    value={selectedPatternId}
                    onChange={setSelectedPatternId}
                    options={strategyOptions}
                    icon={Layers}
                    placeholder="All Strategies"
                  />
                  <Dropdown
                    label="Period"
                    value={selectedPeriod}
                    onChange={setSelectedPeriod}
                    options={timeframeOptions}
                    icon={Clock}
                    placeholder="Select Period"
                  />
                  <Button variant="secondary" size="md" icon={Download} onClick={handleExportCsv}>
                    Export CSV
                  </Button>
                </div>
              </section>

              <KpiOverview metrics={metrics} isLoading={isLoading} />

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
                <div className="lg:col-span-5 flex flex-col">
                  <WinRateCurveCard
                    metrics={metrics}
                    trades={filteredTrades}
                    strategyName={activeStrategyName}
                  />
                </div>

                <div className="lg:col-span-7 flex flex-col">
                  <CalendarView
                    trades={filteredTrades}
                    onSelectDate={handleOpenDayDetail}
                  />
                </div>
              </div>

              <LiveOrdersCard onOpenJournal={handleOpenJournalForOrder} />
            </div>
          )}

          {/* 2. DAY DETAIL & MULTI-TIMEFRAME VIEW */}
          {activeTab === 'day-detail' && (
            <DayDetailView
              dateString={selectedDayDate}
              trades={trades}
              patterns={patterns}
              onBack={() => setActiveTab('calendar')}
              onOpenTradeJournal={handleOpenJournalForTrade}
              onOpenJournalTab={() => setActiveTab('journal')}
              onOpenNotesMacro={(dateStr) => {
                setNotesFilterDate(dateStr);
                setActiveTab('notes-macro');
              }}
            />
          )}

          {/* 3. CALENDAR TAB */}
          {activeTab === 'calendar' && (
            <div className="animate-fade-in font-sans">
              <CalendarView
                trades={filteredTrades}
                onSelectDate={handleOpenDayDetail}
                variant="full"
                headerExtra={
                  <>
                    <Dropdown
                      label="Strategy"
                      value={selectedPatternId}
                      onChange={setSelectedPatternId}
                      options={strategyOptions}
                      icon={Layers}
                      placeholder="All Strategies"
                    />
                    <Dropdown
                      label="Period"
                      value={selectedPeriod}
                      onChange={setSelectedPeriod}
                      options={timeframeOptions}
                      icon={Clock}
                      placeholder="Select Period"
                    />
                  </>
                }
              />
            </div>
          )}

          {/* 3B. FULL TRADE JOURNAL TAB */}
          {activeTab === 'journal' && (
            <TradeJournalView
              patterns={patterns}
              trades={trades}
              initialOrder={selectedJournalOrder}
              initialTradeTarget={selectedJournalTrade}
            />
          )}

          {/* 3C. NOTES & MACRO TAB */}
          {activeTab === 'notes-macro' && (
            <NotesMacroView
              trades={trades}
              patterns={patterns}
              initialDate={notesFilterDate}
              onClearInitialDate={() => setNotesFilterDate(null)}
            />
          )}

          {/* 4. ANALYTICS TAB */}
          {activeTab === 'analytics' && (
            <div className="animate-fade-in font-sans">
              <AnalyticsView
                trades={filteredTrades}
                patterns={patterns}
                onArchiveUpdated={loadData}
              />
            </div>
          )}

          {/* 5. PATTERNS & RISK HUB TAB */}
          {(activeTab === 'patterns' || activeTab === 'risk') && (
            <StrategiesHubView
              patterns={patterns}
              trades={trades}
              isLoading={isLoading}
              onAddPattern={handleOpenAddPattern}
              onEditPattern={handleOpenEditPattern}
              onDeletePattern={handleDeletePattern}
              onToggleArchive={handleToggleArchive}
            />
          )}

          {/* 7. PROFILE TAB */}
          {activeTab === 'profile' && (
            <ProfileView
              driveStatus={driveStatus}
              onDriveStatusChange={setDriveStatus}
              tradesCount={trades.length}
              patternsCount={patterns.length}
            />
          )}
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
    <GlobalErrorBoundary>
      <GlobalDataProvider>
        <ThemeProvider>
          <FilterProvider>
            <MainAppLayout />
          </FilterProvider>
        </ThemeProvider>
      </GlobalDataProvider>
    </GlobalErrorBoundary>
  );
}
