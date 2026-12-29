import { useCallback, useEffect, useRef, useState } from 'react';
import type { ExtensionConfig, LiveExtensionSnapshot } from '../types';

const BRIDGE_CHANNEL = 'DROPGUARD_DASHBOARD_BRIDGE';

interface BridgeResponse {
  ok?: boolean;
  error?: string;
  snapshot?: LiveExtensionSnapshot;
  version?: string;
}

interface PendingRequest {
  resolve: (value: BridgeResponse) => void;
  timer: number;
}

export function useExtensionBridge() {
  const [connected, setConnected] = useState<boolean>(false);
  const [checking, setChecking] = useState<boolean>(true);
  const [extensionVersion, setExtensionVersion] = useState<string>('');
  const [snapshot, setSnapshot] = useState<LiveExtensionSnapshot | null>(null);
  const [useLiveMode, setUseLiveMode] = useState<boolean>(true);
  const [lastError, setLastError] = useState<string>('');
  const [busyAction, setBusyAction] = useState<string>('');

  const pendingRef = useRef<Map<string, PendingRequest>>(new Map());
  const connectedOnceRef = useRef<boolean>(false);

  const sendAction = useCallback(
    (action: string, payload?: Record<string, unknown>, timeoutMs = 6000): Promise<BridgeResponse> => {
      return new Promise((resolve) => {
        const requestId = `req-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        const timer = window.setTimeout(() => {
          pendingRef.current.delete(requestId);
          resolve({ ok: false, error: 'Extension did not respond in time.' });
        }, timeoutMs);

        pendingRef.current.set(requestId, { resolve, timer });
        window.postMessage(
          {
            channel: BRIDGE_CHANNEL,
            from: 'dashboard',
            requestId,
            action,
            payload,
          },
          window.location.origin
        );
      });
    },
    []
  );

  const pingExtension = useCallback(async () => {
    setChecking(true);
    setLastError('');
    const res = await sendAction('PING', undefined, 1600);
    if (res.ok !== false && res.version) {
      setConnected(true);
      setExtensionVersion(res.version);
      connectedOnceRef.current = true;
    } else if (!connectedOnceRef.current) {
      setConnected(false);
    }
    setChecking(false);
  }, [sendAction]);

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (event.source !== window) return;
      if (event.origin !== window.location.origin) return;
      const data = event.data as
        | ({ channel?: string; from?: string; type?: string; requestId?: string; snapshot?: LiveExtensionSnapshot; version?: string; ok?: boolean; error?: string } | null);
      if (!data || data.channel !== BRIDGE_CHANNEL || data.from !== 'extension') return;

      if (data.type === 'READY' || data.type === 'PONG') {
        setConnected(true);
        setChecking(false);
        connectedOnceRef.current = true;
        if (data.version) setExtensionVersion(data.version);
        if (data.requestId && pendingRef.current.has(data.requestId)) {
          const pending = pendingRef.current.get(data.requestId)!;
          window.clearTimeout(pending.timer);
          pendingRef.current.delete(data.requestId);
          pending.resolve({ ok: true, version: data.version });
        }
        if (data.type === 'READY') {
          void sendAction('GET_SNAPSHOT');
        }
        return;
      }

      if (data.type === 'SNAPSHOT' && data.snapshot) {
        setConnected(true);
        setChecking(false);
        connectedOnceRef.current = true;
        setSnapshot(data.snapshot);
        if (data.snapshot.version) setExtensionVersion(data.snapshot.version);
        return;
      }

      if (data.type === 'RESPONSE' && data.requestId) {
        const pending = pendingRef.current.get(data.requestId);
        if (pending) {
          window.clearTimeout(pending.timer);
          pendingRef.current.delete(data.requestId);
          pending.resolve({ ok: data.ok, error: data.error, snapshot: data.snapshot });
        }
        if (data.snapshot) {
          setSnapshot(data.snapshot);
        }
      }
    };

    window.addEventListener('message', handleMessage);
    void pingExtension();

    // Gentle periodic snapshot refresh while connected (picks up open/closed Twitch tabs)
    const interval = window.setInterval(() => {
      if (connectedOnceRef.current) {
        void sendAction('GET_SNAPSHOT', undefined, 2500);
      }
    }, 5000);

    return () => {
      window.removeEventListener('message', handleMessage);
      window.clearInterval(interval);
      for (const p of pendingRef.current.values()) {
        window.clearTimeout(p.timer);
      }
      pendingRef.current.clear();
    };
  }, [pingExtension, sendAction]);

  const runAction = useCallback(
    async (label: string, action: string, payload?: Record<string, unknown>) => {
      setBusyAction(label);
      setLastError('');
      const res = await sendAction(action, payload);
      if (res.ok === false && res.error) {
        setLastError(res.error);
      } else if (res.snapshot) {
        setSnapshot(res.snapshot);
      }
      setBusyAction('');
      return res;
    },
    [sendAction]
  );

  const openLockedTab = useCallback(
    (gameName: string, focus = false) =>
      runAction('open', 'OPEN_LOCKED_TAB', { gameName, focus }),
    [runAction]
  );

  const lockExistingTab = useCallback(
    (tabId: number, gameName: string, stayOnCurrentUrl = false) =>
      runAction(`lock-${tabId}`, 'LOCK_TAB', { tabId, gameName, stayOnCurrentUrl }),
    [runAction]
  );

  const unlockTab = useCallback(
    (tabId: number) => runAction(`unlock-${tabId}`, 'UNLOCK_TAB', { tabId }),
    [runAction]
  );

  const closeTab = useCallback(
    (tabId: number) => runAction(`close-${tabId}`, 'CLOSE_TAB', { tabId }),
    [runAction]
  );

  const resumeTab = useCallback(
    (tabId: number) => runAction(`resume-${tabId}`, 'RESUME_TAB', { tabId }),
    [runAction]
  );

  const pauseTab = useCallback(
    (tabId: number) => runAction(`pause-${tabId}`, 'PAUSE_TAB', { tabId }),
    [runAction]
  );

  const pauseAllTabs = useCallback(
    () => runAction('pause-all', 'PAUSE_ALL'),
    [runAction]
  );

  const resumeAllTabs = useCallback(
    () => runAction('resume-all', 'RESUME_ALL'),
    [runAction]
  );

  const skipStream = useCallback(
    (tabId: number, channel?: string) =>
      runAction(`skip-${tabId}`, 'SKIP_STREAM', { tabId, channel }),
    [runAction]
  );

  const refreshTab = useCallback(
    (tabId: number) => runAction(`refresh-${tabId}`, 'REFRESH_TAB', { tabId }),
    [runAction]
  );

  const focusTab = useCallback(
    (tabId: number) => runAction(`focus-${tabId}`, 'FOCUS_TAB', { tabId }),
    [runAction]
  );

  const checkupTab = useCallback(
    (tabId: number) => runAction(`checkup-${tabId}`, 'CHECKUP_TAB', { tabId }),
    [runAction]
  );

  const scanInventory = useCallback(
    () => runAction('scan', 'SCAN_INVENTORY'),
    [runAction]
  );

  const updateConfig = useCallback(
    (patch: Partial<ExtensionConfig>) =>
      runAction('config', 'UPDATE_CONFIG', { config: patch }),
    [runAction]
  );

  const clearHistory = useCallback(
    () => runAction('clear-history', 'CLEAR_HISTORY'),
    [runAction]
  );

  const runRotation = useCallback(
    () => runAction('rotation', 'RUN_ROTATION'),
    [runAction]
  );

  const addToQueue = useCallback(
    (gameName: string, remove = false) =>
      runAction(`queue-${gameName}`, 'ADD_TO_QUEUE', { gameName, remove }),
    [runAction]
  );

  const scanCampaigns = useCallback(
    () => runAction('scan-campaigns', 'SCAN_CAMPAIGNS'),
    [runAction]
  );

  const checkUpdates = useCallback(
    () => runAction('check-updates', 'CHECK_UPDATES'),
    [runAction]
  );

  const isLiveActive = connected && useLiveMode;

  return {
    connected,
    checking,
    extensionVersion,
    snapshot,
    useLiveMode,
    setUseLiveMode,
    isLiveActive,
    busyAction,
    lastError,
    setLastError,
    reconnect: pingExtension,
    openLockedTab,
    lockExistingTab,
    unlockTab,
    closeTab,
    resumeTab,
    pauseTab,
    pauseAllTabs,
    resumeAllTabs,
    skipStream,
    refreshTab,
    focusTab,
    checkupTab,
    scanInventory,
    updateConfig,
    clearHistory,
    runRotation,
    addToQueue,
    scanCampaigns,
    checkUpdates,
  };
}
