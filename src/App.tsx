import { useState } from 'react';
import {
  CheckCircle2,
  Code2,
  Download,
  Gift,
  Heart,
  Layers,
  Link2Off,
  Menu,
  Pause,
  RefreshCw,
  Settings,
  ShieldAlert,
  X,
} from 'lucide-react';
import { ActiveTabsView } from './components/ActiveTabsView';
import { CampaignsView } from './components/CampaignsView';
import { ExtensionCodeView } from './components/ExtensionCodeView';
import { LiveDropsView } from './components/LiveDropsView';
import { LiveTabsView } from './components/LiveTabsView';
import { SettingsInstallView } from './components/SettingsInstallView';
import { getPrimaryDonationUrl } from './extension/supportConfig';
import { exportExtensionZip } from './extension/zipExporter';
import { useDropGuardState } from './hooks/useDropGuardState';
import { useExtensionBridge } from './hooks/useExtensionBridge';
import type { ExtensionConfig, WorkspaceSection } from './types';

const NAV_ITEMS: Array<{
  id: WorkspaceSection;
  label: string;
  icon: typeof Layers;
}> = [
  { id: 'tabs', label: 'Active Tabs', icon: Layers },
  { id: 'campaigns', label: 'Drop Campaigns', icon: Gift },
  { id: 'code', label: 'Extension Code', icon: Code2 },
  { id: 'settings', label: 'Settings & Install', icon: Settings },
];

export default function App() {
  const [section, setSection] = useState<WorkspaceSection>('tabs');
  const [mobileNavOpen, setMobileNavOpen] = useState<boolean>(false);
  const [exporting, setExporting] = useState<boolean>(false);
  const [exportError, setExportError] = useState<string>('');

  const {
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
  } = useDropGuardState();

  const bridge = useExtensionBridge();
  const activeConfig =
    bridge.isLiveActive && bridge.snapshot?.config ? bridge.snapshot.config : config;

  const currentNav = NAV_ITEMS.find((item) => item.id === section) || NAV_ITEMS[0];

  const handleDownloadZip = async () => {
    setExportError('');
    setExporting(true);
    try {
      await exportExtensionZip(activeConfig);
    } catch (err) {
      setExportError(
        err instanceof Error ? err.message : 'Unable to generate extension archive.'
      );
    } finally {
      setExporting(false);
    }
  };

  const handleUpdateConfig = (patch: Partial<ExtensionConfig>) => {
    updateConfig(patch);
    if (bridge.isLiveActive) {
      void bridge.updateConfig(patch);
    }
  };

  const handleAddTabAndFocus = (gameId: string) => {
    addLockedTab(gameId);
    setSection('tabs');
  };

  return (
    <div className="min-h-screen bg-[#0b0e14] text-[#f1f5f9] flex">
      {/* Mobile sidebar backdrop */}
      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/60 lg:hidden"
          onClick={() => setMobileNavOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Left Sidebar (240px on desktop) */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-60 bg-[#0f131b] border-r border-[#232b3a] flex flex-col transition-transform lg:static lg:translate-x-0 ${
          mobileNavOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="h-16 px-6 flex items-center justify-between border-b border-[#232b3a] shrink-0">
          <button
            type="button"
            onClick={() => {
              setSection('tabs');
              setMobileNavOpen(false);
            }}
            className="text-lg font-bold tracking-tight text-[#f1f5f9] whitespace-nowrap shrink-0 cursor-pointer"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            DropGuard
          </button>
          <button
            type="button"
            onClick={() => setMobileNavOpen(false)}
            aria-label="Close navigation"
            className="lg:hidden p-1.5 text-[#94a3b8] hover:text-[#f1f5f9] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav className="flex-1 p-3 space-y-1" aria-label="Workspace navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = item.id === section;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setSection(item.id);
                  setMobileNavOpen(false);
                }}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isActive
                    ? 'bg-[#1a2130] text-[#f1f5f9]'
                    : 'text-[#94a3b8] hover:bg-[#131822] hover:text-[#f1f5f9]'
                }`}
              >
                <Icon
                  className={`h-4 w-4 shrink-0 ${
                    isActive ? 'text-[#8b5cf6]' : 'text-[#64748b]'
                  }`}
                />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-5 border-t border-[#232b3a] text-xs text-[#64748b] space-y-2">
          {bridge.connected ? (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-medium text-[#16a34a]">
                  <span className="h-2 w-2 rounded-full bg-[#16a34a]" />
                  Live · v{bridge.extensionVersion || '1.6.5'}
                </span>
                <button
                  type="button"
                  onClick={() => bridge.setUseLiveMode((prev) => !prev)}
                  className="text-[11px] text-[#c4b5fd] hover:text-white cursor-pointer"
                >
                  {bridge.useLiveMode ? 'Demo' : 'Live'}
                </button>
              </div>
              <div className="text-[11px] text-[#94a3b8]">
                {bridge.useLiveMode ? 'Synced with Chrome tabs' : 'Viewing demo preview'}
              </div>
            </div>
          ) : (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#94a3b8] font-medium">Demo preview</span>
                <button
                  type="button"
                  onClick={() => void bridge.reconnect()}
                  disabled={bridge.checking}
                  className="text-[11px] text-[#c4b5fd] hover:text-white disabled:opacity-50 cursor-pointer"
                >
                  {bridge.checking ? 'Checking...' : 'Connect'}
                </button>
              </div>
              <div className="text-[11px] text-[#64748b] leading-snug">
                Load v1.6.5 extension to control live tabs here.
              </div>
            </div>
          )}

          <div className="pt-2 border-t border-[#232b3a]/80 font-mono tabular-nums space-y-1">
            <div>
              Vol {activeConfig.volumePercent}% · Refresh {activeConfig.refreshIntervalMin}m
            </div>
            <div>
              Checkup {activeConfig.checkupIntervalMin}m · MV3
            </div>
            <a
              href={getPrimaryDonationUrl()}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 pt-1 text-[#94a3b8] hover:text-[#c4b5fd] transition-colors font-sans"
            >
              <Heart className="h-3.5 w-3.5 text-[#8b5cf6]" />
              <span>Support DropGuard</span>
            </a>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar Contract: Breadcrumb left, 1 primary action right */}
        <header className="h-16 px-6 lg:px-8 border-b border-[#232b3a] bg-[#0b0e14]/95 backdrop-blur-sm sticky top-0 z-30 flex items-center justify-between gap-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation"
              className="lg:hidden p-2 -ml-2 text-[#94a3b8] hover:text-[#f1f5f9] cursor-pointer"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-[#64748b] whitespace-nowrap shrink-0">DropGuard</span>
              <span className="text-[#323d52]" aria-hidden="true">
                /
              </span>
              <h1 className="font-semibold text-[#f1f5f9] truncate whitespace-nowrap">
                {currentNav.label}
              </h1>
            </div>
          </div>

          <button
            type="button"
            onClick={handleDownloadZip}
            disabled={exporting}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#7c3aed] hover:bg-[#6d28d9] disabled:opacity-60 text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="h-4 w-4" />
            {exporting ? 'Packaging...' : 'Download Extension (.zip)'}
          </button>
        </header>

        {(exportError || bridge.lastError) && (
          <div className="mx-6 lg:mx-8 mt-4 px-4 py-3 rounded-lg border border-[#dc2626]/40 bg-[#dc2626]/10 text-sm text-[#fca5a5] flex items-center justify-between gap-3">
            <span>{exportError || bridge.lastError}</span>
            <button
              type="button"
              onClick={() => {
                setExportError('');
                bridge.setLastError('');
              }}
              className="text-xs text-[#fca5a5] hover:text-white cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        <main className="flex-1 p-6 lg:p-8 max-w-[1360px] w-full mx-auto">
          {section === 'tabs' &&
            (bridge.isLiveActive && bridge.snapshot ? (
              <LiveTabsView
                snapshot={bridge.snapshot}
                busyAction={bridge.busyAction}
                onOpenLockedTab={(name, focus) => void bridge.openLockedTab(name, focus)}
                onLockExistingTab={(tabId, name, stay) =>
                  void bridge.lockExistingTab(tabId, name, stay)
                }
                onUnlockTab={(tabId) => void bridge.unlockTab(tabId)}
                onCloseTab={(tabId) => void bridge.closeTab(tabId)}
                onResumeTab={(tabId) => void bridge.resumeTab(tabId)}
                onPauseTab={(tabId) => void bridge.pauseTab(tabId)}
                onPauseAll={() => void bridge.pauseAllTabs()}
                onResumeAll={() => void bridge.resumeAllTabs()}
                onSkipStream={(tabId, channel) => void bridge.skipStream(tabId, channel)}
                onRefreshTab={(tabId) => void bridge.refreshTab(tabId)}
                onFocusTab={(tabId) => void bridge.focusTab(tabId)}
                onCheckupTab={(tabId) => void bridge.checkupTab(tabId)}
                onScanInventory={() => void bridge.scanInventory()}
                onClearHistory={() => void bridge.clearHistory()}
              />
            ) : (
              <ActiveTabsView
                games={games}
                tabs={tabs}
                notifications={notifications}
                simulationRunning={simulationRunning}
                onToggleSimulation={() => setSimulationRunning((prev) => !prev)}
                onAddTab={addLockedTab}
                onCloseTab={closeTab}
                onChangeTabGame={changeTabGame}
                onSimulateDisruption={simulateDisruption}
                onForceRefresh={forceRefreshTab}
                onSimulateCheckup={simulateHourlyCheckup}
                onCompleteAllDrops={completeAllClaimableForGame}
                onClearNotifications={clearNotifications}
              />
            ))}

          {section === 'campaigns' &&
            (bridge.isLiveActive && bridge.snapshot ? (
              <LiveDropsView
                snapshot={bridge.snapshot}
                busyAction={bridge.busyAction}
                onScanInventory={() => void bridge.scanInventory()}
                onScanCampaigns={() => void bridge.scanCampaigns()}
                onOpenLockedTab={(name, focus) => {
                  void bridge.openLockedTab(name, focus);
                  setSection('tabs');
                }}
                onToggleQueueGame={(name, remove) => void bridge.addToQueue(name, remove)}
              />
            ) : (
              <CampaignsView
                games={games}
                customDropsTags={activeConfig.customDropsTags}
                onClaimDrop={claimDrop}
                onToggleAccountLink={toggleGameAccountLinked}
                onAddTabForGame={handleAddTabAndFocus}
              />
            ))}

          {section === 'code' && <ExtensionCodeView config={activeConfig} />}

          {section === 'settings' && (
            <SettingsInstallView
              config={activeConfig}
              onUpdateConfig={handleUpdateConfig}
              onDownloadZip={handleDownloadZip}
              onResetDemo={resetDemo}
              isLiveConnected={bridge.isLiveActive}
              onRunRotation={() => void bridge.runRotation()}
              updateState={bridge.snapshot?.updateState}
              onCheckUpdates={() => void bridge.checkUpdates()}
              busyAction={bridge.busyAction}
            />
          )}
        </main>
      </div>

      {/* Simulated Chrome desktop notification toast */}
      {activeToast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 w-[340px] max-w-[calc(100vw-2.5rem)] rounded-xl border border-[#323d52] bg-[#131822] p-4 shadow-2xl flex gap-3"
        >
          {activeToast.kind === 'claimed' ? (
            <CheckCircle2 className="h-5 w-5 text-[#16a34a] shrink-0 mt-0.5" />
          ) : activeToast.kind === 'link_required' ? (
            <Link2Off className="h-5 w-5 text-[#d97706] shrink-0 mt-0.5" />
          ) : activeToast.kind === 'redirect' ? (
            <ShieldAlert className="h-5 w-5 text-[#dc2626] shrink-0 mt-0.5" />
          ) : activeToast.kind === 'paused' ? (
            <Pause className="h-5 w-5 text-[#d97706] shrink-0 mt-0.5" />
          ) : (
            <RefreshCw className="h-5 w-5 text-[#8b5cf6] shrink-0 mt-0.5" />
          )}

          <div className="min-w-0 flex-1">
            <div className="text-xs text-[#64748b]">Chrome Notification</div>
            <div className="text-sm font-semibold text-[#f1f5f9] mt-0.5">
              {activeToast.title}
            </div>
            <p className="text-xs text-[#94a3b8] mt-1 leading-relaxed">
              {activeToast.message}
            </p>
          </div>

          <button
            type="button"
            onClick={() => setActiveToast(null)}
            aria-label="Dismiss notification"
            className="text-[#64748b] hover:text-[#f1f5f9] self-start cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
    </div>
  );
}
