import React, { useEffect, useMemo, useState } from 'react';
import { AlertBanner } from '@/components/feedback/AlertBanner';
import { riskGuardrailsService } from '@/services/riskGuardrailsService';
import { bybitService } from '@/services/bybitService';
import { useGlobalData } from '@/context/GlobalDataContext';
import { evaluateGuardrailStatus } from '@/utils/guardrails';
import { formatCurrency } from '@/utils/formatters';

/**
 * Compact warning banner surfaced on Pre-Trade / Dashboard when daily risk rules are approached or breached.
 */
export function GuardrailAlertBanner({ trades = [], className = '' }) {
  const { serverStatus } = useGlobalData();
  const [rules, setRules] = useState(null);
  const [livePositions, setLivePositions] = useState([]);

  useEffect(() => {
    let cancelled = false;
    riskGuardrailsService
      .get()
      .then((data) => {
        if (!cancelled && data) setRules(data);
      })
      .catch(() => {});

    if (serverStatus !== 'disconnected') {
      bybitService
        .getLiveOrdersAndPositions('linear')
        .then((res) => {
          if (!cancelled && Array.isArray(res?.positions)) {
            setLivePositions(res.positions);
          }
        })
        .catch(() => {});
    }

    return () => {
      cancelled = true;
    };
  }, [serverStatus]);

  const status = useMemo(
    () => (rules ? evaluateGuardrailStatus(trades, [], rules, undefined, livePositions) : null),
    [trades, rules, livePositions]
  );

  if (!status || status.level === 'safe' || status.level === 'disabled') {
    return null;
  }

  if (status.level === 'breached') {
    return (
      <AlertBanner
        type="error"
        title="Daily Risk Guardrail Breached"
        message={`${status.breaches.join(' · ')}. Effective Today P&L: ${formatCurrency(status.todayPnL)} — avoid opening new positions today.`}
        className={className}
      />
    );
  }

  return (
    <AlertBanner
      type="warning"
      title="Approaching Daily Risk Limit"
      message={`Today: ${formatCurrency(status.todayPnL)} (${status.todayCount} trades). Stay disciplined before entering another setup.`}
      className={className}
    />
  );
}
