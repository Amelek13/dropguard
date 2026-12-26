import { useState } from 'react';
import { Download, RotateCcw } from 'lucide-react';
import type { ExtensionConfig } from '../types';

interface SettingsInstallViewProps {
  config: ExtensionConfig;
  onUpdateConfig: (patch: Partial<ExtensionConfig>) => void;
  onDownloadZip: () => void;
  onResetDemo: () => void;
}

export function SettingsInstallView({
  config,
  onUpdateConfig,
  onDownloadZip,
  onResetDemo,
}: SettingsInstallViewProps) {
  const [tagsDraft, setTagsDraft] = useState<string>(config.customDropsTags.join(', '));
  const [priorityDraft, setPriorityDraft] = useState<string>(
    (config.priorityDropsTags || ['DropsAktiverat', 'DropsEnabled']).join(', ')
  );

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
    onUpdateConfig({ priorityDropsTags: parsed });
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

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="cfg-refresh"
                  className="block text-sm text-[#cbd5e1] mb-1.5"
                >
                  Active refresh (minutes)
                </label>
                <input
                  id="cfg-refresh"
                  type="number"
                  min={5}
                  max={120}
                  value={config.refreshIntervalMin}
                  onChange={(e) =>
                    onUpdateConfig({
                      refreshIntervalMin: Math.max(10, Number(e.target.value) || 20),
                    })
                  }
                  className="w-full bg-[#0b0e14] border border-[#232b3a] rounded-lg px-3 py-2 text-sm font-mono tabular-nums text-[#f1f5f9] focus:outline-none focus:border-[#8b5cf6]"
                />
              </div>

              <div>
                <label
                  htmlFor="cfg-checkup"
                  className="block text-sm text-[#cbd5e1] mb-1.5"
                >
                  Paused checkup (minutes)
                </label>
                <input
                  id="cfg-checkup"
                  type="number"
                  min={15}
                  max={360}
                  value={config.checkupIntervalMin}
                  onChange={(e) =>
                    onUpdateConfig({
                      checkupIntervalMin: Math.max(15, Number(e.target.value) || 60),
                    })
                  }
                  className="w-full bg-[#0b0e14] border border-[#232b3a] rounded-lg px-3 py-2 text-sm font-mono tabular-nums text-[#f1f5f9] focus:outline-none focus:border-[#8b5cf6]"
                />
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
                Streams matching the first tag are picked first (for example DropsAktiverat, then DropsEnabled).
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
                key: 'notifyOnceForUnlinked' as const,
                label: 'Notify once per drop when game account linking is required',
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
