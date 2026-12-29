import { useMemo, useState } from 'react';
import { CheckCircle2, Clock, ExternalLink, Heart, Link2Off, Lock, Plus, RefreshCw, ShieldAlert } from 'lucide-react';
import { getPrimaryDonationUrl } from '../extension/supportConfig';
import type { LiveClaimLedgerEntry, LiveExtensionSnapshot } from '../types';

interface LiveDropsViewProps {
  snapshot: LiveExtensionSnapshot;
  busyAction: string;
  onScanInventory: () => void;
  onScanCampaigns: () => void;
  onOpenLockedTab: (gameName: string, focus?: boolean) => void;
  onToggleQueueGame: (gameName: string, remove?: boolean) => void;
}

type LedgerFilter = 'all' | 'claimed' | 'cooldown' | 'unclaimable';

function formatTime(ts?: number): string {
  if (!ts) return '—';
  const diffSec = Math.max(0, Math.round((Date.now() - ts) / 1000));
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return new Date(ts).toLocaleDateString();
}

function formatWatchDuration(minutes?: number): string {
  const m = Math.max(0, Number(minutes) || 0);
  if (m < 1) return '0m';
  if (m < 60) return `${Math.round(m)}m`;
  const hours = m / 60;
  return hours >= 10 ? `${Math.round(hours)}h` : `${hours.toFixed(1)}h`;
}

function formatTimeLeft(expiresAt?: number | null, fallback?: string): string {
  if (!expiresAt || !Number.isFinite(expiresAt)) return fallback || '—';
  const msLeft = expiresAt - Date.now();
  if (msLeft <= 0) return 'Ended';
  const minsLeft = Math.round(msLeft / 60000);
  if (minsLeft < 60) return `${Math.max(1, minsLeft)}m left`;
  const hoursLeft = Math.floor(minsLeft / 60);
  if (hoursLeft < 48) {
    const remMins = minsLeft % 60;
    return remMins > 0 && hoursLeft < 12 ? `${hoursLeft}h ${remMins}m` : `${hoursLeft}h left`;
  }
  const daysLeft = Math.floor(hoursLeft / 24);
  const remHours = hoursLeft % 24;
  return remHours > 0 ? `${daysLeft}d ${remHours}h` : `${daysLeft}d left`;
}

function ledgerStatusMeta(entry: LiveClaimLedgerEntry): { label: string; colorClass: string } {
  switch (entry.status) {
    case 'claimed':
      return { label: 'Confirmed', colorClass: 'text-[#16a34a]' };
    case 'pending':
      return { label: 'Claim Lock active', colorClass: 'text-[#8b5cf6]' };
    case 'cooldown':
      return { label: '30s Cooldown', colorClass: 'text-[#38bdf8]' };
    case 'unclaimable':
      return { label: 'Skipped', colorClass: 'text-[#d97706]' };
    default:
      return { label: entry.status, colorClass: 'text-[#94a3b8]' };
  }
}

export function LiveDropsView({
  snapshot,
  busyAction,
  onScanInventory,
  onScanCampaigns,
  onOpenLockedTab,
  onToggleQueueGame,
}: LiveDropsViewProps) {
  const [ledgerFilter, setLedgerFilter] = useState<LedgerFilter>('all');

  const games = snapshot.inventory?.byGame || [];
  const discoveredCampaigns = snapshot.campaigns?.openGames || [];
  const queueNormSet = useMemo(() => {
    const normalize = (v: string) => v.toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
    return new Set((snapshot.config?.gameRotationQueue || []).map((g) => normalize(g)).filter(Boolean));
  }, [snapshot.config?.gameRotationQueue]);
  const lockedTabsList = useMemo(() => Object.values(snapshot.lockedTabs || {}), [snapshot.lockedTabs]);
  const linkRequiredList = snapshot.inventory?.linkRequired || [];
  const thresholdHours = Math.max(1, Math.min(72, Number(snapshot.config?.expirationAlertHours) || 12));
  const thresholdMs = thresholdHours * 3600000;
  const stats = snapshot.stats || {
    dropsClaimed: 0,
    channelPointsClaimed: 0,
    redirectsRecovered: 0,
    totalWatchMinutes: 0,
    byGame: {},
    updatedAt: 0,
  };
  const statsGameRows = useMemo(() => {
    return Object.entries(stats.byGame || {})
      .map(([gameName, entry]) => ({ gameName, ...entry }))
      .sort(
        (a, b) =>
          (b.watchMinutes || 0) - (a.watchMinutes || 0) ||
          (b.dropsClaimed || 0) - (a.dropsClaimed || 0)
      );
  }, [stats.byGame]);

  const expiringSoonList = useMemo(() => {
    const fromReport = snapshot.inventory?.expiringSoon;
    if (Array.isArray(fromReport) && fromReport.length > 0) {
      return [...fromReport].sort((a, b) => a.expiresAt - b.expiresAt);
    }
    const now = Date.now();
    return games
      .filter((g) => {
        const hasOpen = (g.inProgressCount || 0) > 0 || (g.readyToClaimCount || 0) > 0;
        return hasOpen && g.expiresAt && g.expiresAt > now && g.expiresAt - now <= thresholdMs;
      })
      .sort((a, b) => (a.expiresAt || 0) - (b.expiresAt || 0))
      .map((g) => ({
        gameName: g.gameName,
        categorySlug: g.categorySlug,
        expiresAt: g.expiresAt as number,
        hoursLeft: Math.max(0.1, Math.round(((g.expiresAt as number) - now) / 360000) / 10),
        label: formatTimeLeft(g.expiresAt, g.expiresLabel),
      }));
  }, [snapshot.inventory?.expiringSoon, games, thresholdMs]);

  const ledgerRows = useMemo(() => {
    const entries = Object.entries(snapshot.claimLedger || {}).map(([key, entry]) => ({
      key,
      ...entry,
    }));
    entries.sort((a, b) => (b.lastAttemptAt || 0) - (a.lastAttemptAt || 0));
    if (ledgerFilter === 'all') return entries;
    return entries.filter((row) =>
      ledgerFilter === 'cooldown'
        ? row.status === 'cooldown' || row.status === 'pending'
        : row.status === ledgerFilter
    );
  }, [snapshot.claimLedger, ledgerFilter]);

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#232b3a]">
        <div>
          <h2 className="text-lg font-semibold text-[#f1f5f9]">Live Twitch inventory</h2>
          <p className="text-sm text-[#94a3b8] mt-0.5 font-mono tabular-nums">
            Last scan: {snapshot.inventory?.scannedAt ? formatTime(snapshot.inventory.scannedAt) : 'Not scanned yet'}
          </p>
        </div>

        <button
          type="button"
          onClick={onScanInventory}
          disabled={busyAction === 'scan'}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#7c3aed] hover:bg-[#6d28d9] disabled:opacity-60 text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <RefreshCw className={`h-4 w-4 ${busyAction === 'scan' ? 'animate-spin' : ''}`} />
          Scan Twitch inventory
        </button>
      </div>

      {/* Watch-Time & Drops Summary */}
      <section className="space-y-4">
        <div>
          <h3 className="text-sm font-semibold text-[#f1f5f9]">Watch-Time &amp; Drops Summary</h3>
          <p className="text-xs text-[#94a3b8] mt-0.5">
            Local totals tracked automatically inside Chrome with zero extra requests.
          </p>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 border border-[#232b3a] rounded-xl bg-[#131822] divide-x divide-y lg:divide-y-0 divide-[#232b3a] overflow-hidden">
          <div className="p-4">
            <div className="text-xs text-[#94a3b8]">Est. hours saved</div>
            <div className="text-2xl font-semibold text-[#f1f5f9] font-mono tabular-nums mt-1">
              {formatWatchDuration(stats.totalWatchMinutes)}
            </div>
          </div>
          <div className="p-4">
            <div className="text-xs text-[#94a3b8]">Drops claimed</div>
            <div className="text-2xl font-semibold text-[#16a34a] font-mono tabular-nums mt-1">
              {stats.dropsClaimed}
            </div>
          </div>
          <div className="p-4">
            <div className="text-xs text-[#94a3b8]">Channel Points</div>
            <div className="text-2xl font-semibold text-[#8b5cf6] font-mono tabular-nums mt-1">
              {stats.channelPointsClaimed}
            </div>
          </div>
          <div className="p-4">
            <div className="text-xs text-[#94a3b8]">Redirects recovered</div>
            <div className="text-2xl font-semibold text-[#fbbf24] font-mono tabular-nums mt-1">
              {stats.redirectsRecovered}
            </div>
          </div>
        </div>

        {statsGameRows.length > 0 && (
          <div className="border border-[#232b3a] rounded-xl bg-[#131822] overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#232b3a] text-xs text-[#94a3b8]">
                  <th className="px-5 py-2.5 font-medium">Game</th>
                  <th className="px-5 py-2.5 font-medium text-right">Watch time</th>
                  <th className="px-5 py-2.5 font-medium text-right">Drops</th>
                  <th className="px-5 py-2.5 font-medium text-right">Points</th>
                  <th className="px-5 py-2.5 font-medium text-right">Redirects</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#232b3a] text-sm">
                {statsGameRows.map((row) => (
                  <tr key={row.gameName} className="hover:bg-[#1a2130]/50">
                    <td className="px-5 py-2.5 font-medium text-[#f1f5f9]">{row.gameName}</td>
                    <td className="px-5 py-2.5 text-right font-mono tabular-nums text-[#cbd5e1]">
                      {formatWatchDuration(row.watchMinutes)}
                    </td>
                    <td className="px-5 py-2.5 text-right font-mono tabular-nums text-[#16a34a]">
                      {row.dropsClaimed || 0}
                    </td>
                    <td className="px-5 py-2.5 text-right font-mono tabular-nums text-[#8b5cf6]">
                      {row.channelPointsClaimed || 0}
                    </td>
                    <td className="px-5 py-2.5 text-right font-mono tabular-nums text-[#fbbf24]">
                      {row.redirectsRecovered || 0}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="border border-[#232b3a] rounded-xl bg-[#131822] px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-xs text-[#94a3b8]">
            <Heart className="h-4 w-4 text-[#8b5cf6] shrink-0" />
            <span>
              {stats.dropsClaimed > 0 || stats.totalWatchMinutes >= 60
                ? `DropGuard has claimed ${stats.dropsClaimed} drop${stats.dropsClaimed === 1 ? '' : 's'} and saved ${formatWatchDuration(stats.totalWatchMinutes)} so far.`
                : 'DropGuard is free and runs 100% locally in Chrome.'}
            </span>
          </div>
          <a
            href={getPrimaryDonationUrl()}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#c4b5fd] hover:text-white whitespace-nowrap shrink-0"
          >
            Support development
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      </section>

      {/* Campaigns parsed from /drops/inventory */}
      <section className="space-y-4">
        <h3 className="text-sm font-semibold text-[#f1f5f9]">Detected game campaigns</h3>

        {games.length === 0 ? (
          <div className="border border-[#232b3a] rounded-xl bg-[#131822] p-8 text-center">
            <p className="text-sm font-medium text-[#f1f5f9]">No inventory data scanned yet</p>
            <p className="text-sm text-[#94a3b8] mt-1">
              Click <strong>Scan Twitch inventory</strong> above to inspect your active Twitch Drops campaigns.
            </p>
          </div>
        ) : (
          <div className="border border-[#232b3a] rounded-xl bg-[#131822] overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#232b3a] text-xs text-[#94a3b8]">
                  <th className="px-5 py-3 font-medium">Game</th>
                  <th className="px-5 py-3 font-medium text-right">In progress</th>
                  <th className="px-5 py-3 font-medium text-right">Ready</th>
                  <th className="px-5 py-3 font-medium text-right">Link required</th>
                  <th className="px-5 py-3 font-medium text-right">Claimed</th>
                  <th className="px-5 py-3 font-medium text-right">Sub-only skipped</th>
                  <th className="px-5 py-3 font-medium text-right">Ends</th>
                  <th className="px-5 py-3 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#232b3a] text-sm">
                {games.map((g) => {
                  const hasOpen = (g.inProgressCount || 0) > 0 || (g.readyToClaimCount || 0) > 0;
                  const msLeft = g.expiresAt ? g.expiresAt - Date.now() : Infinity;
                  const isExpiring = hasOpen && g.expiresAt && msLeft > 0 && msLeft <= thresholdMs;
                  return (
                  <tr key={g.categorySlug || g.gameName} className="hover:bg-[#1a2130]/50">
                    <td className="px-5 py-3.5 font-medium text-[#f1f5f9]">
                      <div className="flex items-center gap-2">
                        <span>{g.gameName}</span>
                        {isExpiring && (
                          <span className="text-[11px] font-medium text-[#fbbf24]">
                            Ending soon
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono tabular-nums text-[#cbd5e1]">
                      {g.inProgressCount}
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono tabular-nums text-[#8b5cf6]">
                      {g.readyToClaimCount}
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono tabular-nums text-[#d97706]">
                      {g.linkRequiredCount}
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono tabular-nums text-[#16a34a]">
                      {g.claimedCount}
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono tabular-nums text-[#64748b]">
                      {g.paidSubOnlyCount || 0}
                    </td>
                    <td
                      className={`px-5 py-3.5 text-right font-mono tabular-nums text-xs whitespace-nowrap ${
                        isExpiring ? 'text-[#fbbf24] font-medium' : 'text-[#94a3b8]'
                      }`}
                    >
                      {formatTimeLeft(g.expiresAt, g.expiresLabel)}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      {(() => {
                        const norm = g.gameName.toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
                        const inQueue = queueNormSet.has(norm);
                        return (
                          <div className="inline-flex items-center justify-end gap-3">
                            <button
                              type="button"
                              onClick={() => onToggleQueueGame(g.gameName, inQueue)}
                              className={`inline-flex items-center gap-1 text-xs font-medium cursor-pointer ${
                                inQueue ? 'text-[#16a34a] hover:text-[#4ade80]' : 'text-[#94a3b8] hover:text-[#f1f5f9]'
                              }`}
                            >
                              {inQueue ? 'Queued ✓' : '+ Queue'}
                            </button>
                            <button
                              type="button"
                              onClick={() => onOpenLockedTab(g.gameName, false)}
                              className="inline-flex items-center gap-1 text-xs font-medium text-[#c4b5fd] hover:text-white cursor-pointer"
                            >
                              <Plus className="h-3.5 w-3.5" />
                              Lock tab
                            </button>
                          </div>
                        );
                      })()}
                    </td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Discovered Open Campaigns from /drops/campaigns */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-[#f1f5f9]">Discovered open campaigns</h3>
            <p className="text-xs text-[#94a3b8] mt-0.5">
              Parsed from Twitch /drops/campaigns · lock a tab or add to your rotation queue in one click.
            </p>
          </div>
          <button
            type="button"
            onClick={onScanCampaigns}
            disabled={busyAction === 'scan-campaigns'}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#323d52] bg-[#131822] hover:bg-[#1a2130] disabled:opacity-60 text-xs font-medium text-[#cbd5e1] self-start cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${busyAction === 'scan-campaigns' ? 'animate-spin' : ''}`} />
            Scan /drops/campaigns
          </button>
        </div>

        {discoveredCampaigns.length === 0 ? (
          <div className="border border-[#232b3a] rounded-xl bg-[#131822] p-6 text-center text-sm text-[#94a3b8]">
            No campaigns discovered yet. Click <strong>Scan /drops/campaigns</strong> or open Twitch Drops Campaigns to list active games and channel-restricted creators.
          </div>
        ) : (
          <div className="border border-[#232b3a] rounded-xl bg-[#131822] overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#232b3a] text-xs text-[#94a3b8]">
                  <th className="px-5 py-3 font-medium">Game</th>
                  <th className="px-5 py-3 font-medium">Eligible channels</th>
                  <th className="px-5 py-3 font-medium text-right">Ends</th>
                  <th className="px-5 py-3 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#232b3a] text-sm">
                {discoveredCampaigns.map((camp) => {
                  const norm = camp.gameName.toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
                  const inQueue = queueNormSet.has(norm);
                  const activeTab = lockedTabsList.find(
                    (t) =>
                      t.gameName.toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, ' ').trim() === norm
                  );
                  const allowed = Array.isArray(camp.allowedChannels) ? camp.allowedChannels : [];
                  return (
                    <tr key={camp.categorySlug || camp.gameName} className="hover:bg-[#1a2130]/50">
                      <td className="px-5 py-3.5 font-medium text-[#f1f5f9]">
                        <div className="flex flex-wrap items-center gap-2">
                          <span>{camp.gameName}</span>
                          {activeTab && (
                            <span className="text-[11px] font-medium text-[#16a34a]">
                              {activeTab.status === 'paused_complete' ? '· Parked' : '· Watching'}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-5 py-3.5 text-xs text-[#94a3b8] font-mono">
                        {allowed.length > 0 ? (
                          <span className="text-[#fbbf24]">
                            Restricted ({allowed.length}): {allowed.slice(0, 3).join(', ')}
                            {allowed.length > 3 ? ` +${allowed.length - 3}` : ''}
                          </span>
                        ) : (
                          <span>Any DropsEnabled stream</span>
                        )}
                      </td>
                      <td className="px-5 py-3.5 text-right font-mono tabular-nums text-xs text-[#94a3b8] whitespace-nowrap">
                        {formatTimeLeft(camp.expiresAt, camp.expiresLabel)}
                      </td>
                      <td className="px-5 py-3.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-3">
                          <button
                            type="button"
                            onClick={() => onToggleQueueGame(camp.gameName, inQueue)}
                            className={`inline-flex items-center gap-1 text-xs font-medium cursor-pointer ${
                              inQueue ? 'text-[#16a34a] hover:text-[#4ade80]' : 'text-[#94a3b8] hover:text-[#f1f5f9]'
                            }`}
                          >
                            {inQueue ? 'Queued ✓' : '+ Queue'}
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenLockedTab(camp.gameName, false)}
                            className="inline-flex items-center gap-1 text-xs font-medium text-[#c4b5fd] hover:text-white cursor-pointer"
                          >
                            <Plus className="h-3.5 w-3.5" />
                            Lock tab
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Campaign expiration warnings */}
      {expiringSoonList.length > 0 && (
        <section className="space-y-3">
          <h3 className="text-sm font-semibold text-[#f1f5f9]">
            Ending soon (under {thresholdHours}h)
          </h3>
          <div className="border border-[#d97706]/30 rounded-xl bg-[#d97706]/5 divide-y divide-[#232b3a]">
            {expiringSoonList.map((item) => (
              <div
                key={item.categorySlug || item.gameName}
                className="px-5 py-3.5 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Clock className="h-4 w-4 text-[#fbbf24] shrink-0" />
                  <div className="text-sm text-[#e2e8f0] truncate">
                    <span className="font-medium">{item.gameName}</span>
                    <span className="text-[#94a3b8]">
                      {' '}— {formatTimeLeft(item.expiresAt, item.label)} before campaign ends.
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenLockedTab(item.gameName, false)}
                  className="text-xs font-medium text-[#fbbf24] hover:text-[#fde68a] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Lock tab
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Account link required warnings */}
      {linkRequiredList.length > 0 && (
        <section className="space-y-3">
          <h3 className="text-sm font-semibold text-[#f1f5f9]">Account linking needed</h3>
          <div className="border border-[#d97706]/30 rounded-xl bg-[#d97706]/5 divide-y divide-[#232b3a]">
            {linkRequiredList.map((item, idx) => {
              const safeUrl =
                item.linkUrl && /^https:\/\//i.test(item.linkUrl)
                  ? item.linkUrl
                  : 'https://www.twitch.tv/settings/connections';
              return (
                <div key={`${item.gameName}-${idx}`} className="px-5 py-3.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <Link2Off className="h-4 w-4 text-[#d97706] shrink-0" />
                    <div className="text-sm text-[#e2e8f0] truncate">
                      <span className="font-medium">{item.gameName}</span>
                      <span className="text-[#94a3b8]"> — {item.dropName} requires linking your Twitch account.</span>
                    </div>
                  </div>
                  <a
                    href={safeUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#fbbf24] hover:text-[#fde68a] whitespace-nowrap shrink-0"
                  >
                    {item.linkUrl ? 'Link account' : 'Connections'}
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Claim Protection Ledger (Claim Lock, 30s Cooldown, Confirmation, Skipped) */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-[#f1f5f9]">Claim protection log</h3>
            <p className="text-xs text-[#94a3b8] mt-0.5">
              Tracks Claim Lock, 30s cooldowns, confirmed claims, and skipped expired or unclaimable drops.
            </p>
          </div>

          <div className="flex items-center gap-1 p-1 bg-[#131822] border border-[#232b3a] rounded-lg self-start">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'claimed', label: 'Confirmed' },
                { id: 'cooldown', label: 'Locked / Cooldown' },
                { id: 'unclaimable', label: 'Skipped' },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setLedgerFilter(item.id)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  ledgerFilter === item.id
                    ? 'bg-[#7c3aed] text-white'
                    : 'text-[#94a3b8] hover:text-[#f1f5f9]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        {ledgerRows.length === 0 ? (
          <div className="border border-[#232b3a] rounded-xl bg-[#131822] p-8 text-center text-sm text-[#94a3b8]">
            No rewards recorded under this filter yet.
          </div>
        ) : (
          <div className="border border-[#232b3a] rounded-xl bg-[#131822] overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#232b3a] text-xs text-[#94a3b8]">
                  <th className="px-5 py-3 font-medium">Reward</th>
                  <th className="px-5 py-3 font-medium">Game</th>
                  <th className="px-5 py-3 font-medium">Status</th>
                  <th className="px-5 py-3 font-medium text-right">Attempts</th>
                  <th className="px-5 py-3 font-medium text-right">Updated</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#232b3a] text-sm">
                {ledgerRows.map((row) => {
                  const meta = ledgerStatusMeta(row);
                  return (
                    <tr key={row.key} className="hover:bg-[#1a2130]/50">
                      <td className="px-5 py-3.5 text-[#f1f5f9]">
                        <div className="flex items-center gap-2">
                          {row.status === 'claimed' ? (
                            <CheckCircle2 className="h-4 w-4 text-[#16a34a] shrink-0" />
                          ) : row.status === 'pending' ? (
                            <Lock className="h-4 w-4 text-[#8b5cf6] shrink-0" />
                          ) : row.status === 'cooldown' ? (
                            <Clock className="h-4 w-4 text-[#38bdf8] shrink-0" />
                          ) : (
                            <ShieldAlert className="h-4 w-4 text-[#d97706] shrink-0" />
                          )}
                          <span>{row.dropName || row.key}</span>
                        </div>
                      </td>
                      <td className="px-5 py-3.5 text-[#94a3b8]">{row.gameName || '—'}</td>
                      <td className={`px-5 py-3.5 text-xs font-medium ${meta.colorClass}`}>
                        {meta.label}
                      </td>
                      <td className="px-5 py-3.5 text-right font-mono tabular-nums text-[#cbd5e1]">
                        {row.attempts || 1}
                      </td>
                      <td className="px-5 py-3.5 text-right font-mono tabular-nums text-[#64748b]">
                        {formatTime(row.confirmedAt || row.lastAttemptAt)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
