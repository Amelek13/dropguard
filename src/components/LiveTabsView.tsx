import { useState } from 'react';
import {
  Bell,
  CheckCircle2,
  Clock,
  ExternalLink,
  Link2Off,
  Lock,
  Pause,
  Play,
  Plus,
  RefreshCw,
  ShieldAlert,
  SkipForward,
  Sparkles,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import type { LiveExtensionSnapshot, LiveLockedTab, LiveOpenTwitchTab } from '../types';

interface LiveTabsViewProps {
  snapshot: LiveExtensionSnapshot;
  busyAction: string;
  onOpenLockedTab: (gameName: string, focus?: boolean) => void;
  onLockExistingTab: (tabId: number, gameName: string, stayOnCurrentUrl?: boolean) => void;
  onUnlockTab: (tabId: number) => void;
  onCloseTab: (tabId: number) => void;
  onResumeTab: (tabId: number) => void;
  onPauseTab: (tabId: number) => void;
  onPauseAll?: () => void;
  onResumeAll?: () => void;
  onSkipStream: (tabId: number, channel?: string) => void;
  onRefreshTab: (tabId: number) => void;
  onFocusTab: (tabId: number) => void;
  onCheckupTab: (tabId: number) => void;
  onScanInventory: () => void;
  onClearHistory: () => void;
}

function formatRelativeTime(timestamp: number | string | null | undefined): string {
  if (!timestamp) return '—';
  const ms = typeof timestamp === 'string' ? Date.parse(timestamp) : timestamp;
  if (!Number.isFinite(ms)) return '—';
  const diffSec = Math.max(0, Math.round((Date.now() - ms) / 1000));
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  return `${diffHr}h ago`;
}

function historyIcon(kind: string) {
  switch (kind) {
    case 'claimed':
      return <CheckCircle2 className="h-4 w-4 text-[#16a34a] shrink-0 mt-0.5" />;
    case 'points':
      return <Sparkles className="h-4 w-4 text-[#8b5cf6] shrink-0 mt-0.5" />;
    case 'link_required':
      return <Link2Off className="h-4 w-4 text-[#d97706] shrink-0 mt-0.5" />;
    case 'skipped':
      return <ShieldAlert className="h-4 w-4 text-[#94a3b8] shrink-0 mt-0.5" />;
    case 'redirect':
      return <ShieldAlert className="h-4 w-4 text-[#dc2626] shrink-0 mt-0.5" />;
    case 'checkup':
      return <Clock className="h-4 w-4 text-[#38bdf8] shrink-0 mt-0.5" />;
    case 'refresh':
      return <RefreshCw className="h-4 w-4 text-[#8b5cf6] shrink-0 mt-0.5" />;
    default:
      return <Bell className="h-4 w-4 text-[#94a3b8] shrink-0 mt-0.5" />;
  }
}

export function LiveTabsView({
  snapshot,
  busyAction,
  onOpenLockedTab,
  onLockExistingTab,
  onUnlockTab,
  onCloseTab,
  onResumeTab,
  onPauseTab,
  onPauseAll,
  onResumeAll,
  onSkipStream,
  onRefreshTab,
  onFocusTab,
  onCheckupTab,
  onScanInventory,
  onClearHistory,
}: LiveTabsViewProps) {
  const [newGameName, setNewGameName] = useState<string>('');
  const [lockInputs, setLockInputs] = useState<Record<number, string>>({});

  const lockedList: LiveLockedTab[] = Object.values(snapshot.lockedTabs || {});
  const unlockedTwitchTabs: LiveOpenTwitchTab[] = (snapshot.openTwitchTabs || []).filter(
    (t) => !t.isLocked
  );
  const watchingCount = lockedList.filter((t) => t.status !== 'paused_complete').length;
  const pausedCount = lockedList.filter((t) => t.status === 'paused_complete').length;

  const ledgerEntries = Object.values(snapshot.claimLedger || {});
  const claimedCount = ledgerEntries.filter((e) => e.status === 'claimed').length;
  const skippedCount = ledgerEntries.filter((e) => e.status === 'unclaimable').length;

  const handleOpenNew = (e: React.FormEvent) => {
    e.preventDefault();
    const name = newGameName.trim();
    if (!name) return;
    onOpenLockedTab(name, false);
    setNewGameName('');
  };

  const latestUpdate = snapshot.updateState;
  const safeUrl = (u?: string) => (u && /^https:\/\//i.test(u) ? u : '');
  const updateDownloadUrl = safeUrl(latestUpdate?.downloadUrl || latestUpdate?.releaseUrl);
  const updateReleaseUrl = safeUrl(latestUpdate?.releaseUrl);

  return (
    <div className="space-y-8">
      {latestUpdate?.status === 'update_available' && latestUpdate.latestVersion && (
        <div className="rounded-xl border border-[#7c3aed]/50 bg-[#7c3aed]/10 px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="text-sm font-semibold text-[#f1f5f9]">
              DropGuard v{latestUpdate.latestVersion} is available on GitHub (installed: v{latestUpdate.currentVersion})
            </div>
            <p className="text-xs text-[#cbd5e1] mt-0.5">
              Download the updated ZIP, extract over your unpacked folder, and click reload in chrome://extensions — your saved settings stay intact.
            </p>
          </div>
          <div className="flex items-center gap-2.5 shrink-0">
            {updateDownloadUrl && (
              <a
                href={updateDownloadUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#7c3aed] hover:bg-[#6d28d9] text-white text-xs font-medium transition-colors"
              >
                Download .zip
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
            {updateReleaseUrl && (
              <a
                href={updateReleaseUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#323d52] bg-[#0b0e14] hover:bg-[#1a2130] text-[#cbd5e1] text-xs font-medium transition-colors"
              >
                Release notes
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
          </div>
        </div>
      )}

      {/* Live Overview Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 border border-[#232b3a] rounded-xl bg-[#131822] divide-y lg:divide-y-0 lg:divide-x divide-[#232b3a]">
        <div className="p-5">
          <div className="text-xs text-[#94a3b8]">Watching tabs</div>
          <div className="mt-1.5 text-2xl font-semibold text-[#f1f5f9] font-mono tabular-nums">
            {watchingCount}
          </div>
          <div className="mt-1 text-xs text-[#64748b]">Live in Chrome</div>
        </div>
        <div className="p-5">
          <div className="text-xs text-[#94a3b8]">Paused tabs</div>
          <div className="mt-1.5 text-2xl font-semibold text-[#f1f5f9] font-mono tabular-nums">
            {pausedCount}
          </div>
          <div className="mt-1 text-xs text-[#64748b]">Hourly checkup active</div>
        </div>
        <div className="p-5">
          <div className="text-xs text-[#94a3b8]">Confirmed claims</div>
          <div className="mt-1.5 text-2xl font-semibold text-[#16a34a] font-mono tabular-nums">
            {claimedCount}
          </div>
          <div className="mt-1 text-xs text-[#64748b]">Verified on Twitch</div>
        </div>
        <div className="p-5">
          <div className="text-xs text-[#94a3b8]">Skipped unclaimable</div>
          <div className="mt-1.5 text-2xl font-semibold text-[#d97706] font-mono tabular-nums">
            {skippedCount}
          </div>
          <div className="mt-1 text-xs text-[#64748b]">Old, missed, or unlinked</div>
        </div>
      </div>

      {/* Launch & Lock Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-[#232b3a]">
        <div>
          <h2 className="text-lg font-semibold text-[#f1f5f9]">Live Chrome tabs</h2>
          <p className="text-sm text-[#94a3b8] mt-0.5">
            Synced directly with your installed DropGuard v{snapshot.version} extension.
          </p>
        </div>

        <form onSubmit={handleOpenNew} className="flex flex-wrap items-center gap-3">
          <input
            type="text"
            value={newGameName}
            onChange={(e) => setNewGameName(e.target.value)}
            placeholder="Game name (e.g. Sea of Thieves)"
            aria-label="Game name to open and lock"
            className="w-64 max-w-full bg-[#131822] border border-[#232b3a] rounded-lg px-3 py-2 text-sm text-[#f1f5f9] placeholder:text-[#64748b] focus:outline-none focus:border-[#8b5cf6]"
          />
          <button
            type="submit"
            disabled={!newGameName.trim() || busyAction === 'open'}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#7c3aed] hover:bg-[#6d28d9] disabled:opacity-50 text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            Open locked tab
          </button>
          <button
            type="button"
            onClick={onScanInventory}
            disabled={busyAction === 'scan'}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-[#232b3a] hover:bg-[#1a2130] disabled:opacity-50 text-[#f1f5f9] text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw className={`h-4 w-4 text-[#94a3b8] ${busyAction === 'scan' ? 'animate-spin' : ''}`} />
            Check inventory
          </button>
        </form>
      </div>

      {/* Main 2-column layout */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 items-start">
        <div className="xl:col-span-2 space-y-6">
          {/* Locked tabs */}
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-sm font-semibold text-[#f1f5f9]">
                Locked game tabs <span className="text-[#64748b] font-mono tabular-nums">({lockedList.length})</span>
              </h3>
              {lockedList.length > 0 && (onPauseAll || onResumeAll) && (
                watchingCount > 0 ? (
                  <button
                    type="button"
                    disabled={busyAction === 'pause-all'}
                    onClick={() => onPauseAll?.()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#232b3a] hover:bg-[#1a2130] disabled:opacity-50 text-[#f1f5f9] text-xs font-medium transition-colors cursor-pointer"
                  >
                    <Pause className="h-3.5 w-3.5 text-[#94a3b8]" />
                    Pause All
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={busyAction === 'resume-all'}
                    onClick={() => onResumeAll?.()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#7c3aed] hover:bg-[#6d28d9] disabled:opacity-50 text-white text-xs font-medium transition-colors cursor-pointer"
                  >
                    <Play className="h-3.5 w-3.5" />
                    Resume All
                  </button>
                )
              )}
            </div>

            {lockedList.length === 0 ? (
              <div className="border border-[#232b3a] rounded-xl bg-[#131822] p-8 text-center">
                <p className="text-sm font-medium text-[#f1f5f9]">No locked Twitch tabs right now</p>
                <p className="text-sm text-[#94a3b8] mt-1">
                  Enter a game above to open a locked tab, or lock one of your open Twitch tabs below.
                </p>
              </div>
            ) : (
              lockedList.map((tab) => {
                const isPaused = tab.status === 'paused_complete';
                const isManualPaused = isPaused && Boolean(tab.manualPaused);
                const openInfo = snapshot.openTwitchTabs.find((o) => o.tabId === tab.tabId);
                return (
                  <article
                    key={tab.tabId}
                    className="border border-[#232b3a] rounded-xl bg-[#131822] p-5 space-y-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
                          <span className={isPaused ? 'text-[#d97706] font-medium' : 'text-[#16a34a] font-medium'}>
                            {isManualPaused ? 'Paused (manual)' : isPaused ? 'Paused' : tab.manualUnpaused ? 'Manual play' : 'Watching'}
                          </span>
                          <span className="text-[#323d52]">·</span>
                          <span className="text-[#64748b] font-mono tabular-nums">Tab {tab.tabId}</span>
                          {openInfo?.muted && (
                            <>
                              <span className="text-[#323d52]">·</span>
                              <span className="text-[#94a3b8]">Tab muted</span>
                            </>
                          )}
                          {openInfo && !openInfo.autoDiscardable && (
                            <>
                              <span className="text-[#323d52]">·</span>
                              <span className="text-[#94a3b8]">Awake</span>
                            </>
                          )}
                          {tab.autoplayBlocked && (
                            <>
                              <span className="text-[#323d52]">·</span>
                              <span className="text-[#d97706] font-medium">Autoplay blocked</span>
                            </>
                          )}
                        </div>

                        <h4 className="mt-1 text-base font-semibold text-[#f1f5f9]">
                          {tab.gameName}
                        </h4>
                        <div className="mt-0.5 text-sm text-[#94a3b8] truncate">
                          {tab.channel ? `twitch.tv/${tab.channel}` : 'Searching Drops directory...'}
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onSkipStream(tab.tabId, tab.channel)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#232b3a] hover:bg-[#1a2130] text-[#f1f5f9] text-xs font-medium transition-colors cursor-pointer"
                        >
                          <SkipForward className="h-3.5 w-3.5 text-[#94a3b8]" />
                          Skip
                        </button>
                        {isPaused ? (
                          <button
                            type="button"
                            onClick={() => onResumeTab(tab.tabId)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#7c3aed] hover:bg-[#6d28d9] text-white text-xs font-medium transition-colors cursor-pointer"
                          >
                            <Play className="h-3.5 w-3.5" />
                            Resume
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onPauseTab(tab.tabId)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#232b3a] hover:bg-[#1a2130] text-[#f1f5f9] text-xs font-medium transition-colors cursor-pointer"
                          >
                            <Pause className="h-3.5 w-3.5 text-[#94a3b8]" />
                            Pause
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onFocusTab(tab.tabId)}
                          title="Focus tab in Chrome"
                          className="p-1.5 rounded-lg border border-[#232b3a] hover:bg-[#1a2130] text-[#94a3b8] hover:text-[#f1f5f9] transition-colors cursor-pointer"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    <p className="text-xs text-[#94a3b8]">{tab.lastReason || 'Active'}</p>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#232b3a]">
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#64748b] font-mono tabular-nums">
                        <span>Refresh {formatRelativeTime(tab.lastRefreshAt)}</span>
                        <span>Checkup {formatRelativeTime(tab.lastCheckupAt)}</span>
                        <span>Redirects {tab.redirectCount || 0}</span>
                        <span>Vol min {tab.volumePercent || 1}%</span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onRefreshTab(tab.tabId)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-[#232b3a] hover:bg-[#1a2130] text-xs text-[#cbd5e1] cursor-pointer"
                        >
                          <RefreshCw className="h-3 w-3" />
                          Refresh
                        </button>
                        <button
                          type="button"
                          onClick={() => onCheckupTab(tab.tabId)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-[#232b3a] hover:bg-[#1a2130] text-xs text-[#cbd5e1] cursor-pointer"
                        >
                          <Clock className="h-3 w-3" />
                          Check drops
                        </button>
                        <button
                          type="button"
                          onClick={() => onUnlockTab(tab.tabId)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-[#232b3a] hover:bg-[#1a2130] text-xs text-[#cbd5e1] cursor-pointer"
                        >
                          <Unlock className="h-3 w-3" />
                          Unlock
                        </button>
                        <button
                          type="button"
                          onClick={() => onCloseTab(tab.tabId)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-[#dc2626]/30 hover:bg-[#dc2626]/10 text-xs text-[#fca5a5] cursor-pointer"
                        >
                          <X className="h-3 w-3" />
                          Close
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })
            )}
          </div>

          {/* Open unlocked Twitch tabs */}
          <div className="space-y-3">
            <h3 className="text-sm font-semibold text-[#f1f5f9]">
              Other open Twitch tabs{' '}
              <span className="text-[#64748b] font-mono tabular-nums">({unlockedTwitchTabs.length})</span>
            </h3>

            {unlockedTwitchTabs.length === 0 ? (
              <p className="text-xs text-[#64748b]">
                No unlocked Twitch tabs detected right now.
              </p>
            ) : (
              <div className="border border-[#232b3a] rounded-xl bg-[#131822] divide-y divide-[#232b3a]">
                {unlockedTwitchTabs.map((tab) => {
                  const inputVal = lockInputs[tab.tabId] ?? '';
                  const isInventory = tab.url.includes('/drops/inventory');
                  return (
                    <div key={tab.tabId} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-[#f1f5f9] truncate">
                          {tab.title}
                        </div>
                        <div className="text-xs text-[#64748b] font-mono truncate mt-0.5">
                          {isInventory ? 'Inventory scanner · ' : 'Points auto-claim active · '}
                          {tab.url.replace('https://www.twitch.tv', '')}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {!isInventory && (
                          <>
                            <input
                              type="text"
                              value={inputVal}
                              onChange={(e) =>
                                setLockInputs((prev) => ({ ...prev, [tab.tabId]: e.target.value }))
                              }
                              placeholder="Game name"
                              aria-label={`Lock tab ${tab.tabId} to game`}
                              className="w-36 bg-[#0b0e14] border border-[#232b3a] rounded-md px-2.5 py-1.5 text-xs text-[#f1f5f9] placeholder:text-[#64748b] focus:outline-none focus:border-[#8b5cf6]"
                            />
                            <button
                              type="button"
                              disabled={!inputVal.trim()}
                              onClick={() => {
                                onLockExistingTab(tab.tabId, inputVal.trim(), false);
                                setLockInputs((prev) => ({ ...prev, [tab.tabId]: '' }));
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-[#7c3aed] hover:bg-[#6d28d9] disabled:opacity-40 text-white text-xs font-medium cursor-pointer"
                            >
                              <Lock className="h-3 w-3" />
                              Lock
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => onFocusTab(tab.tabId)}
                          title="Focus tab"
                          className="p-1.5 rounded-md border border-[#232b3a] hover:bg-[#1a2130] text-[#94a3b8] hover:text-[#f1f5f9] cursor-pointer"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Live Activity Feed */}
        <aside className="border border-[#232b3a] rounded-xl bg-[#131822] flex flex-col max-h-[680px]">
          <div className="px-5 py-4 border-b border-[#232b3a] flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[#f1f5f9]">Live activity</h3>
            <button
              type="button"
              onClick={onClearHistory}
              disabled={!snapshot.history?.length}
              className="inline-flex items-center gap-1 text-xs text-[#94a3b8] hover:text-[#f1f5f9] disabled:opacity-40 cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear
            </button>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-[#232b3a]">
            {!snapshot.history?.length ? (
              <div className="p-6 text-center text-xs text-[#64748b]">
                Extension events will appear here in real time.
              </div>
            ) : (
              snapshot.history.map((entry) => (
                <div key={entry.id} className="px-5 py-3.5 flex gap-3">
                  {historyIcon(entry.kind)}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-[#e2e8f0] truncate">
                        {entry.gameName || entry.kind}
                      </span>
                      <span className="text-[#64748b] font-mono tabular-nums shrink-0">
                        {formatRelativeTime(entry.at)}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-[#94a3b8] leading-relaxed">
                      {entry.message}
                    </p>
                  </div>
                </div>
              ))
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
