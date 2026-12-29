export type DropStatus =
  | 'in_progress'
  | 'ready_to_claim'
  | 'claimed'
  | 'link_required';

export interface GameDrop {
  id: string;
  name: string;
  campaignName: string;
  requiredMinutes: number;
  watchedMinutes: number;
  status: DropStatus;
  requiresLink: boolean;
  isAccountLinked: boolean;
  claimedAt?: string;
  linkNotified?: boolean;
}

export interface StreamerCandidate {
  id: string;
  channel: string;
  displayName: string;
  gameSlug: string;
  gameName: string;
  viewers: number;
  language: string;
  dropsTagLabel: string;
  hasDropsEnabledTag: boolean;
  title: string;
  isLive: boolean;
}

export interface GameCatalogItem {
  id: string;
  slug: string;
  name: string;
  publisher: string;
  coverImage: string;
  accountLinked: boolean;
  campaignActive: boolean;
  campaignTitle: string;
  dropsEndsIn: string;
  drops: GameDrop[];
}

export type TabRunState = 'watching' | 'recovering' | 'paused_complete' | 'idle';

export interface LockedTab {
  tabId: number;
  label: string;
  gameId: string;
  gameName: string;
  currentChannel: string;
  currentStreamGame: string;
  currentDropsTag: string;
  status: TabRunState;
  statusReason: string;
  volumePercent: number;
  muted: boolean;
  refreshIntervalMin: number;
  checkupIntervalMin: number;
  nextRefreshSec: number;
  nextCheckupSec: number;
  lastRefreshAt: string;
  lastCheckupAt: string;
  lastEvent: string;
  redirectCount: number;
  isPlaying: boolean;
  excludedChannels: string[];
}

export interface NotificationEntry {
  id: string;
  timestamp: string;
  kind: 'claimed' | 'link_required' | 'redirect' | 'paused' | 'resumed' | 'refresh';
  title: string;
  message: string;
  gameName?: string;
}

export interface GameStreamerRules {
  preferred: string[];
  blocked: string[];
}

export interface ExtensionConfig {
  volumePercent: number;
  refreshIntervalMin: number;
  checkupIntervalMin: number;
  claimSweepIntervalMin: number;
  autoClaimEnabled: boolean;
  notificationsEnabled: boolean;
  pauseWhenAllClaimableComplete: boolean;
  notifyOnceForUnlinked: boolean;
  customDropsTags: string[];
  priorityDropsTags: string[];
  preferredLanguageOrder: string;
  keepStreamQualityLowest: boolean;
  muteTabOnly: boolean;
  preventTabSleep: boolean;
  autoClaimChannelPoints: boolean;
  autoOpenInventoryTab: boolean;
  chatMentionAlertsEnabled: boolean;
  twitchUsernameOverride: string;
  skipPaidSubCampaigns: boolean;
  smartStallDetection: boolean;
  verifyActiveDropsCampaigns: boolean;
  prefer160pFewestViewers: boolean;
  affiliatesOnlyLowestViewers: boolean;
  rotationQueueEnabled: boolean;
  rotationMaxOpenTabs: number;
  gameRotationQueue: string[];
  gameStreamerRules: Record<string, GameStreamerRules>;
  expirationAlertsEnabled: boolean;
  expirationAlertHours: number;
  prioritizeExpiringCampaigns: boolean;
  quietHoursEnabled: boolean;
  quietHoursStart: string;
  quietHoursEnd: string;
  quietHoursMode: 'silence_only' | 'park_tabs';
  unloadParkedTabs: boolean;
  unloadIdleInventoryTab: boolean;
  liteStreamMode: boolean;
  autoResumeOnStartup: boolean;
  updateCheckEnabled: boolean;
  updateCheckRepo: string;
  updateNotifyDesktop: boolean;
  backgroundAutoplayGuard: boolean;
  autoCloseFinishedTabs: boolean;
}

export interface ExtensionFileSpec {
  path: string;
  language: 'json' | 'javascript' | 'html' | 'css' | 'markdown';
  description: string;
  content: string;
}

export type WorkspaceSection = 'tabs' | 'campaigns' | 'code' | 'settings';

export interface LiveLockedTab {
  tabId: number;
  gameName: string;
  categorySlug: string;
  channel: string;
  status: 'watching' | 'paused_complete' | string;
  manualPaused?: boolean;
  manualUnpaused?: boolean;
  quietHoursPaused?: boolean;
  openedByQueue?: boolean;
  autoplayBlocked?: boolean;
  autoplayMutedFallback?: boolean;
  lastReason: string;
  lastRefreshAt: number | null;
  lastCheckupAt: number | null;
  lastClaimedAt?: number | null;
  redirectCount: number;
  excludedChannels: string[];
  volumePercent: number;
  no160pAttempts?: number;
  no160pFallback?: boolean;
  nonAffiliateAttempts?: number;
  nonAffiliateFallback?: boolean;
}

export interface LiveOpenTwitchTab {
  tabId: number;
  title: string;
  url: string;
  active: boolean;
  muted: boolean;
  discarded: boolean;
  autoDiscardable: boolean;
  isLocked: boolean;
}

export interface LiveInventoryGame {
  gameName: string;
  categorySlug: string;
  inProgressCount: number;
  readyToClaimCount: number;
  linkRequiredCount: number;
  claimedCount: number;
  paidSubOnlyCount?: number;
  expiresAt?: number | null;
  expiresLabel?: string;
}

export interface LiveInventoryExpiring {
  gameName: string;
  categorySlug: string;
  expiresAt: number;
  hoursLeft: number;
  label: string;
}

export interface LiveInventoryLinkRequired {
  gameName: string;
  dropName: string;
  linkUrl?: string;
}

export interface LiveDiscoveredCampaign {
  gameName: string;
  categorySlug: string;
  allowedChannels?: string[];
  isRestricted?: boolean;
  expiresAt?: number | null;
  expiresLabel?: string;
}

export interface LiveClaimLedgerEntry {
  status: 'claimed' | 'pending' | 'cooldown' | 'unclaimable' | string;
  attempts: number;
  lastAttemptAt: number;
  confirmedAt?: number;
  gameName?: string;
  dropName?: string;
  reason?: string;
}

export interface LiveHistoryEntry {
  id: string;
  at: string;
  kind: string;
  gameName?: string;
  message: string;
}

export interface LiveGameStats {
  dropsClaimed: number;
  channelPointsClaimed: number;
  redirectsRecovered: number;
  watchMinutes: number;
}

export interface LiveExtensionStats {
  dropsClaimed: number;
  channelPointsClaimed: number;
  redirectsRecovered: number;
  totalWatchMinutes: number;
  byGame: Record<string, LiveGameStats>;
  updatedAt: number;
}

export interface LiveUpdateState {
  status: 'idle' | 'up_to_date' | 'update_available' | 'error';
  repo: string;
  currentVersion: string;
  latestVersion?: string;
  releaseUrl?: string;
  downloadUrl?: string;
  releaseNotes?: string;
  publishedAt?: string;
  checkedAt: number;
  error?: string;
}

export interface LiveExtensionSnapshot {
  version: string;
  syncedAt: number;
  detectedUsername?: string;
  config: ExtensionConfig;
  lockedTabs: Record<string, LiveLockedTab>;
  openTwitchTabs: LiveOpenTwitchTab[];
  inventory: {
    scannedAt: number;
    inProgressSectionParsed?: boolean;
    paidSubSkipped?: number;
    linkRequired: LiveInventoryLinkRequired[];
    byGame: LiveInventoryGame[];
    expiringSoon?: LiveInventoryExpiring[];
  };
  campaigns?: {
    scannedAt: number;
    parsed: boolean;
    hasCollapsedAccordions?: boolean;
    openGames: LiveDiscoveredCampaign[];
  };
  claimLedger: Record<string, LiveClaimLedgerEntry>;
  history: LiveHistoryEntry[];
  stats?: LiveExtensionStats;
  updateState?: LiveUpdateState;
}

