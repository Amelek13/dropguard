import { useEffect, useState } from 'react';
import { Download, RotateCcw } from 'lucide-react';
import {
  MIN_CHECKUP_INTERVAL_MIN,
  MIN_CLAIM_SWEEP_INTERVAL_MIN,
  MIN_REFRESH_INTERVAL_MIN,
} from '../data/seedData';
import { DEFAULT_DROPS_TAG, DROPS_TAG_LANGUAGES } from '../extension/dropsMatcherLogic';
import type { ExtensionConfig, LiveUpdateState } from '../types';

interface SettingsInstallViewProps {
  config: ExtensionConfig;
  onUpdateConfig: (patch: Partial<ExtensionConfig>) => void;
  onDownloadZip: () => void;
  onResetDemo: () => void;
  isLiveConnected?: boolean;
  onRunRotation?: () => void;
  updateState?: LiveUpdateState;
  onCheckUpdates?: () => void;
  busyAction?: string;
}

export function SettingsInstallView({
  config,
  onUpdateConfig,
  onDownloadZip,
  onResetDemo,
  isLiveConnected = false,
  onRunRotation,
  updateState,
  onCheckUpdates,
  busyAction = '',
}: SettingsInstallViewProps) {
  const [tagsDraft, setTagsDraft] = useState<string>(config.customDropsTags.join(', '));
  const [priorityDraft, setPriorityDraft] = useState<string>(
    (config.priorityDropsTags?.length ? config.priorityDropsTags : [DEFAULT_DROPS_TAG]).join(', ')
  );
  const [refreshDraft, setRefreshDraft] = useState<string>(String(config.refreshIntervalMin));
  const [checkupDraft, setCheckupDraft] = useState<string>(String(config.checkupIntervalMin));
  const [sweepDraft, setSweepDraft] = useState<string>(String(config.claimSweepIntervalMin));
  const [queueDraft, setQueueDraft] = useState<string>((config.gameRotationQueue || []).join('\n'));
  const [maxTabsDraft, setMaxTabsDraft] = useState<string>(String(config.rotationMaxOpenTabs || 2));
  const [ruleGameDraft, setRuleGameDraft] = useState<string>('');
  const [rulePreferredDraft, setRulePreferredDraft] = useState<string>('');
  const [ruleBlockedDraft, setRuleBlockedDraft] = useState<string>('');

  useEffect(() => {
    setQueueDraft((config.gameRotationQueue || []).join('\n'));
  }, [config.gameRotationQueue]);

  useEffect(() => {
    setMaxTabsDraft(String(config.rotationMaxOpenTabs || 2));
  }, [config.rotationMaxOpenTabs]);

  const parseChannelList = (raw: string): string[] =>
    Array.from(
      new Set(
        raw
          .split(',')
          .map((s) =>
            s
              .trim()
              .replace(/^https?:\/\/(?:www\.)?twitch\.tv\//i, '')
              .replace(/[/?#].*$/, '')
              .replace(/^@+/, '')
              .toLowerCase()
          )
          .filter(Boolean)
      )
    );

  const commitQueue = (raw: string) => {
    setQueueDraft(raw);
    const parsed = Array.from(
      new Set(
        raw
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean)
      )
    );
    onUpdateConfig({ gameRotationQueue: parsed });
  };

  const handleSaveStreamerRule = () => {
    const game = ruleGameDraft.trim();
    if (!game) return;
    const preferred = parseChannelList(rulePreferredDraft);
    const blocked = parseChannelList(ruleBlockedDraft);
    const nextRules = { ...(config.gameStreamerRules || {}) };
    if (preferred.length === 0 && blocked.length === 0) {
      delete nextRules[game];
    } else {
      nextRules[game] = { preferred, blocked };
    }
    onUpdateConfig({ gameStreamerRules: nextRules });
    setRuleGameDraft('');
    setRulePreferredDraft('');
    setRuleBlockedDraft('');
  };

  const handleRemoveStreamerRule = (gameKey: string) => {
    const nextRules = { ...(config.gameStreamerRules || {}) };
    delete nextRules[gameKey];
    onUpdateConfig({ gameStreamerRules: nextRules });
  };

  const handleEditStreamerRule = (gameKey: string) => {
    const entry = config.gameStreamerRules?.[gameKey];
    if (!entry) return;
    setRuleGameDraft(gameKey);
    setRulePreferredDraft((entry.preferred || []).join(', '));
    setRuleBlockedDraft((entry.blocked || []).join(', '));
  };

  useEffect(() => {
    setTagsDraft(config.customDropsTags.join(', '));
  }, [config.customDropsTags]);

  useEffect(() => {
    setPriorityDraft(
      (config.priorityDropsTags?.length ? config.priorityDropsTags : [DEFAULT_DROPS_TAG]).join(', ')
    );
  }, [config.priorityDropsTags]);

  useEffect(() => {
    setRefreshDraft(String(config.refreshIntervalMin));
  }, [config.refreshIntervalMin]);

  useEffect(() => {
    setCheckupDraft(String(config.checkupIntervalMin));
  }, [config.checkupIntervalMin]);

  useEffect(() => {
    setSweepDraft(String(config.claimSweepIntervalMin));
  }, [config.claimSweepIntervalMin]);

  const commitTags = (value: string) => {
    setTagsDraft(value);
    const parsed = value
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    onUpdateConfig({ customDropsTags: parsed });
  };

  const commitPriorityTags = (value: string) => {
    setPriorityDraft(value);
    const parsed = value
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    onUpdateConfig({ priorityDropsTags: parsed.length ? parsed : [DEFAULT_DROPS_TAG] });
  };

  const activePrimaryTag = (
    (config.priorityDropsTags?.length ? config.priorityDropsTags[0] : DEFAULT_DROPS_TAG) || DEFAULT_DROPS_TAG
  ).trim();
  const matchedLangOption = DROPS_TAG_LANGUAGES.find(
    (opt) => opt.tag.toLowerCase() === activePrimaryTag.toLowerCase()
  );
  const selectedTagLangValue = matchedLangOption ? matchedLangOption.tag : '__custom__';

  const handleSelectDropTagLanguage = (tag: string) => {
    if (tag === '__custom__') return;
    const existing = (config.priorityDropsTags || []).filter(
      (t) => t.trim() && t.trim().toLowerCase() !== tag.toLowerCase()
    );
    const next =
      tag === DEFAULT_DROPS_TAG
        ? [DEFAULT_DROPS_TAG, ...existing.filter((t) => t.toLowerCase() !== DEFAULT_DROPS_TAG.toLowerCase())]
        : [tag, ...existing.filter((t) => t.toLowerCase() !== DEFAULT_DROPS_TAG.toLowerCase()), DEFAULT_DROPS_TAG];
    setPriorityDraft(next.join(', '));
    onUpdateConfig({ priorityDropsTags: next });
  };

  return (
    <div className="space-y-8">
      <div className="pb-4 border-b border-[#232b3a] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-[#f1f5f9]">
            Extension defaults &amp; Chrome setup
          </h2>
          <p className="text-sm text-[#94a3b8] mt-0.5">
            Changes update both the live tab simulator and the downloaded Chrome extension ZIP.
          </p>
        </div>
        <button
          type="button"
          onClick={onResetDemo}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-[#232b3a] hover:bg-[#1a2130] text-sm text-[#cbd5e1] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <RotateCcw className="h-4 w-4" />
          Reset defaults
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        {/* Configuration panel */}
        <section className="border border-[#232b3a] rounded-xl bg-[#131822] p-6 space-y-6">
          <h3 className="text-base font-semibold text-[#f1f5f9]">Automation defaults</h3>

          <div className="space-y-4">
            <div>
              <div className="flex justify-between text-sm mb-1.5">
                <label htmlFor="cfg-volume" className="text-[#cbd5e1]">
                  Enforced unmuted stream volume
                </label>
                <span className="font-mono tabular-nums text-[#f1f5f9]">
                  {config.volumePercent}%
                </span>
              </div>
              <input
                id="cfg-volume"
                type="range"
                min={1}
                max={25}
                value={config.volumePercent}
                onChange={(e) => onUpdateConfig({ volumePercent: Number(e.target.value) })}
                className="w-full accent-[#7c3aed] cursor-pointer"
              />
              <p className="text-xs text-[#64748b] mt-1">
                Kept unmuted at {config.volumePercent}% so Twitch continuously counts watch time.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label
                  htmlFor="cfg-refresh"
                  className="block text-sm text-[#cbd5e1] mb-1.5"
                >
                  Active refresh (min)
                </label>
                <input
                  id="cfg-refresh"
                  type="number"
                  min={MIN_REFRESH_INTERVAL_MIN}
                  max={120}
                  value={refreshDraft}
                  onChange={(e) => {
                    setRefreshDraft(e.target.value);
                    const n = Number(e.target.value);
                    if (Number.isFinite(n) && n >= MIN_REFRESH_INTERVAL_MIN) {
                      onUpdateConfig({ refreshIntervalMin: Math.min(120, Math.round(n)) });
                    }
                  }}
                  onBlur={() => {
                    const clamped = Math.max(
                      MIN_REFRESH_INTERVAL_MIN,
                      Math.min(120, Math.round(Number(refreshDraft) || MIN_REFRESH_INTERVAL_MIN))
                    );
                    setRefreshDraft(String(clamped));
                    onUpdateConfig({ refreshIntervalMin: clamped });
                  }}
                  className="w-full bg-[#0b0e14] border border-[#232b3a] rounded-lg px-3 py-2 text-sm font-mono tabular-nums text-[#f1f5f9] focus:outline-none focus:border-[#8b5cf6]"
                />
                <p className="text-xs text-[#64748b] mt-1">
                  Locked min {MIN_REFRESH_INTERVAL_MIN}m (can only raise)
                </p>
              </div>

              <div>
                <label
                  htmlFor="cfg-checkup"
                  className="block text-sm text-[#cbd5e1] mb-1.5"
                >
                  Paused checkup (min)
                </label>
                <input
                  id="cfg-checkup"
                  type="number"
                  min={MIN_CHECKUP_INTERVAL_MIN}
                  max={360}
                  value={checkupDraft}
                  onChange={(e) => {
                    setCheckupDraft(e.target.value);
                    const n = Number(e.target.value);
                    if (Number.isFinite(n) && n >= MIN_CHECKUP_INTERVAL_MIN) {
                      onUpdateConfig({ checkupIntervalMin: Math.min(360, Math.round(n)) });
                    }
                  }}
                  onBlur={() => {
                    const clamped = Math.max(
                      MIN_CHECKUP_INTERVAL_MIN,
                      Math.min(360, Math.round(Number(checkupDraft) || MIN_CHECKUP_INTERVAL_MIN))
                    );
                    setCheckupDraft(String(clamped));
                    onUpdateConfig({ checkupIntervalMin: clamped });
                  }}
                  className="w-full bg-[#0b0e14] border border-[#232b3a] rounded-lg px-3 py-2 text-sm font-mono tabular-nums text-[#f1f5f9] focus:outline-none focus:border-[#8b5cf6]"
                />
                <p className="text-xs text-[#64748b] mt-1">
                  Locked min {MIN_CHECKUP_INTERVAL_MIN}m (can only raise)
                </p>
              </div>

              <div>
                <label
                  htmlFor="cfg-sweep"
                  className="block text-sm text-[#cbd5e1] mb-1.5"
                >
                  Inventory sweep (min)
                </label>
                <input
                  id="cfg-sweep"
                  type="number"
                  min={MIN_CLAIM_SWEEP_INTERVAL_MIN}
                  max={60}
                  value={sweepDraft}
                  onChange={(e) => {
                    setSweepDraft(e.target.value);
                    const n = Number(e.target.value);
                    if (Number.isFinite(n) && n >= MIN_CLAIM_SWEEP_INTERVAL_MIN) {
                      onUpdateConfig({ claimSweepIntervalMin: Math.min(60, Math.round(n)) });
                    }
                  }}
                  onBlur={() => {
                    const clamped = Math.max(
                      MIN_CLAIM_SWEEP_INTERVAL_MIN,
                      Math.min(60, Math.round(Number(sweepDraft) || MIN_CLAIM_SWEEP_INTERVAL_MIN))
                    );
                    setSweepDraft(String(clamped));
                    onUpdateConfig({ claimSweepIntervalMin: clamped });
                  }}
                  className="w-full bg-[#0b0e14] border border-[#232b3a] rounded-lg px-3 py-2 text-sm font-mono tabular-nums text-[#f1f5f9] focus:outline-none focus:border-[#8b5cf6]"
                />
                <p className="text-xs text-[#64748b] mt-1">
                  Locked min {MIN_CLAIM_SWEEP_INTERVAL_MIN}m (can only raise)
                </p>
              </div>
            </div>

            <div>
              <label htmlFor="cfg-tags" className="block text-sm text-[#cbd5e1] mb-1.5">
                Additional localized DropsEnabled tags
              </label>
              <textarea
                id="cfg-tags"
                rows={3}
                value={tagsDraft}
                onChange={(e) => commitTags(e.target.value)}
                className="w-full bg-[#0b0e14] border border-[#232b3a] rounded-lg px-3 py-2 text-sm font-mono text-[#f1f5f9] focus:outline-none focus:border-[#8b5cf6]"
              />
              <p className="text-xs text-[#64748b] mt-1">
                Comma-separated. Added on top of the built-in UUID and 15+ language dictionary.
              </p>
            </div>
            <div>
              <label htmlFor="cfg-drop-tag-lang" className="block text-sm text-[#cbd5e1] mb-1.5">
                Preferred Drop-tag language
              </label>
              <select
                id="cfg-drop-tag-lang"
                value={selectedTagLangValue}
                onChange={(e) => handleSelectDropTagLanguage(e.target.value)}
                className="w-full bg-[#0b0e14] border border-[#232b3a] rounded-lg px-3 py-2 text-sm text-[#f1f5f9] focus:outline-none focus:border-[#8b5cf6] cursor-pointer"
              >
                {DROPS_TAG_LANGUAGES.map((opt) => (
                  <option key={opt.code} value={opt.tag}>
                    {opt.label}
                  </option>
                ))}
                {!matchedLangOption && <option value="__custom__">Custom ({activePrimaryTag})</option>}
              </select>
              <p className="text-xs text-[#64748b] mt-1">
                Defaults to DropsEnabled. Choosing another language puts it first and keeps DropsEnabled as fallback.
              </p>
            </div>
            <div>
              <label htmlFor="cfg-priority" className="block text-sm text-[#cbd5e1] mb-1.5">
                Priority tag order (picked first)
              </label>
              <input
                id="cfg-priority"
                type="text"
                value={priorityDraft}
                onChange={(e) => commitPriorityTags(e.target.value)}
                className="w-full bg-[#0b0e14] border border-[#232b3a] rounded-lg px-3 py-2 text-sm font-mono text-[#f1f5f9] focus:outline-none focus:border-[#8b5cf6]"
              />
              <p className="text-xs text-[#64748b] mt-1">
                Streams matching the first tag are preferred when viewer counts tie (default: DropsEnabled).
              </p>
            </div>
          </div>

          <div className="pt-4 border-t border-[#232b3a] space-y-3">
            {[
              {
                key: 'muteTabOnly' as const,
                label: 'Mute Chrome tab instead of the Twitch player (keeps drops counting)',
              },
              {
                key: 'preventTabSleep' as const,
                label: 'Prevent Chrome from sleeping active stream tabs',
              },
              {
                key: 'keepStreamQualityLowest' as const,
                label: 'Prefer 160p resolution to save bandwidth and CPU',
              },
              {
                key: 'prefer160pFewestViewers' as const,
                label: 'Prioritize 160p with fewest viewers (skip small streams lacking 160p)',
              },
              {
                key: 'affiliatesOnlyLowestViewers' as const,
                label: 'Affiliates & Partners only with lowest viewers (skips non-affiliated channels)',
              },
              {
                key: 'autoClaimEnabled' as const,
                label: 'Auto-claim completed drops in Twitch Inventory',
              },
              {
                key: 'autoClaimChannelPoints' as const,
                label: 'Auto-claim Channel Points bonus chests on live streams',
              },
              {
                key: 'notificationsEnabled' as const,
                label: 'Send Chrome desktop notifications for claims and redirects',
              },
              {
                key: 'pauseWhenAllClaimableComplete' as const,
                label: 'Pause stream once all claimable drops are collected',
              },
              {
                key: 'autoCloseFinishedTabs' as const,
                label: 'Auto-close finished tabs once all claimable drops are claimed (instead of parking on the category page)',
              },
              {
                key: 'notifyOnceForUnlinked' as const,
                label: 'Notify once per drop when game account linking is required',
              },
              {
                key: 'skipPaidSubCampaigns' as const,
                label: 'Skip Subscription / Gift-Sub ("Support a Streamer") campaigns',
              },
              {
                key: 'smartStallDetection' as const,
                label: 'Smart stall detection (recover frozen video or player error overlays)',
              },
              {
                key: 'verifyActiveDropsCampaigns' as const,
                label: 'Block fake #DropsEnabled bait streams (require verified Twitch Drops filter / active campaign or progress)',
              },
            ].map((toggle) => (
              <label
                key={toggle.key}
                className="flex items-center justify-between gap-4 text-sm text-[#cbd5e1] cursor-pointer"
              >
                <span>{toggle.label}</span>
                <input
                  type="checkbox"
                  checked={config[toggle.key]}
                  onChange={(e) => onUpdateConfig({ [toggle.key]: e.target.checked })}
                  className="h-4 w-4 accent-[#7c3aed] shrink-0 cursor-pointer"
                />
              </label>
            ))}
            {[
              {
                key: 'unloadParkedTabs' as const,
                label: 'Unload (discard) parked background tabs to free RAM immediately',
              },
              {
                key: 'unloadIdleInventoryTab' as const,
                label: 'Unload idle Inventory tab between sweeps to save memory',
              },
              {
                key: 'liteStreamMode' as const,
                label: 'Lite Stream Mode on locked tabs (hide heavy panels/animations; collapses chat if Points & @mentions are off)',
              },
              {
                key: 'autoResumeOnStartup' as const,
                label: 'Auto-resume locked tabs when restarting the browser (remaps restored tabs or reopens active streams)',
              },
              {
                key: 'backgroundAutoplayGuard' as const,
                label: 'Background Autoplay Guard (muted fallback & one-time alert if Chrome blocks startup playback)',
              },
            ].map((toggle) => (
              <label
                key={toggle.key}
                className="flex items-center justify-between gap-4 text-sm text-[#cbd5e1] cursor-pointer"
              >
                <span>{toggle.label}</span>
                <input
                  type="checkbox"
                  checked={config[toggle.key] !== false}
                  onChange={(e) => onUpdateConfig({ [toggle.key]: e.target.checked })}
                  className="h-4 w-4 accent-[#7c3aed] shrink-0 cursor-pointer"
                />
              </label>
            ))}
          </div>

          {/* Campaign Expiration Alerts */}
          <div className="pt-5 border-t border-[#232b3a] space-y-3">
            <div>
              <h4 className="text-sm font-semibold text-[#f1f5f9]">
                Campaign Expiration Alerts
              </h4>
              <p className="text-xs text-[#64748b] mt-0.5">
                Reads end times from your already-scanned Twitch inventory (zero extra requests) and flags drops ending soon.
              </p>
            </div>

            <label className="flex items-center justify-between gap-4 text-sm text-[#cbd5e1] cursor-pointer">
              <span>Notify once when open drops are ending soon</span>
              <input
                type="checkbox"
                checked={config.expirationAlertsEnabled !== false}
                onChange={(e) => onUpdateConfig({ expirationAlertsEnabled: e.target.checked })}
                className="h-4 w-4 accent-[#7c3aed] shrink-0 cursor-pointer"
              />
            </label>

            <label className="flex items-center justify-between gap-4 text-sm text-[#cbd5e1] cursor-pointer">
              <span>Prioritize expiring campaigns in the rotation queue</span>
              <input
                type="checkbox"
                checked={config.prioritizeExpiringCampaigns !== false}
                onChange={(e) => onUpdateConfig({ prioritizeExpiringCampaigns: e.target.checked })}
                className="h-4 w-4 accent-[#7c3aed] shrink-0 cursor-pointer"
              />
            </label>

            <div>
              <label htmlFor="cfg-expiration-hours" className="block text-sm text-[#cbd5e1] mb-1.5">
                Ending soon threshold
              </label>
              <select
                id="cfg-expiration-hours"
                value={String(config.expirationAlertHours || 12)}
                onChange={(e) =>
                  onUpdateConfig({ expirationAlertHours: Math.max(1, Math.min(72, Number(e.target.value) || 12)) })
                }
                className="w-full bg-[#0b0e14] border border-[#232b3a] rounded-lg px-3 py-2 text-sm text-[#f1f5f9] focus:outline-none focus:border-[#8b5cf6] cursor-pointer"
              >
                <option value="6">Under 6 hours left</option>
                <option value="12">Under 12 hours left</option>
                <option value="24">Under 24 hours left</option>
                <option value="48">Under 48 hours left</option>
              </select>
            </div>
          </div>

          {/* Quiet Hours / Sleep Schedule */}
          <div className="pt-5 border-t border-[#232b3a] space-y-3">
            <div>
              <h4 className="text-sm font-semibold text-[#f1f5f9]">
                Quiet Hours / Sleep Schedule
              </h4>
              <p className="text-xs text-[#64748b] mt-0.5">
                Silence notifications overnight or automatically park locked tabs during chosen local hours (zero extra requests).
              </p>
            </div>

            <label className="flex items-center justify-between gap-4 text-sm text-[#cbd5e1] cursor-pointer">
              <span>Enable Quiet Hours schedule</span>
              <input
                type="checkbox"
                checked={Boolean(config.quietHoursEnabled)}
                onChange={(e) => onUpdateConfig({ quietHoursEnabled: e.target.checked })}
                className="h-4 w-4 accent-[#7c3aed] shrink-0 cursor-pointer"
              />
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="cfg-quiet-start" className="block text-sm text-[#cbd5e1] mb-1.5">
                  Start time (local)
                </label>
                <input
                  id="cfg-quiet-start"
                  type="time"
                  value={config.quietHoursStart || '23:00'}
                  onChange={(e) => onUpdateConfig({ quietHoursStart: e.target.value || '23:00' })}
                  className="w-full bg-[#0b0e14] border border-[#232b3a] rounded-lg px-3 py-2 text-sm font-mono text-[#f1f5f9] focus:outline-none focus:border-[#8b5cf6]"
                />
              </div>
              <div>
                <label htmlFor="cfg-quiet-end" className="block text-sm text-[#cbd5e1] mb-1.5">
                  End time (local)
                </label>
                <input
                  id="cfg-quiet-end"
                  type="time"
                  value={config.quietHoursEnd || '07:00'}
                  onChange={(e) => onUpdateConfig({ quietHoursEnd: e.target.value || '07:00' })}
                  className="w-full bg-[#0b0e14] border border-[#232b3a] rounded-lg px-3 py-2 text-sm font-mono text-[#f1f5f9] focus:outline-none focus:border-[#8b5cf6]"
                />
              </div>
            </div>

            <div>
              <label htmlFor="cfg-quiet-mode" className="block text-sm text-[#cbd5e1] mb-1.5">
                Behavior during Quiet Hours
              </label>
              <select
                id="cfg-quiet-mode"
                value={config.quietHoursMode === 'park_tabs' ? 'park_tabs' : 'silence_only'}
                onChange={(e) =>
                  onUpdateConfig({
                    quietHoursMode: e.target.value === 'park_tabs' ? 'park_tabs' : 'silence_only',
                  })
                }
                className="w-full bg-[#0b0e14] border border-[#232b3a] rounded-lg px-3 py-2 text-sm text-[#f1f5f9] focus:outline-none focus:border-[#8b5cf6] cursor-pointer"
              >
                <option value="silence_only">Silence notifications only (keep farming)</option>
                <option value="park_tabs">Park locked tabs to sleep &amp; silence notifications</option>
              </select>
            </div>
          </div>

          {/* GitHub Update Watcher */}
          <div className="pt-5 border-t border-[#232b3a] space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h4 className="text-sm font-semibold text-[#f1f5f9]">
                  GitHub Update Watcher
                </h4>
                <p className="text-xs text-[#64748b] mt-0.5">
                  Checks public GitHub Releases daily for a newer DropGuard .zip release and links you straight to it (zero Twitch requests; Chrome blocks silent unpacked self-overwrites).
                </p>
              </div>
              {isLiveConnected && onCheckUpdates && (
                <button
                  type="button"
                  onClick={onCheckUpdates}
                  disabled={busyAction === 'check-updates'}
                  className="px-2.5 py-1.5 rounded-lg border border-[#323d52] bg-[#0b0e14] hover:bg-[#1a2130] disabled:opacity-60 text-xs font-medium text-[#cbd5e1] cursor-pointer shrink-0"
                >
                  {busyAction === 'check-updates' ? 'Checking...' : 'Check updates'}
                </button>
              )}
            </div>

            <label className="flex items-center justify-between gap-4 text-sm text-[#cbd5e1] cursor-pointer">
              <span>Check GitHub Releases automatically every 24h</span>
              <input
                type="checkbox"
                checked={config.updateCheckEnabled !== false}
                onChange={(e) => onUpdateConfig({ updateCheckEnabled: e.target.checked })}
                className="h-4 w-4 accent-[#7c3aed] shrink-0 cursor-pointer"
              />
            </label>

            <label className="flex items-center justify-between gap-4 text-sm text-[#cbd5e1] cursor-pointer">
              <span>Send desktop alert once per new release (respects Quiet Hours)</span>
              <input
                type="checkbox"
                checked={config.updateNotifyDesktop !== false}
                onChange={(e) => onUpdateConfig({ updateNotifyDesktop: e.target.checked })}
                className="h-4 w-4 accent-[#7c3aed] shrink-0 cursor-pointer"
              />
            </label>

            <div>
              <label htmlFor="cfg-update-repo" className="block text-sm text-[#cbd5e1] mb-1.5">
                GitHub repository (owner/repo)
              </label>
              <input
                id="cfg-update-repo"
                type="text"
                placeholder="Amelek13/DropGuard"
                value={config.updateCheckRepo ?? 'Amelek13/DropGuard'}
                onChange={(e) => onUpdateConfig({ updateCheckRepo: e.target.value })}
                className="w-full bg-[#0b0e14] border border-[#232b3a] rounded-lg px-3 py-2 text-sm font-mono text-[#f1f5f9] focus:outline-none focus:border-[#8b5cf6]"
              />
            </div>

            {isLiveConnected && updateState && (
              <div className="text-xs rounded-lg border border-[#232b3a] bg-[#0b0e14] px-3 py-2.5 flex flex-wrap items-center justify-between gap-2">
                <span className="text-[#94a3b8]">
                  {updateState.status === 'update_available' && updateState.latestVersion
                    ? `Update available: v${updateState.latestVersion} (installed v${updateState.currentVersion})`
                    : updateState.status === 'up_to_date'
                    ? `Up to date (v${updateState.currentVersion})`
                    : updateState.status === 'error'
                    ? updateState.error || 'Could not reach GitHub Releases.'
                    : 'Not checked yet.'}
                </span>
                {updateState.status === 'update_available' &&
                  updateState.downloadUrl &&
                  /^https:\/\//i.test(updateState.downloadUrl) && (
                    <a
                      href={updateState.downloadUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[#c4b5fd] hover:text-white font-medium"
                    >
                      Download .zip
                    </a>
                  )}
              </div>
            )}
          </div>

          {/* Automatic Game Rotation Queue */}
          <div className="pt-5 border-t border-[#232b3a] space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h4 className="text-sm font-semibold text-[#f1f5f9]">
                  Automatic Game Rotation Queue
                </h4>
                <p className="text-xs text-[#64748b] mt-0.5">
                  When an active game finishes and parks, DropGuard opens the next queued game automatically.
                </p>
              </div>
              {isLiveConnected && onRunRotation && (
                <button
                  type="button"
                  onClick={onRunRotation}
                  className="px-2.5 py-1.5 rounded-lg border border-[#323d52] bg-[#0b0e14] hover:bg-[#1a2130] text-xs font-medium text-[#cbd5e1] cursor-pointer shrink-0"
                >
                  Check queue now
                </button>
              )}
            </div>

            <label className="flex items-center justify-between gap-4 text-sm text-[#cbd5e1] cursor-pointer">
              <span>Enable automatic game rotation queue</span>
              <input
                type="checkbox"
                checked={Boolean(config.rotationQueueEnabled)}
                onChange={(e) => onUpdateConfig({ rotationQueueEnabled: e.target.checked })}
                className="h-4 w-4 accent-[#7c3aed] shrink-0 cursor-pointer"
              />
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label htmlFor="cfg-max-tabs" className="block text-sm text-[#cbd5e1] mb-1.5">
                  Max active tabs
                </label>
                <input
                  id="cfg-max-tabs"
                  type="number"
                  min={1}
                  max={6}
                  value={maxTabsDraft}
                  onChange={(e) => {
                    setMaxTabsDraft(e.target.value);
                    const n = Number(e.target.value);
                    if (Number.isFinite(n) && n >= 1) {
                      onUpdateConfig({ rotationMaxOpenTabs: Math.min(6, Math.round(n)) });
                    }
                  }}
                  onBlur={() => {
                    const clamped = Math.max(1, Math.min(6, Math.round(Number(maxTabsDraft) || 2)));
                    setMaxTabsDraft(String(clamped));
                    onUpdateConfig({ rotationMaxOpenTabs: clamped });
                  }}
                  className="w-full bg-[#0b0e14] border border-[#232b3a] rounded-lg px-3 py-2 text-sm font-mono tabular-nums text-[#f1f5f9] focus:outline-none focus:border-[#8b5cf6]"
                />
                <p className="text-xs text-[#64748b] mt-1">1 to 6 watching tabs</p>
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="cfg-rotation-queue" className="block text-sm text-[#cbd5e1] mb-1.5">
                  Queue order (one game per line, top = highest priority)
                </label>
                <textarea
                  id="cfg-rotation-queue"
                  rows={3}
                  placeholder={'Rust\nPath of Exile 2\nWARFRAME'}
                  value={queueDraft}
                  onChange={(e) => commitQueue(e.target.value)}
                  className="w-full bg-[#0b0e14] border border-[#232b3a] rounded-lg px-3 py-2 text-sm font-mono text-[#f1f5f9] focus:outline-none focus:border-[#8b5cf6]"
                />
              </div>
            </div>
          </div>

          {/* Per-Game Preferred Streamers & Blocklist */}
          <div className="pt-5 border-t border-[#232b3a] space-y-3">
            <div>
              <h4 className="text-sm font-semibold text-[#f1f5f9]">
                Preferred Streamers &amp; Blocklist (Per Game)
              </h4>
              <p className="text-xs text-[#64748b] mt-0.5">
                Pin favorite channels to try first when live with Drops, and block channels to always skip.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                type="text"
                placeholder="Game name (e.g. Rust)"
                value={ruleGameDraft}
                onChange={(e) => setRuleGameDraft(e.target.value)}
                className="bg-[#0b0e14] border border-[#232b3a] rounded-lg px-3 py-2 text-sm text-[#f1f5f9] focus:outline-none focus:border-[#8b5cf6]"
              />
              <input
                type="text"
                placeholder="Preferred (comma-separated)"
                value={rulePreferredDraft}
                onChange={(e) => setRulePreferredDraft(e.target.value)}
                className="bg-[#0b0e14] border border-[#232b3a] rounded-lg px-3 py-2 text-sm font-mono text-[#f1f5f9] focus:outline-none focus:border-[#8b5cf6]"
              />
              <input
                type="text"
                placeholder="Blocked (comma-separated)"
                value={ruleBlockedDraft}
                onChange={(e) => setRuleBlockedDraft(e.target.value)}
                className="bg-[#0b0e14] border border-[#232b3a] rounded-lg px-3 py-2 text-sm font-mono text-[#f1f5f9] focus:outline-none focus:border-[#8b5cf6]"
              />
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleSaveStreamerRule}
                className="px-3 py-1.5 rounded-lg border border-[#323d52] bg-[#0b0e14] hover:bg-[#1a2130] text-xs font-medium text-[#f1f5f9] cursor-pointer"
              >
                Save game rule
              </button>
            </div>

            {Object.keys(config.gameStreamerRules || {}).length > 0 && (
              <div className="rounded-lg border border-[#232b3a] divide-y divide-[#232b3a] bg-[#0b0e14]">
                {Object.entries(config.gameStreamerRules || {}).map(([gameKey, rule]) => (
                  <div
                    key={gameKey}
                    className="px-3 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="font-medium text-[#f1f5f9]">{gameKey}</div>
                      {rule.preferred?.length > 0 && (
                        <div className="text-[#94a3b8] font-mono">
                          ★ {rule.preferred.join(', ')}
                        </div>
                      )}
                      {rule.blocked?.length > 0 && (
                        <div className="text-[#fca5a5] font-mono">
                          Skip: {rule.blocked.join(', ')}
                        </div>
                      )}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleEditStreamerRule(gameKey)}
                        className="text-[#c4b5fd] hover:text-white cursor-pointer"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemoveStreamerRule(gameKey)}
                        className="text-[#94a3b8] hover:text-[#fca5a5] cursor-pointer"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Installation Guide */}
        <div className="space-y-6">
          <section className="border border-[#232b3a] rounded-xl bg-[#131822] p-6">
            <h3 className="text-base font-semibold text-[#f1f5f9]">
              Install unpacked in Chrome
            </h3>
            <ol className="mt-4 space-y-3.5 text-sm text-[#cbd5e1]">
              <li className="flex gap-3">
                <span className="font-mono tabular-nums text-[#8b5cf6] shrink-0">01.</span>
                <span>Download and unzip the DropGuard package to a folder you will keep.</span>
              </li>
              <li className="flex gap-3">
                <span className="font-mono tabular-nums text-[#8b5cf6] shrink-0">02.</span>
                <span>
                  Open <span className="font-mono text-[#f1f5f9]">chrome://extensions</span> in
                  Chrome and switch on <strong className="font-medium text-[#f1f5f9]">Developer mode</strong>.
                </span>
              </li>
              <li className="flex gap-3">
                <span className="font-mono tabular-nums text-[#8b5cf6] shrink-0">03.</span>
                <span>
                  Click <strong className="font-medium text-[#f1f5f9]">Load unpacked</strong> and
                  pick the unzipped <span className="font-mono text-[#f1f5f9]">dropguard-twitch-extension</span> folder.
                </span>
              </li>
              <li className="flex gap-3">
                <span className="font-mono tabular-nums text-[#8b5cf6] shrink-0">04.</span>
                <span>
                  Open separate Twitch tabs for each game, click the DropGuard toolbar icon, and lock each tab.
                </span>
              </li>
            </ol>

            <button
              type="button"
              onClick={onDownloadZip}
              className="mt-6 w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#7c3aed] hover:bg-[#6d28d9] text-white text-sm font-medium transition-colors cursor-pointer"
            >
              <Download className="h-4 w-4" />
              Download Extension (.zip)
            </button>
          </section>

          {/* Compact Comparison Table */}
          <section className="border border-[#232b3a] rounded-xl bg-[#131822] overflow-hidden">
            <div className="px-5 py-4 border-b border-[#232b3a]">
              <h3 className="text-sm font-semibold text-[#f1f5f9]">
                Compared with StreamDropCollector
              </h3>
            </div>
            <table className="w-full text-left text-xs">
              <thead className="bg-[#0b0e14] text-[#94a3b8]">
                <tr>
                  <th className="px-5 py-2.5 font-medium">Behavior</th>
                  <th className="px-5 py-2.5 font-medium">StreamDropCollector</th>
                  <th className="px-5 py-2.5 font-medium text-[#c4b5fd]">DropGuard</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#232b3a] text-[#cbd5e1]">
                <tr>
                  <td className="px-5 py-3">Form factor</td>
                  <td className="px-5 py-3 text-[#94a3b8]">Desktop app (.NET)</td>
                  <td className="px-5 py-3">Native Chrome MV3</td>
                </tr>
                <tr>
                  <td className="px-5 py-3">Multi-tab game locking</td>
                  <td className="px-5 py-3 text-[#94a3b8]">Single queue</td>
                  <td className="px-5 py-3">Independent per tab</td>
                </tr>
                <tr>
                  <td className="px-5 py-3">Raid / category lock</td>
                  <td className="px-5 py-3 text-[#94a3b8]">General pool</td>
                  <td className="px-5 py-3">Returns to exact game</td>
                </tr>
                <tr>
                  <td className="px-5 py-3">Localized Drops tags</td>
                  <td className="px-5 py-3 text-[#94a3b8]">Tag ID only</td>
                  <td className="px-5 py-3">Tag ID + 15 languages</td>
                </tr>
                <tr>
                  <td className="px-5 py-3">Unlinked game drops</td>
                  <td className="px-5 py-3 text-[#94a3b8]">Manual check</td>
                  <td className="px-5 py-3">Notified once, never blocks pause</td>
                </tr>
                <tr>
                  <td className="px-5 py-3">Keep-alive &amp; volume</td>
                  <td className="px-5 py-3 text-[#94a3b8]">Embedded player</td>
                  <td className="px-5 py-3 font-mono tabular-nums">
                    {config.refreshIntervalMin}m refresh · {config.volumePercent}% vol
                  </td>
                </tr>
              </tbody>
            </table>
          </section>
        </div>
      </div>
    </div>
  );
}
