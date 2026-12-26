import { useState } from 'react';
import {
  Bell,
  CheckCircle2,
  Clock,
  Link2Off,
  Pause,
  Play,
  Plus,
  RefreshCw,
  ShieldAlert,
  Trash2,
  Volume1,
  X,
} from 'lucide-react';
import type { GameCatalogItem, LockedTab, NotificationEntry } from '../types';
import { formatCountdown } from '../utils/format';
import { GameCover } from './GameCover';

interface ActiveTabsViewProps {
  games: GameCatalogItem[];
  tabs: LockedTab[];
  notifications: NotificationEntry[];
  simulationRunning: boolean;
  onToggleSimulation: () => void;
  onAddTab: (gameId: string) => void;
  onCloseTab: (tabId: number) => void;
  onChangeTabGame: (tabId: number, gameId: string) => void;
  onSimulateDisruption: (tabId: number, eventType: 'raid' | 'game_change' | 'offline') => void;
  onForceRefresh: (tabId: number) => void;
  onSimulateCheckup: (tabId: number, spawnNewDrop: boolean) => void;
  onCompleteAllDrops: (gameId: string) => void;
  onClearNotifications: () => void;
}

export function ActiveTabsView({
  games,
  tabs,
  notifications,
  simulationRunning,
  onToggleSimulation,
  onAddTab,
  onCloseTab,
  onChangeTabGame,
  onSimulateDisruption,
  onForceRefresh,
  onSimulateCheckup,
  onCompleteAllDrops,
  onClearNotifications,
}: ActiveTabsViewProps) {
  const [selectedNewGameId, setSelectedNewGameId] = useState<string>(games[0]?.id || '');

  const watchingCount = tabs.filter((t) => t.status === 'watching').length;
  const pausedCount = tabs.filter((t) => t.status === 'paused_complete').length;
  const claimedTotal = games.reduce(
    (sum, g) => sum + g.drops.filter((d) => d.status === 'claimed').length,
    0
  );
  const linkRequiredTotal = games.reduce(
    (sum, g) => sum + g.drops.filter((d) => d.status === 'link_required').length,
    0
  );

  return (
    <div className="space-y-8">
      {/* Compact single-row overview strip with hairline dividers */}
      <div className="grid grid-cols-2 lg:grid-cols-4 border border-[#232b3a] rounded-xl bg-[#131822] divide-y lg:divide-y-0 lg:divide-x divide-[#232b3a]">
        <div className="p-5">
          <div className="text-xs text-[#94a3b8]">Watching tabs</div>
          <div className="mt-1.5 text-2xl font-semibold text-[#f1f5f9] font-mono tabular-nums">
            {watchingCount}
          </div>
          <div className="mt-1 text-xs text-[#64748b]">Locked to live streams</div>
        </div>
        <div className="p-5">
          <div className="text-xs text-[#94a3b8]">Paused tabs</div>
          <div className="mt-1.5 text-2xl font-semibold text-[#f1f5f9] font-mono tabular-nums">
            {pausedCount}
          </div>
          <div className="mt-1 text-xs text-[#64748b]">Hourly drop checkup active</div>
        </div>
        <div className="p-5">
          <div className="text-xs text-[#94a3b8]">Drops claimed</div>
          <div className="mt-1.5 text-2xl font-semibold text-[#16a34a] font-mono tabular-nums">
            {claimedTotal}
          </div>
          <div className="mt-1 text-xs text-[#64748b]">Auto-collected to inventory</div>
        </div>
        <div className="p-5">
          <div className="text-xs text-[#94a3b8]">Link required</div>
          <div className="mt-1.5 text-2xl font-semibold text-[#d97706] font-mono tabular-nums">
            {linkRequiredTotal}
          </div>
          <div className="mt-1 text-xs text-[#64748b]">Completed on unlinked games</div>
        </div>
      </div>

      {/* Toolbar to open a new locked tab or pause live timers */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#232b3a]">
        <div>
          <h2 className="text-lg font-semibold text-[#f1f5f9]">Multi-tab stream monitor</h2>
          <p className="text-sm text-[#94a3b8] mt-0.5">
            Each tab stays locked to one game and blocks raids, game switches, and offline redirects.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            value={selectedNewGameId}
            onChange={(e) => setSelectedNewGameId(e.target.value)}
            aria-label="Choose game for new tab"
            className="bg-[#131822] border border-[#232b3a] rounded-lg px-3 py-2 text-sm text-[#f1f5f9] focus:outline-none focus:border-[#8b5cf6]"
          >
            {games.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => onAddTab(selectedNewGameId)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#7c3aed] hover:bg-[#6d28d9] text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            Lock new tab
          </button>

          <button
            type="button"
            onClick={onToggleSimulation}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-[#232b3a] hover:bg-[#1a2130] text-[#f1f5f9] text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {simulationRunning ? (
              <>
                <Pause className="h-4 w-4 text-[#94a3b8]" />
                Pause timers
              </>
            ) : (
              <>
                <Play className="h-4 w-4 text-[#16a34a]" />
                Resume timers
              </>
            )}
          </button>
        </div>
      </div>

      {/* Main 2-column grid: locked tab cards + recent notification feed */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 items-start">
        <div className="xl:col-span-2 space-y-4">
          {tabs.length === 0 ? (
            <div className="border border-[#232b3a] rounded-xl bg-[#131822] p-10 text-center">
              <p className="text-sm font-medium text-[#f1f5f9]">No locked Twitch tabs open</p>
              <p className="text-sm text-[#94a3b8] mt-1">
                Pick a game above and lock a tab to preview multi-tab drop monitoring.
              </p>
              <button
                type="button"
                onClick={() => onAddTab(selectedNewGameId)}
                className="mt-4 inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#7c3aed] hover:bg-[#6d28d9] text-white text-sm font-medium transition-colors cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                Lock first tab
              </button>
            </div>
          ) : (
            tabs.map((tab) => {
              const game = games.find((g) => g.id === tab.gameId);
              const totalDrops = game?.drops.length || 0;
              const claimedCount = game?.drops.filter((d) => d.status === 'claimed').length || 0;
              const linkReqCount =
                game?.drops.filter((d) => d.status === 'link_required').length || 0;
              const isPaused = tab.status === 'paused_complete';

              return (
                <article
                  key={tab.tabId}
                  className="border border-[#232b3a] rounded-xl bg-[#131822] overflow-hidden"
                >
                  <div className="flex flex-col sm:flex-row">
                    <div className="relative sm:w-44 h-32 sm:h-auto shrink-0">
                      <GameCover
                        src={game?.coverImage || ''}
                        alt={`${tab.gameName} cover artwork`}
                        className="w-full h-full"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent" />
                      <div className="absolute bottom-2.5 left-3 right-3 flex items-center justify-between text-xs text-white/95 font-mono tabular-nums">
                        <span>{tab.label}</span>
                        <span>{isPaused ? 'Paused' : 'Live'}</span>
                      </div>
                    </div>

                    <div className="flex-1 min-w-0 p-5 flex flex-col justify-between gap-4">
                      <div>
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                              <span
                                className={
                                  isPaused
                                    ? 'text-[#d97706] font-medium'
                                    : 'text-[#16a34a] font-medium'
                                }
                              >
                                {isPaused ? 'Paused (complete)' : 'Watching live'}
                              </span>
                              <span className="text-[#64748b]" aria-hidden="true">
                                ·
                              </span>
                              <span className="text-[#94a3b8] font-mono tabular-nums">
                                {tab.currentDropsTag}
                              </span>
                              <span className="text-[#64748b]" aria-hidden="true">
                                ·
                              </span>
                              <span className="text-[#94a3b8] inline-flex items-center gap-1 font-mono tabular-nums">
                                <Volume1 className="h-3.5 w-3.5" />
                                Tab muted · Player {tab.volumePercent}%
                              </span>
                              {!isPaused && (
                                <>
                                  <span className="text-[#64748b]" aria-hidden="true">
                                    ·
                                  </span>
                                  <span className="text-[#94a3b8] font-mono tabular-nums">
                                    160p · Awake
                                  </span>
                                </>
                              )}
                            </div>

                            <h3 className="text-base font-semibold text-[#f1f5f9] mt-1.5 truncate">
                              {tab.gameName}
                            </h3>
                            <p className="text-sm text-[#94a3b8] mt-0.5 truncate">
                              Channel: {tab.currentChannel} · {claimedCount}/{totalDrops} drops claimed
                              {linkReqCount > 0 ? ` · ${linkReqCount} need account link` : ''}
                            </p>
                          </div>

                          <button
                            type="button"
                            onClick={() => onCloseTab(tab.tabId)}
                            title="Close locked tab"
                            aria-label={`Close ${tab.label}`}
                            className="p-1.5 rounded-lg text-[#64748b] hover:text-[#f1f5f9] hover:bg-[#1a2130] transition-colors shrink-0 cursor-pointer"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        </div>

                        {/* Timer & activity line */}
                        <div className="mt-3 pt-3 border-t border-[#232b3a] flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[#94a3b8]">
                          <span className="inline-flex items-center gap-1.5 font-mono tabular-nums">
                            <RefreshCw className="h-3.5 w-3.5 text-[#64748b]" />
                            {isPaused
                              ? 'Refresh paused'
                              : `Next refresh ${formatCountdown(tab.nextRefreshSec)}`}
                          </span>
                          <span className="inline-flex items-center gap-1.5 font-mono tabular-nums">
                            <Clock className="h-3.5 w-3.5 text-[#64748b]" />
                            {isPaused
                              ? `Next checkup ${formatCountdown(tab.nextCheckupSec)}`
                              : `Checkup every ${tab.checkupIntervalMin}m`}
                          </span>
                          <span className="font-mono tabular-nums">
                            Redirects blocked: {tab.redirectCount}
                          </span>
                        </div>
                        <p className="mt-2 text-xs text-[#64748b] truncate">
                          Latest: {tab.lastEvent}
                        </p>
                      </div>

                      {/* Interactive simulation controls */}
                      <div className="flex flex-wrap items-center gap-2 pt-2">
                        <select
                          value={tab.gameId}
                          onChange={(e) => onChangeTabGame(tab.tabId, e.target.value)}
                          aria-label={`Change locked game for ${tab.label}`}
                          className="bg-[#0b0e14] border border-[#232b3a] rounded-md px-2.5 py-1.5 text-xs text-[#f1f5f9] focus:outline-none focus:border-[#8b5cf6]"
                        >
                          {games.map((g) => (
                            <option key={g.id} value={g.id}>
                              Lock: {g.name}
                            </option>
                          ))}
                        </select>

                        {!isPaused ? (
                          <>
                            <button
                              type="button"
                              onClick={() => onSimulateDisruption(tab.tabId, 'raid')}
                              className="px-2.5 py-1.5 rounded-md border border-[#232b3a] hover:bg-[#1a2130] text-xs text-[#cbd5e1] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              Test raid
                            </button>
                            <button
                              type="button"
                              onClick={() => onSimulateDisruption(tab.tabId, 'game_change')}
                              className="px-2.5 py-1.5 rounded-md border border-[#232b3a] hover:bg-[#1a2130] text-xs text-[#cbd5e1] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              Test game switch
                            </button>
                            <button
                              type="button"
                              onClick={() => onSimulateDisruption(tab.tabId, 'offline')}
                              className="px-2.5 py-1.5 rounded-md border border-[#232b3a] hover:bg-[#1a2130] text-xs text-[#cbd5e1] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              Test offline
                            </button>
                            <button
                              type="button"
                              onClick={() => onForceRefresh(tab.tabId)}
                              className="px-2.5 py-1.5 rounded-md border border-[#232b3a] hover:bg-[#1a2130] text-xs text-[#cbd5e1] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              Refresh now
                            </button>
                            <button
                              type="button"
                              onClick={() => onCompleteAllDrops(tab.gameId)}
                              className="px-2.5 py-1.5 rounded-md border border-[#7c3aed]/50 hover:bg-[#7c3aed]/15 text-xs text-[#c4b5fd] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              Claim all & pause
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => onSimulateCheckup(tab.tabId, false)}
                              className="px-2.5 py-1.5 rounded-md border border-[#232b3a] hover:bg-[#1a2130] text-xs text-[#cbd5e1] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              Run hourly checkup (no new)
                            </button>
                            <button
                              type="button"
                              onClick={() => onSimulateCheckup(tab.tabId, true)}
                              className="px-2.5 py-1.5 rounded-md bg-[#7c3aed] hover:bg-[#6d28d9] text-xs text-white font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              Simulate new drop
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                </article>
              );
            })
          )}
        </div>

        {/* Desktop Notifications Log */}
        <aside className="border border-[#232b3a] rounded-xl bg-[#131822]">
          <div className="px-5 py-4 border-b border-[#232b3a] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Bell className="h-4 w-4 text-[#94a3b8]" />
              <h3 className="text-sm font-semibold text-[#f1f5f9]">Notification feed</h3>
            </div>
            {notifications.length > 0 && (
              <button
                type="button"
                onClick={onClearNotifications}
                className="inline-flex items-center gap-1 text-xs text-[#64748b] hover:text-[#f1f5f9] transition-colors cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Clear
              </button>
            )}
          </div>

          <div className="divide-y divide-[#232b3a] max-h-[560px] overflow-y-auto">
            {notifications.length === 0 ? (
              <div className="p-6 text-sm text-[#64748b] text-center">
                No notifications yet. Trigger a claim, raid, or refresh to see desktop alerts.
              </div>
            ) : (
              notifications.map((note) => {
                const icon =
                  note.kind === 'claimed' ? (
                    <CheckCircle2 className="h-4 w-4 text-[#16a34a] shrink-0 mt-0.5" />
                  ) : note.kind === 'link_required' ? (
                    <Link2Off className="h-4 w-4 text-[#d97706] shrink-0 mt-0.5" />
                  ) : note.kind === 'redirect' ? (
                    <ShieldAlert className="h-4 w-4 text-[#dc2626] shrink-0 mt-0.5" />
                  ) : note.kind === 'paused' ? (
                    <Pause className="h-4 w-4 text-[#d97706] shrink-0 mt-0.5" />
                  ) : (
                    <RefreshCw className="h-4 w-4 text-[#8b5cf6] shrink-0 mt-0.5" />
                  );

                return (
                  <div key={note.id} className="px-5 py-3.5 flex gap-3">
                    {icon}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-2">
                        <p className="text-sm font-medium text-[#f1f5f9] truncate">{note.title}</p>
                        <span className="text-xs text-[#64748b] font-mono tabular-nums shrink-0">
                          {note.timestamp}
                        </span>
                      </div>
                      <p className="text-xs text-[#94a3b8] mt-1 leading-relaxed">{note.message}</p>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
