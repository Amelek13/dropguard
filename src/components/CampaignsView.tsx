import { useMemo, useState } from 'react';
import { Check, Link2, Link2Off, Search } from 'lucide-react';
import { MULTILINGUAL_TAG_SAMPLES } from '../data/seedData';
import { testDropsTag } from '../extension/dropsMatcherLogic';
import type { DropStatus, GameCatalogItem } from '../types';
import { GameCover } from './GameCover';

interface CampaignsViewProps {
  games: GameCatalogItem[];
  customDropsTags: string[];
  onClaimDrop: (gameId: string, dropId: string) => void;
  onToggleAccountLink: (gameId: string) => void;
  onAddTabForGame: (gameId: string) => void;
}

type DropFilter = 'all' | 'active' | 'claimed' | 'link_required';

function statusLabel(status: DropStatus): { text: string; colorClass: string } {
  switch (status) {
    case 'claimed':
      return { text: 'Claimed', colorClass: 'text-[#16a34a]' };
    case 'ready_to_claim':
      return { text: 'Ready to claim', colorClass: 'text-[#8b5cf6]' };
    case 'link_required':
      return { text: 'Account link required', colorClass: 'text-[#d97706]' };
    default:
      return { text: 'In progress', colorClass: 'text-[#94a3b8]' };
  }
}

export function CampaignsView({
  games,
  customDropsTags,
  onClaimDrop,
  onToggleAccountLink,
  onAddTabForGame,
}: CampaignsViewProps) {
  const [filter, setFilter] = useState<DropFilter>('all');
  const [tagInput, setTagInput] = useState<string>('DropsAktiverat');

  const tagResult = useMemo(
    () => testDropsTag(tagInput, customDropsTags),
    [tagInput, customDropsTags]
  );

  const visibleGames = useMemo(() => {
    return games
      .map((game) => ({
        ...game,
        filteredDrops: game.drops.filter((drop) => {
          if (filter === 'all') return true;
          if (filter === 'active') {
            return drop.status === 'in_progress' || drop.status === 'ready_to_claim';
          }
          return drop.status === filter;
        }),
      }))
      .filter((g) => g.filteredDrops.length > 0);
  }, [games, filter]);

  return (
    <div className="space-y-8">
      {/* Header & Filter Controls */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-[#232b3a]">
        <div>
          <h2 className="text-lg font-semibold text-[#f1f5f9]">Active drop campaigns</h2>
          <p className="text-sm text-[#94a3b8] mt-0.5">
            Completed drops for unlinked games are flagged separately so they never block auto-pause.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#131822] border border-[#232b3a] rounded-lg self-start">
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'active', label: 'Active' },
              { id: 'claimed', label: 'Claimed' },
              { id: 'link_required', label: 'Link required' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setFilter(item.id)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                filter === item.id
                  ? 'bg-[#7c3aed] text-white'
                  : 'text-[#94a3b8] hover:text-[#f1f5f9]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* Campaign list */}
      <div className="space-y-5">
        {visibleGames.length === 0 ? (
          <div className="border border-[#232b3a] rounded-xl bg-[#131822] p-8 text-center text-sm text-[#94a3b8]">
            No drops match this filter.
          </div>
        ) : (
          visibleGames.map((game) => (
            <section
              key={game.id}
              className="border border-[#232b3a] rounded-xl bg-[#131822] overflow-hidden"
            >
              <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#232b3a]">
                <div className="flex items-center gap-4 min-w-0">
                  <GameCover
                    src={game.coverImage}
                    alt={`${game.name} artwork`}
                    className="w-16 h-12 rounded-lg shrink-0"
                  />
                  <div className="min-w-0">
                    <h3 className="text-base font-semibold text-[#f1f5f9] truncate">
                      {game.name}
                    </h3>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-[#94a3b8]">
                      <span>{game.campaignTitle}</span>
                      <span aria-hidden="true">·</span>
                      <span>{game.dropsEndsIn}</span>
                      <span aria-hidden="true">·</span>
                      <span
                        className={
                          game.accountLinked ? 'text-[#16a34a]' : 'text-[#d97706]'
                        }
                      >
                        {game.accountLinked ? 'Twitch account linked' : 'Account not linked'}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onToggleAccountLink(game.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#232b3a] hover:bg-[#1a2130] text-xs font-medium text-[#cbd5e1] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {game.accountLinked ? (
                      <>
                        <Link2Off className="h-3.5 w-3.5" />
                        Simulate unlinked
                      </>
                    ) : (
                      <>
                        <Link2 className="h-3.5 w-3.5 text-[#16a34a]" />
                        Connect account
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => onAddTabForGame(game.id)}
                    className="px-3 py-1.5 rounded-lg bg-[#7c3aed] hover:bg-[#6d28d9] text-xs font-medium text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Lock in tab
                  </button>
                </div>
              </div>

              <div className="divide-y divide-[#232b3a]">
                {game.filteredDrops.map((drop) => {
                  const pct = Math.min(
                    100,
                    Math.round((drop.watchedMinutes / drop.requiredMinutes) * 100)
                  );
                  const meta = statusLabel(drop.status);
                  return (
                    <div
                      key={drop.id}
                      className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-x-2 text-sm">
                          <span className="font-medium text-[#f1f5f9]">{drop.name}</span>
                          <span className="text-[#64748b]" aria-hidden="true">
                            ·
                          </span>
                          <span className={`text-xs font-medium ${meta.colorClass}`}>
                            {meta.text}
                          </span>
                        </div>

                        <div className="mt-2 flex items-center gap-3 max-w-md">
                          <div className="flex-1 h-1.5 rounded-full bg-[#0b0e14] overflow-hidden">
                            <div
                              className={`h-full transition-transform origin-left ${
                                drop.status === 'claimed'
                                  ? 'bg-[#16a34a]'
                                  : drop.status === 'link_required'
                                    ? 'bg-[#d97706]'
                                    : 'bg-[#8b5cf6]'
                              }`}
                              style={{ transform: `scaleX(${pct / 100})` }}
                            />
                          </div>
                          <span className="text-xs font-mono tabular-nums text-[#94a3b8] w-24 shrink-0">
                            {drop.watchedMinutes}/{drop.requiredMinutes}m ({pct}%)
                          </span>
                        </div>
                      </div>

                      <div className="shrink-0">
                        {drop.status === 'claimed' ? (
                          <span className="inline-flex items-center gap-1.5 text-xs text-[#64748b] font-mono tabular-nums">
                            <Check className="h-3.5 w-3.5 text-[#16a34a]" />
                            {drop.claimedAt || 'Claimed'}
                          </span>
                        ) : drop.status === 'link_required' ? (
                          <span className="text-xs text-[#d97706]">
                            Waiting for account connection
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onClaimDrop(game.id, drop.id)}
                            className="px-3 py-1.5 rounded-lg border border-[#232b3a] hover:bg-[#1a2130] text-xs font-medium text-[#f1f5f9] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            {drop.status === 'ready_to_claim' ? 'Claim drop' : 'Complete & claim'}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          ))
        )}
      </div>

      {/* Multilingual DropsEnabled Tag Tester */}
      <section className="border border-[#232b3a] rounded-xl bg-[#131822] p-6">
        <div className="max-w-2xl">
          <h3 className="text-base font-semibold text-[#f1f5f9]">
            Multilingual DropsEnabled tag tester
          </h3>
          <p className="text-sm text-[#94a3b8] mt-1">
            DropGuard matches Twitch&apos;s universal tag UUID across all locales, built-in
            localized names, regex rules, and close typo variants such as DropsAktiveirt.
          </p>

          <div className="mt-4 relative">
            <Search className="h-4 w-4 text-[#64748b] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={tagInput}
              onChange={(e) => setTagInput(e.target.value)}
              placeholder="Try DropsAktiverat, DropsActivés, ドロップ有効, or a tag UUID..."
              className="w-full bg-[#0b0e14] border border-[#232b3a] rounded-lg pl-10 pr-4 py-2.5 text-sm font-mono text-[#f1f5f9] placeholder:text-[#64748b] focus:outline-none focus:border-[#8b5cf6]"
            />
          </div>

          <div className="mt-3 text-sm">
            {tagResult.matched ? (
              <p className="text-[#16a34a]">
                Matched · <span className="text-[#cbd5e1]">{tagResult.matchedRule}</span>
              </p>
            ) : (
              <p className="text-[#dc2626]">
                Not recognized · <span className="text-[#94a3b8]">{tagResult.matchedRule}</span>
              </p>
            )}
          </div>
        </div>

        <div className="mt-5 pt-4 border-t border-[#232b3a] flex flex-wrap gap-2">
          {MULTILINGUAL_TAG_SAMPLES.map((sample) => (
            <button
              key={sample.tag}
              type="button"
              onClick={() => setTagInput(sample.tag)}
              className={`px-2.5 py-1.5 rounded-md border text-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                tagInput === sample.tag
                  ? 'border-[#8b5cf6] bg-[#7c3aed]/15 text-[#f1f5f9]'
                  : 'border-[#232b3a] bg-[#0b0e14] text-[#94a3b8] hover:text-[#f1f5f9]'
              }`}
            >
              {sample.tag}
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
