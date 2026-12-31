import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { bybitService } from '@/services/bybitService';
import { driveService } from '@/services/driveService';
import { tradeJournalService } from '@/services/tradeJournalService';
import { formatCurrency } from '@/utils/formatters';
import {
  StageImageUploader,
  commitStageImages,
  cleanupRemovedStageImages,
  revokeStagePendingPreviews,
} from '@/features/journal/StageImageUploader';
import { JournalReportView } from '@/features/journal/JournalReportView';
import { GuardrailAlertBanner } from '@/features/risk/GuardrailAlertBanner';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Input, Textarea } from '@/components/ui/Input';
import { Dropdown } from '@/components/ui/Dropdown';
import { DatePicker } from '@/components/ui/DatePicker';
import { Modal } from '@/components/ui/Modal';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { TableRowsSkeleton } from '@/components/ui/Skeleton';
import { useToast } from '@/context/ToastContext';
import {
  Activity,
  Archive,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  FileText,
  Lock,
  PencilLine,
  Save,
  Search,
  ShieldAlert,
  Target,
  Trash2,
  X,
} from 'lucide-react';

const DATE_PRESETS = [
  { id: 'ALL', label: 'All' },
  { id: '1D', label: '1D', days: 1 },
  { id: '1W', label: '1W', days: 7 },
  { id: '1M', label: '1M', days: 30 },
  { id: '1Q', label: '1Q', days: 90 },
  { id: '1Y', label: '1Y', days: 365 },
];

function getQueueTimestamp(item) {
  const raw = item?.raw || {};
  const candidates = [raw.closedTime, raw.updatedAt, raw.createdAt, raw.openTime];
  for (const val of candidates) {
    if (val === null || val === undefined || val === '') continue;
    const num = Number(val);
    if (Number.isFinite(num) && num > 0) return num;
    const parsed = Date.parse(val);
    if (!Number.isNaN(parsed)) return parsed;
  }
  if (raw.dateClosed) {
    const parsed = Date.parse(`${raw.dateClosed}T23:59:59`);
    if (!Number.isNaN(parsed)) return parsed;
  }
  return 0;
}

const LIVE_STATUS_OPTIONS = [
  { value: 'PRE_TRADE', label: 'Stage 1 · Pre-Trade' },
  { value: 'MONITORING', label: 'Monitoring Live' },
];

const STATUS_OPTIONS = [
  ...LIVE_STATUS_OPTIONS,
  { value: 'SL_HIT', label: 'Stage 2 · SL Hit' },
  { value: 'TP_HIT', label: 'Stage 3 · TP Hit' },
  { value: 'CLOSED', label: 'Closed & Reviewed' },
];

const SESSION_OPTIONS = [
  { value: '', label: 'Select session...' },
  { value: 'ASIA', label: 'Asia Session' },
  { value: 'LONDON', label: 'London Session' },
  { value: 'NEW_YORK', label: 'New York Session' },
  { value: 'LONDON_NY_OVERLAP', label: 'London / NY Overlap' },
  { value: 'WEEKEND', label: 'Weekend / Low Liquidity' },
];

const MISTAKE_TAG_PRESETS = [
  'FOMO',
  'Early Exit',
  'Over-sized',
  'Moved SL',
  'Revenge Trade',
  'Late Entry',
  'No Confluence',
];

const EMPTY_FORM = {
  id: null,
  orderKey: '',
  bybitOrderId: '',
  tradeId: null,
  patternId: '',
  symbol: '',
  side: 'LONG',
  orderType: 'LIMIT',
  status: 'PRE_TRADE',
  entryPrice: '',
  stopLoss: '',
  takeProfit: '',
  entryReason: '',
  marketCondition: '',
  coinCondition: '',
  liq7d: '',
  liq30d: '',
  session: '',
  plannedExit: '',
  prePsychology: '',
  slReason: '',
  volumeCondition: 'NORMAL',
  exitMarketCondition: '',
  exitSession: '',
  liqHit: '',
  postPsychology: '',
  mistakes: '',
  mistakeTags: [],
  followedPlan: null,
  bestExecution: '',
  nextTimeImprovement: '',
  preImages: [],
  slImages: [],
  tpImages: [],
};

function formatDuration(openMs, closedMs) {
  if (!openMs || !closedMs || closedMs <= openMs) return '—';
  const totalSec = Math.floor((closedMs - openMs) / 1000);
  const days = Math.floor(totalSec / 86400);
  const hrs = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (days > 0) return `${days}d ${hrs}h ${mins}m`;
  if (hrs > 0) return `${hrs}h ${mins}m ${secs}s`;
  if (mins > 0) return `${mins}m ${secs}s`;
  return `${secs}s`;
}

function formatPrice(val) {
  if (val === '' || val === null || val === undefined) return '—';
  const n = Number(val);
  if (!Number.isFinite(n)) return '—';
  return `$${n.toFixed(Math.abs(n) >= 1 ? 2 : 4)}`;
}

function formatDateTime(ms, fallbackDate, fallbackTime) {
  if (ms && Number.isFinite(Number(ms)) && Number(ms) > 0) {
    const d = new Date(Number(ms));
    if (!Number.isNaN(d.getTime())) {
      return d.toLocaleString('en-US', {
        month: 'short',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
      });
    }
  }
  if (fallbackDate) return fallbackTime ? `${fallbackDate} · ${fallbackTime}` : fallbackDate;
  return '—';
}

export function detectSessionFromTimestamp(ms) {
  const ts = Number(ms);
  const d = Number.isFinite(ts) && ts > 0 ? new Date(ts) : new Date();
  if (Number.isNaN(d.getTime())) return 'ASIA';
  const day = d.getUTCDay();
  if (day === 0 || day === 6) return 'WEEKEND';
  const hour = d.getUTCHours();
  if (hour >= 7 && hour < 12) return 'LONDON';
  if (hour >= 12 && hour < 16) return 'LONDON_NY_OVERLAP';
  if (hour >= 16 && hour < 21) return 'NEW_YORK';
  return 'ASIA';
}

export function normalizeSide(side) {
  const s = String(side || '').toUpperCase();
  return s === 'SHORT' || s === 'SELL' ? 'SHORT' : 'LONG';
}

export function buildOrderKeyFromLiveItem(item) {
  if (!item) return '';
  if (item.orderId) return item.orderId;
  const suffix = item.openOrderId || item.createdTime;
  const base = `POS:${item.symbol || 'UNKNOWN'}:${normalizeSide(item.side)}`;
  return suffix ? `${base}:${suffix}` : base;
}

function mapLiveResponseToItems(liveRes) {
  const rawOrders = liveRes?.openOrders || [];

  const positions = (liveRes?.positions || []).map((p) => {
    const slOrder = rawOrders.find(
      (o) => o.symbol === p.symbol && String(o.stopOrderType || '').toLowerCase().includes('stoploss')
    );
    const tpOrder = rawOrders.find(
      (o) => o.symbol === p.symbol && String(o.stopOrderType || '').toLowerCase().includes('takeprofit')
    );
    return {
      orderKey: buildOrderKeyFromLiveItem(p),
      bybitOrderId: p.openOrderId || null,
      symbol: p.symbol,
      side: normalizeSide(p.side),
      orderType: 'LIVE_POSITION',
      entryPrice: String(p.entryPrice ?? ''),
      stopLoss: String(p.stopLoss ?? slOrder?.triggerPrice ?? slOrder?.price ?? ''),
      takeProfit: String(p.takeProfit ?? tpOrder?.triggerPrice ?? tpOrder?.price ?? ''),
      markPrice: p.markPrice ?? null,
      unrealisedPnl: p.unrealisedPnl ?? 0,
      size: p.size ?? 0,
      positionValue: p.positionValue ?? 0,
      leverage: p.leverage ?? 1,
      positionIM: p.positionIM ?? 0,
      tradeMode: p.tradeMode || 'Cross',
      liqPrice: p.liqPrice ?? null,
      createdTime: p.createdTime ?? null,
      curRealisedPnl: p.curRealisedPnl ?? 0,
    };
  });

  const orders = rawOrders
    .filter((o) => !o.reduceOnly && !o.closeOnTrigger && !o.stopOrderType)
    .map((o) => ({
      orderKey: buildOrderKeyFromLiveItem(o),
      bybitOrderId: o.orderId || null,
      symbol: o.symbol,
      side: normalizeSide(o.side),
      orderType: String(o.orderType || 'LIMIT').toUpperCase(),
      entryPrice: String(o.price ?? ''),
      stopLoss: String(o.stopLoss ?? ''),
      takeProfit: String(o.takeProfit ?? ''),
      qty: o.leavesQty ?? o.qty ?? 0,
      orderStatus: o.orderStatus || 'New',
      createdTime: o.createdTime ?? null,
    }));

  return [...positions, ...orders];
}

function findMatchingJournal(key, fallbackItem, journals = []) {
  const direct = journals.find((j) => j.orderKey === key);
  if (direct) return direct;

  if (fallbackItem?.tradeId) {
    const byTrade = journals.find((j) => j.tradeId === fallbackItem.tradeId);
    if (byTrade) return byTrade;
  }

  if (fallbackItem?.bybitOrderId) {
    const byOrder = journals.find((j) => j.bybitOrderId === fallbackItem.bybitOrderId);
    if (byOrder) return byOrder;
  }

  if (fallbackItem?.symbol && fallbackItem?.orderType === 'LIVE_POSITION') {
    const sym = String(fallbackItem.symbol).toUpperCase();
    const side = normalizeSide(fallbackItem.side);
    const legacyKey = `POS:${sym}:${side}`;
    return journals.find(
      (j) =>
        !j.tradeId &&
        !j.bybitOrderId &&
        j.orderKey === legacyKey &&
        String(j.symbol || '').toUpperCase() === sym &&
        normalizeSide(j.side) === side &&
        (j.status === 'PRE_TRADE' || j.status === 'MONITORING')
    );
  }
  return null;
}

function findParentPreJournal(tradeItem, journals = []) {
  if (!tradeItem?.symbol) return null;
  const sym = String(tradeItem.symbol || '').toUpperCase();
  const side = normalizeSide(tradeItem.side || tradeItem.direction);
  const openMs = Number(tradeItem.openTime || 0);
  const closedMs =
    Number(tradeItem.closedTime || 0) ||
    (tradeItem.dateClosed ? new Date(`${tradeItem.dateClosed}T23:59:59`).getTime() : Date.now());

  const candidates = journals.filter((j) => {
    if (tradeItem.tradeId && (j.tradeId === tradeItem.tradeId || j.orderKey === `TRADE:${tradeItem.tradeId}`)) {
      return false;
    }
    if (String(j.symbol || '').toUpperCase() !== sym || normalizeSide(j.side) !== side) {
      return false;
    }
    const hasPreContent = Boolean(
      j.patternId || j.entryReason || j.prePsychology || (Array.isArray(j.preImages) && j.preImages.length > 0)
    );
    return j.status === 'PRE_TRADE' || j.status === 'MONITORING' || hasPreContent;
  });

  if (candidates.length === 0) return null;

  if (openMs > 0) {
    let best = null;
    let bestDiff = Infinity;
    for (const j of candidates) {
      const parts = String(j.orderKey || '').split(':');
      const keyTs = parts.length >= 4 ? Number(parts[parts.length - 1]) : NaN;
      const jTs =
        Number.isFinite(keyTs) && keyTs > 1e11
          ? keyTs
          : j.createdAt
          ? new Date(j.createdAt).getTime()
          : NaN;
      if (!Number.isFinite(jTs)) continue;
      const diff = Math.abs(jTs - openMs);
      if (diff <= 120000 && diff < bestDiff) {
        bestDiff = diff;
        best = j;
      }
    }
    if (best) return best;
  }

  return (
    candidates.find((j) => {
      const jCreatedMs = j.createdAt ? new Date(j.createdAt).getTime() : 0;
      return !jCreatedMs || jCreatedMs <= closedMs + 60000;
    }) || null
  );
}

export function TradeJournalView({
  patterns = [],
  trades = [],
  initialOrder = null,
  initialTradeTarget = null,
  onJournalSaved,
  readOnly = false,
}) {
  const toast = useToast();
  const [subPage, setSubPage] = useState('LIVE'); // 'LIVE' | 'COMPLETED' | 'FILLED'
  const [mobileQueueOpen, setMobileQueueOpen] = useState(false);
  const [liveItems, setLiveItems] = useState([]);
  const [savedJournals, setSavedJournals] = useState([]);
  const [activeKey, setActiveKey] = useState('');
  const [activeStageTab, setActiveStageTab] = useState('PRE'); // 'PRE' | 'SL' | 'TP'
  const [formData, setFormData] = useState(EMPTY_FORM);
  const [driveConnected, setDriveConnected] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [confirmDeleteJournal, setConfirmDeleteJournal] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [datePreset, setDatePreset] = useState('ALL');
  const [reviewFilter, setReviewFilter] = useState('ALL'); // 'ALL' | 'NEEDS_REVIEW' | 'REVIEWED'
  const [customStartDate, setCustomStartDate] = useState('');
  const [customEndDate, setCustomEndDate] = useState('');
  const liveInFlightRef = useRef(false);
  const lastLiveSnapshotRef = useRef('');
  const handledInitialOrderRef = useRef(null);
  const handledInitialTradeRef = useRef(null);
  const savedBaselineRef = useRef(null);
  const initialFormSnapshotRef = useRef(null);

  const loadAll = useCallback(async () => {
    setIsLoading(true);
    try {
      const [liveRes, journalList, driveStatus] = await Promise.all([
        bybitService.getLiveOrdersAndPositions('linear').catch(() => ({ positions: [], openOrders: [] })),
        tradeJournalService.getAll().catch(() => []),
        driveService.getStatus().catch(() => ({ connected: false })),
      ]);

      const nextLive = mapLiveResponseToItems(liveRes);
      lastLiveSnapshotRef.current = JSON.stringify(nextLive);
      setLiveItems(nextLive);
      setSavedJournals(Array.isArray(journalList) ? journalList : []);
      setDriveConnected(Boolean(driveStatus?.connected));
    } finally {
      setIsLoading(false);
    }
  }, []);

  const pollLiveOrdersSilently = useCallback(async () => {
    if (liveInFlightRef.current) return;
    liveInFlightRef.current = true;
    try {
      const liveRes = await bybitService.getLiveOrdersAndPositions('linear');
      if (liveRes?.stale) return;
      const nextLive = mapLiveResponseToItems(liveRes);
      const snapshot = JSON.stringify(nextLive);
      if (snapshot !== lastLiveSnapshotRef.current) {
        lastLiveSnapshotRef.current = snapshot;
        setLiveItems(nextLive);
      }
    } catch {
      // Silent background sync
    } finally {
      liveInFlightRef.current = false;
    }
  }, []);

  useEffect(() => {
    loadAll();
    const interval = setInterval(() => {
      if (document.visibilityState === 'visible') {
        pollLiveOrdersSilently();
      }
    }, 1000);

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        pollLiveOrdersSilently();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [loadAll, pollLiveOrdersSilently]);

  // Sub-page queues
  const liveQueue = useMemo(() => {
    return liveItems.map((item, idx) => {
      const saved = findMatchingJournal(item.orderKey, item, savedJournals);
      const key = saved?.orderKey || item.orderKey;
      return {
        rowKey: `LIVE:${key}:${idx}`,
        orderKey: key,
        symbol: item.symbol,
        side: item.side,
        orderType: item.orderType,
        badgeText: saved ? 'Pre-Trade Saved' : item.orderType,
        isLive: true,
        raw: item,
      };
    });
  }, [liveItems, savedJournals]);

  const completedQueue = useMemo(() => {
    const liveOrderKeys = new Set(liveQueue.map((item) => item.orderKey));
    const claimedKeys = new Set();

    return trades.map((t, idx) => {
      const tradeKey = `TRADE:${t.id}`;
      const side = normalizeSide(t.direction || t.side);
      const sym = String(t.symbol || '').toUpperCase();
      const openMs = Number(t.openTime || 0);
      const closedMs = Number(t.closedTime || 0) || (t.dateClosed ? new Date(`${t.dateClosed}T23:59:59`).getTime() : Date.now());

      const isEligiblePreJournal = (j) => {
        if (j.tradeId || liveOrderKeys.has(j.orderKey) || claimedKeys.has(j.orderKey)) return false;
        if (String(j.symbol || '').toUpperCase() !== sym || normalizeSide(j.side) !== side) return false;
        return j.status === 'PRE_TRADE' || j.status === 'MONITORING';
      };

      let matched = savedJournals.find(
        (j) =>
          j.orderKey === tradeKey ||
          (t.id && j.tradeId === t.id) ||
          (t.externalId && j.bybitOrderId === t.externalId)
      );

      if (!matched && openMs > 0) {
        let bestDiff = Infinity;
        for (const j of savedJournals) {
          if (!isEligiblePreJournal(j)) continue;
          const parts = String(j.orderKey || '').split(':');
          const keyTs = parts.length >= 4 ? Number(parts[parts.length - 1]) : NaN;
          const jTs = Number.isFinite(keyTs) && keyTs > 1e11
            ? keyTs
            : j.createdAt
            ? new Date(j.createdAt).getTime()
            : NaN;
          if (!Number.isFinite(jTs)) continue;
          const diff = Math.abs(jTs - openMs);
          if (diff <= 120000 && diff < bestDiff) {
            bestDiff = diff;
            matched = j;
          }
        }
      }

      if (!matched) {
        matched = savedJournals.find((j) => {
          if (!isEligiblePreJournal(j)) return false;
          const jCreatedMs = j.createdAt ? new Date(j.createdAt).getTime() : 0;
          return !jCreatedMs || jCreatedMs <= closedMs + 60000;
        });
      }
      if (matched?.orderKey) {
        claimedKeys.add(matched.orderKey);
      }
      const key = matched?.orderKey || tradeKey;
      const hasPostNotes = Boolean(
        matched &&
          (matched.slReason ||
            matched.exitMarketCondition ||
            matched.mistakes ||
            matched.bestExecution ||
            matched.nextTimeImprovement ||
            (matched.slImages && matched.slImages.length > 0) ||
            (matched.tpImages && matched.tpImages.length > 0))
      );
      const isLiquidated = Boolean(t.isLiquidated || t.execType === 'BustTrade');
      return {
        rowKey: `COMPLETED:${t.id}:${idx}`,
        orderKey: key,
        symbol: t.symbol,
        side,
        orderType: 'COMPLETED',
        isLiquidated,
        netPnL: Number(t.netPnL || 0),
        badgeText: isLiquidated
          ? hasPostNotes
            ? 'Liquidated · Reviewed'
            : 'Liquidated'
          : hasPostNotes
          ? 'Reviewed'
          : 'Needs Review',
        isLive: false,
        raw: {
          orderKey: key,
          tradeId: t.id,
          patternId: t.patternId || '',
          symbol: t.symbol,
          side,
          orderType: 'COMPLETED',
          netPnL: Number(t.netPnL || 0),
          entryPrice: String(t.entry ?? t.entryPrice ?? ''),
          stopLoss: String(t.stopLoss ?? matched?.stopLoss ?? ''),
          takeProfit: String(t.target ?? t.takeProfit ?? matched?.takeProfit ?? ''),
          openTime: t.openTime || null,
          closedTime: t.closedTime || null,
          dateClosed: t.dateClosed || null,
        },
      };
    });
  }, [trades, savedJournals, liveQueue]);

  const filledQueue = useMemo(() => {
    const activeOrderKeys = new Set(liveQueue.map((item) => item.orderKey));
    return savedJournals
      .filter((j) => !activeOrderKeys.has(j.orderKey))
      .map((j, idx) => {
        const matchedTrade = trades.find(
          (t) => (j.tradeId && t.id === j.tradeId) || j.orderKey === `TRADE:${t.id}`
        );
        const resolvedStopLoss = j.stopLoss || (matchedTrade?.stopLoss != null ? String(matchedTrade.stopLoss) : '');
        const resolvedTakeProfit =
          j.takeProfit ||
          (matchedTrade?.target != null
            ? String(matchedTrade.target)
            : matchedTrade?.takeProfit != null
            ? String(matchedTrade.takeProfit)
            : '');
        const isCancelledLimit =
          String(j.orderType || '').toUpperCase().includes('LIMIT') && !j.tradeId;
        const hasPostNotes = Boolean(
          j.slReason ||
            j.exitMarketCondition ||
            j.mistakes ||
            j.bestExecution ||
            j.nextTimeImprovement ||
            (j.slImages && j.slImages.length > 0) ||
            (j.tpImages && j.tpImages.length > 0)
        );
        return {
          rowKey: `FILLED:${j.id || j.orderKey}:${idx}`,
          orderKey: j.orderKey,
          symbol: j.symbol,
          side: normalizeSide(j.side),
          orderType: j.orderType,
          badgeText: isCancelledLimit
            ? 'Unfilled / Cancelled'
            : hasPostNotes
            ? 'Reviewed'
            : 'Pending SL/TP',
          isLive: false,
          raw: {
            ...j,
            stopLoss: resolvedStopLoss,
            takeProfit: resolvedTakeProfit,
          },
        };
      });
  }, [savedJournals, liveQueue, trades]);

  const viewQueue = useMemo(() => {
    return savedJournals.map((j, idx) => ({
      rowKey: `VIEW:${j.id || j.orderKey}:${idx}`,
      orderKey: j.orderKey,
      symbol: j.symbol,
      side: normalizeSide(j.side),
      orderType: j.orderType,
      badgeText: j.status || 'PRE_TRADE',
      isLive: false,
      raw: j,
    }));
  }, [savedJournals]);

  const activeQueue =
    subPage === 'LIVE'
      ? liveQueue
      : subPage === 'COMPLETED'
      ? completedQueue
      : subPage === 'FILLED'
      ? filledQueue
      : viewQueue;

  const patternNameMap = useMemo(() => {
    const map = new Map();
    for (const p of patterns) {
      map.set(p.id, String(p.name || '').toUpperCase());
    }
    return map;
  }, [patterns]);

  const journalByOrderKey = useMemo(() => {
    const map = new Map();
    for (const j of savedJournals) {
      if (j.orderKey) map.set(j.orderKey, j);
    }
    return map;
  }, [savedJournals]);

  const displayedQueue = useMemo(() => {
    if (subPage === 'LIVE') return activeQueue;

    const q = searchQuery.trim().toUpperCase();
    const presetObj = DATE_PRESETS.find((p) => p.id === datePreset);
    const minPresetTs = presetObj?.days ? Date.now() - presetObj.days * 86400000 : null;
    const minCustomTs =
      datePreset === 'CUSTOM' && customStartDate
        ? new Date(`${customStartDate}T00:00:00`).getTime()
        : null;
    const maxCustomTs =
      datePreset === 'CUSTOM' && customEndDate
        ? new Date(`${customEndDate}T23:59:59.999`).getTime()
        : null;

    return activeQueue
      .filter((item) => {
        if (q) {
          const j = journalByOrderKey.get(item.orderKey);
          const patId = item.raw?.patternId || j?.patternId;
          const stratName = patId ? patternNameMap.get(patId) || '' : '';
          const haystack = [
            item.symbol,
            stratName,
            ...(Array.isArray(j?.mistakeTags) ? j.mistakeTags : []),
            j?.entryReason,
            j?.slReason,
            j?.mistakes,
            j?.bestExecution,
            j?.nextTimeImprovement,
          ]
            .filter(Boolean)
            .join(' ')
            .toUpperCase();
          if (!haystack.includes(q)) return false;
        }
        if (subPage === 'COMPLETED' && reviewFilter !== 'ALL') {
          const isReviewed = String(item.badgeText || '').includes('Reviewed');
          if (reviewFilter === 'REVIEWED' && !isReviewed) return false;
          if (reviewFilter === 'NEEDS_REVIEW' && isReviewed) return false;
        }
        const ts = getQueueTimestamp(item);
        if (minPresetTs !== null && ts < minPresetTs) return false;
        if (minCustomTs !== null && ts < minCustomTs) return false;
        if (maxCustomTs !== null && ts > maxCustomTs) return false;
        return true;
      })
      .sort((a, b) => getQueueTimestamp(b) - getQueueTimestamp(a));
  }, [
    activeQueue,
    subPage,
    searchQuery,
    reviewFilter,
    datePreset,
    customStartDate,
    customEndDate,
    journalByOrderKey,
    patternNameMap,
  ]);

  const initialImagesRef = useRef({ preImages: [], slImages: [], tpImages: [] });
  const [pendingSwitchTarget, setPendingSwitchTarget] = useState(null);

  const hasUnsavedChanges = useMemo(() => {
    if (readOnly || !activeKey || !initialFormSnapshotRef.current) return false;
    return JSON.stringify(formData) !== initialFormSnapshotRef.current;
  }, [readOnly, activeKey, formData]);

  useEffect(() => {
    if (!hasUnsavedChanges) return undefined;
    const handleBeforeUnload = (e) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [hasUnsavedChanges]);

  const selectByKey = useCallback(
    (key, fallbackItem = null, targetSubPage = subPage) => {
      setFormData((prev) => {
        revokeStagePendingPreviews(prev);
        return prev;
      });
      const existing = findMatchingJournal(key, fallbackItem, savedJournals);
      const isCompletedContext =
        targetSubPage === 'COMPLETED' ||
        fallbackItem?.orderType === 'COMPLETED' ||
        Boolean(fallbackItem?.tradeId);
      const parentPre = isCompletedContext
        ? findParentPreJournal(fallbackItem || existing, savedJournals)
        : null;
      const resolvedKey = existing?.orderKey || key;
      setActiveKey(resolvedKey);
      setConfirmDeleteJournal(false);

      if (targetSubPage === 'LIVE') {
        setActiveStageTab('PRE');
      } else {
        const pnl = Number(fallbackItem?.netPnL ?? 0);
        const isSl = existing?.status === 'SL_HIT' || pnl < 0;
        setActiveStageTab(isSl ? 'SL' : 'TP');
      }

      const autoOpenSession = detectSessionFromTimestamp(
        fallbackItem?.openTime || fallbackItem?.createdTime || Date.now()
      );
      const autoCloseSession = detectSessionFromTimestamp(
        fallbackItem?.closedTime || Date.now()
      );

      if (existing) {
        const ownPreImages = Array.isArray(existing.preImages) ? existing.preImages : [];
        const inheritedPreImages =
          ownPreImages.length > 0
            ? ownPreImages
            : Array.isArray(parentPre?.preImages)
            ? parentPre.preImages
            : [];
        const nextForm = {
          ...EMPTY_FORM,
          ...existing,
          orderType: fallbackItem?.orderType || existing.orderType,
          entryPrice: fallbackItem?.entryPrice || existing.entryPrice || '',
          stopLoss: fallbackItem?.stopLoss || existing.stopLoss || '',
          takeProfit: fallbackItem?.takeProfit || existing.takeProfit || '',
          patternId: existing.patternId || parentPre?.patternId || '',
          entryReason: existing.entryReason || parentPre?.entryReason || '',
          marketCondition: existing.marketCondition || parentPre?.marketCondition || '',
          coinCondition: existing.coinCondition || parentPre?.coinCondition || '',
          liq7d: existing.liq7d || parentPre?.liq7d || '',
          liq30d: existing.liq30d || parentPre?.liq30d || '',
          session: existing.session || parentPre?.session || autoOpenSession,
          plannedExit: existing.plannedExit || parentPre?.plannedExit || '',
          prePsychology: existing.prePsychology || parentPre?.prePsychology || '',
          exitSession:
            existing.exitSession || (targetSubPage === 'COMPLETED' ? autoCloseSession : ''),
          preImages: inheritedPreImages,
          slImages: Array.isArray(existing.slImages) ? existing.slImages : [],
          tpImages: Array.isArray(existing.tpImages) ? existing.tpImages : [],
          mistakeTags: Array.isArray(existing.mistakeTags) ? existing.mistakeTags : [],
          followedPlan:
            typeof existing.followedPlan === 'boolean'
              ? existing.followedPlan
              : typeof parentPre?.followedPlan === 'boolean'
              ? parentPre.followedPlan
              : null,
        };
        savedBaselineRef.current = JSON.stringify(nextForm);
        initialFormSnapshotRef.current = savedBaselineRef.current;
        initialImagesRef.current = {
          preImages: ownPreImages,
          slImages: nextForm.slImages,
          tpImages: nextForm.tpImages,
        };
        setFormData(nextForm);
        return;
      }

      savedBaselineRef.current = null;
      initialImagesRef.current = { preImages: [], slImages: [], tpImages: [] };

      if (fallbackItem) {
        const defaultStatus =
          targetSubPage === 'COMPLETED'
            ? Number(fallbackItem.netPnL || 0) < 0
              ? 'SL_HIT'
              : 'TP_HIT'
            : 'PRE_TRADE';
        const initialForm = {
          ...EMPTY_FORM,
          ...fallbackItem,
          orderKey: resolvedKey,
          status: defaultStatus,
          patternId: fallbackItem.patternId || parentPre?.patternId || '',
          entryReason: parentPre?.entryReason || '',
          marketCondition: parentPre?.marketCondition || '',
          coinCondition: parentPre?.coinCondition || '',
          liq7d: parentPre?.liq7d || '',
          liq30d: parentPre?.liq30d || '',
          session: parentPre?.session || autoOpenSession,
          plannedExit: parentPre?.plannedExit || '',
          prePsychology: parentPre?.prePsychology || '',
          preImages: Array.isArray(parentPre?.preImages) ? parentPre.preImages : [],
          followedPlan:
            typeof parentPre?.followedPlan === 'boolean' ? parentPre.followedPlan : null,
          exitSession: targetSubPage === 'COMPLETED' ? autoCloseSession : '',
        };
        initialFormSnapshotRef.current = JSON.stringify(initialForm);
        setFormData(initialForm);
        return;
      }

      const initialForm = { ...EMPTY_FORM, orderKey: resolvedKey };
      initialFormSnapshotRef.current = JSON.stringify(initialForm);
      setFormData(initialForm);
    },
    [savedJournals, subPage]
  );

  // Open Sub-Page A once per initialOrder navigation without locking sub-page switching
  useEffect(() => {
    if (!initialOrder || handledInitialOrderRef.current === initialOrder) return;
    handledInitialOrderRef.current = initialOrder;
    const key = buildOrderKeyFromLiveItem(initialOrder);
    const mapped = {
      orderKey: key,
      bybitOrderId: initialOrder.orderId || null,
      symbol: initialOrder.symbol || '',
      side: normalizeSide(initialOrder.side),
      orderType: initialOrder.orderId
        ? String(initialOrder.orderType || 'LIMIT').toUpperCase()
        : 'LIVE_POSITION',
      entryPrice: String(initialOrder.price ?? initialOrder.entryPrice ?? ''),
      stopLoss: String(initialOrder.stopLoss ?? ''),
      takeProfit: String(initialOrder.takeProfit ?? ''),
    };
    setSubPage('LIVE');
    selectByKey(key, mapped, 'LIVE');
  }, [initialOrder, selectByKey]);

  // Open Completed Trades or View Report once per initialTradeTarget click from Calendar Day View
  useEffect(() => {
    if (!initialTradeTarget?.trade || handledInitialTradeRef.current === initialTradeTarget) return;
    handledInitialTradeRef.current = initialTradeTarget;
    const { trade, subPage: targetPage = 'COMPLETED' } = initialTradeTarget;
    const tradeKey = `TRADE:${trade.id}`;
    const matched = completedQueue.find(
      (item) => item.raw?.tradeId === trade.id || item.orderKey === tradeKey
    );
    const resolvedKey = matched?.orderKey || tradeKey;
    const fallback = matched?.raw || {
      orderKey: resolvedKey,
      tradeId: trade.id,
      patternId: trade.patternId || '',
      symbol: trade.symbol,
      side: normalizeSide(trade.direction || trade.side),
      orderType: 'COMPLETED',
      netPnL: Number(trade.netPnL || 0),
      entryPrice: String(trade.entry ?? trade.entryPrice ?? ''),
      stopLoss: String(trade.stopLoss ?? ''),
      takeProfit: String(trade.target ?? trade.takeProfit ?? ''),
      openTime: trade.openTime || null,
      closedTime: trade.closedTime || null,
    };
    setSubPage(targetPage);
    selectByKey(resolvedKey, fallback, targetPage);
  }, [initialTradeTarget, completedQueue, selectByKey]);

  // Auto-select first (top/newest) item in displayedQueue when switching sub-pages, filters, or loading
  // Preserve unsaved Pre-Trade edits if a limit order fills into a matching live position
  useEffect(() => {
    if (isLoading) return;
    const existsInCurrent = displayedQueue.some((item) => item.orderKey === activeKey);
    if (!existsInCurrent) {
      if (subPage === 'LIVE' && formData.symbol) {
        const sym = String(formData.symbol).toUpperCase();
        const side = normalizeSide(formData.side);
        const filledPos = displayedQueue.find(
          (item) =>
            item.orderType === 'LIVE_POSITION' &&
            String(item.symbol || '').toUpperCase() === sym &&
            normalizeSide(item.side) === side
        );
        if (filledPos) {
          setActiveKey(filledPos.orderKey);
          setFormData((prev) => ({
            ...prev,
            orderKey: filledPos.orderKey,
            orderType: 'LIVE_POSITION',
            entryPrice: filledPos.raw?.entryPrice || prev.entryPrice,
            stopLoss: filledPos.raw?.stopLoss || prev.stopLoss,
            takeProfit: filledPos.raw?.takeProfit || prev.takeProfit,
          }));
          return;
        }
      }

      if (displayedQueue.length > 0) {
        selectByKey(displayedQueue[0].orderKey, displayedQueue[0].raw, subPage);
      } else {
        setActiveKey('');
        savedBaselineRef.current = null;
        initialFormSnapshotRef.current = null;
        setFormData(EMPTY_FORM);
      }
    }
  }, [subPage, displayedQueue, activeKey, isLoading, selectByKey, formData.symbol, formData.side]);

  const handleSave = async (e) => {
    e.preventDefault();
    if (readOnly) return;
    if (!activeKey || !formData.symbol.trim()) {
      toast.error('Select an order or trade first.');
      return;
    }

    const requiredFields = [['patternId', 'Strategy / Setup']];
    const currentStage = subPage === 'LIVE' ? 'PRE' : activeStageTab;
    if (currentStage === 'PRE') {
      requiredFields.push(
        ['entryReason', 'Entry Reason'],
        ['marketCondition', 'Market Condition'],
        ['coinCondition', 'Coin Condition'],
        ['liq7d', '7D Liquidity'],
        ['liq30d', '30D Liquidity'],
        ['session', 'Session'],
        ['plannedExit', 'Planned Exit Criteria'],
        ['prePsychology', 'Pre-Trade Psychology']
      );
    } else if (currentStage === 'SL') {
      requiredFields.push(
        ['volumeCondition', 'Volume Condition'],
        ['slReason', 'SL Hit Analysis']
      );
    } else if (currentStage === 'TP') {
      requiredFields.push(
        ['exitMarketCondition', 'Exit Market Condition'],
        ['exitSession', 'Exit Session'],
        ['liqHit', 'Liquidity Hit'],
        ['postPsychology', 'Post-Trade Psychology'],
        ['mistakes', 'Mistakes Made'],
        ['bestExecution', 'Best Execution'],
        ['nextTimeImprovement', 'Next Time Improvement']
      );
    }

    const missingLabels = requiredFields
      .filter(([key]) => !String(formData[key] || '').trim())
      .map(([, label]) => label);

    if (missingLabels.length > 0) {
      toast.warning({
        title: 'Missing required fields',
        message: missingLabels.join(', '),
      });
      return;
    }

    const currentSnapshot = JSON.stringify(formData);
    if (savedBaselineRef.current && savedBaselineRef.current === currentSnapshot) {
      toast.info('Already saved — no changes made.');
      return;
    }

    const wasAlreadySaved = Boolean(savedBaselineRef.current);
    setIsSaving(true);
    try {
      const initialImgs = initialImagesRef.current || { preImages: [], slImages: [], tpImages: [] };
      const [preRes, slRes, tpRes] = await Promise.all([
        commitStageImages({
          images: formData.preImages,
          initialImages: initialImgs.preImages,
          stageKey: 'PRE',
          orderKey: activeKey,
        }),
        commitStageImages({
          images: formData.slImages,
          initialImages: initialImgs.slImages,
          stageKey: 'SL',
          orderKey: activeKey,
        }),
        commitStageImages({
          images: formData.tpImages,
          initialImages: initialImgs.tpImages,
          stageKey: 'TP',
          orderKey: activeKey,
        }),
      ]);

      const saved = await tradeJournalService.upsertByOrderKey(activeKey, {
        ...formData,
        preImages: preRes.savedImages,
        slImages: slRes.savedImages,
        tpImages: tpRes.savedImages,
        symbol: formData.symbol.trim().toUpperCase(),
        patternId: formData.patternId || null,
      });
      cleanupRemovedStageImages([
        ...preRes.removedFileIds,
        ...slRes.removedFileIds,
        ...tpRes.removedFileIds,
      ]);
      revokeStagePendingPreviews(formData);
      setSavedJournals((prev) => {
        const exists = prev.some((item) => item.orderKey === saved.orderKey);
        return exists
          ? prev.map((item) => (item.orderKey === saved.orderKey ? saved : item))
          : [saved, ...prev];
      });
      setActiveKey(saved.orderKey);
      const nextForm = {
        ...formData,
        ...saved,
        preImages: Array.isArray(saved.preImages) ? saved.preImages : preRes.savedImages,
        slImages: Array.isArray(saved.slImages) ? saved.slImages : slRes.savedImages,
        tpImages: Array.isArray(saved.tpImages) ? saved.tpImages : tpRes.savedImages,
      };
      savedBaselineRef.current = JSON.stringify(nextForm);
      initialFormSnapshotRef.current = savedBaselineRef.current;
      initialImagesRef.current = {
        preImages: nextForm.preImages,
        slImages: nextForm.slImages,
        tpImages: nextForm.tpImages,
      };
      setFormData(nextForm);
      onJournalSaved?.();
      toast.success(wasAlreadySaved ? 'Trade journal updated.' : 'Trade journal saved to database.');
    } catch (err) {
      toast.error(err.message || 'Failed to save trade journal.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteJournal = async () => {
    if (readOnly || !formData.id) return;
    setIsDeleting(true);
    try {
      await tradeJournalService.remove(formData.id);
      setSavedJournals((prev) => prev.filter((j) => j.id !== formData.id));
      setConfirmDeleteJournal(false);
      savedBaselineRef.current = null;
      const clearedForm = {
        ...EMPTY_FORM,
        orderKey: formData.orderKey,
        tradeId: formData.tradeId,
        bybitOrderId: formData.bybitOrderId,
        symbol: formData.symbol,
        side: formData.side,
        orderType: formData.orderType,
        entryPrice: formData.entryPrice,
        stopLoss: formData.stopLoss,
        takeProfit: formData.takeProfit,
      };
      initialFormSnapshotRef.current = JSON.stringify(clearedForm);
      setFormData(clearedForm);
      onJournalSaved?.();
      toast.success('Trade journal deleted.');
    } catch (err) {
      toast.error(err.message || 'Failed to delete trade journal.');
    } finally {
      setIsDeleting(false);
    }
  };

  const selectedPattern = useMemo(
    () => patterns.find((p) => p.id === formData.patternId) || null,
    [patterns, formData.patternId]
  );

  const handleQueueItemClick = (item) => {
    setMobileQueueOpen(false);
    if (item.orderKey === activeKey) return;
    if (hasUnsavedChanges) {
      setPendingSwitchTarget({ key: item.orderKey, raw: item.raw, targetSubPage: subPage });
      return;
    }
    selectByKey(item.orderKey, item.raw, subPage);
  };

  const patternOptions = useMemo(
    () => [
      { value: '', label: 'Select strategy / setup...' },
      ...patterns
        .filter((p) => !p.isArchived || p.id === formData.patternId)
        .map((p) => ({
          value: p.id,
          label: p.isArchived ? `${p.name} (Archived)` : p.name,
        })),
    ],
    [patterns, formData.patternId]
  );

  const completedTradeDetails = useMemo(() => {
    if (!activeKey && !formData.tradeId) return null;
    const found = trades.find(
      (t) => (formData.tradeId && t.id === formData.tradeId) || activeKey === `TRADE:${t.id}`
    );
    if (!found) return null;
    const entryNum = Number(found.entry || 0);
    const qtyNum = Number(found.quantity || 0);
    const leverageNum = Number(found.leverage || 1) || 1;
    const positionValue = Number(found.positionValue || entryNum * qtyNum || 0);
    const margin = Number(found.margin || (leverageNum > 0 ? positionValue / leverageNum : 0));
    return {
      ...found,
      leverageNum,
      positionValue,
      margin,
      durationText: formatDuration(found.openTime, found.closedTime),
      openDateTimeText: formatDateTime(found.openTime),
      closeDateTimeText: formatDateTime(found.closedTime, found.dateClosed, found.timeClosed),
    };
  }, [trades, activeKey, formData.tradeId]);

  const [nowMs, setNowMs] = useState(() => Date.now());

  const activeLivePosition = useMemo(() => {
    if (subPage !== 'LIVE' || formData.orderType !== 'LIVE_POSITION' || !formData.symbol) {
      return null;
    }
    const sym = String(formData.symbol).toUpperCase();
    const side = normalizeSide(formData.side);
    return (
      liveItems.find(
        (item) =>
          item.orderType === 'LIVE_POSITION' &&
          (item.orderKey === activeKey ||
            (String(item.symbol || '').toUpperCase() === sym && normalizeSide(item.side) === side))
      ) || null
    );
  }, [subPage, formData.orderType, liveItems, activeKey, formData.symbol, formData.side]);

  const activeLimitOrder = useMemo(() => {
    if (subPage !== 'LIVE' || formData.orderType === 'LIVE_POSITION' || !activeKey) {
      return null;
    }
    return liveItems.find((item) => item.orderType !== 'LIVE_POSITION' && item.orderKey === activeKey) || null;
  }, [subPage, formData.orderType, liveItems, activeKey]);

  useEffect(() => {
    if (!activeLivePosition?.createdTime) return undefined;
    setNowMs(Date.now());
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, [activeLivePosition?.createdTime]);

  const setField = (key, value) => {
    if (readOnly) return;
    setFormData((prev) => ({ ...prev, [key]: value }));
  };

  const driveSessionLabel = formData.symbol
    ? `${formData.symbol}_${formData.side}`
    : formData.orderKey || activeKey;

  const hasSavedPreTradeSummary = Boolean(
    formData.entryReason || formData.prePsychology || formData.marketCondition || formData.liq7d || formData.liq30d
  );

  return (
    <div className="flex flex-col gap-6 font-sans animate-fade-in">
      {/* Page Header + 3 Sub-Page Switcher */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-[28px] leading-[34px] tracking-[-0.02em] md:text-[40px] md:leading-[46px] md:tracking-[-0.025em] font-bold text-foreground">
            Trade Journal
          </h1>
          <p className="text-[13px] leading-[19px] text-muted-foreground">
            {subPage === 'LIVE' && 'Pre-trade thesis & psychology for active Bybit live positions and limit orders'}
            {subPage === 'COMPLETED' && 'Post-trade SL execution & TP reflection for completed Bybit trades'}
            {subPage === 'FILLED' && 'Saved non-live journals, cancelled limit notes, and pending post-trade reviews'}
            {subPage === 'VIEW' && 'Read-only printable trade journal report across all saved entries'}
          </p>
        </div>

        {/* 3 Sub-Pages Pill Switcher */}
        <div className="grid grid-cols-2 sm:inline-flex sm:flex-wrap items-center gap-1 p-1.5 rounded-2xl sm:rounded-full bg-card border border-border w-full lg:w-auto shadow-card">
          <button
            type="button"
            onClick={() => setSubPage('LIVE')}
            className={`inline-flex items-center justify-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2 rounded-full text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              subPage === 'LIVE'
                ? 'bg-primary text-primary-foreground'
                : 'text-muted-foreground hover:text-foreground hover:bg-muted'
            }`}
          >
            <Activity className="w-3.5 h-3.5 shrink-0" />
            <span>Live &amp; Limit ({liveQueue.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setSubPage('COMPLETED')}
            className={`inline-flex items-center justify-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2 rounded-full text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              subPage === 'COMPLETED'
                ? 'bg-primary text-primary-foreground'
                : 'text-muted-foreground hover:text-foreground hover:bg-muted'
            }`}
          >
            <Target className="w-3.5 h-3.5 shrink-0" />
            <span>Completed ({completedQueue.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setSubPage('FILLED')}
            className={`inline-flex items-center justify-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2 rounded-full text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              subPage === 'FILLED'
                ? 'bg-primary text-primary-foreground'
                : 'text-muted-foreground hover:text-foreground hover:bg-muted'
            }`}
          >
            <Archive className="w-3.5 h-3.5 shrink-0" />
            <span>Filled ({filledQueue.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setSubPage('VIEW')}
            className={`inline-flex items-center justify-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2 rounded-full text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              subPage === 'VIEW'
                ? 'bg-primary text-primary-foreground'
                : 'text-muted-foreground hover:text-foreground hover:bg-muted'
            }`}
          >
            <FileText className="w-3.5 h-3.5 shrink-0" />
            <span>View ({viewQueue.length})</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-start">
        {/* Left Queue */}
        <Card className="lg:col-span-4 rounded-2xl p-4 sm:p-5 space-y-3 sm:space-y-4 shadow-card">
          <div className={`flex items-center justify-between gap-2 ${mobileQueueOpen ? 'pb-3 border-b border-border' : 'lg:pb-3 lg:border-b lg:border-border'}`}>
            <div className="flex items-center gap-2 min-w-0">
              <BookOpen className="w-4 h-4 shrink-0 text-foreground" />
              <h2 className="text-sm sm:text-[16px] font-semibold text-foreground truncate">
                {subPage === 'LIVE' && 'Live & Limit Orders'}
                {subPage === 'COMPLETED' && 'Completed Trades'}
                {subPage === 'FILLED' && 'Filled Journals'}
                {subPage === 'VIEW' && 'Saved Journal Reports'}
              </h2>
              <span className="font-mono text-[11px] px-2 py-0.5 rounded-full bg-muted text-muted-foreground shrink-0">
                {displayedQueue.length}
              </span>
            </div>

            <button
              type="button"
              onClick={() => setMobileQueueOpen((prev) => !prev)}
              className="lg:hidden inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer shrink-0"
              aria-expanded={mobileQueueOpen}
            >
              <span>{mobileQueueOpen ? 'Hide' : 'Switch'}</span>
              <ChevronDown className={`w-3.5 h-3.5 transition-transform duration-150 ${mobileQueueOpen ? 'rotate-180' : ''}`} />
            </button>
          </div>

          <div className={`${mobileQueueOpen ? 'block' : 'hidden lg:block'} space-y-2.5`}>

          {subPage !== 'LIVE' && (
            <div className="space-y-2.5">
              <div className="relative">
                <Search
                  className="w-4 h-4 text-muted-foreground absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <Input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search coin, strategy, tag, or notes..."
                  aria-label="Search by coin, strategy, tag, or notes"
                  className="h-9 pl-9 pr-8 rounded-full text-xs"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear search"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 w-5 h-5 rounded-full flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Timeframe Pills (1D, 1W, 1M, 1Q, 1Y) + Custom Date Range Picker */}
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <div className="flex flex-wrap items-center gap-1">
                  {DATE_PRESETS.map((p) => {
                    const active = datePreset === p.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          setDatePreset(p.id);
                          setCustomStartDate('');
                          setCustomEndDate('');
                        }}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors cursor-pointer ${
                          active
                            ? 'bg-primary text-primary-foreground border-primary'
                            : 'bg-surface-low dark:bg-muted border-border text-muted-foreground hover:text-foreground'
                        }`}
                      >
                        {p.label}
                      </button>
                    );
                  })}
                </div>

                <DatePicker
                  mode="range"
                  compact
                  align="right"
                  startDate={customStartDate}
                  endDate={customEndDate}
                  placeholder="Dates"
                  onRangeChange={({ startDate, endDate }) => {
                    setCustomStartDate(startDate);
                    setCustomEndDate(endDate);
                    if (startDate || endDate) {
                      setDatePreset('CUSTOM');
                    } else {
                      setDatePreset('ALL');
                    }
                  }}
                  onClear={() => {
                    setCustomStartDate('');
                    setCustomEndDate('');
                    setDatePreset('ALL');
                  }}
                />
              </div>

              {subPage === 'COMPLETED' && (
                <div className="flex items-center gap-1 pt-0.5">
                  {[
                    { id: 'ALL', label: 'All' },
                    { id: 'NEEDS_REVIEW', label: 'Needs Review' },
                    { id: 'REVIEWED', label: 'Reviewed' },
                  ].map((rf) => (
                    <button
                      key={rf.id}
                      type="button"
                      onClick={() => setReviewFilter(rf.id)}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors cursor-pointer ${
                        reviewFilter === rf.id
                          ? 'bg-primary text-primary-foreground border-primary'
                          : 'bg-surface-low dark:bg-muted border-border text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      {rf.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="space-y-2 max-h-[304px] overflow-y-auto pr-1.5">
            {isLoading ? (
              <TableRowsSkeleton rows={4} rowHeight="h-[68px]" />
            ) : displayedQueue.length === 0 ? (
              <p className="text-xs text-muted-foreground py-6 text-center">
                {subPage !== 'LIVE' && searchQuery.trim()
                  ? `No trades found matching "${searchQuery.trim()}"${datePreset !== 'ALL' ? ' for the selected date range' : ''}.`
                  : subPage !== 'LIVE' && datePreset !== 'ALL'
                  ? 'No trades found for the selected date range.'
                  : subPage === 'LIVE'
                  ? 'No active Bybit live positions or limit orders right now.'
                  : subPage === 'COMPLETED'
                  ? 'No completed Bybit trades synced yet.'
                  : subPage === 'FILLED'
                  ? 'No saved non-live journals yet.'
                  : 'No saved trade journals available to view yet.'}
              </p>
            ) : (
              displayedQueue.map((item) => {
                const isSelected = item.orderKey === activeKey;
                return (
                  <button
                    key={item.rowKey || item.orderKey}
                    type="button"
                    onClick={() => handleQueueItemClick(item)}
                    className={`w-full text-left p-3.5 rounded-md border transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-primary text-primary-foreground border-primary'
                        : 'bg-surface-low dark:bg-muted border-border hover:border-ring/40 text-foreground'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-sm">{item.symbol}</span>
                      <div className="flex items-center gap-1.5">
                        {item.isLiquidated && (
                          <span className="inline-flex items-center justify-center h-5 px-2 pt-[1px] rounded-full text-[10px] font-mono font-semibold uppercase leading-none bg-loss-surface text-on-loss-surface">
                            LIQ
                          </span>
                        )}
                        {item.isLive && (
                          <span className="inline-flex items-center justify-center h-5 px-2 pt-[1px] rounded-full text-[10px] font-mono font-semibold uppercase leading-none bg-profit-surface text-on-profit-surface">
                            LIVE
                          </span>
                        )}
                        <span
                          className={`inline-flex items-center justify-center h-5 px-2 pt-[1px] rounded-full text-[10px] font-mono font-semibold uppercase leading-none ${
                            item.side === 'LONG'
                              ? 'bg-profit-surface text-on-profit-surface'
                              : 'bg-loss-surface text-on-loss-surface'
                          }`}
                        >
                          {item.side}
                        </span>
                      </div>
                    </div>
                    <div
                      className={`mt-1.5 flex items-center justify-between gap-2 text-[11px] font-mono ${
                        isSelected ? 'text-primary-foreground/80' : 'text-muted-foreground'
                      }`}
                    >
                      <span className="shrink-0 whitespace-nowrap">
                        {item.isLive
                          ? item.orderType
                          : formatDateTime(getQueueTimestamp(item), item.raw?.dateClosed)}
                      </span>
                      <span className="min-w-0 truncate text-right" title={item.badgeText}>
                        {item.badgeText}
                      </span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
          </div>
        </Card>

        {/* Right Panel: Read-Only Report on VIEW sub-page, Editor Form on others */}
        {subPage === 'VIEW' ? (
          <div className="lg:col-span-8">
            <JournalReportView
              journal={activeKey ? formData : null}
              strategyName={
                patterns.find((p) => p.id === formData.patternId)?.name || 'Unassigned'
              }
              completedTradeDetails={completedTradeDetails}
            />
          </div>
        ) : (
        <form onSubmit={handleSave} className="lg:col-span-8 flex flex-col gap-5">
          {subPage === 'LIVE' && <GuardrailAlertBanner trades={trades} />}
          {/* Read-Only Exchange Header Card */}
          <Card className="rounded-2xl p-4 sm:p-6 space-y-4 shadow-card">
            <div className="space-y-2.5 pb-3 border-b border-border">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-base sm:text-lg font-bold text-foreground truncate">
                    {formData.symbol || 'No Trade Selected'}
                  </span>
                  {formData.symbol && (
                    <Badge variant={formData.side === 'LONG' ? 'profit' : 'loss'} className="shrink-0">
                      {formData.side}
                    </Badge>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2 shrink-0">
                  {readOnly ? (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-muted border border-border text-xs font-medium text-muted-foreground">
                      <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                      Read-Only
                    </span>
                  ) : (
                    <>
                      {formData.id && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          icon={Trash2}
                          onClick={() => setConfirmDeleteJournal(true)}
                          title="Delete saved journal"
                        >
                          <span className="hidden sm:inline">Delete</span>
                        </Button>
                      )}
                      <Button
                        type="submit"
                        variant="primary"
                        size="sm"
                        icon={Save}
                        isLoading={isSaving}
                        disabled={!activeKey || !formData.symbol}
                        className="sm:h-10 sm:px-5 sm:text-sm"
                      >
                        Save Journal
                      </Button>
                    </>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                <span className="text-[11px] font-mono px-2.5 py-0.5 rounded-full bg-muted text-muted-foreground">
                  {completedTradeDetails?.orderType || formData.orderType}
                </span>
                {(activeLivePosition?.tradeMode || completedTradeDetails?.tradeMode) && (
                  <span className="text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-muted text-foreground">
                    {activeLivePosition?.tradeMode || completedTradeDetails?.tradeMode}
                  </span>
                )}
                {(activeLivePosition?.leverage || completedTradeDetails?.leverageNum) && (
                  <span className="text-[11px] font-mono font-semibold px-2.5 py-0.5 rounded-full bg-muted text-foreground">
                    {activeLivePosition?.leverage || completedTradeDetails?.leverageNum}x
                  </span>
                )}
                <span className="text-[11px] font-mono font-medium px-2.5 py-0.5 rounded-full bg-loss-surface/70 text-loss-text">
                  SL: {formatPrice(formData.stopLoss)}
                </span>
                <span className="text-[11px] font-mono font-medium px-2.5 py-0.5 rounded-full bg-profit-surface/70 text-profit-text">
                  TP: {formatPrice(formData.takeProfit)}
                </span>
                {completedTradeDetails?.isLiquidated && (
                  <span className="text-[11px] font-mono font-semibold uppercase px-2.5 py-0.5 rounded-full bg-loss-surface text-on-loss-surface">
                    LIQUIDATED
                  </span>
                )}
                <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-surface-low dark:bg-muted border border-border text-muted-foreground">
                  <Lock className="w-3 h-3" aria-hidden="true" />
                  Exchange Locked
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="rounded-md bg-surface-low dark:bg-muted border border-border p-3">
                <span className="block text-[11px] font-semibold text-muted-foreground uppercase">Entry Price</span>
                <span className="font-mono text-sm font-semibold text-foreground tabular-nums" title={formData.entryPrice ? `$${formData.entryPrice}` : undefined}>
                  {formatPrice(formData.entryPrice)}
                </span>
              </div>
              {completedTradeDetails ? (
                <div className="rounded-md bg-surface-low dark:bg-muted border border-border p-3">
                  <span className="block text-[11px] font-semibold text-muted-foreground uppercase">Exit Price</span>
                  <span className="font-mono text-sm font-semibold text-foreground tabular-nums" title={completedTradeDetails.exit ? `$${completedTradeDetails.exit}` : undefined}>
                    {formatPrice(completedTradeDetails.exit)}
                  </span>
                </div>
              ) : (
                <div className="rounded-md bg-surface-low dark:bg-muted border border-border p-3">
                  <span className="block text-[11px] font-semibold text-muted-foreground uppercase">
                    {activeLivePosition ? 'Mark Price' : 'Limit Price'}
                  </span>
                  <span className="font-mono text-sm font-semibold text-foreground tabular-nums">
                    {formatPrice(activeLivePosition?.markPrice ?? formData.entryPrice)}
                  </span>
                </div>
              )}
              <div className="rounded-md bg-surface-low dark:bg-muted border border-border p-3">
                <span className="block text-[11px] font-semibold text-muted-foreground uppercase">
                  {completedTradeDetails?.rMultiple != null ? 'Realized R' : 'Planned R:R'}
                </span>
                <span className="font-mono text-sm font-semibold text-foreground tabular-nums">
                  {(() => {
                    if (completedTradeDetails?.rMultiple != null) {
                      const r = Number(completedTradeDetails.rMultiple);
                      return `${r >= 0 ? '+' : ''}${r.toFixed(2)}R`;
                    }
                    const e = Number(formData.entryPrice);
                    const s = Number(formData.stopLoss);
                    const t = Number(formData.takeProfit);
                    const risk = Math.abs(e - s);
                    const reward = Math.abs(t - e);
                    return Number.isFinite(e) && Number.isFinite(s) && Number.isFinite(t) && risk > 0 && reward > 0
                      ? `1 : ${(reward / risk).toFixed(2)}`
                      : '—';
                  })()}
                </span>
              </div>
              <div className="rounded-md bg-surface-low dark:bg-muted border border-border p-3">
                <span className="block text-[11px] font-semibold text-muted-foreground uppercase">Order Type</span>
                <span className="font-mono text-sm font-semibold text-foreground tabular-nums">
                  {completedTradeDetails?.orderType || formData.orderType || '—'}
                </span>
              </div>
            </div>

            {completedTradeDetails && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
                {/* Outcome & Timing */}
                <div className="rounded-md bg-surface-low dark:bg-muted border border-border p-3">
                  <span className="block text-[11px] font-semibold text-muted-foreground uppercase">
                    Net Profit / Loss
                  </span>
                  <span
                    className={`font-mono text-sm font-semibold tabular-nums ${
                      Number(completedTradeDetails.netPnL) >= 0 ? 'text-profit-text' : 'text-loss-text'
                    }`}
                  >
                    {formatCurrency(completedTradeDetails.netPnL)}
                    {completedTradeDetails.roi ? ` (${Number(completedTradeDetails.roi).toFixed(2)}%)` : ''}
                  </span>
                </div>

                <div className="rounded-md bg-surface-low dark:bg-muted border border-border p-3">
                  <span className="block text-[11px] font-semibold text-muted-foreground uppercase">
                    Time Open
                  </span>
                  <span className="font-mono text-sm font-semibold text-foreground tabular-nums">
                    {completedTradeDetails.durationText}
                  </span>
                </div>

                <div className="rounded-md bg-surface-low dark:bg-muted border border-border p-3">
                  <span className="block text-[11px] font-semibold text-muted-foreground uppercase">
                    Open / Close Time
                  </span>
                  <span className="block font-mono text-[11px] font-medium text-foreground tabular-nums whitespace-nowrap">
                    O: {completedTradeDetails.openDateTimeText}
                  </span>
                  <span className="block font-mono text-[11px] font-medium text-muted-foreground tabular-nums whitespace-nowrap">
                    C: {completedTradeDetails.closeDateTimeText}
                  </span>
                </div>

                {completedTradeDetails.liqPrice != null ? (
                  <div className="rounded-md bg-surface-low dark:bg-muted border border-border p-3">
                    <span className="block text-[11px] font-semibold text-muted-foreground uppercase">
                      Liquidation Price
                    </span>
                    <span
                      className="font-mono text-sm font-semibold text-loss-text tabular-nums"
                      title={`$${completedTradeDetails.liqPrice}`}
                    >
                      {formatPrice(completedTradeDetails.liqPrice)}
                    </span>
                  </div>
                ) : (
                  <div className="rounded-md bg-surface-low dark:bg-muted border border-border p-3">
                    <span className="block text-[11px] font-semibold text-muted-foreground uppercase">
                      Funding Fee
                    </span>
                    <span
                      className={`font-mono text-sm font-semibold tabular-nums ${
                        Number(completedTradeDetails.fundingFee || 0) < 0
                          ? 'text-loss-text'
                          : Number(completedTradeDetails.fundingFee || 0) > 0
                          ? 'text-profit-text'
                          : 'text-foreground'
                      }`}
                    >
                      {formatCurrency(completedTradeDetails.fundingFee || 0)}
                    </span>
                  </div>
                )}

                {/* Size & Cost */}
                <div className="rounded-md bg-surface-low dark:bg-muted border border-border p-3">
                  <span className="block text-[11px] font-semibold text-muted-foreground uppercase">
                    Position / OI Value
                  </span>
                  <span className="font-mono text-sm font-semibold text-foreground tabular-nums">
                    ${completedTradeDetails.positionValue.toFixed(2)}
                  </span>
                </div>

                <div className="rounded-md bg-surface-low dark:bg-muted border border-border p-3">
                  <span className="block text-[11px] font-semibold text-muted-foreground uppercase">
                    Order Quantity
                  </span>
                  <span className="font-mono text-sm font-semibold text-foreground tabular-nums">
                    {completedTradeDetails.quantity || '—'}
                  </span>
                </div>

                <div className="rounded-md bg-surface-low dark:bg-muted border border-border p-3">
                  <span className="block text-[11px] font-semibold text-muted-foreground uppercase">
                    Margin ({completedTradeDetails.leverageNum}x · {completedTradeDetails.tradeMode || 'Cross'})
                  </span>
                  <span className="font-mono text-sm font-semibold text-foreground tabular-nums">
                    ${completedTradeDetails.margin.toFixed(2)}
                  </span>
                </div>

                <div className="rounded-md bg-surface-low dark:bg-muted border border-border p-3">
                  <span className="block text-[11px] font-semibold text-muted-foreground uppercase">
                    Fees Charged (Open / Close)
                  </span>
                  <span className="font-mono text-sm font-semibold text-loss-text tabular-nums">
                    ${Number(completedTradeDetails.fees || 0).toFixed(2)}
                  </span>
                  <span className="block font-mono text-[11px] text-muted-foreground tabular-nums whitespace-nowrap">
                    O: ${Number(completedTradeDetails.openFee || 0).toFixed(2)} · C: $
                    {Number(completedTradeDetails.closeFee || 0).toFixed(2)}
                  </span>
                </div>
              </div>
            )}

            {activeLivePosition && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
                {/* Outcome & Timing */}
                <div className="rounded-md bg-surface-low dark:bg-muted border border-border p-3">
                  <span className="block text-[11px] font-semibold text-muted-foreground uppercase">
                    Unrealized P&amp;L
                  </span>
                  <span
                    className={`font-mono text-sm font-semibold tabular-nums ${
                      Number(activeLivePosition.unrealisedPnl) >= 0 ? 'text-profit-text' : 'text-loss-text'
                    }`}
                  >
                    {formatCurrency(activeLivePosition.unrealisedPnl)}
                  </span>
                </div>

                <div className="rounded-md bg-surface-low dark:bg-muted border border-border p-3">
                  <span className="block text-[11px] font-semibold text-muted-foreground uppercase">
                    Mark Price
                  </span>
                  <span
                    className="font-mono text-sm font-semibold text-foreground tabular-nums"
                    title={activeLivePosition.markPrice ? `$${activeLivePosition.markPrice}` : undefined}
                  >
                    {formatPrice(activeLivePosition.markPrice)}
                  </span>
                </div>

                <div className="rounded-md bg-surface-low dark:bg-muted border border-border p-3">
                  <span className="block text-[11px] font-semibold text-muted-foreground uppercase">
                    Time Open
                  </span>
                  <span className="font-mono text-sm font-semibold text-foreground tabular-nums">
                    {formatDuration(activeLivePosition.createdTime, nowMs)}
                  </span>
                </div>

                <div className="rounded-md bg-surface-low dark:bg-muted border border-border p-3">
                  <span className="block text-[11px] font-semibold text-muted-foreground uppercase">
                    Opened At
                  </span>
                  <span className="block font-mono text-xs font-medium text-foreground tabular-nums whitespace-nowrap">
                    {formatDateTime(activeLivePosition.createdTime)}
                  </span>
                </div>

                {/* Size & Risk */}
                <div className="rounded-md bg-surface-low dark:bg-muted border border-border p-3 min-w-0">
                  <span className="block text-[11px] font-semibold text-muted-foreground uppercase">
                    Qty &amp; Value
                  </span>
                  <span className="block font-mono text-sm font-semibold text-foreground tabular-nums truncate">
                    {activeLivePosition.size}
                  </span>
                  <span className="block font-mono text-[11px] text-muted-foreground tabular-nums truncate">
                    ${Number(activeLivePosition.positionValue || 0).toFixed(2)}
                  </span>
                </div>

                <div className="rounded-md bg-surface-low dark:bg-muted border border-border p-3">
                  <span className="block text-[11px] font-semibold text-muted-foreground uppercase">
                    Margin ({activeLivePosition.leverage}x · {activeLivePosition.tradeMode})
                  </span>
                  <span className="font-mono text-sm font-semibold text-foreground tabular-nums">
                    ${Number(activeLivePosition.positionIM || 0).toFixed(2)}
                  </span>
                </div>

                <div className="rounded-md bg-surface-low dark:bg-muted border border-border p-3">
                  <span className="block text-[11px] font-semibold text-muted-foreground uppercase">
                    Liquidation Price
                  </span>
                  <span
                    className="font-mono text-sm font-semibold text-loss-text tabular-nums"
                    title={activeLivePosition.liqPrice ? `$${activeLivePosition.liqPrice}` : undefined}
                  >
                    {formatPrice(activeLivePosition.liqPrice)}
                  </span>
                </div>

                <div className="rounded-md bg-surface-low dark:bg-muted border border-border p-3">
                  <span className="block text-[11px] font-semibold text-muted-foreground uppercase">
                    Realized / Funding
                  </span>
                  <span
                    className={`font-mono text-sm font-semibold tabular-nums ${
                      Number(activeLivePosition.curRealisedPnl) >= 0 ? 'text-profit-text' : 'text-loss-text'
                    }`}
                  >
                    {formatCurrency(activeLivePosition.curRealisedPnl)}
                  </span>
                </div>
              </div>
            )}

            {activeLimitOrder && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
                <div className="rounded-md bg-surface-low dark:bg-muted border border-border p-3">
                  <span className="block text-[11px] font-semibold text-muted-foreground uppercase">
                    Order Qty
                  </span>
                  <span className="font-mono text-sm font-semibold text-foreground tabular-nums">
                    {activeLimitOrder.qty ?? '—'}
                  </span>
                </div>
                <div className="rounded-md bg-surface-low dark:bg-muted border border-border p-3">
                  <span className="block text-[11px] font-semibold text-muted-foreground uppercase">
                    Order Status
                  </span>
                  <span className="font-mono text-sm font-semibold text-foreground">
                    {activeLimitOrder.orderStatus || 'New'}
                  </span>
                </div>
                <div className="rounded-md bg-surface-low dark:bg-muted border border-border p-3">
                  <span className="block text-[11px] font-semibold text-muted-foreground uppercase">
                    Order Placed At
                  </span>
                  <span className="block font-mono text-xs font-medium text-foreground tabular-nums whitespace-nowrap">
                    {formatDateTime(activeLimitOrder.createdTime)}
                  </span>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
              <Dropdown
                fieldLabel="Strategy / Setup *"
                options={patternOptions}
                value={formData.patternId}
                onChange={(val) => setField('patternId', val)}
              />
              <Dropdown
                fieldLabel="Journal Stage Status *"
                options={subPage === 'LIVE' ? LIVE_STATUS_OPTIONS : STATUS_OPTIONS}
                value={formData.status}
                onChange={(val) => setField('status', val)}
              />
              <div className="space-y-1.5">
                <span className="block px-0.5 text-[12px] leading-[16px] font-medium text-foreground">
                  Followed Plan?
                </span>
                <div className="grid grid-cols-2 gap-1.5 h-[42px] p-1 rounded-md border border-border bg-surface-low dark:bg-muted">
                  <button
                    type="button"
                    disabled={readOnly}
                    onClick={() => setField('followedPlan', formData.followedPlan === true ? null : true)}
                    className={`rounded text-xs font-semibold border transition-colors cursor-pointer ${
                      formData.followedPlan === true
                        ? 'bg-profit-surface text-on-profit-surface border-profit/35'
                        : 'border-transparent text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    Yes
                  </button>
                  <button
                    type="button"
                    disabled={readOnly}
                    onClick={() => setField('followedPlan', formData.followedPlan === false ? null : false)}
                    className={`rounded text-xs font-semibold border transition-colors cursor-pointer ${
                      formData.followedPlan === false
                        ? 'bg-loss-surface text-on-loss-surface border-loss/35'
                        : 'border-transparent text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    No
                  </button>
                </div>
              </div>
            </div>

            {selectedPattern && (selectedPattern.entryRules || selectedPattern.stopLossRule || selectedPattern.stopLossRules || selectedPattern.targetRule) && (
              <div className="rounded-lg border border-border bg-surface-low dark:bg-muted/60 p-3.5 space-y-1.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-1.5 border-b border-border/70">
                  <span className="font-semibold text-foreground">
                    Setup Rules · {selectedPattern.name}
                  </span>
                  <span className="font-mono text-[11px] text-muted-foreground">
                    {selectedPattern.timeframe} · {selectedPattern.direction}
                  </span>
                </div>
                {selectedPattern.entryRules && (
                  <p className="text-muted-foreground leading-relaxed">
                    <span className="font-semibold text-foreground">Entry:</span> {selectedPattern.entryRules}
                  </p>
                )}
                {(selectedPattern.stopLossRule || selectedPattern.stopLossRules) && (
                  <p className="text-muted-foreground leading-relaxed">
                    <span className="font-semibold text-foreground">Stop Loss:</span>{' '}
                    {selectedPattern.stopLossRule || selectedPattern.stopLossRules}
                  </p>
                )}
                {selectedPattern.targetRule && (
                  <p className="text-muted-foreground leading-relaxed">
                    <span className="font-semibold text-foreground">Target:</span> {selectedPattern.targetRule}
                  </p>
                )}
              </div>
            )}
          </Card>

          {/* Read-Only Pre-Trade Summary on Completed / Filled Sub-Pages if previously recorded */}
          {(subPage === 'COMPLETED' || subPage === 'FILLED') && hasSavedPreTradeSummary && (
            <Card className="rounded-2xl p-4 sm:p-5 space-y-2 shadow-card bg-surface-low dark:bg-muted/40">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground block">
                Saved Pre-Trade Notes
              </span>
              {formData.entryReason && (
                <p className="text-xs text-foreground">
                  <span className="font-semibold">Reason: </span>
                  {formData.entryReason}
                </p>
              )}
              {formData.prePsychology && (
                <p className="text-xs text-muted-foreground">
                  <span className="font-semibold text-foreground">Pre-Trade Psychology: </span>
                  {formData.prePsychology}
                </p>
              )}
            </Card>
          )}

          {/* Stage Tabs per Sub-Page (PRE, SL & TP on Completed and Filled) */}
          {(subPage === 'COMPLETED' || subPage === 'FILLED') && (
            <div className="grid grid-cols-3 sm:inline-flex items-center gap-1 p-1.5 rounded-2xl sm:rounded-full bg-card border border-border w-full sm:w-auto self-start shadow-card">
              <button
                type="button"
                onClick={() => setActiveStageTab('PRE')}
                className={`inline-flex items-center justify-center gap-1.5 sm:gap-2 px-2 sm:px-4 py-2 rounded-xl sm:rounded-full text-[11px] sm:text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  activeStageTab === 'PRE'
                    ? 'bg-primary text-primary-foreground'
                    : 'text-muted-foreground hover:text-foreground hover:bg-muted'
                }`}
              >
                <BookOpen className="w-3.5 h-3.5 shrink-0" />
                <span className="sm:hidden">Pre ({formData.preImages?.length || 0})</span>
                <span className="hidden sm:inline">Pre-Trade ({formData.preImages?.length || 0})</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveStageTab('SL')}
                className={`inline-flex items-center justify-center gap-1.5 sm:gap-2 px-2 sm:px-4 py-2 rounded-xl sm:rounded-full text-[11px] sm:text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  activeStageTab === 'SL'
                    ? 'bg-primary text-primary-foreground'
                    : 'text-muted-foreground hover:text-foreground hover:bg-muted'
                }`}
              >
                <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                <span className="sm:hidden">SL ({formData.slImages?.length || 0})</span>
                <span className="hidden sm:inline">Post-Trade · SL / Volume ({formData.slImages?.length || 0})</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveStageTab('TP')}
                className={`inline-flex items-center justify-center gap-1.5 sm:gap-2 px-2 sm:px-4 py-2 rounded-xl sm:rounded-full text-[11px] sm:text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  activeStageTab === 'TP'
                    ? 'bg-primary text-primary-foreground'
                    : 'text-muted-foreground hover:text-foreground hover:bg-muted'
                }`}
              >
                <Target className="w-3.5 h-3.5 shrink-0" />
                <span className="sm:hidden">TP ({formData.tpImages?.length || 0})</span>
                <span className="hidden sm:inline">Post-Trade · TP / Reflection ({formData.tpImages?.length || 0})</span>
              </button>
            </div>
          )}

          <div className={`space-y-5 ${readOnly ? 'select-text' : ''}`}>
          {/* Stage 1 Form (Live & Limit, or Pre-Trade backfill on Completed/Filled) */}
          {(subPage === 'LIVE' || ((subPage === 'COMPLETED' || subPage === 'FILLED') && activeStageTab === 'PRE')) && (
            <Card className="rounded-2xl p-4 sm:p-6 space-y-4 shadow-card">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-border">
                <div className="flex items-center gap-2 min-w-0">
                  <PencilLine className="w-4 h-4 shrink-0 text-foreground" aria-hidden="true" />
                  <h3 className="text-sm sm:text-base font-semibold text-foreground truncate">
                    Pre-Trade Thesis
                  </h3>
                </div>
                {subPage === 'LIVE' && (
                  <span className="px-2.5 py-0.5 rounded-full bg-surface-low dark:bg-muted border border-border text-[11px] font-medium text-muted-foreground whitespace-nowrap shrink-0">
                    Stage 1 · Required
                  </span>
                )}
              </div>

              <Textarea
                label="Why Take This Trade & Reason Behind Setup *"
                rows={2}
                placeholder="Confluence, structure, trigger, and thesis for entering..."
                value={formData.entryReason}
                onChange={(e) => setField('entryReason', e.target.value)}
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Input
                  label="Market Condition (BTC / Overall) *"
                  placeholder="e.g. Bullish trend, range-bound, high volatility"
                  value={formData.marketCondition}
                  onChange={(e) => setField('marketCondition', e.target.value)}
                />
                <Input
                  label="Coin Condition *"
                  placeholder="e.g. Relative strength, sweeping local lows"
                  value={formData.coinCondition}
                  onChange={(e) => setField('coinCondition', e.target.value)}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <Input
                  label="7D Liquidity (Liq) *"
                  placeholder="e.g. $64,200 highs / $61,800 lows"
                  value={formData.liq7d}
                  onChange={(e) => setField('liq7d', e.target.value)}
                />
                <Input
                  label="30D Liquidity (Liq) *"
                  placeholder="e.g. Monthly EQH at $66,500"
                  value={formData.liq30d}
                  onChange={(e) => setField('liq30d', e.target.value)}
                />
                <Dropdown
                  fieldLabel="Current Session & Timing *"
                  options={SESSION_OPTIONS}
                  value={formData.session}
                  onChange={(val) => setField('session', val)}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Textarea
                  label="Planned Exit Criteria *"
                  rows={2}
                  placeholder="Where and how you plan to scale out or exit..."
                  value={formData.plannedExit}
                  onChange={(e) => setField('plannedExit', e.target.value)}
                />
                <Textarea
                  label="Pre-Trade Psychology *"
                  rows={2}
                  placeholder="Calm, FOMO check, patience, risk acceptance..."
                  value={formData.prePsychology}
                  onChange={(e) => setField('prePsychology', e.target.value)}
                />
              </div>

              <StageImageUploader
                stageKey="PRE"
                title="Pre-Trade Chart Screenshots"
                images={formData.preImages}
                onChange={(imgs) => setField('preImages', imgs)}
                orderKey={driveSessionLabel}
                driveConnected={driveConnected}
                readOnly={readOnly}
                uploading={isSaving}
              />
            </Card>
          )}

          {/* Stage 2 Form: SL / Volume (Sub-Page B or C when SL tab) */}
          {(subPage === 'COMPLETED' || subPage === 'FILLED') && activeStageTab === 'SL' && (
            <Card className="rounded-2xl p-4 sm:p-6 space-y-4 shadow-card">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-border">
                <div className="flex items-center gap-2 min-w-0">
                  <ShieldAlert className="w-4 h-4 shrink-0 text-foreground" aria-hidden="true" />
                  <h3 className="text-sm sm:text-base font-semibold text-foreground truncate">
                    Post-Trade · SL &amp; Volume
                  </h3>
                </div>
                <span className="px-2.5 py-0.5 rounded-full bg-surface-low dark:bg-muted border border-border text-[11px] font-medium text-muted-foreground whitespace-nowrap shrink-0">
                  Stage 2 · SL
                </span>
              </div>

              <div className="space-y-1.5">
                <label className="block px-0.5 text-[12px] leading-[16px] font-medium text-foreground">
                  Volume Condition at SL / Execution *
                </label>
                <div className="grid grid-cols-2 sm:inline-flex items-center gap-1.5 p-1 rounded-full bg-surface-low dark:bg-muted border border-border w-full sm:w-auto">
                  {['NORMAL', 'HIGH'].map((vol) => (
                    <button
                      key={vol}
                      type="button"
                      onClick={() => setField('volumeCondition', vol)}
                      className={`px-3 sm:px-4 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer text-center ${
                        formData.volumeCondition === vol
                          ? 'bg-primary text-primary-foreground'
                          : 'text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      {vol === 'NORMAL' ? 'Normal Volume' : 'High Volume'}
                    </button>
                  ))}
                </div>
              </div>

              <Textarea
                label="How Stop-Loss Was Hit & Price Action Notes *"
                rows={2}
                placeholder="Explain how SL got triggered (liquidity sweep, news spike, structural break, tight stop)..."
                value={formData.slReason}
                onChange={(e) => setField('slReason', e.target.value)}
              />

              <StageImageUploader
                stageKey="SL"
                title="SL / Monitoring Chart Screenshots"
                images={formData.slImages}
                onChange={(imgs) => setField('slImages', imgs)}
                orderKey={driveSessionLabel}
                driveConnected={driveConnected}
                readOnly={readOnly}
                uploading={isSaving}
              />
            </Card>
          )}

          {/* Stage 3 Form: TP / Reflection (Sub-Page B or C when TP tab) */}
          {(subPage === 'COMPLETED' || subPage === 'FILLED') && activeStageTab === 'TP' && (
            <Card className="rounded-2xl p-4 sm:p-6 space-y-4 shadow-card">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-border">
                <div className="flex items-center gap-2 min-w-0">
                  <Target className="w-4 h-4 shrink-0 text-foreground" aria-hidden="true" />
                  <h3 className="text-sm sm:text-base font-semibold text-foreground truncate">
                    Post-Trade · TP &amp; Reflection
                  </h3>
                </div>
                <span className="px-2.5 py-0.5 rounded-full bg-surface-low dark:bg-muted border border-border text-[11px] font-medium text-muted-foreground whitespace-nowrap shrink-0">
                  Stage 3 · TP
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <Input
                  label="Market Condition at Exit / TP *"
                  placeholder="e.g. Momentum expansion"
                  value={formData.exitMarketCondition}
                  onChange={(e) => setField('exitMarketCondition', e.target.value)}
                />
                <Dropdown
                  fieldLabel="Session at Exit *"
                  options={SESSION_OPTIONS}
                  value={formData.exitSession}
                  onChange={(val) => setField('exitSession', val)}
                />
                <Input
                  label="How Much Liquidity (Liq) Hit *"
                  placeholder="e.g. Swept 7D high ($12M pool)"
                  value={formData.liqHit}
                  onChange={(e) => setField('liqHit', e.target.value)}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Textarea
                  label="Post-Trade Psychology *"
                  rows={2}
                  placeholder="How did you feel managing and exiting this trade?"
                  value={formData.postPsychology}
                  onChange={(e) => setField('postPsychology', e.target.value)}
                />
                <Textarea
                  label="Mistakes Made *"
                  rows={2}
                  placeholder="Any hesitation, early exit, over-sizing, or rule break?"
                  value={formData.mistakes}
                  onChange={(e) => setField('mistakes', e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <span className="block px-0.5 text-[12px] leading-[16px] font-medium text-foreground">
                  Mistake Tags (for Analytics)
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {MISTAKE_TAG_PRESETS.map((tag) => {
                    const active = (formData.mistakeTags || []).includes(tag);
                    return (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => {
                          const cur = Array.isArray(formData.mistakeTags) ? formData.mistakeTags : [];
                          setField(
                            'mistakeTags',
                            active ? cur.filter((t) => t !== tag) : [...cur, tag]
                          );
                        }}
                        className={`px-3 py-1 rounded-full text-xs font-medium border transition-colors cursor-pointer ${
                          active
                            ? 'bg-loss-surface text-on-loss-surface border-loss/40'
                            : 'bg-surface-low text-muted-foreground border-border hover:text-foreground'
                        }`}
                      >
                        {tag}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Textarea
                  label="What Was Best Executed *"
                  rows={2}
                  placeholder="What did you execute well in this trade?"
                  value={formData.bestExecution}
                  onChange={(e) => setField('bestExecution', e.target.value)}
                />
                <Textarea
                  label="How to Make It Better Next Time *"
                  rows={2}
                  placeholder="Concrete rule or improvement for the next setup..."
                  value={formData.nextTimeImprovement}
                  onChange={(e) => setField('nextTimeImprovement', e.target.value)}
                />
              </div>

              <StageImageUploader
                stageKey="TP"
                title="TP / Post-Trade Chart Screenshots"
                images={formData.tpImages}
                onChange={(imgs) => setField('tpImages', imgs)}
                orderKey={driveSessionLabel}
                driveConnected={driveConnected}
                readOnly={readOnly}
                uploading={isSaving}
              />
            </Card>
          )}

          </div>

          <div className="flex items-center justify-end gap-2">
            <CheckCircle2 className="w-4 h-4 text-profit-text" />
            <span className="text-xs text-muted-foreground">
              Saved directly to PostgreSQL (`/api/v1/trade-journals`) with Google Drive charts
            </span>
          </div>
        </form>
        )}
      </div>

      <Modal
        isOpen={Boolean(pendingSwitchTarget)}
        onClose={() => setPendingSwitchTarget(null)}
        title="Unsaved Journal Changes"
        maxWidth="max-w-md"
      >
        <div className="space-y-4 font-sans">
          <p className="text-sm text-muted-foreground leading-relaxed">
            You have unsaved notes or pending chart images on this trade. Switching trades will discard those unsaved changes.
          </p>
          <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setPendingSwitchTarget(null)}
            >
              Stay &amp; Save
            </Button>
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={() => {
                const target = pendingSwitchTarget;
                setPendingSwitchTarget(null);
                if (target) {
                  selectByKey(target.key, target.raw, target.targetSubPage);
                }
              }}
            >
              Discard &amp; Switch
            </Button>
          </div>
        </div>
      </Modal>

      <ConfirmModal
        isOpen={confirmDeleteJournal}
        onClose={() => setConfirmDeleteJournal(false)}
        onConfirm={handleDeleteJournal}
        title="Delete Trade Journal"
        message={
          <>
            Are you sure you want to delete the saved journal for{' '}
            <span className="font-semibold">{formData.symbol || 'this trade'}</span>?
          </>
        }
        description="Your Bybit trade/order will stay intact, and only the journal notes and chart links will be removed."
        confirmLabel="Delete Journal"
        isLoading={isDeleting}
      />
    </div>
  );
}
