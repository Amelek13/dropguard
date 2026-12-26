import { useMemo, useState } from 'react';
import { CheckCircle2, Clock, Link2Off, Lock, Plus, RefreshCw, ShieldAlert } from 'lucide-react';
import type { LiveClaimLedgerEntry, LiveExtensionSnapshot } from '../types';

interface LiveDropsViewProps {
  snapshot: LiveExtensionSnapshot;
  busyAction: string;
  onScanInventory: () => void;
  onOpenLockedTab: (gameName: string, focus?: boolean) => void;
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
  onOpenLockedTab,
}: LiveDropsViewProps) {
  const [ledgerFilter, setLedgerFilter] = useState<LedgerFilter>('all');

  const games = snapshot.inventory?.byGame || [];
  const linkRequiredList = snapshot.inventory?.linkRequired || [];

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
                  <th className="px-5 py-3 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#232b3a] text-sm">
                {games.map((g) => (
                  <tr key={g.categorySlug || g.gameName} className="hover:bg-[#1a2130]/50">
                    <td className="px-5 py-3.5 font-medium text-[#f1f5f9]">{g.gameName}</td>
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
                    <td className="px-5 py-3.5 text-right">
                      <button
                        type="button"
                        onClick={() => onOpenLockedTab(g.gameName, false)}
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-[#c4b5fd] hover:text-white cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Lock tab
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Account link required warnings */}
      {linkRequiredList.length > 0 && (
        <section className="space-y-3">
          <h3 className="text-sm font-semibold text-[#f1f5f9]">Account linking needed</h3>
          <div className="border border-[#d97706]/30 rounded-xl bg-[#d97706]/5 divide-y divide-[#232b3a]">
            {linkRequiredList.map((item, idx) => (
              <div key={`${item.gameName}-${idx}`} className="px-5 py-3.5 flex items-center gap-3">
                <Link2Off className="h-4 w-4 text-[#d97706] shrink-0" />
                <div className="text-sm text-[#e2e8f0]">
                  <span className="font-medium">{item.gameName}</span>
                  <span className="text-[#94a3b8]"> — {item.dropName} requires linking your Twitch account.</span>
                </div>
              </div>
            ))}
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
