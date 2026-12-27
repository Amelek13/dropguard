import { useCallback, useEffect, useState } from 'react';
import {
  clampConfigTimers,
  DEFAULT_CONFIG,
  INITIAL_GAMES,
  INITIAL_NOTIFICATIONS,
  INITIAL_STREAMERS,
  INITIAL_TABS,
  migrateLegacyCustomTags,
} from '../data/seedData';
import type {
  ExtensionConfig,
  GameCatalogItem,
  LockedTab,
  NotificationEntry,
  StreamerCandidate,
} from '../types';
import { formatClockNow } from '../utils/format';

const STORAGE_KEY = 'dropguard_workbench_v1';

interface PersistedState {
  config: ExtensionConfig;
  games: GameCatalogItem[];
  tabs: LockedTab[];
  notifications: NotificationEntry[];
}

function loadInitialState(): PersistedState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return {
        config: DEFAULT_CONFIG,
        games: INITIAL_GAMES,
        tabs: INITIAL_TABS,
        notifications: INITIAL_NOTIFICATIONS,
      };
    }
    const parsed = JSON.parse(raw) as Partial<PersistedState>;
    return {
      config: clampConfigTimers({
        ...DEFAULT_CONFIG,
        ...(parsed.config || {}),
        customDropsTags: migrateLegacyCustomTags(parsed.config?.customDropsTags),
      }),
      games: Array.isArray(parsed.games) && parsed.games.length ? parsed.games : INITIAL_GAMES,
      tabs: Array.isArray(parsed.tabs) ? parsed.tabs : INITIAL_TABS,
      notifications: Array.isArray(parsed.notifications)
        ? parsed.notifications
        : INITIAL_NOTIFICATIONS,
    };
  } catch {
    return {
      config: DEFAULT_CONFIG,
      games: INITIAL_GAMES,
      tabs: INITIAL_TABS,
      notifications: INITIAL_NOTIFICATIONS,
    };
  }
}

function streamerTagPriority(tagLabel: string, priorityTags: string[]): number {
  const norm = tagLabel.toLowerCase().replace(/[\s_-]+/g, '');
  const idx = priorityTags.findIndex(
    (p) => p.toLowerCase().replace(/[\s_-]+/g, '') === norm
  );
  return idx >= 0 ? idx : priorityTags.length;
}

function pickReplacementStreamer(
  gameId: string,
  excludeChannel: string,
  previouslyExcluded: string[],
  priorityTags: string[] = ['DropsEnabled']
): StreamerCandidate | null {
  const blocked = new Set([excludeChannel, ...previouslyExcluded]);
  const sortFn = (a: StreamerCandidate, b: StreamerCandidate) => {
    const pa = streamerTagPriority(a.dropsTagLabel, priorityTags);
    const pb = streamerTagPriority(b.dropsTagLabel, priorityTags);
    if (pa !== pb) return pa - pb;
    return b.viewers - a.viewers;
  };
  const exactPool = INITIAL_STREAMERS.filter(
    (s) => s.gameSlug === gameId && s.isLive && s.hasDropsEnabledTag && !blocked.has(s.channel)
  );
  if (exactPool.length > 0) {
    return exactPool.sort(sortFn)[0];
  }
  const fallbackPool = INITIAL_STREAMERS.filter(
    (s) => s.gameSlug === gameId && s.isLive && s.hasDropsEnabledTag
  );
  return fallbackPool.length > 0 ? fallbackPool.sort(sortFn)[0] : null;
}

export function useDropGuardState() {
  const [initial] = useState<PersistedState>(() => loadInitialState());
  const [config, setConfig] = useState<ExtensionConfig>(initial.config);
  const [games, setGames] = useState<GameCatalogItem[]>(initial.games);
  const [tabs, setTabs] = useState<LockedTab[]>(initial.tabs);
  const [notifications, setNotifications] = useState<NotificationEntry[]>(initial.notifications);
  const [activeToast, setActiveToast] = useState<NotificationEntry | null>(null);
  const [simulationRunning, setSimulationRunning] = useState<boolean>(true);

  useEffect(() => {
    try {
      const payload: PersistedState = { config, games, tabs, notifications };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage failures
    }
  }, [config, games, tabs, notifications]);

  const pushNotification = useCallback(
    (entry: Omit<NotificationEntry, 'id' | 'timestamp'>) => {
      const full: NotificationEntry = {
        id: `n-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        timestamp: formatClockNow(),
        ...entry,
      };
      setNotifications((prev) => [full, ...prev].slice(0, 40));
      if (config.notificationsEnabled) {
        setActiveToast(full);
      }
    },
    [config.notificationsEnabled]
  );

  // Auto-dismiss transient toast
  useEffect(() => {
    if (!activeToast) return;
    const timer = window.setTimeout(() => setActiveToast(null), 4800);
    return () => window.clearTimeout(timer);
  }, [activeToast]);

  // Live per-second countdown tick for active tabs & paused hourly checkups
  useEffect(() => {
    if (!simulationRunning) return;
    const interval = window.setInterval(() => {
      setTabs((prevTabs) =>
        prevTabs.map((tab) => {
          if (tab.status === 'watching') {
            if (tab.nextRefreshSec <= 1) {
              pushNotification({
                kind: 'refresh',
                title: `${tab.label} refreshed`,
                message: `Keep-alive ${tab.refreshIntervalMin}-minute refresh ran for ${tab.gameName} at ${tab.volumePercent}% volume.`,
                gameName: tab.gameName,
              });
              return {
                ...tab,
                nextRefreshSec: tab.refreshIntervalMin * 60,
                lastRefreshAt: formatClockNow(),
                lastEvent: `Keep-alive refresh (${tab.volumePercent}% vol kept)`,
              };
            }
            return { ...tab, nextRefreshSec: tab.nextRefreshSec - 1 };
          }

          if (tab.status === 'paused_complete') {
            if (tab.nextCheckupSec <= 1) {
              return {
                ...tab,
                nextCheckupSec: tab.checkupIntervalMin * 60,
                lastCheckupAt: formatClockNow(),
                lastEvent: 'Hourly checkup ran — no new drops found yet',
              };
            }
            return { ...tab, nextCheckupSec: tab.nextCheckupSec - 1 };
          }

          return tab;
        })
      );
    }, 1000);
    return () => window.clearInterval(interval);
  }, [simulationRunning, pushNotification]);

  const addLockedTab = useCallback(
    (gameId: string) => {
      const game = games.find((g) => g.id === gameId);
      if (!game) return;
      const streamer = pickReplacementStreamer(game.id, '', []);
      const nextId = tabs.reduce((max, t) => Math.max(max, t.tabId), 100) + 1;
      const nextNum = tabs.length + 1;

      const hasOpenClaimable = game.drops.some(
        (d) => d.status === 'in_progress' || d.status === 'ready_to_claim'
      );

      const newTab: LockedTab = {
        tabId: nextId,
        label: `Tab ${nextNum}`,
        gameId: game.id,
        gameName: game.name,
        currentChannel: streamer ? streamer.channel : 'scanning_directory',
        currentStreamGame: game.name,
        currentDropsTag: streamer ? streamer.dropsTagLabel : 'DropsEnabled',
        status: hasOpenClaimable ? 'watching' : 'paused_complete',
        statusReason: hasOpenClaimable
          ? `Matched ${streamer?.dropsTagLabel || 'DropsEnabled'}`
          : `All claimable drops complete · checking every ${config.checkupIntervalMin}m`,
        volumePercent: config.volumePercent,
        muted: false,
        refreshIntervalMin: config.refreshIntervalMin,
        checkupIntervalMin: config.checkupIntervalMin,
        nextRefreshSec: config.refreshIntervalMin * 60,
        nextCheckupSec: config.checkupIntervalMin * 60,
        lastRefreshAt: formatClockNow(),
        lastCheckupAt: hasOpenClaimable ? '—' : formatClockNow(),
        lastEvent: hasOpenClaimable
          ? `Locked to ${game.name} via ${streamer?.displayName || 'directory'}`
          : `Paused — waiting for new ${game.name} drops`,
        redirectCount: 0,
        isPlaying: hasOpenClaimable,
        excludedChannels: [],
      };
      setTabs((prev) => [...prev, newTab]);
      pushNotification({
        kind: hasOpenClaimable ? 'resumed' : 'paused',
        title: `${newTab.label} locked to ${game.name}`,
        message: hasOpenClaimable
          ? `Watching ${streamer?.displayName || game.name} (${streamer?.dropsTagLabel || 'DropsEnabled'}) at ${config.volumePercent}% unmuted volume.`
          : `No claimable drops left for ${game.name}. Tab started paused with hourly checkups.`,
        gameName: game.name,
      });
    },
    [games, tabs, config, pushNotification]
  );

  const closeTab = useCallback((tabId: number) => {
    setTabs((prev) => prev.filter((t) => t.tabId !== tabId));
  }, []);

  const changeTabGame = useCallback(
    (tabId: number, gameId: string) => {
      const game = games.find((g) => g.id === gameId);
      if (!game) return;
      const streamer = pickReplacementStreamer(game.id, '', []);
      const hasOpen = game.drops.some(
        (d) => d.status === 'in_progress' || d.status === 'ready_to_claim'
      );
      setTabs((prev) =>
        prev.map((tab) =>
          tab.tabId !== tabId
            ? tab
            : {
                ...tab,
                gameId: game.id,
                gameName: game.name,
                currentChannel: streamer?.channel || tab.currentChannel,
                currentStreamGame: game.name,
                currentDropsTag: streamer?.dropsTagLabel || 'DropsEnabled',
                status: hasOpen ? 'watching' : 'paused_complete',
                isPlaying: hasOpen,
                statusReason: hasOpen
                  ? `Locked to ${game.name} · ${streamer?.dropsTagLabel || 'DropsEnabled'}`
                  : 'All claimable drops collected · Hourly checkup active',
                nextRefreshSec: config.refreshIntervalMin * 60,
                nextCheckupSec: config.checkupIntervalMin * 60,
                lastEvent: `Switched lock to ${game.name}`,
                excludedChannels: [],
              }
        )
      );
    },
    [games, config]
  );

  const simulateDisruption = useCallback(
    (tabId: number, eventType: 'raid' | 'game_change' | 'offline') => {
      const target = tabs.find((t) => t.tabId === tabId);
      if (!target) return;

      const replacement = pickReplacementStreamer(
        target.gameId,
        target.currentChannel,
        target.excludedChannels
      );

      const reasonMap = {
        raid: `${target.currentChannel} raided Just Chatting`,
        game_change: `${target.currentChannel} changed category away from ${target.gameName}`,
        offline: `${target.currentChannel} went offline`,
      };

      const nextChannel = replacement ? replacement.channel : target.currentChannel;
      const nextTag = replacement ? replacement.dropsTagLabel : 'DropsEnabled';

      setTabs((prev) =>
        prev.map((tab) =>
          tab.tabId !== tabId
            ? tab
            : {
                ...tab,
                currentChannel: nextChannel,
                currentStreamGame: tab.gameName,
                currentDropsTag: nextTag,
                status: 'watching',
                isPlaying: true,
                redirectCount: tab.redirectCount + 1,
                volumePercent: config.volumePercent,
                muted: false,
                excludedChannels: [...tab.excludedChannels.slice(-6), target.currentChannel],
                statusReason: `Recovered via ${nextTag} on ${nextChannel}`,
                lastEvent: `${reasonMap[eventType]} — switched to ${nextChannel}`,
              }
        )
      );

      pushNotification({
        kind: 'redirect',
        title: eventType === 'raid' ? 'Raid blocked' : eventType === 'offline' ? 'Stream offline' : 'Game change blocked',
        message: `${reasonMap[eventType]}. ${target.label} stayed on ${target.gameName} via ${nextChannel} (${nextTag}).`,
        gameName: target.gameName,
      });
    },
    [tabs, config.volumePercent, pushNotification]
  );

  const forceRefreshTab = useCallback(
    (tabId: number) => {
      const target = tabs.find((t) => t.tabId === tabId);
      if (!target) return;
      setTabs((prev) =>
        prev.map((tab) =>
          tab.tabId !== tabId
            ? tab
            : {
                ...tab,
                nextRefreshSec: config.refreshIntervalMin * 60,
                lastRefreshAt: formatClockNow(),
                volumePercent: config.volumePercent,
                muted: false,
                lastEvent: `Refreshed · volume locked at ${config.volumePercent}% unmuted`,
              }
        )
      );
      pushNotification({
        kind: 'refresh',
        title: `${target.label} refreshed`,
        message: `Kept ${target.gameName} alive on ${target.currentChannel} with volume restored to ${config.volumePercent}% unmuted.`,
        gameName: target.gameName,
      });
    },
    [tabs, config.refreshIntervalMin, config.volumePercent, pushNotification]
  );

  const simulateHourlyCheckup = useCallback(
    (tabId: number, spawnNewDrop: boolean) => {
      const target = tabs.find((t) => t.tabId === tabId);
      if (!target) return;

      if (spawnNewDrop) {
        const newDropId = `drop-${Date.now()}`;
        setGames((prev) =>
          prev.map((g) =>
            g.id !== target.gameId
              ? g
              : {
                  ...g,
                  drops: [
                    ...g.drops,
                    {
                      id: newDropId,
                      name: `${g.name} Event Emblem`,
                      campaignName: 'Bonus Weekend Drop',
                      requiredMinutes: 60,
                      watchedMinutes: 0,
                      status: 'in_progress',
                      requiresLink: true,
                      isAccountLinked: g.accountLinked,
                    },
                  ],
                }
          )
        );
        const streamer = pickReplacementStreamer(target.gameId, '', []);
        setTabs((prev) =>
          prev.map((tab) =>
            tab.tabId !== tabId
              ? tab
              : {
                  ...tab,
                  status: 'watching',
                  isPlaying: true,
                  currentChannel: streamer?.channel || tab.currentChannel,
                  currentDropsTag: streamer?.dropsTagLabel || 'DropsEnabled',
                  nextRefreshSec: config.refreshIntervalMin * 60,
                  nextCheckupSec: config.checkupIntervalMin * 60,
                  lastCheckupAt: formatClockNow(),
                  statusReason: 'New drop found on hourly checkup — resumed',
                  lastEvent: `Resumed on ${streamer?.channel || tab.currentChannel} for Bonus Weekend Drop`,
                }
          )
        );
        pushNotification({
          kind: 'resumed',
          title: `New drop found for ${target.gameName}`,
          message: `Hourly checkup detected Bonus Weekend Drop. ${target.label} resumed automatically.`,
          gameName: target.gameName,
        });
      } else {
        setTabs((prev) =>
          prev.map((tab) =>
            tab.tabId !== tabId
              ? tab
              : {
                  ...tab,
                  nextCheckupSec: config.checkupIntervalMin * 60,
                  lastCheckupAt: formatClockNow(),
                  lastEvent: 'Hourly checkup complete — no new drops yet',
                }
          )
        );
      }
    },
    [tabs, config, pushNotification]
  );

  const claimDrop = useCallback(
    (gameId: string, dropId: string) => {
      let claimedName = '';
      let gameName = '';
      let nowComplete = false;

      setGames((prev) =>
        prev.map((g) => {
          if (g.id !== gameId) return g;
          gameName = g.name;
          const updatedDrops = g.drops.map((d) => {
            if (d.id !== dropId) return d;
            if (!d.isAccountLinked && d.requiresLink) return d;
            claimedName = d.name;
            return {
              ...d,
              watchedMinutes: d.requiredMinutes,
              status: 'claimed' as const,
              claimedAt: `Today, ${formatClockNow()}`,
            };
          });
          nowComplete = !updatedDrops.some(
            (d) => d.status === 'in_progress' || d.status === 'ready_to_claim'
          );
          return { ...g, drops: updatedDrops };
        })
      );

      if (claimedName) {
        pushNotification({
          kind: 'claimed',
          title: 'Drop claimed',
          message: `${claimedName} for ${gameName} was collected automatically.`,
          gameName,
        });
      }

      if (nowComplete && config.pauseWhenAllClaimableComplete) {
        setTabs((prev) =>
          prev.map((tab) =>
            tab.gameId === gameId && tab.status === 'watching'
              ? {
                  ...tab,
                  status: 'paused_complete',
                  isPlaying: false,
                  nextCheckupSec: config.checkupIntervalMin * 60,
                  lastCheckupAt: formatClockNow(),
                  statusReason: `All claimable drops collected · checking every ${config.checkupIntervalMin}m`,
                  lastEvent: `Paused after ${claimedName} claimed`,
                }
              : tab
          )
        );
        pushNotification({
          kind: 'paused',
          title: `All drops claimed — ${gameName}`,
          message: `Stream paused automatically. DropGuard will check for new drops every ${config.checkupIntervalMin} minutes.`,
          gameName,
        });
      }
    },
    [config.pauseWhenAllClaimableComplete, config.checkupIntervalMin, pushNotification]
  );

  const completeAllClaimableForGame = useCallback(
    (gameId: string) => {
      const game = games.find((g) => g.id === gameId);
      if (!game) return;

      let claimedCount = 0;
      let linkRequiredCount = 0;

      setGames((prev) =>
        prev.map((g) => {
          if (g.id !== gameId) return g;
          return {
            ...g,
            drops: g.drops.map((d) => {
              if (d.status === 'claimed') return d;
              if (d.requiresLink && !d.isAccountLinked) {
                linkRequiredCount += 1;
                return {
                  ...d,
                  watchedMinutes: d.requiredMinutes,
                  status: 'link_required' as const,
                  linkNotified: true,
                };
              }
              claimedCount += 1;
              return {
                ...d,
                watchedMinutes: d.requiredMinutes,
                status: 'claimed' as const,
                claimedAt: `Today, ${formatClockNow()}`,
              };
            }),
          };
        })
      );

      if (claimedCount > 0) {
        pushNotification({
          kind: 'claimed',
          title: `${claimedCount} drop${claimedCount > 1 ? 's' : ''} claimed`,
          message: `All claimable drops for ${game.name} have been collected.`,
          gameName: game.name,
        });
      }

      if (linkRequiredCount > 0) {
        pushNotification({
          kind: 'link_required',
          title: 'Account link required',
          message: `${linkRequiredCount} drop${linkRequiredCount > 1 ? 's' : ''} completed for ${game.name} but require connecting your Twitch account.`,
          gameName: game.name,
        });
      }

      if (config.pauseWhenAllClaimableComplete) {
        setTabs((prev) =>
          prev.map((tab) =>
            tab.gameId === gameId
              ? {
                  ...tab,
                  status: 'paused_complete',
                  isPlaying: false,
                  nextCheckupSec: config.checkupIntervalMin * 60,
                  lastCheckupAt: formatClockNow(),
                  statusReason:
                    linkRequiredCount > 0
                      ? `Claimable drops done · ${linkRequiredCount} awaiting link · Hourly checkup`
                      : `All active drops claimed · checking every ${config.checkupIntervalMin}m`,
                  lastEvent: 'All claimable drops done — stream paused',
                }
              : tab
          )
        );
      }
    },
    [games, config.pauseWhenAllClaimableComplete, config.checkupIntervalMin, pushNotification]
  );

  const toggleGameAccountLinked = useCallback(
    (gameId: string) => {
      setGames((prev) =>
        prev.map((g) => {
          if (g.id !== gameId) return g;
          const nextLinked = !g.accountLinked;
          return {
            ...g,
            accountLinked: nextLinked,
            drops: g.drops.map((d) => {
              if (d.status === 'claimed') return d;
              if (nextLinked && d.status === 'link_required') {
                return { ...d, isAccountLinked: true, status: 'ready_to_claim' };
              }
              if (!nextLinked && d.watchedMinutes >= d.requiredMinutes && d.requiresLink) {
                return { ...d, isAccountLinked: false, status: 'link_required' };
              }
              return { ...d, isAccountLinked: nextLinked };
            }),
          };
        })
      );
    },
    []
  );

  const updateConfig = useCallback((patch: Partial<ExtensionConfig>) => {
    setConfig((prev) => {
      const next = clampConfigTimers({ ...prev, ...patch });
      setTabs((prevTabs) =>
        prevTabs.map((t) => ({
          ...t,
          volumePercent: next.volumePercent,
          refreshIntervalMin: next.refreshIntervalMin,
          checkupIntervalMin: next.checkupIntervalMin,
        }))
      );
      return next;
    });
  }, []);

  const clearNotifications = useCallback(() => {
    setNotifications([]);
  }, []);

  const resetDemo = useCallback(() => {
    localStorage.removeItem(STORAGE_KEY);
    setConfig(DEFAULT_CONFIG);
    setGames(INITIAL_GAMES);
    setTabs(INITIAL_TABS);
    setNotifications(INITIAL_NOTIFICATIONS);
  }, []);

  return {
    config,
    games,
    tabs,
    notifications,
    activeToast,
    setActiveToast,
    simulationRunning,
    setSimulationRunning,
    addLockedTab,
    closeTab,
    changeTabGame,
    simulateDisruption,
    forceRefreshTab,
    simulateHourlyCheckup,
    claimDrop,
    completeAllClaimableForGame,
    toggleGameAccountLinked,
    updateConfig,
    clearNotifications,
    resetDemo,
  };
}
