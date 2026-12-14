import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { type AccountInfo, type DiscoveredAccount, type HomeSummary, Ledger } from '@instashot/ledger';
import { type CaptureStatus, SmsCapture } from '@instashot/sms-capture';

export interface HomeData {
  summary: HomeSummary | null;
  status: CaptureStatus | null;
  accounts: AccountInfo[];
  discovered: DiscoveredAccount[];
  error: boolean;
  refreshing: boolean;
  reload: () => Promise<void>;
}

/** Loads Home data and keeps it fresh: app open/resume (with an inbox sweep) and ledger change events. */
export function useHomeData(): HomeData {
  const [summary, setSummary] = useState<HomeSummary | null>(null);
  const [status, setStatus] = useState<CaptureStatus | null>(null);
  const [accounts, setAccounts] = useState<AccountInfo[]>([]);
  const [discovered, setDiscovered] = useState<DiscoveredAccount[]>([]);
  const [error, setError] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const mounted = useRef(true);

  const reload = useCallback(async () => {
    setRefreshing(true);
    try {
      const nextStatus = await SmsCapture.getStatus();
      const [nextSummary, nextAccounts, nextDiscovered] = await Promise.all([
        Ledger.getHomeSummary(),
        Ledger.listAccounts(),
        Ledger.getDiscoveredAccounts(),
      ]);
      if (!mounted.current) return;
      setStatus(nextStatus);
      setSummary(nextSummary);
      setAccounts(nextAccounts);
      setDiscovered(nextDiscovered);
      setError(false);
    } catch {
      if (mounted.current) setError(true);
    } finally {
      if (mounted.current) setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    mounted.current = true;
    const sweepAndReload = () => {
      SmsCapture.requestSweep().catch(() => undefined);
      void reload();
    };
    sweepAndReload();
    const appState = AppState.addEventListener('change', (next) => {
      if (next === 'active') sweepAndReload();
    });
    const ledger = Ledger.onChanged(() => void reload());
    return () => {
      mounted.current = false;
      appState.remove();
      ledger.remove();
    };
  }, [reload]);

  return { summary, status, accounts, discovered, error, refreshing, reload };
}
