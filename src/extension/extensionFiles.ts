import type { ExtensionConfig, ExtensionFileSpec } from '../types';
import {
  BUILT_IN_DROPS_LABELS,
  CANONICAL_DROPS_TAG_ID,
  DEFAULT_DROPS_TAG,
  DROPS_TAG_LANGUAGES,
} from './dropsMatcherLogic';
import { getPrimaryDonationUrl, SUPPORT_CONFIG } from './supportConfig';

export function generateExtensionFiles(config: ExtensionConfig): ExtensionFileSpec[] {
  const rawDonationUrl = getPrimaryDonationUrl();
  const safeDonationUrl = /^https:\/\//i.test(rawDonationUrl)
    ? rawDonationUrl
    : SUPPORT_CONFIG.supportUrl;
  const safeRepoUrl = /^https:\/\//i.test(SUPPORT_CONFIG.githubRepoUrl)
    ? SUPPORT_CONFIG.githubRepoUrl
    : 'https://github.com/Amelek13/DropGuard';
  const dropTagOptionsHtml = DROPS_TAG_LANGUAGES.map(
    (opt) => `<option value="${opt.tag}">${opt.label}</option>`
  ).join('\n      ');
  const dropTagPresetListJson = JSON.stringify(DROPS_TAG_LANGUAGES.map((o) => o.tag));

  const defaultConfigJson = JSON.stringify(
    {
      volumePercent: config.volumePercent,
      refreshIntervalMin: config.refreshIntervalMin,
      checkupIntervalMin: config.checkupIntervalMin,
      claimSweepIntervalMin: config.claimSweepIntervalMin,
      autoClaimEnabled: config.autoClaimEnabled,
      notificationsEnabled: config.notificationsEnabled,
      pauseWhenAllClaimableComplete: config.pauseWhenAllClaimableComplete,
      notifyOnceForUnlinked: config.notifyOnceForUnlinked,
      customDropsTags: config.customDropsTags,
      priorityDropsTags: config.priorityDropsTags,
      preferredLanguageOrder: config.preferredLanguageOrder,
      keepStreamQualityLowest: config.keepStreamQualityLowest,
      muteTabOnly: config.muteTabOnly,
      preventTabSleep: config.preventTabSleep,
      autoClaimChannelPoints: config.autoClaimChannelPoints,
      autoOpenInventoryTab: config.autoOpenInventoryTab,
      chatMentionAlertsEnabled: config.chatMentionAlertsEnabled,
      twitchUsernameOverride: config.twitchUsernameOverride,
      skipPaidSubCampaigns: config.skipPaidSubCampaigns,
      smartStallDetection: config.smartStallDetection,
      verifyActiveDropsCampaigns: config.verifyActiveDropsCampaigns !== false,
      prefer160pFewestViewers: config.prefer160pFewestViewers,
      affiliatesOnlyLowestViewers: config.affiliatesOnlyLowestViewers,
      rotationQueueEnabled: config.rotationQueueEnabled,
      rotationMaxOpenTabs: config.rotationMaxOpenTabs,
      gameRotationQueue: config.gameRotationQueue,
      gameStreamerRules: config.gameStreamerRules,
      expirationAlertsEnabled: config.expirationAlertsEnabled,
      expirationAlertHours: config.expirationAlertHours,
      prioritizeExpiringCampaigns: config.prioritizeExpiringCampaigns,
      quietHoursEnabled: Boolean(config.quietHoursEnabled),
      quietHoursStart: config.quietHoursStart || '23:00',
      quietHoursEnd: config.quietHoursEnd || '07:00',
      quietHoursMode: config.quietHoursMode === 'park_tabs' ? 'park_tabs' : 'silence_only',
      unloadParkedTabs: config.unloadParkedTabs !== false,
      unloadIdleInventoryTab: config.unloadIdleInventoryTab !== false,
      liteStreamMode: config.liteStreamMode !== false,
      autoResumeOnStartup: config.autoResumeOnStartup !== false,
      updateCheckEnabled: config.updateCheckEnabled !== false,
      updateCheckRepo: config.updateCheckRepo || 'Amelek13/DropGuard',
      updateNotifyDesktop: config.updateNotifyDesktop !== false,
      backgroundAutoplayGuard: config.backgroundAutoplayGuard !== false,
      autoCloseFinishedTabs: Boolean(config.autoCloseFinishedTabs),
    },
    null,
    2
  );

  const manifest = `{
  "manifest_version": 3,
  "name": "DropGuard for Twitch",
  "version": "1.6.5",
  "description": "Locks Twitch tabs to chosen games with active Drops (prioritizing DropsEnabled by default with selectable tag language), supports channel-restricted campaigns, one-click queueing, auto-close finished tabs, direct account-link shortcuts, Toolbar Badge & Pause All/Resume All, Background Autoplay Guard, GitHub Update Watcher, and low-resource unloading.",
  "permissions": [
    "tabs",
    "storage",
    "alarms",
    "notifications",
    "scripting"
  ],
  "host_permissions": [
    "https://www.twitch.tv/*",
    "https://api.github.com/*",
    "http://localhost:3000/*",
    "http://127.0.0.1:3000/*"
  ],
  "background": {
    "service_worker": "background.js",
    "type": "module"
  },
  "content_scripts": [
    {
      "matches": ["https://www.twitch.tv/*"],
      "js": ["drops_matcher.js", "content.js"],
      "run_at": "document_idle"
    },
    {
      "matches": [
        "http://localhost:3000/*",
        "http://127.0.0.1:3000/*"
      ],
      "js": ["dashboard_bridge.js"],
      "run_at": "document_idle"
    }
  ],
  "action": {
    "default_title": "DropGuard for Twitch",
    "default_popup": "popup.html",
    "default_icon": {
      "16": "icons/icon16.png",
      "48": "icons/icon48.png",
      "128": "icons/icon128.png"
    }
  },
  "options_page": "options.html",
  "icons": {
    "16": "icons/icon16.png",
    "48": "icons/icon48.png",
    "128": "icons/icon128.png"
  },
  "web_accessible_resources": [
    {
      "resources": ["icons/icon16.png", "icons/icon48.png", "icons/icon128.png"],
      "matches": ["https://www.twitch.tv/*"]
    }
  ]
}`;

  const dropsMatcher = `// DropGuard — Language-agnostic DropsEnabled tag & campaign matcher
// Matches Twitch's canonical DropsEnabled UUID as well as localized labels
// (DropsAktiverat, DropsAktiviert, DropsAktiveirt, DropsActivés, etc.)

(function (global) {
  const CANONICAL_DROPS_TAG_ID = "${CANONICAL_DROPS_TAG_ID}";

  const BUILT_IN_TAGS = ${JSON.stringify(BUILT_IN_DROPS_LABELS, null, 2)};

  const DROPS_REGEX = /(?:drops|дроп|ドロップ|드롭|掉宝|掉寶).{0,6}(?:enabled|aktiv|activ|ativ|habilit|abilit|active|attivi|ingesch|włącz|wlacz|açık|acik|etkin|включ|увімк|bekap|有効|あり|활성|启用|啟用)/i;

  function normalizeText(value) {
    return String(value || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\\u0300-\\u036f]/g, "")
      .replace(/[\\s_-]+/g, "");
  }

  function levenshtein(a, b) {
    if (a === b) return 0;
    if (!a.length) return b.length;
    if (!b.length) return a.length;
    const matrix = Array.from({ length: a.length + 1 }, (_, i) => [i]);
    for (let j = 1; j <= b.length; j++) matrix[0][j] = j;
    for (let i = 1; i <= a.length; i++) {
      for (let j = 1; j <= b.length; j++) {
        const cost = a[i - 1] === b[j - 1] ? 0 : 1;
        matrix[i][j] = Math.min(
          matrix[i - 1][j] + 1,
          matrix[i][j - 1] + 1,
          matrix[i - 1][j - 1] + cost
        );
      }
    }
    return matrix[a.length][b.length];
  }

  function isDropsEnabledTag(labelOrId, customTags = [], options = {}) {
    const raw = String(labelOrId || "").trim();
    if (!raw) return false;
    if (raw.toLowerCase() === CANONICAL_DROPS_TAG_ID) return true;

    const normalized = normalizeText(raw);
    if (options.strictTagElement && (normalized === "drops" || normalized === "drop")) {
      return true;
    }

    const pool = [...BUILT_IN_TAGS, ...(Array.isArray(customTags) ? customTags : [])];

    for (const candidate of pool) {
      if (normalizeText(candidate) === normalized) return true;
    }

    if (DROPS_REGEX.test(raw)) return true;

    // Catch small typo variants (for example DropsAktiveirt)
    if (normalized.startsWith("drops") && normalized.length >= 9) {
      for (const candidate of pool) {
        const normCand = normalizeText(candidate);
        if (
          normCand.startsWith("drops") &&
          Math.abs(normCand.length - normalized.length) <= 2 &&
          levenshtein(normalized, normCand) <= 2
        ) {
          return true;
        }
      }
    }

    return false;
  }

  function normalizeGameName(name) {
    return String(name || "")
      .toLowerCase()
      .replace(/['’]/g, "")
      .replace(/[^a-z0-9]+/g, " ")
      .trim();
  }

  function slugifyGameName(name) {
    return String(name || "")
      .toLowerCase()
      .replace(/['’]/g, "")
      .replace(/[^a-z0-9\\s-]+/g, " ")
      .trim()
      .replace(/\\s+/g, "-");
  }

  function gameMatches(expectedName, actualName) {
    const a = normalizeGameName(expectedName);
    const b = normalizeGameName(actualName);
    if (!a || !b) return false;
    return a === b || b.includes(a) || a.includes(b);
  }

  function getTagPriority(label, priorityTags = ["${DEFAULT_DROPS_TAG}"]) {
    const normalized = normalizeText(label);
    if (!normalized) return priorityTags.length + 2;

    for (let i = 0; i < priorityTags.length; i++) {
      if (normalizeText(priorityTags[i]) === normalized) return i;
    }
    if (isDropsEnabledTag(label, [], { strictTagElement: true })) {
      return priorityTags.length;
    }
    return priorityTags.length + 1;
  }

  global.DropGuardMatcher = {
    CANONICAL_DROPS_TAG_ID,
    BUILT_IN_TAGS,
    isDropsEnabledTag,
    getTagPriority,
    normalizeGameName,
    slugifyGameName,
    gameMatches,
  };
})(typeof globalThis !== "undefined" ? globalThis : window);
`;

  const background = `// DropGuard Manifest V3 Service Worker
// Coordinates per-tab game locks, raid/game-change recovery, 20-minute keep-alive
// refreshes, auto-claim sweeps, unlinked-account handling, and hourly drop checkups.

const DEFAULT_CONFIG = ${defaultConfigJson};

const STORAGE_KEYS = {
  CONFIG: "dropguard_config",
  USER_SETTINGS: "dropguard_user_settings",
  CONFIG_SYNC_BACKUP: "dropguard_config_backup",
  TABS: "dropguard_locked_tabs",
  STARTUP_LOCK_SNAPSHOT: "dropguard_startup_locks",
  INVENTORY: "dropguard_inventory_state",
  NOTIFIED_UNLINKED: "dropguard_notified_unlinked",
  NOTIFIED_EXPIRING: "dropguard_notified_expiring",
  HISTORY: "dropguard_history",
  CLAIM_LEDGER: "dropguard_claim_ledger",
  CLAIM_LEDGER_VERSION: "dropguard_claim_ledger_version",
  INVENTORY_TAB_ID: "dropguard_inventory_tab_id",
  DETECTED_USERNAME: "dropguard_detected_username",
  STATS: "dropguard_stats",
  CAMPAIGNS: "dropguard_campaigns_state",
  NO_DROPS_CACHE: "dropguard_no_drops_cache",
  UPDATE_STATE: "dropguard_update_state",
  NOTIFIED_UPDATE_VERSION: "dropguard_notified_update_version",
};

const CLAIM_LOCK_TTL_MS = 45000;
const CLAIM_COOLDOWN_MS = 30000;
const MAX_CLAIM_ATTEMPTS = 3;
const CLAIM_RETRY_RECOVERY_MS = 15 * 60 * 1000;
const CLAIM_LEDGER_SCHEMA_VERSION = 3;
const MAX_LEDGER_ENTRIES = 300;
const CLAIM_LEDGER_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;
const AUTO_OPEN_INVENTORY_COOLDOWN_MS = 30 * 60 * 1000;
const INVENTORY_SWEEP_COOLDOWN_MS = 60 * 1000;
const REDIRECT_COOLDOWN_MS = 60 * 1000;
const REDIRECT_BURST_LIMIT = 6;
const REDIRECT_BURST_WINDOW_MS = 10 * 60 * 1000;
const REDIRECT_BACKOFF_MS = 5 * 60 * 1000;
const MIN_REFRESH_INTERVAL_MIN = 20;
const MIN_CHECKUP_INTERVAL_MIN = 60;
const MIN_INVENTORY_SWEEP_MIN = 5;
const MAX_NO_160P_ATTEMPTS = 6;
const MAX_NON_AFFILIATE_ATTEMPTS = 8;
const ROTATION_LAUNCH_COOLDOWN_MS = 60 * 1000;
const MAX_STATS_GAMES = 60;
const CAMPAIGNS_FRESH_MS = 6 * 60 * 60 * 1000;
const UPDATE_CHECK_COOLDOWN_MS = 12 * 60 * 60 * 1000;

// In-memory guards prevent duplicate claim attempts, duplicate inventory tabs, and rapid Twitch reloads
const inFlightClaimLocks = new Map();
const notificationTabMap = new Map();
const tabRedirectHistory = new Map();
const pendingInventoryWakeTabIds = new Map();
const notifiedAutoplayTabs = new Map();
let claimLedgerMigrated = false;
let isOpeningInventoryTab = false;
let isRestoringStartupTabs = false;
let lastInventoryAutoOpenAt = 0;
let lastInventorySweepAt = 0;
let lastRotationLaunchAt = 0;
let lastDropClaimedAt = 0;

const REFRESH_ALARM_PREFIX = "dg-refresh-";
const CHECKUP_ALARM_PREFIX = "dg-checkup-";
const INVENTORY_SWEEP_ALARM = "dg-inventory-sweep";
const UPDATE_CHECK_ALARM = "dg-update-check";

function clampConfigTimers(cfg) {
  return {
    ...cfg,
    refreshIntervalMin: Math.max(MIN_REFRESH_INTERVAL_MIN, Number(cfg.refreshIntervalMin) || MIN_REFRESH_INTERVAL_MIN),
    checkupIntervalMin: Math.max(MIN_CHECKUP_INTERVAL_MIN, Number(cfg.checkupIntervalMin) || MIN_CHECKUP_INTERVAL_MIN),
    claimSweepIntervalMin: Math.max(MIN_INVENTORY_SWEEP_MIN, Number(cfg.claimSweepIntervalMin) || MIN_INVENTORY_SWEEP_MIN),
  };
}

function migrateLegacyCustomTags(tags) {
  if (!Array.isArray(tags) || tags.length === 0) {
    return [...DEFAULT_CONFIG.customDropsTags];
  }
  const sig = tags.map((t) => String(t).trim().toLowerCase()).join("|");
  if (sig === "dropsaktiverat|dropsaktiviert|dropsaktiveirt") {
    return [...DEFAULT_CONFIG.customDropsTags];
  }
  return tags;
}

async function readConfigBackupFromSync() {
  try {
    if (!chrome.storage?.sync) return null;
    const res = await chrome.storage.sync.get(STORAGE_KEYS.CONFIG_SYNC_BACKUP);
    const payload = res[STORAGE_KEYS.CONFIG_SYNC_BACKUP];
    if (payload && typeof payload === "object" && payload.config && typeof payload.config === "object") {
      return payload;
    }
  } catch {
    // Sync storage may be disabled by browser policy
  }
  return null;
}

async function saveConfigBackupToSync(configObj) {
  try {
    if (!chrome.storage?.sync || !configObj || typeof configObj !== "object") return;
    const payload = { config: configObj, updatedAt: Date.now() };
    if (JSON.stringify(payload).length <= 7500) {
      await chrome.storage.sync.set({ [STORAGE_KEYS.CONFIG_SYNC_BACKUP]: payload });
    }
  } catch {
    // Ignore sync quota or policy errors
  }
}

async function persistUserConfig(fullConfig, userPatch = {}) {
  const existingRes = await chrome.storage.local.get(STORAGE_KEYS.USER_SETTINGS);
  const existingOverrides = existingRes[STORAGE_KEYS.USER_SETTINGS] || {};
  const nextOverrides = { ...existingOverrides, ...userPatch };
  const clamped = clampConfigTimers({ ...DEFAULT_CONFIG, ...fullConfig, ...nextOverrides });
  await chrome.storage.local.set({
    [STORAGE_KEYS.CONFIG]: clamped,
    [STORAGE_KEYS.USER_SETTINGS]: nextOverrides,
  });
  await saveConfigBackupToSync(nextOverrides);
  return clamped;
}

async function getConfig() {
  const res = await chrome.storage.local.get([STORAGE_KEYS.CONFIG, STORAGE_KEYS.USER_SETTINGS]);
  let stored = res[STORAGE_KEYS.CONFIG];
  let userOverrides = res[STORAGE_KEYS.USER_SETTINGS];

  // If local storage was wiped (e.g. fresh reinstall), restore manually saved settings from Chrome sync backup
  if ((!stored || Object.keys(stored).length === 0) && (!userOverrides || Object.keys(userOverrides).length === 0)) {
    const backup = await readConfigBackupFromSync();
    if (backup?.config) {
      stored = { ...backup.config };
      userOverrides = { ...backup.config };
      await chrome.storage.local.set({
        [STORAGE_KEYS.CONFIG]: clampConfigTimers({ ...DEFAULT_CONFIG, ...stored }),
        [STORAGE_KEYS.USER_SETTINGS]: userOverrides,
      });
    }
  }

  stored = stored && typeof stored === "object" ? stored : {};
  userOverrides = userOverrides && typeof userOverrides === "object" ? userOverrides : {};

  const hasExplicitCustomTags = Object.prototype.hasOwnProperty.call(userOverrides, "customDropsTags");
  const merged = { ...DEFAULT_CONFIG, ...stored, ...userOverrides };
  const nextCustom = hasExplicitCustomTags ? merged.customDropsTags : migrateLegacyCustomTags(merged.customDropsTags);
  const migrated =
    !hasExplicitCustomTags &&
    Array.isArray(stored.customDropsTags) &&
    stored.customDropsTags.map((t) => String(t).trim().toLowerCase()).join("|") ===
      "dropsaktiverat|dropsaktiviert|dropsaktiveirt";
  const cfg = clampConfigTimers({ ...merged, customDropsTags: nextCustom });
  if (migrated) {
    await chrome.storage.local.set({ [STORAGE_KEYS.CONFIG]: cfg });
  }
  return cfg;
}

async function getLockedTabs() {
  const res = await chrome.storage.local.get(STORAGE_KEYS.TABS);
  return res[STORAGE_KEYS.TABS] || {};
}

function startupLockKey(lock) {
  const slug = String(lock?.categorySlug || "").trim().toLowerCase();
  if (slug) return slug;
  return normGameName(lock?.gameName || "");
}

async function getStartupLockSnapshot() {
  const res = await chrome.storage.local.get(STORAGE_KEYS.STARTUP_LOCK_SNAPSHOT);
  const raw = res[STORAGE_KEYS.STARTUP_LOCK_SNAPSHOT];
  return raw && typeof raw === "object" ? raw : {};
}

async function upsertStartupLockSnapshots(locksList) {
  if (!Array.isArray(locksList) || locksList.length === 0) return;
  const snap = await getStartupLockSnapshot();
  let changed = false;
  for (const lock of locksList) {
    if (!lock || !lock.gameName) continue;
    const key = startupLockKey(lock);
    if (!key) continue;
    snap[key] = { ...lock, savedAt: Date.now() };
    changed = true;
  }
  if (changed) {
    await chrome.storage.local.set({ [STORAGE_KEYS.STARTUP_LOCK_SNAPSHOT]: snap });
  }
}

async function removeStartupLockSnapshot(lock) {
  if (!lock) return;
  const key = startupLockKey(lock);
  if (!key) return;
  const snap = await getStartupLockSnapshot();
  if (snap[key]) {
    delete snap[key];
    await chrome.storage.local.set({ [STORAGE_KEYS.STARTUP_LOCK_SNAPSHOT]: snap });
  }
}

async function replaceStartupLockSnapshotFromTabs(tabs) {
  const nextSnap = {};
  for (const lock of Object.values(tabs || {})) {
    if (!lock || !lock.gameName) continue;
    const key = startupLockKey(lock);
    if (!key) continue;
    nextSnap[key] = { ...lock, savedAt: Date.now() };
  }
  await chrome.storage.local.set({ [STORAGE_KEYS.STARTUP_LOCK_SNAPSHOT]: nextSnap });
}

async function updateToolbarBadge() {
  if (!chrome.action?.setBadgeText) return;
  try {
    const [config, lockedTabs, invRes] = await Promise.all([
      getConfig(),
      getLockedTabs(),
      chrome.storage.local.get(STORAGE_KEYS.INVENTORY),
    ]);
    const invState = invRes[STORAGE_KEYS.INVENTORY] || {};
    const lockedList = Object.values(lockedTabs || {}).filter(Boolean);
    const watchingTabs = lockedList.filter((t) => t.status !== "paused_complete");
    const pausedTabs = lockedList.filter((t) => t.status === "paused_complete");
    const quietParkNow =
      (isWithinQuietHours(config) && config.quietHoursMode === "park_tabs") ||
      (watchingTabs.length === 0 && pausedTabs.some((t) => t.quietHoursPaused));
    const linkCount = Array.isArray(invState.linkRequired) ? invState.linkRequired.length : 0;
    const expiringCount =
      config.expirationAlertsEnabled !== false && Array.isArray(invState.expiringSoon)
        ? invState.expiringSoon.length
        : 0;
    const autoplayBlockedCount = watchingTabs.filter((t) => Boolean(t.autoplayBlocked)).length;
    const needsAttention = linkCount > 0 || expiringCount > 0 || autoplayBlockedCount > 0;

    let badgeText = "";
    let badgeColor = "#7c3aed";
    let title = "DropGuard for Twitch";

    if (needsAttention) {
      badgeText = watchingTabs.length > 0 ? \`\${String(watchingTabs.length).slice(0, 3)}!\` : "!";
      badgeColor = "#d97706";
      const reasons = [];
      if (autoplayBlockedCount > 0) reasons.push(\`\${autoplayBlockedCount} autoplay blocked\`);
      if (linkCount > 0) reasons.push(\`\${linkCount} account link needed\`);
      if (expiringCount > 0) reasons.push(\`\${expiringCount} ending soon\`);
      title = \`DropGuard · Attention: \${reasons.join(", ")}\`;
    } else if (watchingTabs.length === 0 && quietParkNow) {
      badgeText = "Zz";
      badgeColor = "#475569";
      title = "DropGuard · Quiet Hours (tabs parked)";
    } else if (watchingTabs.length > 0) {
      badgeText = String(watchingTabs.length).slice(0, 4);
      badgeColor = "#7c3aed";
      title = \`DropGuard · Watching \${watchingTabs.length} game\${watchingTabs.length === 1 ? "" : "s"}\`;
    } else if (pausedTabs.length > 0) {
      badgeText = "";
      title = \`DropGuard · All \${pausedTabs.length} tab\${pausedTabs.length === 1 ? "" : "s"} paused\`;
    }

    await Promise.all([
      chrome.action.setBadgeText({ text: badgeText }),
      chrome.action.setBadgeBackgroundColor({ color: badgeColor }),
      chrome.action.setTitle ? chrome.action.setTitle({ title }) : Promise.resolve(),
    ]);
  } catch {
    // Ignore badge errors during startup or service worker teardown
  }
}

async function saveLockedTabs(tabs) {
  await chrome.storage.local.set({ [STORAGE_KEYS.TABS]: tabs });
  if (!isRestoringStartupTabs && tabs && Object.keys(tabs).length > 0) {
    await upsertStartupLockSnapshots(Object.values(tabs));
  }
  await updateToolbarBadge();
}

function normGameName(v) {
  return String(v || "")
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function gameMatchesEntry(targetGame, targetSlug, entry) {
  const tNorm = normGameName(targetGame);
  const tSlug = normGameName(targetSlug || targetGame);
  const eNorm = normGameName(entry?.gameName || "");
  const eSlug = normGameName(entry?.categorySlug || entry?.gameName || "");
  return Boolean(
    (eNorm && tNorm && (eNorm === tNorm || eNorm.includes(tNorm) || tNorm.includes(eNorm))) ||
      (eSlug && tSlug && (eSlug === tSlug || eSlug.includes(tSlug) || tSlug.includes(eSlug)))
  );
}

async function getCampaignsState() {
  const res = await chrome.storage.local.get(STORAGE_KEYS.CAMPAIGNS);
  return res[STORAGE_KEYS.CAMPAIGNS] || null;
}

async function getInventoryState() {
  const res = await chrome.storage.local.get(STORAGE_KEYS.INVENTORY);
  return res[STORAGE_KEYS.INVENTORY] || null;
}

function isGameConfirmedActiveCampaign(gameName, categorySlug, campaignsState, invState) {
  const now = Date.now();
  if (
    campaignsState?.parsed &&
    Array.isArray(campaignsState.openGames) &&
    now - Number(campaignsState.scannedAt || 0) <= CAMPAIGNS_FRESH_MS &&
    campaignsState.openGames.some((g) => gameMatchesEntry(gameName, categorySlug, g))
  ) {
    return true;
  }
  if (
    Array.isArray(invState?.byGame) &&
    invState.byGame.some(
      (g) =>
        gameMatchesEntry(gameName, categorySlug, g) &&
        ((g.inProgressCount || 0) > 0 || (g.readyToClaimCount || 0) > 0)
    )
  ) {
    return true;
  }
  return false;
}

function isGameVerifiedNoCampaign(gameName, categorySlug, campaignsState, invState) {
  const now = Date.now();
  // Collapsed campaign accordions can hide category links, though scanOpenCampaignsPage reads accordion headers too.
  // Only block verification if accordions are collapsed AND fewer than 5 open games were parsed (partial hydration).
  if (
    !campaignsState?.parsed ||
    !Array.isArray(campaignsState.openGames) ||
    campaignsState.openGames.length < 3 ||
    (campaignsState?.hasCollapsedAccordions && campaignsState.openGames.length < 5) ||
    now - Number(campaignsState.scannedAt || 0) > CAMPAIGNS_FRESH_MS
  ) {
    return false;
  }
  if (campaignsState.openGames.some((g) => gameMatchesEntry(gameName, categorySlug, g))) {
    return false;
  }
  if (
    Array.isArray(invState?.byGame) &&
    invState.byGame.some(
      (g) =>
        gameMatchesEntry(gameName, categorySlug, g) &&
        ((g.inProgressCount || 0) > 0 || (g.readyToClaimCount || 0) > 0)
    )
  ) {
    return false;
  }
  return true;
}

function getNoDropsTtlMs(config) {
  const mins = Math.max(MIN_CHECKUP_INTERVAL_MIN, Number(config?.checkupIntervalMin) || MIN_CHECKUP_INTERVAL_MIN);
  return mins * 60 * 1000;
}

async function getNoDropsCache() {
  const res = await chrome.storage.local.get(STORAGE_KEYS.NO_DROPS_CACHE);
  const raw = res[STORAGE_KEYS.NO_DROPS_CACHE];
  return raw && typeof raw === "object" ? raw : {};
}

async function recordGameNoDrops(gameName, categorySlug, reason, config) {
  const key = slugifyGame(categorySlug || gameName) || normGameName(gameName);
  if (!key) return;
  const cache = await getNoDropsCache();
  const ttlMs = getNoDropsTtlMs(config);
  const now = Date.now();
  const next = {};
  for (const [k, v] of Object.entries(cache)) {
    if (v && Number(v.expiresAt || 0) > now) {
      next[k] = v;
    }
  }
  next[key] = {
    gameName: gameName || key,
    categorySlug: categorySlug || key,
    recordedAt: now,
    expiresAt: now + ttlMs,
    reason: String(reason || "No active Drops found"),
  };
  await chrome.storage.local.set({ [STORAGE_KEYS.NO_DROPS_CACHE]: next });
}

async function clearGameFromNoDropsCache(gameName, categorySlug) {
  const cache = await getNoDropsCache();
  const keys = Object.keys(cache);
  if (keys.length === 0) return;
  let changed = false;
  for (const k of keys) {
    const entry = cache[k];
    if (entry && gameMatchesEntry(gameName, categorySlug, entry)) {
      delete cache[k];
      changed = true;
    }
  }
  if (changed) {
    await chrome.storage.local.set({ [STORAGE_KEYS.NO_DROPS_CACHE]: cache });
  }
}

function isGameInNoDropsCache(gameName, categorySlug, cache, config) {
  if (!cache || typeof cache !== "object") return false;
  const now = Date.now();
  const ttlMs = getNoDropsTtlMs(config);
  for (const entry of Object.values(cache)) {
    if (!entry) continue;
    const expiresAt = Number(entry.expiresAt) || Number(entry.recordedAt || 0) + ttlMs;
    if (expiresAt <= now) continue;
    if (gameMatchesEntry(gameName, categorySlug, entry)) {
      return true;
    }
  }
  return false;
}

async function pokeOpenCampaignsTabs() {
  try {
    const twitchTabs = await chrome.tabs.query({ url: "https://www.twitch.tv/*" }).catch(() => []);
    for (const t of twitchTabs) {
      const raw = String(t?.url || t?.pendingUrl || "");
      if (t?.id && !t.discarded && /^https:\\/\\/www\\.twitch\\.tv\\/(?:[a-z]{2}(?:-[a-z]{2})?\\/)?drops\\/campaigns\\b/i.test(raw)) {
        chrome.tabs.sendMessage(t.id, { type: "DROPGUARD_SCAN_CAMPAIGNS" }).catch(() => {});
      }
    }
  } catch {
    // Ignore tab query errors
  }
}

async function parkTabNoActiveDrops(targetTabId, lock, reason, notifTitle) {
  const tabs = await getLockedTabs();
  const current = tabs[targetTabId] || lock;
  if (!current) return null;
  const updated = {
    ...current,
    status: "paused_complete",
    manualPaused: false,
    autoplayBlocked: false,
    channel: "",
    lastWatchTickAt: null,
    streamStartedAt: null,
    currentStreamWatchMin: 0,
    officialDropsSignalConfirmed: false,
    lastReason: reason,
  };
  tabs[targetTabId] = updated;
  await saveLockedTabs(tabs);
  await scheduleAlarmsForTab(targetTabId, updated);
  await applyTabGuardFlags(targetTabId, updated);
  await parkTabOnCategoryPage(targetTabId, updated);
  await pushHistory({
    kind: "paused",
    gameName: updated.gameName,
    message: reason,
  });
  await notifyUser(notifTitle || \`No active Drops — \${updated.gameName}\`, reason);
  return updated;
}

async function handleNoActiveDropsForTab(targetTabId, lock, reason, notifTitle, config) {
  const cfg = config || (await getConfig());
  const tabs = await getLockedTabs();
  const current = tabs[targetTabId] || lock;
  if (!current) return { action: "IGNORED" };

  if (cfg.verifyActiveDropsCampaigns !== false) {
    await recordGameNoDrops(current.gameName, current.categorySlug, reason, cfg);
  }

  // If this tab was opened speculatively by the Rotation Queue and verified to have zero active Drops,
  // auto-close the empty tab cleanly instead of leaving a dead category tab open.
  if (
    current.openedByQueue &&
    !current.manualUnpaused &&
    !current.seenInInventory &&
    !current.officialDropsSignalConfirmed
  ) {
    delete tabs[targetTabId];
    await saveLockedTabs(tabs);
    await removeStartupLockSnapshot(current);
    await clearAlarmsForTab(targetTabId);
    notifiedAutoplayTabs.delete(targetTabId);
    try {
      await chrome.tabs.remove(targetTabId);
    } catch {
      // Tab may already be closed
    }
    const minsCached = Math.max(MIN_CHECKUP_INTERVAL_MIN, Number(cfg.checkupIntervalMin) || MIN_CHECKUP_INTERVAL_MIN);
    const closeMsg = \`Closed queue tab for \${current.gameName} — no active Drops found (skipping for \${minsCached}m).\`;
    await pushHistory({
      kind: "paused",
      gameName: current.gameName,
      message: closeMsg,
    });
    await notifyUser(notifTitle || \`Queue skipped — \${current.gameName}\`, closeMsg);
    return { action: "CLOSED_QUEUE_TAB" };
  }

  const parked = await parkTabNoActiveDrops(targetTabId, current, reason, notifTitle);
  return { action: "PARKED", lock: parked };
}

async function getNotifiedUnlinked() {
  const res = await chrome.storage.local.get(STORAGE_KEYS.NOTIFIED_UNLINKED);
  return res[STORAGE_KEYS.NOTIFIED_UNLINKED] || {};
}

async function getNotifiedExpiring() {
  const res = await chrome.storage.local.get(STORAGE_KEYS.NOTIFIED_EXPIRING);
  return res[STORAGE_KEYS.NOTIFIED_EXPIRING] || {};
}

function isLegacyGenericDropKey(dropKey) {
  const key = String(dropKey || "").trim().toLowerCase();
  if (!key) return true;
  return (
    key === "unknown-game::twitch-drop" ||
    key === "unknown-game::drop" ||
    key === "game::drop" ||
    key.startsWith("unknown-game::") ||
    key.endsWith("::twitch-drop")
  );
}

async function migrateClaimLedgerIfNeeded() {
  if (claimLedgerMigrated) return;
  const res = await chrome.storage.local.get([
    STORAGE_KEYS.CLAIM_LEDGER,
    STORAGE_KEYS.CLAIM_LEDGER_VERSION,
  ]);
  const currentSchema = Number(res[STORAGE_KEYS.CLAIM_LEDGER_VERSION] || 0);
  if (currentSchema >= CLAIM_LEDGER_SCHEMA_VERSION) {
    claimLedgerMigrated = true;
    return;
  }

  const rawLedger = res[STORAGE_KEYS.CLAIM_LEDGER] || {};
  const cleaned = {};
  for (const [key, entry] of Object.entries(rawLedger)) {
    if (!entry || isLegacyGenericDropKey(key)) continue;
    if (entry.status === "unclaimable" && !entry.permanentFailure) continue;
    cleaned[key] = entry;
  }

  await chrome.storage.local.set({
    [STORAGE_KEYS.CLAIM_LEDGER]: cleaned,
    [STORAGE_KEYS.CLAIM_LEDGER_VERSION]: CLAIM_LEDGER_SCHEMA_VERSION,
  });
  claimLedgerMigrated = true;
}

async function getClaimLedger() {
  await migrateClaimLedgerIfNeeded();
  const res = await chrome.storage.local.get(STORAGE_KEYS.CLAIM_LEDGER);
  return res[STORAGE_KEYS.CLAIM_LEDGER] || {};
}

async function saveClaimLedger(ledger) {
  const now = Date.now();
  const kept = Object.entries(ledger || {})
    .filter(([, entry]) => {
      if (!entry) return false;
      const ts = entry.confirmedAt || entry.lastAttemptAt || 0;
      return now - ts < CLAIM_LEDGER_RETENTION_MS;
    })
    .sort((a, b) => (b[1].lastAttemptAt || 0) - (a[1].lastAttemptAt || 0))
    .slice(0, MAX_LEDGER_ENTRIES);
  await chrome.storage.local.set({ [STORAGE_KEYS.CLAIM_LEDGER]: Object.fromEntries(kept) });
}

function getActiveClaimLock(dropKey) {
  const lock = inFlightClaimLocks.get(dropKey);
  if (!lock) return null;
  if (Date.now() > lock.expiresAt) {
    inFlightClaimLocks.delete(dropKey);
    return null;
  }
  return lock;
}

async function pushHistory(entry) {
  const res = await chrome.storage.local.get(STORAGE_KEYS.HISTORY);
  const current = Array.isArray(res[STORAGE_KEYS.HISTORY]) ? res[STORAGE_KEYS.HISTORY] : [];
  current.unshift({
    id: crypto.randomUUID(),
    at: new Date().toISOString(),
    ...entry,
  });
  await chrome.storage.local.set({ [STORAGE_KEYS.HISTORY]: current.slice(0, 60) });
}

function createEmptyStats() {
  return {
    dropsClaimed: 0,
    channelPointsClaimed: 0,
    redirectsRecovered: 0,
    totalWatchMinutes: 0,
    byGame: {},
    updatedAt: 0,
  };
}

async function getStats() {
  const res = await chrome.storage.local.get(STORAGE_KEYS.STATS);
  const raw = res[STORAGE_KEYS.STATS];
  if (!raw || typeof raw !== "object") return createEmptyStats();
  return {
    dropsClaimed: Math.max(0, Number(raw.dropsClaimed) || 0),
    channelPointsClaimed: Math.max(0, Number(raw.channelPointsClaimed) || 0),
    redirectsRecovered: Math.max(0, Number(raw.redirectsRecovered) || 0),
    totalWatchMinutes: Math.max(0, Number(raw.totalWatchMinutes) || 0),
    byGame: raw.byGame && typeof raw.byGame === "object" ? raw.byGame : {},
    updatedAt: Number(raw.updatedAt) || 0,
  };
}

async function recordStatsEvent(gameName, delta = {}) {
  const key = String(gameName || "Unknown").trim().slice(0, 64) || "Unknown";
  const stats = await getStats();
  const dDrops = Math.max(0, Number(delta.dropsClaimed) || 0);
  const dPoints = Math.max(0, Number(delta.channelPointsClaimed) || 0);
  const dRedirects = Math.max(0, Number(delta.redirectsRecovered) || 0);
  const dWatch = Math.max(0, Number(delta.watchMinutes) || 0);
  if (!dDrops && !dPoints && !dRedirects && !dWatch) return stats;

  stats.dropsClaimed += dDrops;
  stats.channelPointsClaimed += dPoints;
  stats.redirectsRecovered += dRedirects;
  stats.totalWatchMinutes += dWatch;
  stats.updatedAt = Date.now();

  const prev = stats.byGame[key] || {
    dropsClaimed: 0,
    channelPointsClaimed: 0,
    redirectsRecovered: 0,
    watchMinutes: 0,
  };
  stats.byGame[key] = {
    dropsClaimed: (Number(prev.dropsClaimed) || 0) + dDrops,
    channelPointsClaimed: (Number(prev.channelPointsClaimed) || 0) + dPoints,
    redirectsRecovered: (Number(prev.redirectsRecovered) || 0) + dRedirects,
    watchMinutes: (Number(prev.watchMinutes) || 0) + dWatch,
  };

  const keys = Object.keys(stats.byGame);
  if (keys.length > MAX_STATS_GAMES) {
    const sorted = keys.sort((a, b) => {
      const sa = stats.byGame[a];
      const sb = stats.byGame[b];
      const scoreA = (sa.watchMinutes || 0) + (sa.dropsClaimed || 0) * 60 + (sa.channelPointsClaimed || 0);
      const scoreB = (sb.watchMinutes || 0) + (sb.dropsClaimed || 0) * 60 + (sb.channelPointsClaimed || 0);
      return scoreB - scoreA;
    });
    stats.byGame = Object.fromEntries(sorted.slice(0, MAX_STATS_GAMES).map((k) => [k, stats.byGame[k]]));
  }

  await chrome.storage.local.set({ [STORAGE_KEYS.STATS]: stats });
  return stats;
}

function parseTimeToMinutes(raw) {
  const m = /^(\\d{1,2}):(\\d{2})$/.exec(String(raw || "").trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (!Number.isInteger(h) || !Number.isInteger(min) || h < 0 || h > 23 || min < 0 || min > 59) {
    return null;
  }
  return h * 60 + min;
}

function isWithinQuietHours(config, nowDate = new Date()) {
  if (!config || !config.quietHoursEnabled) return false;
  const startMin = parseTimeToMinutes(config.quietHoursStart);
  const endMin = parseTimeToMinutes(config.quietHoursEnd);
  if (startMin === null || endMin === null || startMin === endMin) return false;
  const curMin = nowDate.getHours() * 60 + nowDate.getMinutes();
  if (startMin < endMin) {
    return curMin >= startMin && curMin < endMin;
  }
  // Overnight window, e.g. 23:00 -> 07:00
  return curMin >= startMin || curMin < endMin;
}

async function notifyUser(title, message) {
  const config = await getConfig();
  if (!config.notificationsEnabled) return;
  if (isWithinQuietHours(config)) return;
  chrome.notifications.create({
    type: "basic",
    iconUrl: "icons/icon128.png",
    title,
    message,
    priority: 1,
  });
}

function normalizeGithubRepo(raw) {
  let text = String(raw || "").trim();
  if (!text) return null;
  text = text
    .replace(/^https?:\\/\\/(?:www\\.)?github\\.com\\//i, "")
    .replace(/^\\/+|\\/+$/g, "")
    .replace(/\\.git$/i, "")
    .replace(/^\\/+|\\/+$/g, "");
  const match = /^([A-Za-z0-9_.-]{1,64})\\/([A-Za-z0-9_.-]{1,100})$/.exec(text);
  if (!match) return null;
  return { owner: match[1], repo: match[2], slug: match[1] + "/" + match[2] };
}

function compareSemver(remoteVer, localVer) {
  const parse = (v) => {
    const m = /^v?(\\d+)\\.(\\d+)\\.(\\d+)/i.exec(String(v || "").trim());
    if (!m) return null;
    return [Number(m[1]), Number(m[2]), Number(m[3])];
  };
  const a = parse(remoteVer);
  const b = parse(localVer);
  if (!a || !b) return 0;
  for (let i = 0; i < 3; i += 1) {
    if (a[i] > b[i]) return 1;
    if (a[i] < b[i]) return -1;
  }
  return 0;
}

async function getUpdateState() {
  const res = await chrome.storage.local.get(STORAGE_KEYS.UPDATE_STATE);
  const currentVersion = chrome.runtime.getManifest().version || "1.6.5";
  const raw = res[STORAGE_KEYS.UPDATE_STATE];
  if (!raw || typeof raw !== "object") {
    return {
      status: "idle",
      repo: "Amelek13/DropGuard",
      currentVersion,
      checkedAt: 0,
    };
  }
  const latestVersion = raw.latestVersion ? String(raw.latestVersion) : undefined;
  let status = raw.status || "idle";
  if (latestVersion && status !== "error") {
    status = compareSemver(latestVersion, currentVersion) > 0 ? "update_available" : "up_to_date";
  }
  return {
    ...raw,
    currentVersion,
    status,
  };
}

async function checkForExtensionUpdates({ force = false, notify = true } = {}) {
  const config = await getConfig();
  const currentVersion = chrome.runtime.getManifest().version || "1.6.5";
  if (!force && config.updateCheckEnabled === false) {
    return await getUpdateState();
  }

  const parsed = normalizeGithubRepo(config.updateCheckRepo);
  if (!parsed) {
    const invalidState = {
      status: "error",
      repo: String(config.updateCheckRepo || ""),
      currentVersion,
      checkedAt: Date.now(),
      error: "Set GitHub repo as owner/repo in Settings.",
    };
    await chrome.storage.local.set({ [STORAGE_KEYS.UPDATE_STATE]: invalidState });
    return invalidState;
  }

  const existing = await getUpdateState();
  if (
    !force &&
    existing &&
    existing.repo === parsed.slug &&
    existing.status !== "error" &&
    existing.checkedAt &&
    Date.now() - existing.checkedAt < UPDATE_CHECK_COOLDOWN_MS
  ) {
    return existing;
  }

  const apiUrl = "https://api.github.com/repos/" + parsed.owner + "/" + parsed.repo + "/releases/latest";
  try {
    const res = await fetch(apiUrl, {
      headers: { Accept: "application/vnd.github+json" },
      cache: "no-store",
    });

    if (!res.ok) {
      const errorMsg =
        res.status === 404
          ? "No published GitHub release found for " + parsed.slug + "."
          : res.status === 403 || res.status === 429
          ? "GitHub API rate limit reached — try again later."
          : "GitHub returned HTTP " + res.status + ".";
      const errState = {
        status: "error",
        repo: parsed.slug,
        currentVersion,
        checkedAt: Date.now(),
        error: errorMsg,
      };
      await chrome.storage.local.set({ [STORAGE_KEYS.UPDATE_STATE]: errState });
      return errState;
    }

    const data = await res.json();
    const rawTag = String(data?.tag_name || data?.name || "").trim();
    const latestVersion = rawTag.replace(/^v/i, "");
    const releaseUrl =
      typeof data?.html_url === "string" && /^https:\\/\\//i.test(data.html_url)
        ? data.html_url
        : "https://github.com/" + parsed.slug + "/releases/latest";
    const assets = Array.isArray(data?.assets) ? data.assets : [];
    const zipAsset = assets.find(
      (a) =>
        typeof a?.name === "string" &&
        /\\.zip$/i.test(a.name) &&
        typeof a?.browser_download_url === "string" &&
        /^https:\\/\\//i.test(a.browser_download_url)
    );
    const downloadUrl =
      zipAsset?.browser_download_url ||
      (typeof data?.zipball_url === "string" && /^https:\\/\\//i.test(data.zipball_url)
        ? data.zipball_url
        : releaseUrl);

    const isNewer = Boolean(latestVersion) && compareSemver(latestVersion, currentVersion) > 0;
    const nextState = {
      status: isNewer ? "update_available" : "up_to_date",
      repo: parsed.slug,
      currentVersion,
      latestVersion: latestVersion || currentVersion,
      releaseUrl,
      downloadUrl,
      releaseNotes: String(data?.body || "").trim().slice(0, 1200),
      publishedAt: typeof data?.published_at === "string" ? data.published_at : "",
      checkedAt: Date.now(),
    };

    await chrome.storage.local.set({ [STORAGE_KEYS.UPDATE_STATE]: nextState });

    if (notify && isNewer && config.updateNotifyDesktop !== false) {
      const notifiedRes = await chrome.storage.local.get(STORAGE_KEYS.NOTIFIED_UPDATE_VERSION);
      if (notifiedRes[STORAGE_KEYS.NOTIFIED_UPDATE_VERSION] !== nextState.latestVersion) {
        await chrome.storage.local.set({
          [STORAGE_KEYS.NOTIFIED_UPDATE_VERSION]: nextState.latestVersion,
        });
        await notifyUser(
          "DropGuard v" + nextState.latestVersion + " available",
          "Update posted on " + parsed.slug + ". Download the .zip release and reload DropGuard in chrome://extensions."
        );
        await pushHistory({
          kind: "resumed",
          gameName: "DropGuard",
          message: "New release v" + nextState.latestVersion + " found on GitHub (" + parsed.slug + ").",
        });
      }
    }

    return nextState;
  } catch {
    const netErr = {
      status: "error",
      repo: parsed.slug,
      currentVersion,
      checkedAt: Date.now(),
      error: "Network error checking GitHub Releases.",
    };
    await chrome.storage.local.set({ [STORAGE_KEYS.UPDATE_STATE]: netErr });
    return netErr;
  }
}

function slugifyGame(gameName) {
  return String(gameName || "")
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9\\s-]+/g, " ")
    .trim()
    .replace(/\\s+/g, "-");
}

function directoryUrlForGame(gameName, explicitSlug, preferFewestViewers = false) {
  const slug = encodeURIComponent((explicitSlug || slugifyGame(gameName)).toLowerCase());
  const sortParam = preferFewestViewers ? "&sort=VIEWER_COUNT_ASC" : "";
  return \`https://www.twitch.tv/directory/category/\${slug}?filter=drops\${sortParam}\`;
}

async function scheduleAlarmsForTab(tabId, lock, options = {}) {
  const { onlyIfChanged = false } = options;
  const config = await getConfig();
  const refreshName = REFRESH_ALARM_PREFIX + tabId;
  const checkupName = CHECKUP_ALARM_PREFIX + tabId;

  if (onlyIfChanged) {
    const targetAlarmName =
      lock.status === "watching"
        ? refreshName
        : lock.status === "paused_complete" && !lock.manualPaused
          ? checkupName
          : "";
    if (targetAlarmName) {
      const existing = await chrome.alarms.get(targetAlarmName);
      if (existing) return;
    }
  }

  await chrome.alarms.clear(refreshName);
  await chrome.alarms.clear(checkupName);

  // Add slight jitter so multiple locked tabs never reload Twitch at the exact same second
  const jitterMin = Math.random() * 2;

  if (lock.status === "watching") {
    const refreshMin = Math.max(MIN_REFRESH_INTERVAL_MIN, Number(config.refreshIntervalMin) || 20);
    chrome.alarms.create(refreshName, {
      delayInMinutes: refreshMin + jitterMin,
      periodInMinutes: refreshMin,
    });
  } else if (lock.status === "paused_complete" && !lock.manualPaused) {
    const checkupMin = Math.max(MIN_CHECKUP_INTERVAL_MIN, Number(config.checkupIntervalMin) || 60);
    chrome.alarms.create(checkupName, {
      delayInMinutes: checkupMin + jitterMin,
      periodInMinutes: checkupMin,
    });
  }
}

async function clearAlarmsForTab(tabId) {
  await chrome.alarms.clear(REFRESH_ALARM_PREFIX + tabId);
  await chrome.alarms.clear(CHECKUP_ALARM_PREFIX + tabId);
}

// Mutes the Chrome TAB (keeping Twitch's own <video> player unmuted at 1% so drops keep counting)
// and prevents Chrome's Memory Saver from putting active-stream tabs to sleep.
async function applyTabGuardFlags(tabId, lock) {
  const config = await getConfig();
  const isActiveStream = lock && lock.status !== "paused_complete";
  const updateProps = {};

  if (config.muteTabOnly) {
    updateProps.muted = true;
  }
  if (config.preventTabSleep) {
    updateProps.autoDiscardable = !isActiveStream;
  }

  if (Object.keys(updateProps).length > 0) {
    try {
      await chrome.tabs.update(tabId, updateProps);
    } catch {
      // Tab may have been closed or navigating
    }
  }
}

async function releaseTabGuardFlags(tabId) {
  try {
    await chrome.tabs.update(tabId, { muted: false, autoDiscardable: true });
  } catch {
    // Tab may already be closed
  }
}

async function enforceGuardsOnAllLockedTabs() {
  const tabs = await getLockedTabs();
  for (const [idStr, lock] of Object.entries(tabs)) {
    await applyTabGuardFlags(Number(idStr), lock);
  }
}

async function redirectTabToGameDirectory(tabId, lock, reason, kind = "redirect") {
  const tabs = await getLockedTabs();
  if (!tabs[tabId]) return false;

  const now = Date.now();
  const current = tabs[tabId];
  const recentRedirects = (tabRedirectHistory.get(tabId) || []).filter(
    (ts) => now - ts < REDIRECT_BURST_WINDOW_MS
  );
  const minCooldown =
    recentRedirects.length >= REDIRECT_BURST_LIMIT ? REDIRECT_BACKOFF_MS : REDIRECT_COOLDOWN_MS;
  const lastRedirectAt = Math.max(current.lastRedirectAt || 0, recentRedirects[recentRedirects.length - 1] || 0);

  if (lastRedirectAt && now - lastRedirectAt < minCooldown) {
    return false;
  }

  const config = await getConfig();
  recentRedirects.push(now);
  tabRedirectHistory.set(tabId, recentRedirects);

  const updated = {
    ...current,
    status: "recovering",
    lastReason: reason,
    lastRedirectAt: now,
    lastWatchTickAt: null,
    redirectCount: (current.redirectCount || 0) + 1,
  };
  tabs[tabId] = updated;
  await saveLockedTabs(tabs);
  await recordStatsEvent(lock.gameName, { redirectsRecovered: 1 });

  await pushHistory({
    kind,
    gameName: lock.gameName,
    message: reason,
  });

  await notifyUser(
    \`DropGuard · Returning to \${lock.gameName}\`,
    reason
  );

  // Navigate directly to the category directory filtered by Drops.
  // content.js picks the top matching live stream and starts playback.
  await chrome.tabs.update(tabId, {
    url: directoryUrlForGame(
      lock.gameName,
      lock.categorySlug,
      config.prefer160pFewestViewers !== false || config.affiliatesOnlyLowestViewers !== false
    ),
  });
  return true;
}

function isCategoryTabUrl(rawUrl) {
  const lower = String(rawUrl || "").toLowerCase();
  return lower.includes("/directory/category/") || lower.includes("/directory/game/");
}

async function discardTabSafely(tabId) {
  if (!tabId || !chrome.tabs?.discard) return false;
  try {
    const tab = await chrome.tabs.get(tabId);
    if (!tab || tab.active || tab.discarded) return false;
    await chrome.tabs.discard(tabId);
    return true;
  } catch {
    // Tab may be active, closed, or ineligible for discarding
    return false;
  }
}

async function parkTabOnCategoryPage(targetTabId, lock) {
  const config = await getConfig();
  const targetUrl = directoryUrlForGame(lock.gameName, lock.categorySlug);
  try {
    const tab = await chrome.tabs.get(targetTabId);
    const currentUrl = String(tab?.url || "").split("#")[0];
    const targetClean = targetUrl.split("#")[0];
    if (!tab?.discarded && currentUrl !== targetClean) {
      // Navigating off the heavy live channel page releases HLS buffers, chat WebSockets, and React memory
      await chrome.tabs.update(targetTabId, { url: targetUrl });
    } else if (!tab?.discarded) {
      chrome.tabs
        .sendMessage(targetTabId, { type: "DROPGUARD_SET_PAUSED", paused: true, lock })
        .catch(() => {});
      if (config.unloadParkedTabs !== false) {
        await discardTabSafely(targetTabId);
      }
    }
  } catch {
    // Tab may have been closed
  }
}

async function resumeTabOnCategoryPage(targetTabId, lock) {
  const config = await getConfig();
  const targetUrl = directoryUrlForGame(
    lock.gameName,
    lock.categorySlug,
    config.prefer160pFewestViewers !== false || config.affiliatesOnlyLowestViewers !== false
  );
  try {
    const tab = await chrome.tabs.get(targetTabId);
    const currentUrl = String(tab?.url || "").split("#")[0];
    const isCategoryUrl = currentUrl.toLowerCase().includes("/directory/category/") || currentUrl.toLowerCase().includes("/directory/game/");
    if (tab?.discarded || !isCategoryUrl) {
      await chrome.tabs.update(targetTabId, { url: targetUrl });
    } else {
      chrome.tabs
        .sendMessage(targetTabId, { type: "DROPGUARD_SET_PAUSED", paused: false, lock })
        .catch(() => {});
    }
  } catch {
    // Tab may have been closed
  }
}

async function applyQuietHoursSchedule(config) {
  const quietNow = isWithinQuietHours(config);
  const shouldPark = quietNow && config.quietHoursMode === "park_tabs";
  const tabs = await getLockedTabs();
  let changed = false;

  if (shouldPark) {
    for (const [idStr, lock] of Object.entries(tabs)) {
      if (!lock || lock.status !== "watching" || lock.manualPaused) continue;
      const id = Number(idStr);
      lock.status = "paused_complete";
      lock.quietHoursPaused = true;
      lock.channel = "";
      lock.lastWatchTickAt = null;
      lock.lastReason = "Quiet Hours active — parked to sleep";
      tabs[id] = lock;
      changed = true;
      await scheduleAlarmsForTab(id, lock);
      await applyTabGuardFlags(id, lock);
      await parkTabOnCategoryPage(id, lock);
      await pushHistory({
        kind: "paused",
        gameName: lock.gameName,
        message: \`Quiet Hours active — parked \${lock.gameName} to sleep.\`,
      });
    }
  } else {
    for (const [idStr, lock] of Object.entries(tabs)) {
      if (!lock || !lock.quietHoursPaused || lock.manualPaused) continue;
      const id = Number(idStr);
      lock.quietHoursPaused = false;
      lock.status = "watching";
      lock.lastWatchTickAt = null;
      lock.lastReason = "Quiet Hours ended — resumed automatically";
      tabs[id] = lock;
      changed = true;
      await scheduleAlarmsForTab(id, lock);
      await applyTabGuardFlags(id, lock);
      await resumeTabOnCategoryPage(id, lock);
      await pushHistory({
        kind: "resumed",
        gameName: lock.gameName,
        message: \`Quiet Hours ended — resumed \${lock.gameName} automatically.\`,
      });
    }
  }

  if (changed) {
    await saveLockedTabs(tabs);
  } else {
    void updateToolbarBadge();
  }
}

function isInventoryTabUrl(rawUrl) {
  return /^https:\\/\\/www\\.twitch\\.tv\\/(?:[a-z]{2}(?:-[a-z]{2})?\\/)?drops\\/inventory\\b/i.test(
    String(rawUrl || "")
  );
}

async function findExistingInventoryTab() {
  const twitchTabs = await chrome.tabs.query({ url: "https://www.twitch.tv/*" }).catch(() => []);
  const matching = twitchTabs.filter(
    (t) => t.id && (isInventoryTabUrl(t.url) || isInventoryTabUrl(t.pendingUrl))
  );
  if (matching.length > 0) return matching[0];

  const stored = await chrome.storage.local.get(STORAGE_KEYS.INVENTORY_TAB_ID);
  const savedId = Number(stored[STORAGE_KEYS.INVENTORY_TAB_ID]);
  if (savedId) {
    try {
      const t = await chrome.tabs.get(savedId);
      if (t && (isInventoryTabUrl(t.url) || isInventoryTabUrl(t.pendingUrl))) {
        return t;
      }
    } catch {
      // Saved tab no longer exists
    }
    await chrome.storage.local.remove(STORAGE_KEYS.INVENTORY_TAB_ID);
  }
  return null;
}

async function triggerInventoryTabScanWithInjection(tabId, manualScan = false) {
  if (!tabId) return;
  try {
    await chrome.tabs.sendMessage(tabId, {
      type: "DROPGUARD_SCAN_INVENTORY",
      manualScan: Boolean(manualScan),
    });
  } catch {
    try {
      await chrome.scripting.executeScript({
        target: { tabId },
        files: ["drops_matcher.js", "content.js"],
      });
      await chrome.tabs.sendMessage(tabId, {
        type: "DROPGUARD_SCAN_INVENTORY",
        manualScan: Boolean(manualScan),
      });
    } catch {
      // Ignore transient loading errors on closed/navigating tabs
    }
  }
}

async function ensureInventoryTabSweep(options = {}) {
  const { forceOpen = false } = options;
  const config = await getConfig();
  if (!config.autoClaimEnabled && !forceOpen) return;

  if (!forceOpen) {
    const lockedTabs = await getLockedTabs();
    void pokeOpenCampaignsTabs();
    if (Object.keys(lockedTabs).length === 0) return;
  } else {
    void pokeOpenCampaignsTabs();
  }

  if (!forceOpen && Date.now() - lastInventorySweepAt < INVENTORY_SWEEP_COOLDOWN_MS) {
    return;
  }

  const existingTab = await findExistingInventoryTab();
  if (existingTab && existingTab.id) {
    lastInventorySweepAt = Date.now();
    await chrome.storage.local.set({ [STORAGE_KEYS.INVENTORY_TAB_ID]: existingTab.id });
    pendingInventoryWakeTabIds.set(existingTab.id, {
      at: Date.now(),
      manualScan: Boolean(forceOpen),
    });
    if (existingTab.discarded) {
      // Wake the single existing inventory tab; tabs.onUpdated will trigger the post-load scan
      await chrome.tabs.reload(existingTab.id).catch(() => {});
    } else {
      await triggerInventoryTabScanWithInjection(existingTab.id, Boolean(forceOpen));
    }
    return;
  }

  // Never spam new tabs automatically: only open if explicitly requested OR user opted in AND cooldown passed
  if (!forceOpen) {
    if (!config.autoOpenInventoryTab) return;
    if (Date.now() - lastInventoryAutoOpenAt < AUTO_OPEN_INVENTORY_COOLDOWN_MS) return;
  }

  if (isOpeningInventoryTab) return;
  isOpeningInventoryTab = true;
  try {
    // Re-check inside lock to avoid races between alarms and manual clicks
    const doubleCheck = await findExistingInventoryTab();
    if (doubleCheck && doubleCheck.id) {
      pendingInventoryWakeTabIds.set(doubleCheck.id, {
        at: Date.now(),
        manualScan: Boolean(forceOpen),
      });
      if (doubleCheck.discarded) {
        await chrome.tabs.reload(doubleCheck.id).catch(() => {});
      } else {
        await triggerInventoryTabScanWithInjection(doubleCheck.id, Boolean(forceOpen));
      }
      return;
    }
    lastInventoryAutoOpenAt = Date.now();
    const created = await chrome.tabs.create({
      url: "https://www.twitch.tv/drops/inventory",
      active: false,
    });
    if (created?.id) {
      pendingInventoryWakeTabIds.set(created.id, {
        at: Date.now(),
        manualScan: Boolean(forceOpen),
      });
      await chrome.storage.local.set({ [STORAGE_KEYS.INVENTORY_TAB_ID]: created.id });
    }
  } finally {
    isOpeningInventoryTab = false;
  }
}

async function injectIntoExistingTwitchTabs() {
  try {
    const twitchTabs = await chrome.tabs.query({ url: "https://www.twitch.tv/*" });
    for (const t of twitchTabs) {
      if (!t.id) continue;
      chrome.scripting
        .executeScript({
          target: { tabId: t.id },
          files: ["drops_matcher.js", "content.js"],
        })
        .catch(() => {});
    }
  } catch {
    // Ignore tab query errors
  }
}

const DASHBOARD_MATCHES = [
  "http://localhost:3000/*",
  "http://127.0.0.1:3000/*",
];

async function injectIntoExistingDashboardTabs() {
  try {
    const tabs = await chrome.tabs.query({ url: DASHBOARD_MATCHES });
    for (const t of tabs) {
      if (!t.id) continue;
      chrome.scripting
        .executeScript({
          target: { tabId: t.id },
          files: ["dashboard_bridge.js"],
        })
        .catch(() => {});
    }
  } catch {
    // Ignore tab query errors
  }
}

async function buildDashboardSnapshot() {
  const [config, lockedTabs, invRes, campaignsRes, histRes, ledger, userRes, stats, twitchTabs] = await Promise.all([
    getConfig(),
    getLockedTabs(),
    chrome.storage.local.get(STORAGE_KEYS.INVENTORY),
    chrome.storage.local.get(STORAGE_KEYS.CAMPAIGNS),
    chrome.storage.local.get(STORAGE_KEYS.HISTORY),
    getClaimLedger(),
    chrome.storage.local.get(STORAGE_KEYS.DETECTED_USERNAME),
    getStats(),
    chrome.tabs.query({ url: "https://www.twitch.tv/*" }).catch(() => []),
  ]);

  const openTwitchTabs = (twitchTabs || [])
    .filter((t) => typeof t.id === "number")
    .map((t) => ({
      tabId: t.id,
      title: t.title || "Twitch",
      url: t.url || "",
      active: Boolean(t.active),
      muted: Boolean(t.mutedInfo?.muted),
      discarded: Boolean(t.discarded),
      autoDiscardable: t.autoDiscardable !== false,
      isLocked: Boolean(lockedTabs[t.id]),
    }));

  const [updateState, noDropsCache] = await Promise.all([getUpdateState(), getNoDropsCache()]);

  return {
    version: chrome.runtime.getManifest().version || "1.6.5",
    syncedAt: Date.now(),
    detectedUsername: userRes[STORAGE_KEYS.DETECTED_USERNAME] || "",
    config,
    lockedTabs,
    openTwitchTabs,
    inventory: invRes[STORAGE_KEYS.INVENTORY] || {
      scannedAt: 0,
      linkRequired: [],
      byGame: [],
      expiringSoon: [],
    },
    campaigns: campaignsRes[STORAGE_KEYS.CAMPAIGNS] || {
      scannedAt: 0,
      parsed: false,
      openGames: [],
    },
    claimLedger: ledger || {},
    history: Array.isArray(histRes[STORAGE_KEYS.HISTORY]) ? histRes[STORAGE_KEYS.HISTORY] : [],
    stats,
    updateState,
    noDropsCache,
  };
}

chrome.notifications.onClicked.addListener(async (notifId) => {
  const targetTabId = notificationTabMap.get(notifId);
  if (!targetTabId) return;
  try {
    const tab = await chrome.tabs.update(targetTabId, { active: true });
    if (tab?.windowId) {
      await chrome.windows.update(tab.windowId, { focused: true });
    }
  } catch {
    // Tab may have been closed
  }
  notificationTabMap.delete(notifId);
  chrome.notifications.clear(notifId);
});

chrome.runtime.onInstalled.addListener(async (details) => {
  const existingRes = await chrome.storage.local.get([STORAGE_KEYS.CONFIG, STORAGE_KEYS.USER_SETTINGS]);
  const existingStored = existingRes[STORAGE_KEYS.CONFIG] || {};
  const existingOverrides = existingRes[STORAGE_KEYS.USER_SETTINGS] || {};
  const currentVersion = chrome.runtime.getManifest().version || "1.6.5";
  await migrateClaimLedgerIfNeeded();

  let config;
  if (details?.reason === "update" && Object.keys(existingStored).length > 0) {
    // Promote any previously saved settings into USER_SETTINGS so future updates never overwrite them
    const preservedOverrides = { ...existingStored, ...existingOverrides };
    config = await persistUserConfig({ ...DEFAULT_CONFIG, ...existingStored }, preservedOverrides);
    await pushHistory({
      kind: "resumed",
      gameName: "DropGuard",
      message: \`Updated from v\${details.previousVersion || "previous"} to v\${currentVersion} — preserved your saved settings.\`,
    });
  } else {
    config = await getConfig();
    await chrome.storage.local.set({ [STORAGE_KEYS.CONFIG]: config });
  }

  chrome.alarms.create(INVENTORY_SWEEP_ALARM, {
    periodInMinutes: Math.max(MIN_INVENTORY_SWEEP_MIN, Number(config.claimSweepIntervalMin) || 5),
  });
  chrome.alarms.create(UPDATE_CHECK_ALARM, {
    periodInMinutes: 1440,
  });
  const currentLocked = await getLockedTabs();
  for (const [idStr, lock] of Object.entries(currentLocked)) {
    await scheduleAlarmsForTab(Number(idStr), lock, { onlyIfChanged: true });
  }
  await enforceGuardsOnAllLockedTabs();
  await injectIntoExistingTwitchTabs();
  await injectIntoExistingDashboardTabs();
  await updateToolbarBadge();
  void checkForExtensionUpdates({ force: false, notify: true });
});

function matchRestoredTabForLock(lock, openTwitchTabs, usedTabIds) {
  const slug = String(lock?.categorySlug || slugifyGame(lock?.gameName)).toLowerCase();
  const channel = String(lock?.channel || "").trim().toLowerCase();

  // 1. Exact tabId match if Chrome kept the same ID
  const exact = openTwitchTabs.find((t) => t.id === Number(lock?.tabId) && !usedTabIds.has(t.id));
  if (exact) return exact;

  // 2. Restored tab still pointing at the same streamer channel
  if (channel && !["directory", "drops", "settings", "subscriptions", "inventory", "wallet"].includes(channel)) {
    const byChannel = openTwitchTabs.find((t) => {
      if (!t.id || usedTabIds.has(t.id)) return false;
      const raw = String(t.url || t.pendingUrl || "").toLowerCase();
      return raw.includes(\`twitch.tv/\${channel}\`);
    });
    if (byChannel) return byChannel;
  }

  // 3. Restored tab sitting on that game's directory/category page
  if (slug) {
    const byDir = openTwitchTabs.find((t) => {
      if (!t.id || usedTabIds.has(t.id)) return false;
      const raw = String(t.url || t.pendingUrl || "").toLowerCase();
      return raw.includes(\`/directory/category/\${slug}\`) || raw.includes(\`/directory/game/\${slug}\`);
    });
    if (byDir) return byDir;
  }

  return null;
}

async function restoreLockedTabsOnStartup() {
  if (isRestoringStartupTabs) return;
  isRestoringStartupTabs = true;
  try {
    // Allow Chrome's session restore a moment to recreate tabs before remapping or reopening
    await new Promise((resolve) => setTimeout(resolve, 1500));

    const [config, storedTabs, startupSnap, allOpenTabs] = await Promise.all([
      getConfig(),
      getLockedTabs(),
      getStartupLockSnapshot(),
      chrome.tabs.query({}).catch(() => []),
    ]);

    const openIdSet = new Set((allOpenTabs || []).map((t) => t.id).filter(Boolean));
    const openTwitchTabs = (allOpenTabs || []).filter((t) => {
      const raw = String(t?.url || t?.pendingUrl || "").toLowerCase();
      return t?.id && raw.startsWith("https://www.twitch.tv/");
    });

    if (config.autoResumeOnStartup === false) {
      // Auto-resume disabled: prune dead tab IDs and discard pending browser-restart snapshots
      const surviving = {};
      for (const [idStr, lock] of Object.entries(storedTabs || {})) {
        const numId = Number(idStr);
        if (openIdSet.has(numId) && lock) {
          surviving[numId] = lock;
        } else {
          await clearAlarmsForTab(numId);
        }
      }
      await chrome.storage.local.set({
        [STORAGE_KEYS.TABS]: surviving,
        [STORAGE_KEYS.STARTUP_LOCK_SNAPSHOT]: {},
      });
      return;
    }

    // Merge startup snapshot (from clean window-close exit) with any stored locks (from crash/abrupt exit)
    const candidatesByKey = new Map();
    for (const lock of Object.values(startupSnap || {})) {
      if (!lock || !lock.gameName) continue;
      const key = startupLockKey(lock);
      if (key) candidatesByKey.set(key, lock);
    }
    for (const lock of Object.values(storedTabs || {})) {
      if (!lock || !lock.gameName) continue;
      const key = startupLockKey(lock);
      if (!key) continue;
      const prev = candidatesByKey.get(key);
      if (!prev || openIdSet.has(Number(lock.tabId)) || (lock.savedAt || 0) >= (prev.savedAt || 0)) {
        candidatesByKey.set(key, lock);
      }
    }

    if (candidatesByKey.size === 0) return;

    const quietParkNow = isWithinQuietHours(config) && config.quietHoursMode === "park_tabs";
    const preferFewest =
      config.prefer160pFewestViewers !== false || config.affiliatesOnlyLowestViewers !== false;
    const nextTabs = {};
    const usedTabIds = new Set();
    const resumedGames = [];

    for (const lock of candidatesByKey.values()) {
      const matchedTab = matchRestoredTabForLock(lock, openTwitchTabs, usedTabIds);

      if (lock.manualPaused) {
        if (matchedTab?.id) {
          usedTabIds.add(matchedTab.id);
          nextTabs[matchedTab.id] = {
            ...lock,
            tabId: matchedTab.id,
            status: "paused_complete",
            manualPaused: true,
          };
        }
        continue;
      }

      const wasOnlyQuietPaused = Boolean(lock.quietHoursPaused);
      const wasActiveBeforeClose = lock.status !== "paused_complete" || wasOnlyQuietPaused;

      // Completed & parked tabs stay preserved if Chrome restored them, without spamming new tabs for finished games
      if (!wasActiveBeforeClose) {
        if (matchedTab?.id) {
          usedTabIds.add(matchedTab.id);
          nextTabs[matchedTab.id] = {
            ...lock,
            tabId: matchedTab.id,
            status: "paused_complete",
          };
        }
        continue;
      }

      const targetUrl = directoryUrlForGame(lock.gameName, lock.categorySlug, preferFewest);

      if (matchedTab?.id) {
        usedTabIds.add(matchedTab.id);
        const restoredLock = {
          ...lock,
          tabId: matchedTab.id,
          status: quietParkNow ? "paused_complete" : "watching",
          quietHoursPaused: quietParkNow,
          manualPaused: false,
          lastReason: quietParkNow
            ? "Quiet Hours active — parked after browser restart"
            : "Auto-resumed after browser restart",
          lastWatchTickAt: null,
          streamStartedAt: Date.now(),
          lastRefreshAt: lock.lastRefreshAt || Date.now(),
        };
        nextTabs[matchedTab.id] = restoredLock;
        if (quietParkNow) {
          await parkTabOnCategoryPage(matchedTab.id, restoredLock);
        } else {
          if (matchedTab.discarded) {
            await chrome.tabs.reload(matchedTab.id).catch(() => {});
          } else {
            try {
              await chrome.tabs.sendMessage(matchedTab.id, { type: "DROPGUARD_RECHECK_NOW" });
            } catch {
              await chrome.scripting
                .executeScript({
                  target: { tabId: matchedTab.id },
                  files: ["drops_matcher.js", "content.js"],
                })
                .catch(() => {});
            }
          }
          resumedGames.push(lock.gameName);
        }
        continue;
      }

      // Chrome did not restore this locked tab (e.g. startup opens New Tab) — reopen it automatically
      try {
        const created = await chrome.tabs.create({
          url: quietParkNow ? directoryUrlForGame(lock.gameName, lock.categorySlug, false) : targetUrl,
          active: false,
        });
        if (created?.id) {
          usedTabIds.add(created.id);
          nextTabs[created.id] = {
            ...lock,
            tabId: created.id,
            channel: "",
            status: quietParkNow ? "paused_complete" : "watching",
            quietHoursPaused: quietParkNow,
            manualPaused: false,
            redirectCount: 0,
            excludedChannels: [],
            lastReason: quietParkNow
              ? "Quiet Hours active — parked after browser restart"
              : "Auto-resumed after browser restart",
            lastWatchTickAt: null,
            streamStartedAt: Date.now(),
            lastRefreshAt: Date.now(),
          };
          if (!quietParkNow) {
            resumedGames.push(lock.gameName);
          }
        }
      } catch {
        // Ignore tab creation failure if browser window is not ready
      }
    }

    // Clear stale alarms for old pre-restart tab IDs before scheduling the active restored ones
    const existingAlarms = await chrome.alarms.getAll().catch(() => []);
    for (const al of existingAlarms) {
      if (al.name.startsWith(REFRESH_ALARM_PREFIX) || al.name.startsWith(CHECKUP_ALARM_PREFIX)) {
        const alTabId = al.name.startsWith(REFRESH_ALARM_PREFIX)
          ? Number(al.name.slice(REFRESH_ALARM_PREFIX.length))
          : Number(al.name.slice(CHECKUP_ALARM_PREFIX.length));
        if (!nextTabs[alTabId]) {
          await chrome.alarms.clear(al.name);
        }
      }
    }

    await chrome.storage.local.set({ [STORAGE_KEYS.TABS]: nextTabs });
    await replaceStartupLockSnapshotFromTabs(nextTabs);

    for (const [idStr, lock] of Object.entries(nextTabs)) {
      const id = Number(idStr);
      await scheduleAlarmsForTab(id, lock);
      await applyTabGuardFlags(id, lock);
    }

    if (resumedGames.length > 0) {
      await pushHistory({
        kind: "resumed",
        gameName: resumedGames.length === 1 ? resumedGames[0] : "DropGuard",
        message: \`Auto-resumed \${resumedGames.join(", ")} after browser restart.\`,
      });
    }
  } finally {
    isRestoringStartupTabs = false;
  }
}

chrome.runtime.onStartup.addListener(async () => {
  const config = await getConfig();
  const [existingSweep, existingUpdate] = await Promise.all([
    chrome.alarms.get(INVENTORY_SWEEP_ALARM),
    chrome.alarms.get(UPDATE_CHECK_ALARM),
  ]);
  if (!existingSweep) {
    chrome.alarms.create(INVENTORY_SWEEP_ALARM, {
      periodInMinutes: Math.max(MIN_INVENTORY_SWEEP_MIN, Number(config.claimSweepIntervalMin) || 5),
    });
  }
  if (!existingUpdate) {
    chrome.alarms.create(UPDATE_CHECK_ALARM, {
      periodInMinutes: 1440,
    });
  }
  await restoreLockedTabsOnStartup();
  await enforceGuardsOnAllLockedTabs();
  await injectIntoExistingTwitchTabs();
  await injectIntoExistingDashboardTabs();
  await updateToolbarBadge();
  void checkForExtensionUpdates({ force: false, notify: true });
});

chrome.tabs.onReplaced.addListener(async (addedTabId, removedTabId) => {
  const tabs = await getLockedTabs();
  if (tabs[removedTabId]) {
    const moved = { ...tabs[removedTabId], tabId: addedTabId };
    delete tabs[removedTabId];
    tabs[addedTabId] = moved;
    await clearAlarmsForTab(removedTabId);
    await saveLockedTabs(tabs);
    await scheduleAlarmsForTab(addedTabId, moved);
    await applyTabGuardFlags(addedTabId, moved);
  }
});

chrome.tabs.onRemoved.addListener(async (tabId, removeInfo) => {
  pendingInventoryWakeTabIds.delete(tabId);
  notifiedAutoplayTabs.delete(tabId);
  const tabs = await getLockedTabs();
  tabRedirectHistory.delete(tabId);
  const removedLock = tabs[tabId];
  if (removedLock) {
    delete tabs[tabId];
    await chrome.storage.local.set({ [STORAGE_KEYS.TABS]: tabs });
    await clearAlarmsForTab(tabId);
    void updateToolbarBadge();

    if (removeInfo?.isWindowClosing) {
      // Preserve lock snapshot when closing browser/window so auto-resume can restore it on next launch
      await upsertStartupLockSnapshots([removedLock]);
      try {
        const wins = await chrome.windows.getAll({ windowTypes: ["normal"] });
        const hasOtherWindow = wins.some((w) => w.id !== removeInfo.windowId);
        if (hasOtherWindow) {
          // If user closed only a secondary window and kept browsing, drop its snapshot after 10s
          setTimeout(() => {
            void removeStartupLockSnapshot(removedLock);
          }, 10000);
        }
      } catch {
        // Ignore window query failure during browser exit
      }
    } else {
      await removeStartupLockSnapshot(removedLock);
    }
  }
});

// Immediately apply tab mute + anti-sleep and poke content.js when a locked or woken inventory tab finishes loading
chrome.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
  if (!tab?.url?.startsWith("https://www.twitch.tv/")) return;

  if (changeInfo.status === "complete" && isInventoryTabUrl(tab.url)) {
    const wakeInfo = pendingInventoryWakeTabIds.get(tabId);
    const manualScan = Boolean(wakeInfo?.manualScan);
    pendingInventoryWakeTabIds.set(tabId, { at: Date.now(), manualScan });
    await triggerInventoryTabScanWithInjection(tabId, manualScan);
    setTimeout(() => {
      void triggerInventoryTabScanWithInjection(tabId, manualScan);
    }, 2400);
  }

  const tabs = await getLockedTabs();
  const lock = tabs[tabId];
  if (!lock) return;

  if (changeInfo.status === "loading" || changeInfo.status === "complete") {
    await applyTabGuardFlags(tabId, lock);
  }

  if (changeInfo.status !== "complete") return;

  if (lock.status === "paused_complete" && isCategoryTabUrl(tab.url)) {
    const cfg = await getConfig();
    if (cfg.unloadParkedTabs !== false) {
      await discardTabSafely(tabId);
      return;
    }
  }

  try {
    await chrome.tabs.sendMessage(tabId, { type: "DROPGUARD_RECHECK_NOW" });
  } catch {
    // Content script may not have been injected yet (e.g., tab existed before install)
    try {
      await chrome.scripting.executeScript({
        target: { tabId },
        files: ["drops_matcher.js", "content.js"],
      });
    } catch {
      // Ignore transient navigation errors
    }
  }
});

chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name === UPDATE_CHECK_ALARM) {
    await checkForExtensionUpdates({ force: false, notify: true });
    return;
  }

  if (alarm.name === INVENTORY_SWEEP_ALARM) {
    const cfg = await getConfig();
    await applyQuietHoursSchedule(cfg);
    if (cfg.unloadParkedTabs !== false) {
      const parkedTabs = await getLockedTabs();
      for (const [idStr, l] of Object.entries(parkedTabs)) {
        if (l && l.status === "paused_complete") {
          const id = Number(idStr);
          try {
            const info = await chrome.tabs.get(id);
            if (info && !info.active && !info.discarded && isCategoryTabUrl(info.url)) {
              await discardTabSafely(id);
            }
          } catch {
            // Tab may already be closed
          }
        }
      }
    }
    await ensureInventoryTabSweep();
    return;
  }

  if (alarm.name.startsWith(REFRESH_ALARM_PREFIX)) {
    const tabId = Number(alarm.name.slice(REFRESH_ALARM_PREFIX.length));
    const tabs = await getLockedTabs();
    const lock = tabs[tabId];
    if (!lock || lock.status !== "watching") {
      await chrome.alarms.clear(alarm.name);
      return;
    }
    try {
      await chrome.tabs.reload(tabId);
      lock.lastRefreshAt = Date.now();
      tabs[tabId] = lock;
      await saveLockedTabs(tabs);
      await pushHistory({
        kind: "refresh",
        gameName: lock.gameName,
        message: \`Refreshed active tab to keep \${lock.gameName} stream alive.\`,
      });
    } catch {
      delete tabs[tabId];
      await saveLockedTabs(tabs);
      await clearAlarmsForTab(tabId);
    }
    return;
  }

  if (alarm.name.startsWith(CHECKUP_ALARM_PREFIX)) {
    const tabId = Number(alarm.name.slice(CHECKUP_ALARM_PREFIX.length));
    const tabs = await getLockedTabs();
    const lock = tabs[tabId];
    if (!lock || lock.status !== "paused_complete" || lock.manualPaused) {
      await chrome.alarms.clear(alarm.name);
      return;
    }
    lock.lastCheckupAt = Date.now();
    tabs[tabId] = lock;
    await saveLockedTabs(tabs);
    await ensureInventoryTabSweep();
    await pushHistory({
      kind: "checkup",
      gameName: lock.gameName,
      message: \`Ran hourly drop campaign checkup for \${lock.gameName}.\`,
    });
  }
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  (async () => {
    const tabId = sender.tab?.id;

    if (message.type === "DROPGUARD_LOCK_TAB") {
      const config = await getConfig();
      const targetTabId = message.tabId ?? tabId;
      const tabs = await getLockedTabs();
      await clearGameFromNoDropsCache(message.gameName, message.categorySlug || slugifyGame(message.gameName));
      const lock = {
        tabId: targetTabId,
        gameName: message.gameName,
        categorySlug: message.categorySlug || slugifyGame(message.gameName),
        channel: message.channel || "",
        status: "watching",
        openedByQueue: false,
        autoplayBlocked: false,
        autoplayMutedFallback: false,
        lastReason: "Locked by user",
        lastRefreshAt: Date.now(),
        lastCheckupAt: null,
        redirectCount: 0,
        excludedChannels: [],
        no160pAttempts: 0,
        no160pFallback: false,
        nonAffiliateAttempts: 0,
        nonAffiliateFallback: false,
        streamStartedAt: Date.now(),
        currentStreamWatchMin: 0,
        viaDropsFilter: !message.stayOnCurrentUrl,
        dropsFilterVerifyAttempted: !message.stayOnCurrentUrl,
        officialDropsSignalConfirmed: false,
        volumePercent: config.volumePercent,
      };
      tabs[targetTabId] = lock;
      await saveLockedTabs(tabs);
      await scheduleAlarmsForTab(targetTabId, lock);
      await applyTabGuardFlags(targetTabId, lock);

      if (!message.stayOnCurrentUrl) {
        await chrome.tabs.update(targetTabId, {
          url: directoryUrlForGame(
            lock.gameName,
            lock.categorySlug,
            config.prefer160pFewestViewers !== false || config.affiliatesOnlyLowestViewers !== false
          ),
        });
      } else {
        try {
          await chrome.tabs.sendMessage(targetTabId, { type: "DROPGUARD_RECHECK_NOW" });
        } catch {
          try {
            await chrome.scripting.executeScript({
              target: { tabId: targetTabId },
              files: ["drops_matcher.js", "content.js"],
            });
          } catch {
            // Fallback reload if script injection is blocked
            await chrome.tabs.reload(targetTabId);
          }
        }
      }
      sendResponse({ ok: true, lock });
      return;
    }

    if (message.type === "DROPGUARD_UNLOCK_TAB") {
      const targetTabId = message.tabId ?? tabId;
      notifiedAutoplayTabs.delete(targetTabId);
      const tabs = await getLockedTabs();
      const removedLock = tabs[targetTabId];
      delete tabs[targetTabId];
      await saveLockedTabs(tabs);
      await removeStartupLockSnapshot(removedLock);
      await clearAlarmsForTab(targetTabId);
      await releaseTabGuardFlags(targetTabId);
      if (targetTabId) {
        chrome.tabs.sendMessage(targetTabId, { type: "DROPGUARD_RECHECK_NOW" }).catch(() => {});
      }
      sendResponse({ ok: true });
      return;
    }

    if (message.type === "DROPGUARD_GET_TAB_STATE") {
      const targetTabId = message.tabId ?? tabId;
      const tabs = await getLockedTabs();
      const config = await getConfig();
      const lock = tabs[targetTabId] || null;
      let confirmedCampaign = false;
      let campaignAllowedChannels = [];
      if (lock) {
        const [campaignsState, invState] = await Promise.all([getCampaignsState(), getInventoryState()]);
        confirmedCampaign = isGameConfirmedActiveCampaign(
          lock.gameName,
          lock.categorySlug,
          campaignsState,
          invState
        );
        const nowState = Date.now();
        if (
          campaignsState?.parsed &&
          Array.isArray(campaignsState.openGames) &&
          nowState - Number(campaignsState.scannedAt || 0) <= CAMPAIGNS_FRESH_MS
        ) {
          const matchedCamp = campaignsState.openGames.find((g) =>
            gameMatchesEntry(lock.gameName, lock.categorySlug, g)
          );
          if (matchedCamp && Array.isArray(matchedCamp.allowedChannels) && matchedCamp.allowedChannels.length > 0) {
            campaignAllowedChannels = matchedCamp.allowedChannels;
          }
        }
      }
      sendResponse({ lock, config, confirmedCampaign, campaignAllowedChannels });
      return;
    }

    if (message.type === "DROPGUARD_STREAM_STATUS" && tabId) {
      const tabs = await getLockedTabs();
      const lock = tabs[tabId];
      if (!lock) {
        sendResponse({ ok: true, managed: false });
        return;
      }

      if (lock.status === "paused_complete") {
        sendResponse({ ok: true, managed: true, action: "PAUSE" });
        return;
      }

      const { isLive, gameMatches, hasDropsTag, channel, detectedGame, reason } = message;

      if (isLive && gameMatches && hasDropsTag) {
        const prevStatus = lock.status;
        const nowTick = Date.now();
        if (!lock.streamStartedAt) {
          lock.streamStartedAt = nowTick;
        }
        const prevTick = Number(lock.lastWatchTickAt) || 0;
        if (prevTick > 0 && nowTick > prevTick) {
          const deltaMin = (nowTick - prevTick) / 60000;
          if (deltaMin > 0 && deltaMin <= 5) {
            const cappedDelta = Math.min(3, deltaMin);
            lock.currentStreamWatchMin = (lock.currentStreamWatchMin || 0) + cappedDelta;
            await recordStatsEvent(lock.gameName, { watchMinutes: cappedDelta });
          }
        }
        lock.lastWatchTickAt = nowTick;
        lock.status = "watching";
        lock.channel = channel || lock.channel;
        if (message.has160p === true) {
          lock.no160pAttempts = 0;
          lock.no160pFallback = false;
        }
        if (message.isAffiliateOrPartner === true) {
          lock.nonAffiliateAttempts = 0;
          lock.nonAffiliateFallback = false;
        }
        if (message.officialDropsSignal === true) {
          lock.officialDropsSignalConfirmed = true;
        }
        lock.lastReason = \`Watching \${channel} (\${detectedGame})\`;
        tabs[tabId] = lock;
        await saveLockedTabs(tabs);
        await scheduleAlarmsForTab(tabId, lock, { onlyIfChanged: prevStatus === "watching" });
        await applyTabGuardFlags(tabId, lock);
        const [campaignsState, invState] = await Promise.all([getCampaignsState(), getInventoryState()]);
        const confirmedCampaign = isGameConfirmedActiveCampaign(
          lock.gameName,
          lock.categorySlug,
          campaignsState,
          invState
        );
        sendResponse({ ok: true, managed: true, action: "KEEP_WATCHING", confirmedCampaign });
        return;
      }

      // Streamer went offline, raided another channel, changed game, or lost DropsEnabled tag
      if (channel && !lock.excludedChannels.includes(channel)) {
        lock.excludedChannels = [...lock.excludedChannels.slice(-24), channel];
      }
      lock.autoplayBlocked = false;
      lock.autoplayMutedFallback = false;
      notifiedAutoplayTabs.delete(tabId);
      tabs[tabId] = lock;
      await saveLockedTabs(tabs);

      await redirectTabToGameDirectory(
        tabId,
        lock,
        reason || \`Channel switched away from \${lock.gameName} or dropped the DropsEnabled tag.\`,
        message.stalled ? "stall" : "redirect"
      );
      sendResponse({ ok: true, managed: true, action: "REDIRECTED" });
      return;
    }

    if (message.type === "DROPGUARD_CLEAR_EXCLUDED" && tabId) {
      const tabs = await getLockedTabs();
      const lock = tabs[tabId];
      if (lock) {
        lock.excludedChannels = [];
        lock.no160pAttempts = 0;
        lock.no160pFallback = false;
        lock.nonAffiliateAttempts = 0;
        lock.nonAffiliateFallback = false;
        tabs[tabId] = lock;
        await saveLockedTabs(tabs);
      }
      sendResponse({ ok: true });
      return;
    }

    if (message.type === "DROPGUARD_NO_160P" && tabId) {
      const config = await getConfig();
      if (config.prefer160pFewestViewers === false) {
        sendResponse({ ok: true, action: "DISABLED" });
        return;
      }
      const tabs = await getLockedTabs();
      const lock = tabs[tabId];
      if (!lock || lock.status === "paused_complete") {
        sendResponse({ ok: true, action: "IGNORED" });
        return;
      }
      const ch = String(message.channel || lock.channel || "").trim().toLowerCase();
      const lowestLabel = message.lowestHeight ? \`\${message.lowestHeight}p\` : "higher than 160p";

      if (lock.no160pFallback) {
        sendResponse({ ok: true, action: "FALLBACK_KEEP", lock });
        return;
      }

      const nextAttempts = (lock.no160pAttempts || 0) + 1;
      if (nextAttempts > MAX_NO_160P_ATTEMPTS) {
        lock.no160pFallback = true;
        lock.lastReason = \`No 160p stream found after \${MAX_NO_160P_ATTEMPTS} tries — staying on \${ch || "current stream"} (\${lowestLabel}).\`;
        tabs[tabId] = lock;
        await saveLockedTabs(tabs);
        await pushHistory({
          kind: "redirect",
          gameName: lock.gameName,
          message: lock.lastReason,
        });
        sendResponse({ ok: true, action: "FALLBACK_KEEP", lock });
        return;
      }

      const existingExcluded = Array.isArray(lock.excludedChannels) ? lock.excludedChannels : [];
      if (ch && !existingExcluded.includes(ch)) {
        lock.excludedChannels = [...existingExcluded.slice(-24), ch];
      }
      lock.no160pAttempts = nextAttempts;
      tabs[tabId] = lock;
      await saveLockedTabs(tabs);

      const redirected = await redirectTabToGameDirectory(
        tabId,
        lock,
        \`\${ch || "Stream"} has no 160p option (lowest \${lowestLabel}). Searching for a low-viewer 160p stream (\${nextAttempts}/\${MAX_NO_160P_ATTEMPTS}).\`,
        "redirect"
      );

      if (!redirected) {
        const latestTabs = await getLockedTabs();
        if (latestTabs[tabId]) {
          latestTabs[tabId].no160pAttempts = Math.max(0, nextAttempts - 1);
          latestTabs[tabId].lastReason = \`\${ch || "Stream"} lacks 160p (\${lowestLabel}) — waiting for cooldown to search again.\`;
          await saveLockedTabs(latestTabs);
        }
        sendResponse({ ok: true, action: "COOLDOWN", lock: latestTabs[tabId] || lock });
        return;
      }

      sendResponse({ ok: true, action: "REDIRECTED" });
      return;
    }

    if (message.type === "DROPGUARD_NOT_AFFILIATE" && tabId) {
      const config = await getConfig();
      if (config.affiliatesOnlyLowestViewers === false) {
        sendResponse({ ok: true, action: "DISABLED" });
        return;
      }
      const tabs = await getLockedTabs();
      const lock = tabs[tabId];
      if (!lock || lock.status === "paused_complete") {
        sendResponse({ ok: true, action: "IGNORED" });
        return;
      }
      const ch = String(message.channel || lock.channel || "").trim().toLowerCase();
      if (lock.nonAffiliateFallback) {
        sendResponse({ ok: true, action: "FALLBACK_KEEP", lock });
        return;
      }

      const nextAttempts = (lock.nonAffiliateAttempts || 0) + 1;
      if (nextAttempts > MAX_NON_AFFILIATE_ATTEMPTS) {
        lock.nonAffiliateFallback = true;
        lock.lastReason = \`No Affiliate/Partner stream found after \${MAX_NON_AFFILIATE_ATTEMPTS} tries — staying on \${ch || "current stream"}.\`;
        tabs[tabId] = lock;
        await saveLockedTabs(tabs);
        await pushHistory({
          kind: "redirect",
          gameName: lock.gameName,
          message: lock.lastReason,
        });
        sendResponse({ ok: true, action: "FALLBACK_KEEP", lock });
        return;
      }

      const existingExcluded = Array.isArray(lock.excludedChannels) ? lock.excludedChannels : [];
      if (ch && !existingExcluded.includes(ch)) {
        lock.excludedChannels = [...existingExcluded.slice(-24), ch];
      }
      lock.nonAffiliateAttempts = nextAttempts;
      tabs[tabId] = lock;
      await saveLockedTabs(tabs);

      const redirected = await redirectTabToGameDirectory(
        tabId,
        lock,
        \`\${ch || "Stream"} is not a Twitch Affiliate or Partner. Searching for a low-viewer Affiliate/Partner (\${nextAttempts}/\${MAX_NON_AFFILIATE_ATTEMPTS}).\`,
        "redirect"
      );

      if (!redirected) {
        const latestTabs = await getLockedTabs();
        if (latestTabs[tabId]) {
          latestTabs[tabId].nonAffiliateAttempts = Math.max(0, nextAttempts - 1);
          latestTabs[tabId].lastReason = \`\${ch || "Stream"} is not an Affiliate/Partner — waiting for cooldown to search again.\`;
          await saveLockedTabs(latestTabs);
        }
        sendResponse({ ok: true, action: "COOLDOWN", lock: latestTabs[tabId] || lock });
        return;
      }

      sendResponse({ ok: true, action: "REDIRECTED" });
      return;
    }

    if (message.type === "DROPGUARD_LAUNCHING_STREAM" && tabId) {
      const tabs = await getLockedTabs();
      const lock = tabs[tabId];
      if (lock) {
        lock.channel = message.channel || lock.channel;
        lock.status = "watching";
        lock.streamStartedAt = Date.now();
        lock.currentStreamWatchMin = 0;
        lock.lastWatchTickAt = null;
        lock.officialDropsSignalConfirmed = false;
        if (typeof message.viaDropsFilter === "boolean") {
          lock.viaDropsFilter = message.viaDropsFilter;
          if (message.viaDropsFilter) {
            lock.dropsFilterVerifyAttempted = true;
          }
        }
        lock.lastReason = \`Opening \${message.channel} (\${message.tagLabel || "DropsEnabled"})\`;
        tabs[tabId] = lock;
        await saveLockedTabs(tabs);
        await applyTabGuardFlags(tabId, lock);
      }
      sendResponse({ ok: true });
      return;
    }

    if (message.type === "DROPGUARD_CLAIM_ATTEMPT_START") {
      const dropKey = String(message.dropKey || "").trim();
      if (!dropKey) {
        sendResponse({ allowed: false, reason: "invalid_key" });
        return;
      }

      const now = Date.now();

      // 1. Claim Lock: block simultaneous attempts on the same reward across tabs/sweeps
      const activeLock = getActiveClaimLock(dropKey);
      if (activeLock) {
        sendResponse({ allowed: false, reason: "locked" });
        return;
      }

      const ledger = await getClaimLedger();
      let entry = ledger[dropKey];

      // 2. Prevent rapid double-clicks right after confirming (within 2m), while still allowing recurring or active Claim buttons later
      if (entry?.status === "claimed" && !isLegacyGenericDropKey(dropKey)) {
        const claimedAt = entry.confirmedAt || entry.lastAttemptAt || 0;
        if (claimedAt && now - claimedAt < 120000) {
          sendResponse({ allowed: false, reason: "already_claimed" });
          return;
        }
        entry = { ...entry, attempts: 0, status: "cooldown" };
      }
      if (entry?.status === "unclaimable") {
        const canRecoverTransient =
          isLegacyGenericDropKey(dropKey) ||
          (!entry.permanentFailure && now - (entry.lastAttemptAt || 0) >= CLAIM_RETRY_RECOVERY_MS);
        if (!canRecoverTransient) {
          sendResponse({ allowed: false, reason: "unclaimable" });
          return;
        }
        entry = { ...entry, attempts: 0, status: "cooldown" };
      }

      // 3. Cooldown: enforce 30-second wait after any previous attempt
      if (entry?.lastAttemptAt && now - entry.lastAttemptAt < CLAIM_COOLDOWN_MS) {
        sendResponse({
          allowed: false,
          reason: "cooldown",
          retryAfterMs: CLAIM_COOLDOWN_MS - (now - entry.lastAttemptAt),
        });
        return;
      }

      inFlightClaimLocks.set(dropKey, {
        tabId: tabId || 0,
        startedAt: now,
        expiresAt: now + CLAIM_LOCK_TTL_MS,
      });

      ledger[dropKey] = {
        ...(entry || {}),
        status: "pending",
        attempts: (entry?.attempts || 0) + 1,
        lastAttemptAt: now,
        gameName: message.gameName || entry?.gameName || "",
        dropName: message.dropName || entry?.dropName || "",
      };
      await saveClaimLedger(ledger);
      sendResponse({ allowed: true, cooldownMs: CLAIM_COOLDOWN_MS });
      return;
    }

    if (message.type === "DROPGUARD_CLAIM_ATTEMPT_RESULT") {
      const dropKey = String(message.dropKey || "").trim();
      const confirmed = Boolean(message.confirmed);
      const permanentFailure = Boolean(message.permanentFailure);
      const reason = String(message.reason || "");

      if (dropKey) {
        inFlightClaimLocks.delete(dropKey);
        const ledger = await getClaimLedger();
        const prev = ledger[dropKey] || { attempts: 1 };
        const now = Date.now();

        if (confirmed) {
          ledger[dropKey] = {
            ...prev,
            status: "claimed",
            permanentFailure: false,
            confirmedAt: now,
            lastAttemptAt: prev.lastAttemptAt || now,
            reason: "confirmed",
          };
        } else if (permanentFailure || (prev.attempts || 0) >= MAX_CLAIM_ATTEMPTS) {
          ledger[dropKey] = {
            ...prev,
            status: "unclaimable",
            permanentFailure,
            lastAttemptAt: now,
            reason: reason || "unconfirmed_max_attempts",
          };
          await pushHistory({
            kind: "skipped",
            gameName: message.gameName || prev.gameName || "Drops",
            message: \`Skipped "\${message.dropName || prev.dropName || "reward"}" — \${permanentFailure ? "expired/unclaimable" : "Twitch did not confirm claim (will retry later)"}.\`,
          });
        } else {
          // Keep 30s cooldown active after unconfirmed attempt
          ledger[dropKey] = {
            ...prev,
            status: "cooldown",
            permanentFailure: false,
            lastAttemptAt: now,
            reason: reason || "unconfirmed",
          };
        }
        await saveClaimLedger(ledger);
      }

      sendResponse({ ok: true });
      return;
    }

    if (message.type === "DROPGUARD_DROP_CLAIMED") {
      const { dropName, gameName, dropKey } = message;
      const resolvedKey = String(dropKey || "").trim();
      if (resolvedKey) {
        inFlightClaimLocks.delete(resolvedKey);
        const ledger = await getClaimLedger();
        const prev = ledger[resolvedKey] || { attempts: 1 };
        ledger[resolvedKey] = {
          ...prev,
          status: "claimed",
          confirmedAt: Date.now(),
          lastAttemptAt: prev.lastAttemptAt || Date.now(),
          gameName: gameName || prev.gameName || "",
          dropName: dropName || prev.dropName || "",
          reason: "confirmed",
        };
        await saveClaimLedger(ledger);
      }

      lastDropClaimedAt = Date.now();
      await recordStatsEvent(gameName || "Unknown", { dropsClaimed: 1 });
      await pushHistory({
        kind: "claimed",
        gameName,
        message: \`Confirmed & claimed \${dropName} for \${gameName}.\`,
      });
      await notifyUser("Drop collected", \`Claimed "\${dropName}" for \${gameName}.\`);

      // Mark that this game just had a confirmed claim so the follow-up inventory scan can pause cleanly
      const tabs = await getLockedTabs();
      const normClaimedGame = String(gameName || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
      for (const [idStr, lock] of Object.entries(tabs)) {
        const normLockGame = String(lock.gameName || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
        if (
          normClaimedGame &&
          (normLockGame === normClaimedGame ||
            normClaimedGame.includes(normLockGame) ||
            normLockGame.includes(normClaimedGame))
        ) {
          tabs[Number(idStr)] = { ...lock, lastClaimedAt: Date.now() };
        }
      }
      await saveLockedTabs(tabs);

      // Follow up shortly after Twitch updates DOM so the tab pauses right after the final claim
      if (tabId) {
        setTimeout(() => {
          chrome.tabs.sendMessage(tabId, { type: "DROPGUARD_SCAN_INVENTORY" }).catch(() => {});
        }, 2600);
      }

      sendResponse({ ok: true });
      return;
    }

    if (message.type === "DROPGUARD_DETECTED_USER") {
      const login = String(message.username || "").trim().replace(/^@+/, "").toLowerCase();
      if (login) {
        await chrome.storage.local.set({ [STORAGE_KEYS.DETECTED_USERNAME]: login });
      }
      sendResponse({ ok: true });
      return;
    }

    if (message.type === "DROPGUARD_CHAT_MENTION") {
      const config = await getConfig();
      if (!config.chatMentionAlertsEnabled) {
        sendResponse({ ok: true, ignored: true });
        return;
      }
      const channel = String(message.channel || "stream").trim();
      const sender = String(message.sender || "Someone").trim();
      const snippet = String(message.message || "").trim().slice(0, 180);
      const mentionedUser = String(message.mentionedUser || "").trim();

      await pushHistory({
        kind: "mention",
        gameName: \`#\${channel}\`,
        message: \`@\${sender} tagged @\${mentionedUser}: \${snippet}\`,
      });

      const notifId = \`dg-mention-\${Date.now()}-\${Math.random().toString(36).slice(2, 6)}\`;
      if (tabId) notificationTabMap.set(notifId, tabId);
      if (!isWithinQuietHours(config)) {
        chrome.notifications.create(notifId, {
          type: "basic",
          iconUrl: "icons/icon128.png",
          title: \`\${sender} tagged you in #\${channel}\`,
          message: snippet || \`@\${mentionedUser} was mentioned in chat.\`,
          priority: 2,
          requireInteraction: true,
        });
      }

      sendResponse({ ok: true });
      return;
    }

    if (message.type === "DROPGUARD_POINTS_CLAIMED") {
      const channel = message.channel || "stream";
      const lockedForPts = tabId ? (await getLockedTabs())[tabId] : null;
      await recordStatsEvent(lockedForPts?.gameName || channel, { channelPointsClaimed: 1 });
      await pushHistory({
        kind: "points",
        gameName: channel,
        message: \`Auto-claimed Channel Points bonus on \${channel}.\`,
      });
      sendResponse({ ok: true });
      return;
    }

    if (message.type === "DROPGUARD_AUTOPLAY_STATUS" && tabId) {
      const config = await getConfig();
      const tabs = await getLockedTabs();
      const lock = tabs[tabId];
      if (!lock) {
        sendResponse({ ok: true, ignored: true });
        return;
      }
      const channel = String(message.channel || lock.channel || "stream").trim();
      const mode = String(message.mode || "paused_blocked");
      if (message.blocked) {
        if (mode === "paused_blocked") {
          lock.autoplayBlocked = true;
          lock.autoplayMutedFallback = false;
          lock.lastReason = \`Background autoplay blocked on \${channel} — focus/click tab once to start playback\`;
          tabs[tabId] = lock;
          await saveLockedTabs(tabs);
          if (config.backgroundAutoplayGuard !== false && notifiedAutoplayTabs.get(tabId) !== channel) {
            notifiedAutoplayTabs.set(tabId, channel);
            await pushHistory({
              kind: "redirect",
              gameName: lock.gameName,
              message: \`Background autoplay paused by browser on \${channel} — click the tab once to resume playback.\`,
            });
            const notifId = \`dg-autoplay-\${tabId}-\${Date.now()}\`;
            notificationTabMap.set(notifId, tabId);
            if (!isWithinQuietHours(config) && config.notificationsEnabled) {
              chrome.notifications.create(notifId, {
                type: "basic",
                iconUrl: "icons/icon128.png",
                title: \`Autoplay paused — \${lock.gameName}\`,
                message: \`Chrome blocked background playback on \${channel}. Click here to focus the tab.\`,
                priority: 2,
              });
            }
          }
        } else {
          lock.autoplayMutedFallback = true;
          tabs[tabId] = lock;
          await saveLockedTabs(tabs);
        }
      } else {
        const hadFlag = Boolean(lock.autoplayBlocked || lock.autoplayMutedFallback);
        lock.autoplayBlocked = false;
        lock.autoplayMutedFallback = false;
        notifiedAutoplayTabs.delete(tabId);
        if (hadFlag) {
          tabs[tabId] = lock;
          await saveLockedTabs(tabs);
        }
      }
      sendResponse({ ok: true });
      return;
    }

    if (message.type === "DROPGUARD_MANUAL_RESUME") {
      const targetTabId = message.tabId ?? tabId;
      notifiedAutoplayTabs.delete(targetTabId);
      const tabs = await getLockedTabs();
      const lock = tabs[targetTabId];
      if (lock) {
        await clearGameFromNoDropsCache(lock.gameName, lock.categorySlug);
        lock.status = "watching";
        lock.manualPaused = false;
        lock.quietHoursPaused = false;
        lock.manualUnpaused = true;
        lock.autoplayBlocked = false;
        lock.autoplayMutedFallback = false;
        lock.lastWatchTickAt = null;
        lock.lastReason = "Manually resumed by user";
        tabs[targetTabId] = lock;
        await saveLockedTabs(tabs);
        await scheduleAlarmsForTab(targetTabId, lock);
        await applyTabGuardFlags(targetTabId, lock);
        await pushHistory({
          kind: "resumed",
          gameName: lock.gameName,
          message: \`Resumed \${lock.gameName} lock manually.\`,
        });
        if (message.fromChannelPlay) {
          chrome.tabs
            .sendMessage(targetTabId, { type: "DROPGUARD_SET_PAUSED", paused: false, lock })
            .catch(() => {});
        } else {
          await resumeTabOnCategoryPage(targetTabId, lock);
        }
      }
      sendResponse({ ok: true });
      return;
    }

    if (message.type === "DROPGUARD_MANUAL_PAUSE") {
      const targetTabId = message.tabId ?? tabId;
      notifiedAutoplayTabs.delete(targetTabId);
      const tabs = await getLockedTabs();
      const lock = tabs[targetTabId];
      if (lock) {
        lock.status = "paused_complete";
        lock.manualPaused = true;
        lock.quietHoursPaused = false;
        lock.manualUnpaused = false;
        lock.autoplayBlocked = false;
        lock.autoplayMutedFallback = false;
        lock.channel = "";
        lock.lastWatchTickAt = null;
        lock.lastReason = "Paused manually — click Resume to continue";
        tabs[targetTabId] = lock;
        await saveLockedTabs(tabs);
        await scheduleAlarmsForTab(targetTabId, lock);
        await applyTabGuardFlags(targetTabId, lock);
        await pushHistory({
          kind: "paused",
          gameName: lock.gameName,
          message: \`Paused \${lock.gameName} lock manually — waiting for Resume.\`,
        });
        await parkTabOnCategoryPage(targetTabId, lock);
      }
      sendResponse({ ok: true });
      return;
    }

    if (message.type === "DROPGUARD_PAUSE_ALL") {
      const tabs = await getLockedTabs();
      let count = 0;
      for (const [idStr, lock] of Object.entries(tabs)) {
        if (!lock || lock.status === "paused_complete") continue;
        const id = Number(idStr);
        notifiedAutoplayTabs.delete(id);
        lock.status = "paused_complete";
        lock.manualPaused = true;
        lock.quietHoursPaused = false;
        lock.manualUnpaused = false;
        lock.autoplayBlocked = false;
        lock.autoplayMutedFallback = false;
        lock.channel = "";
        lock.lastWatchTickAt = null;
        lock.lastReason = "Paused all tabs manually — click Resume to continue";
        tabs[id] = lock;
        count += 1;
        await scheduleAlarmsForTab(id, lock);
        await applyTabGuardFlags(id, lock);
        await parkTabOnCategoryPage(id, lock);
      }
      await saveLockedTabs(tabs);
      if (count > 0) {
        await pushHistory({
          kind: "paused",
          gameName: "DropGuard",
          message: \`Paused all \${count} active locked tab\${count === 1 ? "" : "s"} manually.\`,
        });
      }
      const snapshot = await buildDashboardSnapshot();
      sendResponse({ ok: true, count, snapshot });
      return;
    }

    if (message.type === "DROPGUARD_RESUME_ALL") {
      const tabs = await getLockedTabs();
      let count = 0;
      for (const [idStr, lock] of Object.entries(tabs)) {
        if (!lock || lock.status !== "paused_complete") continue;
        const id = Number(idStr);
        notifiedAutoplayTabs.delete(id);
        await clearGameFromNoDropsCache(lock.gameName, lock.categorySlug);
        lock.status = "watching";
        lock.manualPaused = false;
        lock.quietHoursPaused = false;
        lock.manualUnpaused = true;
        lock.autoplayBlocked = false;
        lock.autoplayMutedFallback = false;
        lock.lastWatchTickAt = null;
        lock.lastReason = "Resumed all tabs manually";
        tabs[id] = lock;
        count += 1;
        await scheduleAlarmsForTab(id, lock);
        await applyTabGuardFlags(id, lock);
        await resumeTabOnCategoryPage(id, lock);
      }
      await saveLockedTabs(tabs);
      if (count > 0) {
        await pushHistory({
          kind: "resumed",
          gameName: "DropGuard",
          message: \`Resumed all \${count} paused locked tab\${count === 1 ? "" : "s"} manually.\`,
        });
      }
      const snapshot = await buildDashboardSnapshot();
      sendResponse({ ok: true, count, snapshot });
      return;
    }

    if (message.type === "DROPGUARD_SKIP_STREAM") {
      const targetTabId = message.tabId ?? tabId;
      const tabs = await getLockedTabs();
      const lock = tabs[targetTabId];
      if (lock) {
        const skipped = String(message.channel || lock.channel || "").trim().toLowerCase();
        const existingExcluded = Array.isArray(lock.excludedChannels) ? lock.excludedChannels : [];
        if (skipped && !existingExcluded.includes(skipped)) {
          lock.excludedChannels = [...existingExcluded.slice(-24), skipped];
        }
        lock.status = "recovering";
        lock.manualPaused = false;
        lock.quietHoursPaused = false;
        lock.manualUnpaused = true;
        lock.no160pAttempts = 0;
        lock.no160pFallback = false;
        lock.nonAffiliateAttempts = 0;
        lock.nonAffiliateFallback = false;
        lock.channel = "";
        lock.lastWatchTickAt = null;
        lock.lastRedirectAt = Date.now();
        lock.redirectCount = (lock.redirectCount || 0) + 1;
        lock.lastReason = skipped
          ? \`Skipped \${skipped} — finding next live stream\`
          : "Skipping current stream — finding next live stream";
        // Explicit user skip bypasses automatic redirect cooldown / burst backoff
        tabRedirectHistory.delete(targetTabId);
        tabs[targetTabId] = lock;
        await saveLockedTabs(tabs);
        await scheduleAlarmsForTab(targetTabId, { ...lock, status: "watching" });
        await applyTabGuardFlags(targetTabId, { ...lock, status: "watching" });
        await pushHistory({
          kind: "redirect",
          gameName: lock.gameName,
          message: skipped
            ? \`Skipped \${skipped} for \${lock.gameName} — switching to the next live DropsEnabled stream.\`
            : \`Skipping to the next live \${lock.gameName} stream.\`,
        });
        const config = await getConfig();
        const targetUrl = directoryUrlForGame(
          lock.gameName,
          lock.categorySlug,
          config.prefer160pFewestViewers !== false || config.affiliatesOnlyLowestViewers !== false
        );
        try {
          await chrome.tabs.update(targetTabId, { url: targetUrl });
        } catch {
          // Tab may already be closed
        }
      }
      sendResponse({ ok: true });
      return;
    }

    if (message.type === "DROPGUARD_CAMPAIGNS_REPORT") {
      const config = await getConfig();
      const report = message.report || {};
      const sanitizeOpenGame = (g) => {
        const rawAllowed = Array.isArray(g?.allowedChannels) ? g.allowedChannels : [];
        const allowedChannels = Array.from(
          new Set(
            rawAllowed
              .map((ch) => String(ch || "").trim().toLowerCase())
              .filter((ch) => /^[a-z0-9_]{2,30}$/.test(ch))
          )
        ).slice(0, 100);
        const expNum = Number(g?.expiresAt);
        return {
          gameName: String(g?.gameName || g?.categorySlug || "").trim(),
          categorySlug: String(g?.categorySlug || "").trim().toLowerCase(),
          allowedChannels,
          isRestricted: Boolean(g?.isRestricted || allowedChannels.length > 0),
          expiresAt: Number.isFinite(expNum) && expNum > 0 ? expNum : undefined,
          expiresLabel: typeof g?.expiresLabel === "string" ? g.expiresLabel.slice(0, 60) : "",
        };
      };
      const campaignsState = {
        scannedAt: Number(report.scannedAt) || Date.now(),
        parsed: Boolean(report.parsed),
        hasCollapsedAccordions: Boolean(report.hasCollapsedAccordions),
        openGames: Array.isArray(report.openGames)
          ? report.openGames.map(sanitizeOpenGame).filter((g) => g.gameName || g.categorySlug)
          : [],
      };
      await chrome.storage.local.set({ [STORAGE_KEYS.CAMPAIGNS]: campaignsState });

      for (const og of campaignsState.openGames) {
        await clearGameFromNoDropsCache(og.gameName, og.categorySlug);
      }

      if (config.verifyActiveDropsCampaigns !== false) {
        const invState = await getInventoryState();
        const tabs = await getLockedTabs();
        let closedAnyQueueTab = false;
        for (const [idStr, lock] of Object.entries(tabs)) {
          if (!lock || lock.status !== "watching" || lock.manualPaused || lock.manualUnpaused) continue;
          if (lock.officialDropsSignalConfirmed || lock.viaDropsFilter || lock.seenInInventory) continue;
          if (isGameVerifiedNoCampaign(lock.gameName, lock.categorySlug, campaignsState, invState)) {
            const res = await handleNoActiveDropsForTab(
              Number(idStr),
              lock,
              \`No open Twitch Drops campaign found for \${lock.gameName} on /drops/campaigns (ignored fake tags).\`,
              \`No active Drops — \${lock.gameName}\`,
              config
            );
            if (res.action === "CLOSED_QUEUE_TAB") closedAnyQueueTab = true;
          }
        }
        if (closedAnyQueueTab) {
          const latestTabs = await getLockedTabs();
          await advanceGameRotationQueue(invState || { byGame: [] }, config, latestTabs, {
            bypassCooldown: true,
          });
        }
      }
      sendResponse({ ok: true, count: campaignsState.openGames.length });
      return;
    }

    if (message.type === "DROPGUARD_NO_VERIFIED_DROPS" && tabId) {
      const config = await getConfig();
      if (config.verifyActiveDropsCampaigns === false) {
        sendResponse({ ok: true, action: "DISABLED" });
        return;
      }
      const tabs = await getLockedTabs();
      const lock = tabs[tabId];
      if (!lock || lock.status === "paused_complete" || lock.manualUnpaused) {
        sendResponse({ ok: true, action: "IGNORED" });
        return;
      }
      const reason =
        message.reason ||
        \`No verified Drops streams active for \${lock.gameName} on ?filter=drops (fake #DropsEnabled tags ignored).\`;
      const res = await handleNoActiveDropsForTab(
        tabId,
        lock,
        reason,
        \`No active Drops — \${lock.gameName}\`,
        config
      );
      const latestTabs = await getLockedTabs();
      const invState = await getInventoryState();
      await advanceGameRotationQueue(invState || { byGame: [] }, config, latestTabs, {
        bypassCooldown: true,
      });
      sendResponse({ ok: true, action: res.action || "PARKED" });
      return;
    }

    if (message.type === "DROPGUARD_VERIFY_DROPS_FILTER" && tabId) {
      const config = await getConfig();
      if (config.verifyActiveDropsCampaigns === false) {
        sendResponse({ ok: true, action: "DISABLED" });
        return;
      }
      const tabs = await getLockedTabs();
      const lock = tabs[tabId];
      if (!lock || lock.status === "paused_complete" || lock.dropsFilterVerifyAttempted) {
        sendResponse({ ok: true, action: "IGNORED" });
        return;
      }
      lock.dropsFilterVerifyAttempted = true;
      tabs[tabId] = lock;
      await saveLockedTabs(tabs);
      const redirected = await redirectTabToGameDirectory(
        tabId,
        lock,
        \`Verifying active Drops for \${lock.gameName} via Twitch ?filter=drops (ignoring unverified tags)...\`,
        "redirect"
      );
      if (!redirected) {
        const latestTabs = await getLockedTabs();
        if (latestTabs[tabId]) {
          latestTabs[tabId].dropsFilterVerifyAttempted = false;
          await saveLockedTabs(latestTabs);
        }
        sendResponse({ ok: true, action: "COOLDOWN" });
        return;
      }
      sendResponse({ ok: true, action: "REDIRECTED" });
      return;
    }

    if (message.type === "DROPGUARD_INVENTORY_REPORT") {
      const config = await getConfig();
      const report = message.report || {};
      const nowReport = Date.now();
      const alertHours = Math.max(1, Math.min(72, Number(config.expirationAlertHours) || 12));
      const alertWindowMs = alertHours * 3600000;

      const formatShortRemaining = (msLeft) => {
        if (msLeft <= 0) return "Ended";
        const minsLeft = Math.round(msLeft / 60000);
        if (minsLeft < 60) return \`\${Math.max(1, minsLeft)}m left\`;
        const hrsLeft = Math.floor(minsLeft / 60);
        const remMins = minsLeft % 60;
        if (hrsLeft < 12 && remMins > 0) return \`\${hrsLeft}h \${remMins}m\`;
        return \`\${hrsLeft}h left\`;
      };

      const expiringSoon = (report.byGame || [])
        .filter((g) => {
          const hasOpen = (g.inProgressCount || 0) > 0 || (g.readyToClaimCount || 0) > 0;
          const exp = Number(g.expiresAt);
          return hasOpen && Number.isFinite(exp) && exp > nowReport && exp - nowReport <= alertWindowMs;
        })
        .sort((a, b) => Number(a.expiresAt) - Number(b.expiresAt))
        .map((g) => {
          const exp = Number(g.expiresAt);
          const msLeft = exp - nowReport;
          return {
            gameName: g.gameName,
            categorySlug: g.categorySlug || "",
            expiresAt: exp,
            hoursLeft: Math.max(0.1, Math.round(msLeft / 360000) / 10),
            label: formatShortRemaining(msLeft),
          };
        });

      if (Array.isArray(report.linkRequired)) {
        report.linkRequired = report.linkRequired.map((item) => {
          const safeLink =
            typeof item?.linkUrl === "string" && /^https:\\/\\//i.test(item.linkUrl.trim())
              ? item.linkUrl.trim()
              : undefined;
          return {
            gameName: String(item?.gameName || "Unknown game"),
            dropName: String(item?.dropName || "Twitch reward"),
            ...(safeLink ? { linkUrl: safeLink } : {}),
          };
        });
      }

      report.expiringSoon = expiringSoon;
      await chrome.storage.local.set({ [STORAGE_KEYS.INVENTORY]: report });

      // Notify once per expiring campaign with open drops
      const rawNotifiedExp = await getNotifiedExpiring();
      const notifiedExp = {};
      for (const [k, ts] of Object.entries(rawNotifiedExp)) {
        if (nowReport - Number(ts || 0) < 14 * 24 * 60 * 60 * 1000) {
          notifiedExp[k] = ts;
        }
      }
      if (config.expirationAlertsEnabled !== false) {
        for (const item of expiringSoon) {
          const expKey = \`\${item.gameName}::\${Math.floor(item.expiresAt / 3600000)}\`;
          if (!notifiedExp[expKey]) {
            notifiedExp[expKey] = nowReport;
            await pushHistory({
              kind: "expiring",
              gameName: item.gameName,
              message: \`Drops campaign ends soon (\${item.label}) — finish watching before it expires.\`,
            });
            await notifyUser(
              \`Ending soon — \${item.gameName}\`,
              \`\${item.label} before this Twitch Drops campaign expires.\`
            );
          }
        }
      }
      await chrome.storage.local.set({ [STORAGE_KEYS.NOTIFIED_EXPIRING]: notifiedExp });

      // Notify once for drops at 100% that require game account linking
      const notified = await getNotifiedUnlinked();
      for (const item of report.linkRequired || []) {
        const key = \`\${item.gameName}::\${item.dropName}\`;
        if (!config.notifyOnceForUnlinked || !notified[key]) {
          notified[key] = Date.now();
          await pushHistory({
            kind: "link_required",
            gameName: item.gameName,
            message: \`"\${item.dropName}" is 100% complete — connect your Twitch account to \${item.gameName} to claim it.\`,
          });
          await notifyUser(
            "Account link required",
            \`\${item.dropName} (\${item.gameName}) is ready once you link your account.\`
          );
        }
      }
      await chrome.storage.local.set({ [STORAGE_KEYS.NOTIFIED_UNLINKED]: notified });

      const normGame = (v) =>
        String(v || "")
          .toLowerCase()
          .replace(/['’]/g, "")
          .replace(/[^a-z0-9]+/g, " ")
          .trim();

      const inProgressTextNorm = normGame(report.inProgressSectionText || "");

      for (const g of report.byGame || []) {
        if ((g.inProgressCount || 0) > 0 || (g.readyToClaimCount || 0) > 0) {
          await clearGameFromNoDropsCache(g.gameName, g.categorySlug);
        }
      }

      const campaignsState = await getCampaignsState();

      // Pause (or auto-close) tabs where all claimable drops are finished; resume paused tabs if new drops appeared
      const tabs = await getLockedTabs();
      let closedQueueTab = false;
      let closedFinishedTab = false;
      for (const [idStr, lock] of Object.entries(tabs)) {
        const id = Number(idStr);
        const targetNorm = normGame(lock.gameName);
        const targetSlug = normGame(lock.categorySlug || lock.gameName);

        const matchingGames = (report.byGame || []).filter((g) => {
          const gNorm = normGame(g.gameName);
          const gSlug = normGame(g.categorySlug || g.gameName);
          return (
            (gNorm && (gNorm === targetNorm || gNorm.includes(targetNorm) || targetNorm.includes(gNorm))) ||
            (gSlug && (gSlug === targetSlug || gSlug.includes(targetSlug) || targetSlug.includes(gSlug)))
          );
        });

        const totalInProgress = matchingGames.reduce((sum, g) => sum + (g.inProgressCount || 0), 0);
        const totalReady = matchingGames.reduce((sum, g) => sum + (g.readyToClaimCount || 0), 0);
        const hasOpenClaimable = totalInProgress > 0 || totalReady > 0;
        const justClaimedRecently = Boolean(lock.lastClaimedAt && Date.now() - lock.lastClaimedAt < 300000);

        // Remember if we see open drops again so future campaigns can auto-pause normally
        if (hasOpenClaimable && lock.manualUnpaused) {
          lock.manualUnpaused = false;
        }

        // Check whether the game name/slug still appears inside the parsed "In Progress" section
        const mentionedInInProgress =
          Boolean(inProgressTextNorm) &&
          ((targetNorm && inProgressTextNorm.includes(targetNorm)) ||
            (targetSlug && inProgressTextNorm.includes(targetSlug)));

        if (hasOpenClaimable || mentionedInInProgress) {
          lock.seenInInventory = true;
        }

        // Watch-time no-progress watchdog: if a stream produced 0 inventory progress after >= 8m, switch streamer or park/close
        const noProgressAfterWatch =
          config.verifyActiveDropsCampaigns !== false &&
          lock.status === "watching" &&
          !lock.manualUnpaused &&
          !lock.officialDropsSignalConfirmed &&
          Boolean(lock.channel) &&
          Boolean(lock.streamStartedAt) &&
          nowReport - lock.streamStartedAt >= 8 * 60 * 1000 &&
          (lock.currentStreamWatchMin || 0) >= 6 &&
          report.inProgressSectionParsed === true &&
          Number(report.scannedAt || 0) >= lock.streamStartedAt + 5 * 60 * 1000 &&
          matchingGames.length === 0 &&
          !mentionedInInProgress;

        if (noProgressAfterWatch) {
          const campaignOpen = Boolean(
            campaignsState?.parsed &&
              Array.isArray(campaignsState.openGames) &&
              nowReport - Number(campaignsState.scannedAt || 0) <= CAMPAIGNS_FRESH_MS &&
              campaignsState.openGames.some((g) => gameMatchesEntry(lock.gameName, lock.categorySlug, g))
          );
          if (campaignOpen) {
            const badCh = String(lock.channel || "").trim().toLowerCase();
            if (badCh && !(lock.excludedChannels || []).includes(badCh)) {
              lock.excludedChannels = [...(lock.excludedChannels || []).slice(-24), badCh];
            }
            tabs[id] = lock;
            await saveLockedTabs(tabs);
            await redirectTabToGameDirectory(
              id,
              lock,
              \`No Drops progress after 8m on \${lock.channel} — switching streamer for \${lock.gameName}.\`,
              "redirect"
            );
            continue;
          }
          const noDropsRes = await handleNoActiveDropsForTab(
            id,
            lock,
            \`No Drops progress after 8m on \${lock.channel} — \${lock.gameName} has no verified active Drops campaign.\`,
            \`No Drops progress — \${lock.gameName}\`,
            config
          );
          if (noDropsRes.action === "CLOSED_QUEUE_TAB") {
            delete tabs[id];
            closedQueueTab = true;
          } else {
            const refreshedTabs = await getLockedTabs();
            tabs[id] = refreshedTabs[id] || lock;
          }
          continue;
        }

        // Guard against pausing a brand-new stream with official Drops UI / open campaign before Twitch credits the first 1%
        const confirmedOpenWait =
          (Boolean(lock.officialDropsSignalConfirmed) ||
            isGameConfirmedActiveCampaign(lock.gameName, lock.categorySlug, campaignsState, report)) &&
          !lock.seenInInventory &&
          Boolean(lock.streamStartedAt) &&
          nowReport - lock.streamStartedAt < 15 * 60 * 1000;

        // Only mark as "missing from In Progress" if this game was previously confirmed in Inventory (never pause newly started games)
        const disappearedAfterBeingSeen =
          Boolean(lock.seenInInventory) &&
          Boolean(report.inProgressSectionParsed) &&
          !mentionedInInProgress &&
          !confirmedOpenWait;

        const shouldPause =
          !hasOpenClaimable &&
          !lock.manualUnpaused &&
          config.pauseWhenAllClaimableComplete &&
          lock.status === "watching" &&
          (matchingGames.length > 0 || justClaimedRecently || disappearedAfterBeingSeen);

        if (shouldPause) {
          if (config.autoCloseFinishedTabs === true) {
            notifiedAutoplayTabs.delete(id);
            delete tabs[id];
            await removeStartupLockSnapshot(lock);
            await clearAlarmsForTab(id);
            try {
              await chrome.tabs.remove(id);
            } catch {
              // Tab may already be closed
            }
            closedFinishedTab = true;
            await pushHistory({
              kind: "paused",
              gameName: lock.gameName,
              message: \`All claimable drops collected — auto-closed \${lock.gameName} tab.\`,
            });
            await notifyUser(
              \`All drops claimed — \${lock.gameName}\`,
              "Closed finished tab automatically."
            );
          } else {
            lock.status = "paused_complete";
            lock.channel = "";
            lock.lastWatchTickAt = null;
            lock.streamStartedAt = null;
            lock.currentStreamWatchMin = 0;
            lock.lastReason = \`All claimable drops collected · parked on category page to save memory · checking every \${config.checkupIntervalMin}m\`;
            tabs[id] = lock;
            await scheduleAlarmsForTab(id, lock);
            await applyTabGuardFlags(id, lock);
            // Navigate away from the heavy stream player/chat page to the lightweight category directory
            const targetUrl = directoryUrlForGame(lock.gameName, lock.categorySlug);
            try {
              const tabInfo = await chrome.tabs.get(id);
              const currentClean = String(tabInfo?.url || "").split("#")[0];
              if (!tabInfo?.discarded && currentClean !== targetUrl.split("#")[0]) {
                await chrome.tabs.update(id, { url: targetUrl });
              } else if (!tabInfo?.discarded) {
                chrome.tabs.sendMessage(id, { type: "DROPGUARD_SET_PAUSED", paused: true, lock }).catch(() => {});
                if (config.unloadParkedTabs !== false) {
                  await discardTabSafely(id);
                }
              }
            } catch {
              // Tab may already be closed
            }
            await notifyUser(
              \`All drops claimed — \${lock.gameName}\`,
              \`Parked on the category page to save memory. DropGuard will check again in \${config.checkupIntervalMin} minutes.\`
            );
          }
        } else if (hasOpenClaimable && lock.status === "paused_complete" && !lock.manualPaused && !lock.quietHoursPaused) {
          lock.status = "watching";
          lock.manualUnpaused = false;
          lock.lastReason = "New drop campaign detected — starting a live stream";
          tabs[id] = lock;
          await scheduleAlarmsForTab(id, lock);
          await applyTabGuardFlags(id, lock);
          await notifyUser(
            \`New drops available — \${lock.gameName}\`,
            "Starting a live DropsEnabled stream automatically."
          );
          const targetUrl = directoryUrlForGame(lock.gameName, lock.categorySlug);
          try {
            const tabInfo = await chrome.tabs.get(id);
            const currentClean = String(tabInfo?.url || "").split("#")[0];
            const isCategoryUrl = currentClean.toLowerCase().includes("/directory/category/") || currentClean.toLowerCase().includes("/directory/game/");
            if (tabInfo?.discarded || !isCategoryUrl) {
              await chrome.tabs.update(id, { url: targetUrl });
            } else {
              chrome.tabs.sendMessage(id, { type: "DROPGUARD_SET_PAUSED", paused: false, lock }).catch(() => {});
            }
          } catch {
            // Tab may already be closed
          }
        }
      }
      await saveLockedTabs(tabs);
      await advanceGameRotationQueue(report, config, tabs, { bypassCooldown: closedQueueTab || closedFinishedTab });
      await updateToolbarBadge();
      const wakeInfo = tabId ? pendingInventoryWakeTabIds.get(tabId) : null;
      const recentlyWoken = Boolean(wakeInfo && Date.now() - wakeInfo.at < 15000);
      const hasInFlightClaimOnTab = Array.from(inFlightClaimLocks.values()).some(
        (l) => l && l.tabId === tabId && Date.now() < l.expiresAt
      );
      if (
        config.unloadIdleInventoryTab !== false &&
        tabId &&
        !tabs[tabId] &&
        isInventoryTabUrl(sender.tab?.url) &&
        !recentlyWoken &&
        !hasInFlightClaimOnTab &&
        !report?.hasReadyClaimButtons &&
        Date.now() - lastDropClaimedAt > 20000
      ) {
        pendingInventoryWakeTabIds.delete(tabId);
        await discardTabSafely(tabId);
      }
      sendResponse({ ok: true });
      return;
    }

    async function advanceGameRotationQueue(report, config, tabs, options = {}) {
      const { bypassCooldown = false } = options;
      if (!config || !config.rotationQueueEnabled) return { rotated: false, reason: "Queue disabled" };
      if (isWithinQuietHours(config) && config.quietHoursMode === "park_tabs") {
        return { rotated: false, reason: "Quiet Hours active — tabs parked" };
      }
      const queue = Array.isArray(config.gameRotationQueue)
        ? config.gameRotationQueue.map((g) => String(g || "").trim()).filter(Boolean)
        : [];
      if (queue.length === 0) return { rotated: false, reason: "Queue is empty" };

      const now = Date.now();
      if (!bypassCooldown && lastRotationLaunchAt && now - lastRotationLaunchAt < ROTATION_LAUNCH_COOLDOWN_MS) {
        return { rotated: false, reason: "Rotation cooldown active" };
      }

      const maxOpenTabs = Math.max(1, Math.min(6, Number(config.rotationMaxOpenTabs) || 2));
      const allLocks = Object.entries(tabs || {});
      const activeWatching = allLocks.filter(([, l]) => l && l.status !== "paused_complete");
      if (activeWatching.length >= maxOpenTabs) {
        return { rotated: false, reason: \`Already watching \${activeWatching.length}/\${maxOpenTabs} games\` };
      }

      const normGame = (v) =>
        String(v || "")
          .toLowerCase()
          .replace(/['’]/g, "")
          .replace(/[^a-z0-9]+/g, " ")
          .trim();

      const byGame = Array.isArray(report?.byGame) ? report.byGame : [];
      const [campaignsState, noDropsCache] = await Promise.all([getCampaignsState(), getNoDropsCache()]);
      if (!campaignsState?.scannedAt || now - Number(campaignsState.scannedAt || 0) > 15 * 60 * 1000) {
        void pokeOpenCampaignsTabs();
      }
      const alertWindowMs = Math.max(1, Math.min(72, Number(config.expirationAlertHours) || 12)) * 3600000;
      const candidates = [];

      for (let queueIndex = 0; queueIndex < queue.length; queueIndex += 1) {
        const queuedGame = queue[queueIndex];
        const qNorm = normGame(queuedGame);
        const qSlug = slugifyGame(queuedGame);
        if (!qNorm) continue;

        const matchingLocks = allLocks.filter(([, l]) => {
          const lNorm = normGame(l.gameName);
          const lSlug = normGame(l.categorySlug || l.gameName);
          return lNorm === qNorm || lSlug === qNorm || lSlug === normGame(qSlug);
        });

        // Skip if currently watching, manually paused, or parked for Quiet Hours
        if (matchingLocks.some(([, l]) => l.status !== "paused_complete" || l.manualPaused || l.quietHoursPaused)) {
          continue;
        }

        const matchingInv = byGame.filter((g) => {
          const gNorm = normGame(g.gameName);
          const gSlug = normGame(g.categorySlug || g.gameName);
          return (
            (gNorm && (gNorm === qNorm || gNorm.includes(qNorm) || qNorm.includes(gNorm))) ||
            (gSlug && (gSlug === qNorm || gSlug.includes(qNorm) || qNorm.includes(gSlug)))
          );
        });
        const openDrops = matchingInv.reduce(
          (sum, g) => sum + (g.inProgressCount || 0) + (g.readyToClaimCount || 0),
          0
        );

        // If inventory already knows this game has 0 open claimable drops, skip it
        if (matchingInv.length > 0 && openDrops === 0) {
          continue;
        }

        // Skip queued games known to have no active open campaign on /drops/campaigns or cached empty recently
        if (
          config.verifyActiveDropsCampaigns !== false &&
          (isGameVerifiedNoCampaign(queuedGame, qSlug, campaignsState, report) ||
            (openDrops === 0 && isGameInNoDropsCache(queuedGame, qSlug, noDropsCache, config)))
        ) {
          continue;
        }

        const parkedEntry = matchingLocks.find(([, l]) => l.status === "paused_complete" && !l.manualPaused);
        if (
          parkedEntry &&
          openDrops === 0 &&
          (report?.scannedAt ||
            isGameInNoDropsCache(queuedGame, qSlug, noDropsCache, config) ||
            /^No (?:verified |active )?Drops/i.test(parkedEntry[1]?.lastReason || ""))
        ) {
          continue;
        }

        let soonestExpiresAt = Infinity;
        for (const g of matchingInv) {
          const exp = Number(g.expiresAt);
          if (Number.isFinite(exp) && exp > now && exp < soonestExpiresAt) {
            soonestExpiresAt = exp;
          }
        }
        const isExpiringSoon =
          config.prioritizeExpiringCampaigns !== false &&
          openDrops > 0 &&
          soonestExpiresAt < Infinity &&
          soonestExpiresAt - now <= alertWindowMs;

        candidates.push({
          queuedGame,
          qSlug,
          parkedEntry,
          queueIndex,
          soonestExpiresAt,
          isExpiringSoon,
        });
      }

      if (candidates.length === 0) {
        return { rotated: false, reason: "No eligible queued games to launch" };
      }

      if (config.prioritizeExpiringCampaigns !== false) {
        candidates.sort((a, b) => {
          if (a.isExpiringSoon !== b.isExpiringSoon) return a.isExpiringSoon ? -1 : 1;
          if (a.isExpiringSoon && b.isExpiringSoon && a.soonestExpiresAt !== b.soonestExpiresAt) {
            return a.soonestExpiresAt - b.soonestExpiresAt;
          }
          return a.queueIndex - b.queueIndex;
        });
      }

      const winner = candidates[0];
      const prioritySuffix = winner.isExpiringSoon ? " (prioritized — ending soon)" : "";

      if (winner.parkedEntry) {
        const [parkedIdStr, parkedLock] = winner.parkedEntry;
        const parkedId = Number(parkedIdStr);
        parkedLock.status = "watching";
        parkedLock.manualUnpaused = false;
        parkedLock.autoplayBlocked = false;
        parkedLock.lastReason = "Started from Game Rotation Queue" + prioritySuffix;
        tabs[parkedId] = parkedLock;
        lastRotationLaunchAt = now;
        await saveLockedTabs(tabs);
        await scheduleAlarmsForTab(parkedId, parkedLock);
        await applyTabGuardFlags(parkedId, parkedLock);
        await resumeTabOnCategoryPage(parkedId, parkedLock);
        await pushHistory({
          kind: "resumed",
          gameName: parkedLock.gameName,
          message: \`Rotation Queue resumed \${parkedLock.gameName}\${prioritySuffix}.\`,
        });
        await notifyUser(
          \`DropGuard · Rotating to \${parkedLock.gameName}\`,
          winner.isExpiringSoon
            ? "Prioritized from your queue because this campaign ends soon."
            : "Resumed from your Game Rotation Queue."
        );
        return { rotated: true, gameName: parkedLock.gameName, action: "resumed" };
      }

      // Otherwise open a new locked tab for the chosen queued game
      const created = await chrome.tabs.create({
        url: directoryUrlForGame(
          winner.queuedGame,
          winner.qSlug,
          config.prefer160pFewestViewers !== false || config.affiliatesOnlyLowestViewers !== false
        ),
        active: false,
      });
      if (created?.id) {
        const newLock = {
          tabId: created.id,
          gameName: winner.queuedGame,
          categorySlug: winner.qSlug,
          channel: "",
          status: "watching",
          openedByQueue: true,
          lastReason: "Opened by Game Rotation Queue" + prioritySuffix,
          lastRefreshAt: now,
          lastCheckupAt: null,
          redirectCount: 0,
          excludedChannels: [],
          no160pAttempts: 0,
          no160pFallback: false,
          nonAffiliateAttempts: 0,
          nonAffiliateFallback: false,
          volumePercent: config.volumePercent,
        };
        tabs[created.id] = newLock;
        lastRotationLaunchAt = now;
        await saveLockedTabs(tabs);
        await scheduleAlarmsForTab(created.id, newLock);
        await applyTabGuardFlags(created.id, newLock);
        await pushHistory({
          kind: "resumed",
          gameName: winner.queuedGame,
          message: \`Rotation Queue opened a locked tab for \${winner.queuedGame}\${prioritySuffix}.\`,
        });
        await notifyUser(
          \`DropGuard · Rotating to \${winner.queuedGame}\`,
          winner.isExpiringSoon
            ? "Prioritized from your queue because this campaign ends soon."
            : "Started the next game in your rotation queue."
        );
        return { rotated: true, gameName: winner.queuedGame, action: "opened" };
      }

      return { rotated: false, reason: "No eligible queued games to launch" };
    }

    if (message.type === "DROPGUARD_BRIDGE_GET_SNAPSHOT") {
      const snapshot = await buildDashboardSnapshot();
      sendResponse({ ok: true, snapshot });
      return;
    }

    if (message.type === "DROPGUARD_BRIDGE_OPEN_LOCKED_TAB") {
      const gameName = String(message.gameName || "").trim();
      if (!gameName) {
        sendResponse({ ok: false, error: "Game name is required" });
        return;
      }
      const config = await getConfig();
      const categorySlug = message.categorySlug || slugifyGame(gameName);
      await clearGameFromNoDropsCache(gameName, categorySlug);
      const created = await chrome.tabs.create({
        url: directoryUrlForGame(
          gameName,
          categorySlug,
          config.prefer160pFewestViewers !== false || config.affiliatesOnlyLowestViewers !== false
        ),
        active: Boolean(message.focus),
      });
      if (created?.id) {
        const tabs = await getLockedTabs();
        const lock = {
          tabId: created.id,
          gameName,
          categorySlug,
          channel: "",
          status: "watching",
          openedByQueue: false,
          lastReason: "Opened & locked from dashboard",
          lastRefreshAt: Date.now(),
          lastCheckupAt: null,
          redirectCount: 0,
          excludedChannels: [],
          no160pAttempts: 0,
          no160pFallback: false,
          nonAffiliateAttempts: 0,
          nonAffiliateFallback: false,
          volumePercent: config.volumePercent,
        };
        tabs[created.id] = lock;
        await saveLockedTabs(tabs);
        await scheduleAlarmsForTab(created.id, lock);
        await applyTabGuardFlags(created.id, lock);
      }
      const snapshot = await buildDashboardSnapshot();
      sendResponse({ ok: true, snapshot });
      return;
    }

    if (message.type === "DROPGUARD_BRIDGE_CLOSE_TAB") {
      const targetTabId = Number(message.tabId);
      if (targetTabId) {
        const tabs = await getLockedTabs();
        const removedLock = tabs[targetTabId];
        if (removedLock) {
          delete tabs[targetTabId];
          await saveLockedTabs(tabs);
          await removeStartupLockSnapshot(removedLock);
          await clearAlarmsForTab(targetTabId);
        }
        try {
          await chrome.tabs.remove(targetTabId);
        } catch {
          // Tab may already be closed
        }
      }
      const snapshot = await buildDashboardSnapshot();
      sendResponse({ ok: true, snapshot });
      return;
    }

    if (message.type === "DROPGUARD_BRIDGE_REFRESH_TAB") {
      const targetTabId = Number(message.tabId);
      if (targetTabId) {
        try {
          await chrome.tabs.reload(targetTabId);
          const tabs = await getLockedTabs();
          if (tabs[targetTabId]) {
            tabs[targetTabId].lastRefreshAt = Date.now();
            tabs[targetTabId].lastReason = "Manually refreshed from dashboard";
            await saveLockedTabs(tabs);
          }
          await pushHistory({
            kind: "refresh",
            gameName: tabs[targetTabId]?.gameName || "Twitch",
            message: \`Refreshed \${tabs[targetTabId]?.gameName || "Twitch"} tab from dashboard.\`,
          });
        } catch {
          // Ignore closed tab
        }
      }
      const snapshot = await buildDashboardSnapshot();
      sendResponse({ ok: true, snapshot });
      return;
    }

    if (message.type === "DROPGUARD_BRIDGE_FOCUS_TAB") {
      const targetTabId = Number(message.tabId);
      if (targetTabId) {
        try {
          const tab = await chrome.tabs.update(targetTabId, { active: true });
          if (tab?.windowId) {
            await chrome.windows.update(tab.windowId, { focused: true });
          }
        } catch {
          // Ignore closed tab
        }
      }
      sendResponse({ ok: true });
      return;
    }

    if (message.type === "DROPGUARD_BRIDGE_CHECKUP_TAB") {
      const targetTabId = Number(message.tabId);
      const tabs = await getLockedTabs();
      const lock = tabs[targetTabId];
      if (lock) {
        lock.lastCheckupAt = Date.now();
        lock.lastReason = "Manual checkup triggered from dashboard";
        tabs[targetTabId] = lock;
        await saveLockedTabs(tabs);
        await pushHistory({
          kind: "checkup",
          gameName: lock.gameName,
          message: \`Ran manual drop checkup for \${lock.gameName} from dashboard.\`,
        });
      }
      await ensureInventoryTabSweep();
      const snapshot = await buildDashboardSnapshot();
      sendResponse({ ok: true, snapshot });
      return;
    }

    if (message.type === "DROPGUARD_BRIDGE_SCAN_INVENTORY") {
      await ensureInventoryTabSweep({ forceOpen: true });
      const snapshot = await buildDashboardSnapshot();
      sendResponse({ ok: true, snapshot });
      return;
    }

    if (message.type === "DROPGUARD_BRIDGE_SCAN_CAMPAIGNS") {
      const twitchTabs = await chrome.tabs.query({ url: "https://www.twitch.tv/*" }).catch(() => []);
      const existingCampaignTabs = (twitchTabs || []).filter((t) =>
        /^https:\\/\\/www\\.twitch\\.tv\\/(?:[a-z]{2}(?:-[a-z]{2})?\\/)?drops\\/campaigns\\b/i.test(
          String(t?.url || t?.pendingUrl || "")
        )
      );
      if (existingCampaignTabs.length > 0) {
        for (const t of existingCampaignTabs) {
          if (!t?.id) continue;
          if (t.discarded) {
            await chrome.tabs.reload(t.id).catch(() => {});
          } else {
            chrome.tabs.sendMessage(t.id, { type: "DROPGUARD_SCAN_CAMPAIGNS" }).catch(() => {});
          }
        }
      } else {
        await chrome.tabs.create({
          url: "https://www.twitch.tv/drops/campaigns",
          active: Boolean(message.focus),
        });
      }
      const snapshot = await buildDashboardSnapshot();
      sendResponse({ ok: true, snapshot });
      return;
    }

    if (message.type === "DROPGUARD_BRIDGE_ADD_TO_QUEUE") {
      const gameName = String(message.gameName || "").trim();
      const remove = Boolean(message.remove);
      if (!gameName) {
        sendResponse({ ok: false, error: "Game name required" });
        return;
      }
      const current = await getConfig();
      const existingQueue = Array.isArray(current.gameRotationQueue) ? [...current.gameRotationQueue] : [];
      const targetNorm = normGameName(gameName);
      const isAlreadyQueued = existingQueue.some((g) => normGameName(g) === targetNorm);
      let nextQueue = existingQueue;
      let nextEnabled = Boolean(current.rotationQueueEnabled);
      if (remove) {
        nextQueue = existingQueue.filter((g) => normGameName(g) !== targetNorm);
      } else {
        if (!isAlreadyQueued) {
          nextQueue.push(gameName);
        }
        nextEnabled = true;
      }
      const patch = {
        gameRotationQueue: nextQueue,
        rotationQueueEnabled: nextEnabled,
      };
      const nextConfig = await persistUserConfig({ ...current, ...patch }, patch);
      if (!remove) {
        await clearGameFromNoDropsCache(gameName, slugifyGame(gameName));
        const [invState, tabs] = await Promise.all([getInventoryState(), getLockedTabs()]);
        await advanceGameRotationQueue(invState || { byGame: [] }, nextConfig, tabs, { bypassCooldown: true });
      }
      const snapshot = await buildDashboardSnapshot();
      sendResponse({ ok: true, inQueue: !remove, snapshot });
      return;
    }

    if (message.type === "DROPGUARD_BRIDGE_UPDATE_CONFIG") {
      const current = await getConfig();
      const patch = message.config || {};
      const next = await persistUserConfig({ ...current, ...patch }, patch);
      chrome.alarms.create(INVENTORY_SWEEP_ALARM, {
        periodInMinutes: Math.max(MIN_INVENTORY_SWEEP_MIN, Number(next.claimSweepIntervalMin) || MIN_INVENTORY_SWEEP_MIN),
      });
      if (
        next.refreshIntervalMin !== current.refreshIntervalMin ||
        next.checkupIntervalMin !== current.checkupIntervalMin
      ) {
        const locked = await getLockedTabs();
        for (const [idStr, lock] of Object.entries(locked)) {
          await scheduleAlarmsForTab(Number(idStr), lock);
        }
      }
      await enforceGuardsOnAllLockedTabs();
      await applyQuietHoursSchedule(next);
      await updateToolbarBadge();
      if (
        next.updateCheckRepo !== current.updateCheckRepo ||
        (next.updateCheckEnabled && !current.updateCheckEnabled)
      ) {
        await checkForExtensionUpdates({ force: true, notify: false });
      }
      // Push updated config to active Twitch tabs immediately
      const twitchTabs = await chrome.tabs.query({ url: "https://www.twitch.tv/*" }).catch(() => []);
      for (const t of twitchTabs) {
        if (t.id) {
          chrome.tabs.sendMessage(t.id, { type: "DROPGUARD_RECHECK_NOW" }).catch(() => {});
        }
      }
      const snapshot = await buildDashboardSnapshot();
      sendResponse({ ok: true, snapshot });
      return;
    }

    if (message.type === "DROPGUARD_BRIDGE_CHECK_UPDATES") {
      const updateState = await checkForExtensionUpdates({ force: true, notify: false });
      const snapshot = await buildDashboardSnapshot();
      sendResponse({ ok: true, updateState, snapshot });
      return;
    }

    if (message.type === "DROPGUARD_BRIDGE_RUN_ROTATION") {
      const config = await getConfig();
      const tabs = await getLockedTabs();
      const invRes = await chrome.storage.local.get(STORAGE_KEYS.INVENTORY);
      const report = invRes[STORAGE_KEYS.INVENTORY] || { byGame: [] };
      const result = await advanceGameRotationQueue(report, config, tabs, { bypassCooldown: true });
      const snapshot = await buildDashboardSnapshot();
      sendResponse({ ok: true, result, snapshot });
      return;
    }

    if (message.type === "DROPGUARD_BRIDGE_CLEAR_HISTORY") {
      await chrome.storage.local.set({ [STORAGE_KEYS.HISTORY]: [] });
      const snapshot = await buildDashboardSnapshot();
      sendResponse({ ok: true, snapshot });
      return;
    }

    sendResponse({ ok: false, error: "Unknown message type" });
  })();

  return true;
});
`;

  const content = `// DropGuard Content Script (runs on https://www.twitch.tv/*)
// - Keeps locked game streams at 1% unmuted volume
// - Detects raids, game changes, offline channels, and missing DropsEnabled tags
// - Picks the top matching live stream on category directory pages
// - Auto-claims finished drops on /drops/inventory and flags link-required rewards

(function () {
  if (globalThis.__dropGuardContentLoaded) return;
  globalThis.__dropGuardContentLoaded = true;

  const matcher = globalThis.DropGuardMatcher;
  let currentLock = null;
  let currentConfig = {
    volumePercent: ${config.volumePercent},
    customDropsTags: ${JSON.stringify(config.customDropsTags)},
    priorityDropsTags: ${JSON.stringify(config.priorityDropsTags)},
    keepStreamQualityLowest: ${config.keepStreamQualityLowest},
    muteTabOnly: ${config.muteTabOnly},
    preventTabSleep: ${config.preventTabSleep},
    autoClaimChannelPoints: ${config.autoClaimChannelPoints},
    autoOpenInventoryTab: ${config.autoOpenInventoryTab},
    chatMentionAlertsEnabled: ${config.chatMentionAlertsEnabled},
    twitchUsernameOverride: ${JSON.stringify(config.twitchUsernameOverride)},
    skipPaidSubCampaigns: ${config.skipPaidSubCampaigns},
    smartStallDetection: ${config.smartStallDetection},
    verifyActiveDropsCampaigns: ${config.verifyActiveDropsCampaigns !== false},
    prefer160pFewestViewers: ${config.prefer160pFewestViewers !== false},
    affiliatesOnlyLowestViewers: ${config.affiliatesOnlyLowestViewers !== false},
    gameStreamerRules: ${JSON.stringify(config.gameStreamerRules || {})},
    expirationAlertsEnabled: ${config.expirationAlertsEnabled !== false},
    expirationAlertHours: ${Math.max(1, Math.min(72, Number(config.expirationAlertHours) || 12))},
    prioritizeExpiringCampaigns: ${config.prioritizeExpiringCampaigns !== false},
    unloadParkedTabs: ${config.unloadParkedTabs !== false},
    unloadIdleInventoryTab: ${config.unloadIdleInventoryTab !== false},
    liteStreamMode: ${config.liteStreamMode !== false},
    autoResumeOnStartup: ${config.autoResumeOnStartup !== false},
    backgroundAutoplayGuard: ${config.backgroundAutoplayGuard !== false},
    autoCloseFinishedTabs: ${Boolean(config.autoCloseFinishedTabs)},
  };
  const LITE_STYLE_ID = "dropguard-lite-style";
  let liteChatCollapseAttemptedForChannel = "";
  let statusBannerEl = null;
  let lastObservedUrl = location.href;
  let pageEnteredAt = Date.now();
  let lastPickAttemptAt = 0;
  let failStreak = 0;
  let confirmedCampaign = false;
  let campaignAllowedChannels = [];
  let lastCampaignsScanAt = 0;
  let noVerifiedDropsSentForPath = "";
  let lastVideoTime = -1;
  let lastVideoProgressAt = 0;
  let stallSoftRetryAt = 0;
  let stallChannel = "";
  let playerErrorStreak = 0;
  let playerErrorRetryClicked = false;
  let dirObserver = null;
  let dirRetryTimer = null;
  let inventoryObserver = null;
  let inventoryMutationTimer = null;
  let chatObserver = null;
  let chatObservedChannel = "";
  let seenChatNodes = new WeakSet();
  const recentMentionDedup = new Map();
  let detectedTwitchLogin = "";
  let qualityAppliedForChannel = "";
  let qualityCheckedForChannel = "";
  let qualityHas160p = null;
  let qualityLowestHeight = 0;
  let qualityCheckAttempts = 0;
  let qualityWaitingFor160pCooldown = false;
  let qualityApplying = false;
  let nonAffiliateWaitingForCooldown = false;
  let detectedAffiliateRole = "";
  let lowViewerSortAttemptedForPath = "";
  let lastPointsClaimAt = 0;
  let inventoryFollowUpTimer = null;
  let isInventoryScanning = false;
  let lastInventoryScanAt = 0;
  let allowManualClaimOnce = false;
  let extensionInvalidated = false;
  let lastBannerSignature = "";
  const intervalIds = [];

  function isExtensionAlive() {
    if (extensionInvalidated) return false;
    try {
      const alive = Boolean(typeof chrome !== "undefined" && chrome.runtime && chrome.runtime.id);
      if (!alive) teardownExtensionContext();
      return alive;
    } catch {
      teardownExtensionContext();
      return false;
    }
  }

  function teardownExtensionContext() {
    if (extensionInvalidated) return;
    extensionInvalidated = true;
    while (intervalIds.length > 0) {
      clearInterval(intervalIds.pop());
    }
    if (dirObserver) {
      dirObserver.disconnect();
      dirObserver = null;
    }
    if (dirRetryTimer) {
      clearTimeout(dirRetryTimer);
      dirRetryTimer = null;
    }
    if (inventoryObserver) {
      inventoryObserver.disconnect();
      inventoryObserver = null;
    }
    if (inventoryMutationTimer) {
      clearTimeout(inventoryMutationTimer);
      inventoryMutationTimer = null;
    }
    if (chatObserver) {
      chatObserver.disconnect();
      chatObserver = null;
    }
    if (inventoryFollowUpTimer) {
      clearTimeout(inventoryFollowUpTimer);
      inventoryFollowUpTimer = null;
    }
    try {
      const styleEl = document.getElementById(LITE_STYLE_ID);
      if (styleEl) styleEl.remove();
    } catch {}
    try {
      document.removeEventListener("pointerdown", clearAutoplayBlockOnGesture, { capture: true });
      document.removeEventListener("keydown", clearAutoplayBlockOnGesture, { capture: true });
    } catch {}
  }

  function safeSendMessage(payload, callback) {
    if (!isExtensionAlive()) return false;
    try {
      if (typeof callback === "function") {
        chrome.runtime.sendMessage(payload, (res) => {
          try {
            if (chrome.runtime.lastError) return;
            callback(res);
          } catch {
            teardownExtensionContext();
          }
        });
      } else {
        chrome.runtime.sendMessage(payload, () => {
          void chrome.runtime.lastError;
        });
      }
      return true;
    } catch {
      teardownExtensionContext();
      return false;
    }
  }

  // Client-side Claim Lock & 30s Cooldown mirrors (backed by background.js storage ledger)
  const CLAIM_COOLDOWN_MS = 30000;
  const localClaimLocks = new Set();
  const localClaimCooldownUntil = new Map();
  const localSkippedDropKeys = new Set();

  const RESERVED_SLUGS = new Set([
    "directory",
    "downloads",
    "drops",
    "settings",
    "videos",
    "clips",
    "search",
    "subscriptions",
    "inventory",
    "wallet",
    "prime",
    "turbo",
    "jobs",
    "p",
    "u",
    "popout",
    "moderator",
    "dashboard",
    "following",
    "browse",
    "music",
    "esports",
    "team",
    "store",
    "messages",
    "friends",
    "payments",
  ]);

  // Pre-seed Twitch's own localStorage player preferences so reloads start unmuted at target volume
  function seedTwitchVolumePreference(percent) {
    const clamped = Math.max(0.01, Math.min(1, Number(percent || 1) / 100));
    try {
      localStorage.setItem("volume", String(clamped));
      localStorage.setItem("video-muted", JSON.stringify({ default: false }));
      if (currentConfig.keepStreamQualityLowest) {
        localStorage.setItem("video-quality", JSON.stringify({ default: "160p30" }));
      }
    } catch {
      // Ignore storage quota / privacy mode errors
    }
  }

  function clickMatureGateIfPresent() {
    const gateBtn =
      document.querySelector('[data-a-target="content-classification-gate-overlay-start-watching-button"]') ||
      document.querySelector('[data-a-target="player-overlay-mature-accept"]') ||
      Array.from(document.querySelectorAll("button")).find((btn) =>
        /^(start watching|accept|continue watching|visa ändå|fortsätt titta|weiter|anfangen|commencer)/i.test(
          (btn.textContent || "").trim()
        )
      );
    if (gateBtn && !gateBtn.disabled) {
      gateBtn.click();
    }
  }

  // Actively select 160p (or lowest available resolution) in Twitch's player quality menu,
  // and optionally switch away if a low-viewer stream has no 160p transcode option.
  function ensureLowestVideoQuality(channel) {
    const shouldCheck = currentConfig.keepStreamQualityLowest || currentConfig.prefer160pFewestViewers;
    if (!shouldCheck || !channel) return;
    if (qualityCheckedForChannel === channel || qualityApplying) return;
    if (qualityCheckAttempts >= 3 && qualityAppliedForChannel === channel) return;

    const settingsBtn = document.querySelector('[data-a-target="player-settings-button"]');
    if (!settingsBtn) return;

    qualityApplying = true;
    qualityCheckAttempts += 1;
    try {
      settingsBtn.click();
    } catch {
      qualityApplying = false;
      return;
    }

    window.setTimeout(() => {
      const qualityMenuBtn =
        document.querySelector('[data-a-target="player-settings-menu-item-quality"]') ||
        Array.from(document.querySelectorAll('[role="menuitem"]')).find((el) =>
          /quality|kvalitet|qualität|qualité|calidad/i.test(el.textContent || "")
        );

      if (!qualityMenuBtn) {
        try { settingsBtn.click(); } catch {}
        qualityApplying = false;
        return;
      }

      qualityMenuBtn.click();

      window.setTimeout(() => {
        const options = Array.from(
          document.querySelectorAll('[data-a-target="player-settings-submenu-quality-option"] input[type="radio"], [role="menuitemradio"]')
        );

        let targetOpt = null;
        let lowestHeight = Infinity;
        const availableHeights = [];

        for (const opt of options) {
          const container = opt.closest('[data-a-target="player-settings-submenu-quality-option"]') || opt;
          const label = (container.textContent || opt.getAttribute("aria-label") || "").trim();
          const resMatch = label.match(/(\\d{3,4})p/i);
          if (!resMatch) continue;
          const height = Number(resMatch[1]);
          if (!availableHeights.includes(height)) {
            availableHeights.push(height);
          }
          if (height === 160) {
            targetOpt = opt;
            lowestHeight = 160;
          } else if (height < lowestHeight) {
            lowestHeight = height;
            targetOpt = opt;
          }
        }

        const has160p = availableHeights.includes(160);
        if (currentConfig.keepStreamQualityLowest && targetOpt && qualityAppliedForChannel !== channel) {
          try {
            targetOpt.click();
          } catch {}
          qualityAppliedForChannel = channel;
        }

        if (availableHeights.length > 0) {
          availableHeights.sort((a, b) => a - b);
          qualityCheckedForChannel = channel;
          qualityHas160p = has160p;
          qualityLowestHeight = lowestHeight;

          if (currentConfig.prefer160pFewestViewers && !has160p && !currentLock?.no160pFallback) {
            safeSendMessage(
              {
                type: "DROPGUARD_NO_160P",
                channel,
                lowestHeight,
                availableHeights,
              },
              (res) => {
                if (!res) return;
                if (res.action === "COOLDOWN") {
                  qualityWaitingFor160pCooldown = true;
                } else if (res.action === "FALLBACK_KEEP") {
                  qualityWaitingFor160pCooldown = false;
                  if (currentLock) currentLock.no160pFallback = true;
                }
              }
            );
          } else if (has160p) {
            qualityWaitingFor160pCooldown = false;
          }
        }

        // Close the settings popover cleanly
        window.setTimeout(() => {
          try { settingsBtn.click(); } catch {}
          qualityApplying = false;
        }, 120);
      }, 240);
    }, 180);
  }

  let autoplayUnmuteBlocked = false;
  let autoplayMutedFallback = false;
  let autoplayBlockedReported = false;
  let autoplayPausedStartAt = 0;
  let autoplayPlayBtnAttempted = false;

  function canUnmuteNow() {
    if (autoplayUnmuteBlocked || autoplayMutedFallback) return false;
    try {
      if (navigator.userActivation) {
        return Boolean(navigator.userActivation.hasBeenActive || navigator.userActivation.isActive);
      }
    } catch {
      // Ignore unsupported userActivation API
    }
    return true;
  }

  function clearAutoplayBlockOnGesture() {
    autoplayUnmuteBlocked = false;
    autoplayMutedFallback = false;
    autoplayPausedStartAt = 0;
    autoplayPlayBtnAttempted = false;
    if (!currentLock || currentLock.status === "paused_complete") return;
    const minVolume = Math.max(0.01, Math.min(1, Number(currentConfig.volumePercent || 1) / 100));
    document.querySelectorAll("video").forEach((video) => {
      if (video.volume < minVolume - 0.001) video.volume = minVolume;
      if (video.muted) video.muted = false;
      if (video.paused && !video.ended) {
        video.play().catch(() => {});
      }
    });
    if (autoplayBlockedReported) {
      autoplayBlockedReported = false;
      safeSendMessage({
        type: "DROPGUARD_AUTOPLAY_STATUS",
        blocked: false,
        channel: detectCurrentChannelSlug() || currentLock.channel || "",
      });
    }
  }

  document.addEventListener("pointerdown", clearAutoplayBlockOnGesture, { capture: true, passive: true });
  document.addEventListener("keydown", clearAutoplayBlockOnGesture, { capture: true, passive: true });

  function enforcePlayerAudioAndPauseState() {
    if (!currentLock) return;
    clickMatureGateIfPresent();

    const videos = document.querySelectorAll("video");
    const minVolume = Math.max(0.01, Math.min(1, Number(currentConfig.volumePercent || 1) / 100));

    videos.forEach((video) => {
      if (!video.dataset.dgBound) {
        video.dataset.dgBound = "1";
        video.addEventListener("volumechange", () => {
          if (!currentLock || currentLock.status === "paused_complete") return;
          if (!video.paused && video.muted && canUnmuteNow()) {
            video.muted = false;
          }
          // Allow any manual volume >= minVolume; only nudge up if dropped below floor (e.g. 0%)
          if (video.volume < minVolume - 0.001) {
            video.volume = minVolume;
          }
        });
        video.addEventListener("play", () => {
          autoplayPausedStartAt = 0;
          autoplayPlayBtnAttempted = false;
          if (autoplayBlockedReported) {
            autoplayBlockedReported = false;
            safeSendMessage({
              type: "DROPGUARD_AUTOPLAY_STATUS",
              blocked: false,
              channel: detectCurrentChannelSlug() || currentLock?.channel || "",
            });
          }
          // If the user manually clicked Play after DropGuard paused the stream, honor it!
          if (currentLock?.status === "paused_complete") {
            if (Date.now() < dgAutoPauseGuardUntil) {
              video.pause();
            } else {
              currentLock.status = "watching";
              currentLock.manualPaused = false;
              currentLock.manualUnpaused = true;
              safeSendMessage({ type: "DROPGUARD_MANUAL_RESUME" });
              renderStatusBanner(
                \`DropGuard · \${currentLock.gameName} manually resumed\`,
                [
                  { actionLabel: "Skip stream", onAction: () => triggerSkipStream(), variant: "secondary" },
                  { actionLabel: "Pause", onAction: () => triggerManualPause() },
                ]
              );
            }
          }
        });
      }

      if (currentLock.status === "paused_complete") {
        if (!video.paused) video.pause();
        return;
      }

      if (video.paused && !video.ended) {
        if (!autoplayPausedStartAt) autoplayPausedStartAt = Date.now();
        if (!video.dataset.dgInitialized || video.volume < minVolume - 0.001) {
          video.volume = minVolume;
          video.dataset.dgInitialized = "1";
        }
        const allowUnmute = canUnmuteNow() && !autoplayMutedFallback;
        video.muted = !allowUnmute;
        const p = video.play();
        if (p && typeof p.catch === "function") {
          p.catch(() => {
            // If Chrome blocks unmuted autoplay before user interaction, switch to muted fallback first
            autoplayUnmuteBlocked = true;
            autoplayMutedFallback = true;
            video.muted = true;
            const retryMuted = video.play();
            if (retryMuted && typeof retryMuted.catch === "function") {
              retryMuted.catch(() => {});
            }
            const pausedElapsed = autoplayPausedStartAt ? Date.now() - autoplayPausedStartAt : 0;
            if (currentConfig.backgroundAutoplayGuard !== false && !autoplayPlayBtnAttempted && pausedElapsed >= 3000) {
              autoplayPlayBtnAttempted = true;
              const playBtn = document.querySelector('[data-a-target="player-play-pause-button"]');
              if (playBtn && typeof playBtn.click === "function") {
                try { playBtn.click(); } catch {}
              }
            }
            if (currentConfig.backgroundAutoplayGuard !== false && !autoplayBlockedReported) {
              safeSendMessage({
                type: "DROPGUARD_AUTOPLAY_STATUS",
                blocked: true,
                mode: "muted_fallback",
                channel: detectCurrentChannelSlug() || currentLock.channel || "",
              });
            }
          });
        }
        const pausedElapsed = autoplayPausedStartAt ? Date.now() - autoplayPausedStartAt : 0;
        if (
          currentConfig.backgroundAutoplayGuard !== false &&
          !autoplayPlayBtnAttempted &&
          pausedElapsed >= 4500 &&
          (Date.now() - pageEnteredAt) >= 4500
        ) {
          autoplayPlayBtnAttempted = true;
          const playBtn = document.querySelector('[data-a-target="player-play-pause-button"]');
          if (playBtn && typeof playBtn.click === "function") {
            try { playBtn.click(); } catch {}
          }
        }
        if (
          currentConfig.backgroundAutoplayGuard !== false &&
          !autoplayBlockedReported &&
          (Date.now() - pageEnteredAt) >= 10000 &&
          pausedElapsed >= 10000
        ) {
          autoplayBlockedReported = true;
          safeSendMessage({
            type: "DROPGUARD_AUTOPLAY_STATUS",
            blocked: true,
            mode: "paused_blocked",
            channel: detectCurrentChannelSlug() || currentLock.channel || "",
          });
        }
      } else {
        autoplayPausedStartAt = 0;
        autoplayPlayBtnAttempted = false;
        if (!video.dataset.dgInitialized) {
          video.volume = minVolume;
          video.dataset.dgInitialized = "1";
        } else if (video.volume < minVolume - 0.001) {
          // Only enforce the 1% minimum floor so raising volume manually is never undone
          video.volume = minVolume;
        }
        if (video.muted && canUnmuteNow()) {
          video.muted = false;
        }
        if (autoplayBlockedReported && video.currentTime > 0) {
          autoplayBlockedReported = false;
          safeSendMessage({
            type: "DROPGUARD_AUTOPLAY_STATUS",
            blocked: false,
            channel: detectCurrentChannelSlug() || currentLock.channel || "",
          });
        }
      }
    });
  }

  let dgAutoPauseGuardUntil = 0;

  function releaseIdleVideoBuffers() {
    document.querySelectorAll("video").forEach((v) => {
      try {
        if (!v.paused) v.pause();
        v.preload = "none";
        v.autoplay = false;
      } catch {
        // Ignore media release errors
      }
    });
  }

  function disconnectDirectoryObserver() {
    if (dirObserver) {
      dirObserver.disconnect();
      dirObserver = null;
    }
    if (dirRetryTimer) {
      clearTimeout(dirRetryTimer);
      dirRetryTimer = null;
    }
  }

  function triggerSkipStream() {
    if (!currentLock) return;
    const skippedChannel = detectCurrentChannelSlug() || currentLock.channel || "";
    currentLock.status = "recovering";
    currentLock.manualPaused = false;
    currentLock.manualUnpaused = true;
    renderStatusBanner(
      skippedChannel
        ? \`DropGuard · Skipping \${skippedChannel} — finding next \${currentLock.gameName} stream...\`
        : \`DropGuard · Skipping to next \${currentLock.gameName} stream...\`
    );
    safeSendMessage({ type: "DROPGUARD_SKIP_STREAM", channel: skippedChannel });
  }

  function triggerManualResume() {
    if (!currentLock) return;
    currentLock.status = "watching";
    currentLock.manualPaused = false;
    currentLock.manualUnpaused = true;
    const onDir = isDirectoryCategoryPage();
    safeSendMessage({ type: "DROPGUARD_MANUAL_RESUME", fromChannelPlay: !onDir });
    if (onDir) {
      renderStatusBanner(\`DropGuard · Starting a live \${currentLock.gameName} stream...\`);
      lastPickAttemptAt = 0;
      handleDirectoryPage();
      return;
    }
    document.querySelectorAll("video").forEach((v) => {
      v.play().catch(() => {});
    });
    renderStatusBanner(
      \`DropGuard · \${currentLock.gameName} manually resumed\`,
      [
        { actionLabel: "Skip stream", onAction: () => triggerSkipStream(), variant: "secondary" },
        { actionLabel: "Pause", onAction: () => triggerManualPause() },
      ]
    );
  }

  function triggerManualPause() {
    if (!currentLock) return;
    dgAutoPauseGuardUntil = Date.now() + 2000;
    currentLock.status = "paused_complete";
    currentLock.manualPaused = true;
    currentLock.manualUnpaused = false;
    disconnectDirectoryObserver();
    releaseIdleVideoBuffers();
    safeSendMessage({ type: "DROPGUARD_MANUAL_PAUSE" });
    renderStatusBanner(
      \`DropGuard · \${currentLock.gameName} paused (manual) — click Resume to continue\`,
      { actionLabel: "Resume", onAction: () => triggerManualResume() }
    );
  }

  // Auto-claim Twitch Channel Points bonus chest in chat across locked & unlocked streams
  function autoClaimChannelPointsIfPresent() {
    if (!currentConfig.autoClaimChannelPoints) return;
    if (isDirectoryCategoryPage() || location.pathname.startsWith("/drops/inventory")) return;
    if (Date.now() - lastPointsClaimAt < 8000) return;

    const bonusIcon =
      document.querySelector('[data-test-selector="community-points-summary"] button .claimable-bonus__icon') ||
      document.querySelector("button .claimable-bonus__icon");

    let claimBtn = bonusIcon ? bonusIcon.closest("button") : null;

    if (!claimBtn) {
      const summary = document.querySelector('[data-test-selector="community-points-summary"]');
      if (summary) {
        const buttons = Array.from(summary.querySelectorAll("button")).filter((btn) => !btn.disabled);
        // 1. Match explicit localized aria-label bonus prompts
        claimBtn = buttons.find((btn) =>
          /(claim bonus|hämta bonus|bonus abholen|récupérer le bonus|reclamar bonific|riscatta bonus|resgatar bônus|bonus|ボ|보너스|领取)/i.test(
            btn.getAttribute("aria-label") || ""
          )
        );
        // 2. Fallback: secondary chest button beside the main balance button (contains an SVG, aria-label doesn't say Points Balance)
        if (!claimBtn && buttons.length >= 2) {
          claimBtn = buttons.find((btn) => {
            const label = (btn.getAttribute("aria-label") || btn.textContent || "").toLowerCase();
            if (/balance|saldo|guthaben|solde|channel points|poäng|punkte/i.test(label)) return false;
            return Boolean(btn.querySelector("svg"));
          });
        }
      }
    }

    if (claimBtn && !claimBtn.disabled) {
      lastPointsClaimAt = Date.now();
      claimBtn.click();
      safeSendMessage({
        type: "DROPGUARD_POINTS_CLAIMED",
        channel: detectCurrentChannelSlug() || "stream",
      });
    }
  }

  function escapeRegex(value) {
    return String(value || "").replace(/[.*+?^\${}()|[\\]\\\\]/g, "\\\\$&");
  }

  function detectLoggedInTwitchUsername() {
    const override = String(currentConfig.twitchUsernameOverride || "").trim().replace(/^@+/, "").toLowerCase();
    if (override) return override;

    // 1. Twitch's own twilight-user cookie on www.twitch.tv contains login & displayName
    try {
      const cookies = document.cookie ? document.cookie.split(";") : [];
      for (const part of cookies) {
        const idx = part.indexOf("=");
        if (idx === -1) continue;
        const name = part.slice(0, idx).trim();
        if (name === "twilight-user") {
          const parsed = JSON.parse(decodeURIComponent(part.slice(idx + 1)));
          const login = String(parsed?.login || parsed?.displayName || "").trim().toLowerCase();
          if (login) return login;
        }
      }
    } catch {
      // Cookie parse failed — fall through to DOM lookup
    }

    // 2. Fallback: Twitch top-nav user avatar/profile menu hints
    const userMenu = document.querySelector('[data-a-target="user-menu-toggle"]');
    if (userMenu) {
      const img = userMenu.querySelector("img[alt]");
      const alt = String(img?.getAttribute("alt") || "").trim().replace(/^@+/, "");
      if (alt && /^[a-zA-Z0-9_]{2,30}$/.test(alt)) {
        return alt.toLowerCase();
      }
      const aria = String(userMenu.getAttribute("aria-label") || "").trim();
      const ariaMatch = aria.match(/([a-zA-Z0-9_]{2,30})$/);
      if (ariaMatch && !/menu|profile|avatar|account|settings|meny|profil/i.test(ariaMatch[1])) {
        return ariaMatch[1].toLowerCase();
      }
    }

    return detectedTwitchLogin || "";
  }

  function reportDetectedUsernameIfChanged() {
    const login = detectLoggedInTwitchUsername();
    if (login && login !== detectedTwitchLogin) {
      detectedTwitchLogin = login;
      safeSendMessage({ type: "DROPGUARD_DETECTED_USER", username: login });
    }
    return detectedTwitchLogin;
  }

  function disconnectChatObserver() {
    if (chatObserver) {
      chatObserver.disconnect();
      chatObserver = null;
    }
    chatObservedChannel = "";
  }

  function findChatMessageContainer() {
    return (
      document.querySelector('[data-test-selector="chat-scrollable-area__message-container"]') ||
      document.querySelector('[class*="chat-scrollable-area__message-container"]') ||
      document.querySelector('.chat-list--default [role="log"]') ||
      document.querySelector('[role="log"]')
    );
  }

  function extractChatSenderAndText(msgEl) {
    const senderEl =
      msgEl.querySelector('[data-a-target="chat-message-username"]') ||
      msgEl.querySelector(".chat-author__display-name");
    const sender = String(senderEl?.textContent || "").trim();

    const bodyParts = msgEl.querySelectorAll(
      '[data-a-target="chat-message-text"], .text-fragment, .mention-fragment'
    );
    let text = "";
    if (bodyParts.length > 0) {
      text = Array.from(bodyParts)
        .map((n) => n.textContent || "")
        .join(" ")
        .replace(/\\s+/g, " ")
        .trim();
    } else {
      const clone = msgEl.cloneNode(true);
      clone
        .querySelectorAll('[data-a-target="chat-message-username"], .chat-author__display-name, .chat-line__timestamp')
        .forEach((n) => n.remove());
      text = String(clone.textContent || "").replace(/\\s+/g, " ").trim();
    }

    return { sender, text };
  }

  function checkChatMessageForMention(msgEl, channel) {
    if (!currentConfig.chatMentionAlertsEnabled) return;
    if (!msgEl || seenChatNodes.has(msgEl)) return;
    seenChatNodes.add(msgEl);

    const myLogin = reportDetectedUsernameIfChanged();
    if (!myLogin) return;

    const { sender, text } = extractChatSenderAndText(msgEl);
    if (!text) return;
    if (sender && sender.toLowerCase() === myLogin) return;

    const mentionFragments = Array.from(msgEl.querySelectorAll(".mention-fragment"));
    const explicitTagMatch = mentionFragments.some((frag) => {
      const t = String(frag.textContent || "").trim().replace(/^@+/, "").toLowerCase();
      return t === myLogin;
    });

    const regex = new RegExp("(^|[^a-z0-9_])@" + escapeRegex(myLogin) + "(?![a-z0-9_])", "i");
    if (!explicitTagMatch && !regex.test(text)) return;

    const dedupKey = \`\${channel}::\${sender.toLowerCase()}::\${text.toLowerCase()}\`;
    const lastSent = recentMentionDedup.get(dedupKey) || 0;
    if (Date.now() - lastSent < 20000) return;
    recentMentionDedup.set(dedupKey, Date.now());

    // Trim dedup map occasionally
    if (recentMentionDedup.size > 100) {
      const cutoff = Date.now() - 60000;
      for (const [k, v] of recentMentionDedup.entries()) {
        if (v < cutoff) recentMentionDedup.delete(k);
      }
    }

    safeSendMessage({
      type: "DROPGUARD_CHAT_MENTION",
      channel,
      sender: sender || "Chat user",
      mentionedUser: myLogin,
      message: text,
    });
  }

  function ensureChatMentionObserver() {
    if (!currentConfig.chatMentionAlertsEnabled) {
      disconnectChatObserver();
      return;
    }
    if (isDirectoryCategoryPage() || location.pathname.startsWith("/drops/inventory")) {
      disconnectChatObserver();
      return;
    }
    const channel = detectCurrentChannelSlug();
    if (!channel) {
      disconnectChatObserver();
      return;
    }

    reportDetectedUsernameIfChanged();

    if (chatObserver && chatObservedChannel === channel) return;
    const container = findChatMessageContainer();
    if (!container) return;

    disconnectChatObserver();
    chatObservedChannel = channel;
    seenChatNodes = new WeakSet();

    // Ignore historical messages already visible when attaching so we don't fire stale alerts
    container
      .querySelectorAll('[data-a-target="chat-line-message"], [class*="chat-line__message"]')
      .forEach((node) => seenChatNodes.add(node));

    chatObserver = new MutationObserver((mutations) => {
      if (!isExtensionAlive()) return;
      for (const mutation of mutations) {
        mutation.addedNodes.forEach((node) => {
          if (!(node instanceof Element)) return;
          if (node.matches('[data-a-target="chat-line-message"], [class*="chat-line__message"]')) {
            checkChatMessageForMention(node, channel);
          } else {
            node
              .querySelectorAll('[data-a-target="chat-line-message"], [class*="chat-line__message"]')
              .forEach((child) => checkChatMessageForMention(child, channel));
          }
        });
      }
    });
    chatObserver.observe(container, { childList: true, subtree: true });
  }

  function removeLiteStreamMode() {
    const existing = document.getElementById(LITE_STYLE_ID);
    if (existing) existing.remove();
  }

  function syncLiteStreamMode() {
    const channel = detectCurrentChannelSlug();
    const shouldApply =
      Boolean(currentConfig.liteStreamMode !== false) &&
      Boolean(currentLock) &&
      currentLock.status !== "paused_complete" &&
      Boolean(channel) &&
      !isDirectoryCategoryPage() &&
      !location.pathname.startsWith("/drops/inventory");

    if (!shouldApply) {
      removeLiteStreamMode();
      return;
    }

    if (!document.getElementById(LITE_STYLE_ID)) {
      const styleEl = document.createElement("style");
      styleEl.id = LITE_STYLE_ID;
      styleEl.textContent = [
        "/* DropGuard Lite Stream Mode — never hides video or breaks Drops tracking */",
        "*, *::before, *::after { animation-duration: 0.001ms !important; animation-iteration-count: 1 !important; transition-duration: 0.001ms !important; }",
        "#live-channel-about-panel, .channel-panels, .extensions-overlay, [data-test-selector=\\"recommended-channel-list\\"], .about-section__actions { display: none !important; }",
      ].join("\\n");
      (document.head || document.documentElement).appendChild(styleEl);
    }

    // Only collapse chat when neither Channel Points auto-claiming nor @mention alerts are needed
    if (
      !currentConfig.autoClaimChannelPoints &&
      !currentConfig.chatMentionAlertsEnabled &&
      liteChatCollapseAttemptedForChannel !== channel
    ) {
      const collapseBtn = document.querySelector('[data-a-target="right-column__toggle-collapse-btn"]');
      const chatInput = document.querySelector('[data-a-target="chat-input"]');
      if (collapseBtn && chatInput) {
        liteChatCollapseAttemptedForChannel = channel;
        collapseBtn.click();
      }
    }
  }

  function renderStatusBanner(text, action) {
    if (!currentLock) {
      if (statusBannerEl) {
        statusBannerEl.remove();
        statusBannerEl = null;
      }
      lastBannerSignature = "";
      return;
    }

    const actionsList = Array.isArray(action)
      ? action.filter((a) => a && a.actionLabel && typeof a.onAction === "function")
      : action && action.actionLabel && typeof action.onAction === "function"
        ? [action]
        : [];

    const sig = \`\${text}|\${actionsList.map((a) => a.actionLabel).join(",")}\`;
    if (statusBannerEl && lastBannerSignature === sig) {
      return;
    }
    lastBannerSignature = sig;

    if (!statusBannerEl) {
      statusBannerEl = document.createElement("div");
      statusBannerEl.id = "dropguard-banner";
      statusBannerEl.style.cssText =
        "position:fixed;bottom:16px;right:16px;z-index:999999;background:#131822;color:#f1f5f9;" +
        "border:1px solid #323d52;border-radius:10px;padding:10px 14px;font:500 12px/1.4 system-ui,sans-serif;" +
        "box-shadow:0 8px 24px rgba(0,0,0,0.45);max-width:460px;display:flex;align-items:center;gap:8px;";
      document.body.appendChild(statusBannerEl);
    }

    statusBannerEl.innerHTML = "";
    const span = document.createElement("span");
    span.textContent = text;
    span.style.flex = "1";
    statusBannerEl.appendChild(span);

    for (const act of actionsList) {
      const btn = document.createElement("button");
      btn.textContent = act.actionLabel;
      const isSecondary = act.variant === "secondary";
      btn.style.cssText =
        (isSecondary
          ? "background:#1e293b;color:#e2e8f0;border:1px solid #334155;"
          : "background:#7c3aed;color:#fff;border:none;") +
        "border-radius:6px;padding:5px 10px;" +
        "font:600 11px/1 system-ui,sans-serif;cursor:pointer;white-space:nowrap;flex-shrink:0;";
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        act.onAction();
      });
      statusBannerEl.appendChild(btn);
    }
  }

  function isDirectoryCategoryPage() {
    return /^\\/directory\\/(category|game)\\//i.test(location.pathname);
  }

  function detectCurrentChannelSlug() {
    const path = location.pathname.replace(/^\\/+|\\/+$/g, "");
    if (!path || path.includes("/") || RESERVED_SLUGS.has(path.toLowerCase())) {
      return "";
    }
    return path.toLowerCase();
  }

  function extractChannelFromHref(rawHref) {
    if (!rawHref) return "";
    const clean = rawHref.split("?")[0].split("#")[0].replace(/^https?:\\/\\/www\\.twitch\\.tv/i, "");
    const match = clean.match(/^\\/([a-zA-Z0-9_]{2,30})\\/?$/);
    if (!match) return "";
    const slug = match[1].toLowerCase();
    if (RESERVED_SLUGS.has(slug)) return "";
    return slug;
  }

  function detectCurrentGameName() {
    const el =
      document.querySelector('[data-a-target="stream-game-link"]') ||
      document.querySelector('a[href^="/directory/category/"], a[href^="/directory/game/"]');
    return el ? el.textContent.trim() : "";
  }

  function detectStreamDropsTag() {
    const tagNodes = document.querySelectorAll(
      '[data-a-target^="tag-"], .tw-tag, a[href*="/tags/"], a[href*="filter=drops"], button[aria-label*="Drop"], button[aria-label*="drop"]'
    );
    for (const node of tagNodes) {
      const label = (node.textContent || node.getAttribute("aria-label") || "").trim();
      if (
        matcher.isDropsEnabledTag(label, currentConfig.customDropsTags, {
          strictTagElement: true,
        })
      ) {
        return { hasDropsTag: true, label };
      }
    }
    return { hasDropsTag: false, label: "" };
  }

  function detectStreamIsLive() {
    const offlineBanner = document.querySelector(
      '[data-a-target="player-overlay-content-gate"], .channel-status-info--offline'
    );
    if (offlineBanner && /offline/i.test(offlineBanner.textContent || "")) return false;
    const liveIndicator = document.querySelector(
      '[data-a-target="animated-channel-viewers-count"], .tw-channel-status-text-indicator, [data-a-target="live-channel-card-thumbnail"]'
    );
    const video = document.querySelector("video");
    return Boolean(liveIndicator || (video && video.readyState >= 1));
  }

  function parseViewerCount(rawText) {
    const cleaned = String(rawText || "").replace(/\\u00a0/g, " ").trim();
    if (!cleaned || /\\d+:\\d+/.test(cleaned) || /%/.test(cleaned)) return Number.MAX_SAFE_INTEGER;
    const match = cleaned.match(/^([\\d.,\\s]+)\\s*([kKmMbB])?\\b/);
    if (!match) return Number.MAX_SAFE_INTEGER;
    let numStr = match[1].replace(/\\s+/g, "");
    const suffix = (match[2] || "").toLowerCase();
    if (suffix) {
      numStr = numStr.replace(",", ".");
    } else if (/^\\d{1,3}(?:[.,]\\d{3})+$/.test(numStr)) {
      numStr = numStr.replace(/[.,]/g, "");
    } else {
      numStr = numStr.replace(",", ".");
    }
    const value = Number(numStr);
    if (!Number.isFinite(value)) return Number.MAX_SAFE_INTEGER;
    const mult = suffix === "k" ? 1000 : suffix === "m" ? 1000000 : suffix === "b" ? 1000000000 : 1;
    return Math.max(0, Math.round(value * mult));
  }

  function extractCardViewerCount(root) {
    if (!root) return Number.MAX_SAFE_INTEGER;
    const viewerSelectors = [
      '.tw-media-card-stat',
      '[data-a-target="animated-channel-viewers-count"]',
      '[data-a-target="preview-card-image-link"] .tw-media-card-stat',
      '[data-a-target="preview-card-image-link"] div',
      '[data-a-target="preview-card-image-link"] span',
    ];
    for (const sel of viewerSelectors) {
      const nodes = root.querySelectorAll(sel);
      for (const node of nodes) {
        const txt = (node.textContent || "").trim();
        if (!txt || txt.length > 32) continue;
        if (!/^\\d[\\d.,\\s]*[kKmMbB]?\\s*(?:viewers?|tittare|zuschauer|spectateurs|espectadores|spettatori|зрител\\S*|視聴\\S*|명|觀眾|观众)?$/i.test(txt)) {
          continue;
        }
        const parsed = parseViewerCount(txt);
        if (parsed < Number.MAX_SAFE_INTEGER) return parsed;
      }
    }
    return Number.MAX_SAFE_INTEGER;
  }

  function normalizeChannelSlug(raw) {
    return String(raw || "")
      .trim()
      .replace(/^https?:\\/\\/(?:www\\.)?twitch\\.tv\\//i, "")
      .replace(/[/?#].*$/, "")
      .replace(/^@+/, "")
      .toLowerCase();
  }

  function getStreamerRulesForGame(gameName, categorySlug) {
    const map = currentConfig.gameStreamerRules;
    if (!map || typeof map !== "object") return { preferred: [], blocked: [] };
    const targetName = matcher.normalizeGameName(gameName || "");
    const targetSlug = matcher.normalizeGameName(categorySlug || gameName || "");
    for (const [key, entry] of Object.entries(map)) {
      const kNorm = matcher.normalizeGameName(key);
      if (!kNorm || !entry || typeof entry !== "object") continue;
      if (kNorm === targetName || kNorm === targetSlug) {
        return {
          preferred: Array.isArray(entry.preferred)
            ? entry.preferred.map(normalizeChannelSlug).filter(Boolean)
            : [],
          blocked: Array.isArray(entry.blocked)
            ? entry.blocked.map(normalizeChannelSlug).filter(Boolean)
            : [],
        };
      }
    }
    return { preferred: [], blocked: [] };
  }

  function findDirectoryStreamCandidates() {
    const seen = new Set();
    const results = [];
    const mainRoot = document.querySelector("main") || document.body;
    if (!mainRoot) return results;

    // 1. Primary strategy: inspect every directory stream card container strictly inside <main>
    const cards = Array.from(
      mainRoot.querySelectorAll(
        'article, [data-target^="directory-"], [data-test-selector="preview-card-titles"]'
      )
    );

    const processContainer = (card) => {
      const root = card.closest("article") || card.closest('[data-target^="directory-"]') || card;
      const linkEls = Array.from(
        root.querySelectorAll(
          'a[data-a-target="preview-card-image-link"], a[data-a-target="preview-card-channel-link"], a[data-a-target="preview-card-title-link"], a[href^="/"]'
        )
      );

      let chosenLink = null;
      let channel = "";
      for (const a of linkEls) {
        const extracted = extractChannelFromHref(a.getAttribute("href"));
        if (extracted) {
          chosenLink = a;
          channel = extracted;
          break;
        }
      }
      if (!channel || seen.has(channel)) return;

      // Ignore clips/videos/explicit offline cards without a live broadcast
      const hasLiveBadge = Boolean(
        root.querySelector('[data-a-target="live-channel-card-thumbnail"], .tw-channel-status-text-indicator, .ScFigure-sc-wkgzod-0')
      );
      const isOfflineCard =
        Boolean(root.querySelector('[data-a-target="offline-channel-card"], [data-test-selector="offline-indicator"]')) ||
        (!hasLiveBadge && /\\boffline\\b/i.test((root.textContent || "").slice(0, 180)));
      const isVideoHref = /\\/videos\\/|\\/clip\\//i.test(chosenLink.getAttribute("href") || "");
      if (isVideoHref || isOfflineCard) return;

      // Scan tags inside this card across any locale
      let matchedDropsLabel = "";
      const tagEls = Array.from(
        root.querySelectorAll(
          '[data-a-target^="tag-"], .tw-tag, a[href*="/tags/"], a[href*="filter=drops"], button[aria-label], span'
        )
      );
      for (const el of tagEls) {
        const isStrictTag =
          el.matches?.('[data-a-target^="tag-"], .tw-tag, a[href*="/tags/"], a[href*="filter=drops"], button[aria-label]') || false;
        const candidateText = (el.textContent || el.getAttribute("aria-label") || "").trim();
        if (
          candidateText &&
          candidateText.length <= 42 &&
          matcher.isDropsEnabledTag(candidateText, currentConfig.customDropsTags, {
            strictTagElement: isStrictTag,
          })
        ) {
          matchedDropsLabel = candidateText;
          break;
        }
      }

      const viewers = extractCardViewerCount(root);
      seen.add(channel);
      results.push({
        channel,
        linkEl: chosenLink,
        href: \`https://www.twitch.tv/\${channel}\`,
        matchedDropsLabel,
        hasLiveBadge,
        viewers,
      });
    };

    cards.forEach(processContainer);

    // 2. Fallback strategy: scan preview image/title/channel links inside <main> if cards weren't wrapped in <article>
    if (results.length === 0) {
      const directLinks = Array.from(
        mainRoot.querySelectorAll(
          'a[data-a-target="preview-card-image-link"], a[data-a-target="preview-card-channel-link"], a[data-a-target="preview-card-title-link"]'
        )
      );
      for (const a of directLinks) {
        const channel = extractChannelFromHref(a.getAttribute("href"));
        if (!channel || seen.has(channel)) continue;
        const container = a.closest('div[style*="order"], article, [data-target]') || a.parentElement?.parentElement?.parentElement;
        let matchedDropsLabel = "";
        if (container) {
          const textBits = Array.from(container.querySelectorAll('[data-a-target^="tag-"], .tw-tag, button, a, span'));
          for (const el of textBits) {
            const label = (el.textContent || el.getAttribute("aria-label") || "").trim();
            if (
              label &&
              label.length <= 42 &&
              matcher.isDropsEnabledTag(label, currentConfig.customDropsTags, {
                strictTagElement: el.matches?.('[data-a-target^="tag-"], .tw-tag, button') || false,
              })
            ) {
              matchedDropsLabel = label;
              break;
            }
          }
        }
        seen.add(channel);
        results.push({
          channel,
          linkEl: a,
          href: \`https://www.twitch.tv/\${channel}\`,
          matchedDropsLabel,
          hasLiveBadge: true,
          viewers: extractCardViewerCount(container),
        });
      }
    }

    return results;
  }

  function launchStreamCandidate(candidate, tagLabel, viaDropsFilter) {
    lastPickAttemptAt = Date.now();
    // Disconnect BEFORE mutating the status banner so our own DOM write cannot re-trigger the observer
    disconnectDirectoryObserver();
    const viewerNote =
      Number.isFinite(candidate.viewers) && candidate.viewers < Number.MAX_SAFE_INTEGER
        ? \` · \${candidate.viewers} viewers\`
        : "";
    renderStatusBanner(\`DropGuard · Starting \${candidate.channel} for \${currentLock.gameName} (\${tagLabel}\${viewerNote})\`);

    safeSendMessage({
      type: "DROPGUARD_LAUNCHING_STREAM",
      channel: candidate.channel,
      tagLabel,
      viaDropsFilter: Boolean(viaDropsFilter),
    });

    // Prefer clicking Twitch's own card link for clean SPA launch, then hard-navigate if unchanged
    const targetUrl = candidate.href;
    try {
      candidate.linkEl.click();
    } catch {
      location.assign(targetUrl);
      return;
    }

    window.setTimeout(() => {
      if (!isExtensionAlive()) return;
      if (isDirectoryCategoryPage()) {
        location.assign(targetUrl);
      }
    }, 750);
  }

  function ensureDirectoryObserver() {
    if (!isExtensionAlive() || dirObserver || !document.body) return;
    dirObserver = new MutationObserver((mutations) => {
      if (!isExtensionAlive()) return;
      if (!currentLock || currentLock.status === "paused_complete") return;
      if (!isDirectoryCategoryPage()) {
        disconnectDirectoryObserver();
        return;
      }
      // Ignore mutations caused by DropGuard's own floating banner
      const hasRelevantMutation = mutations.some((m) => {
        const target = m.target;
        if (!statusBannerEl) return true;
        return target !== statusBannerEl && !statusBannerEl.contains(target);
      });
      if (!hasRelevantMutation) return;
      if (dirRetryTimer) return;
      dirRetryTimer = window.setTimeout(() => {
        dirRetryTimer = null;
        if (!isExtensionAlive()) return;
        handleDirectoryPage();
      }, 450);
    });
    dirObserver.observe(document.body, { childList: true, subtree: true });
  }

  function hasTwitchLoadingPlaceholder(root) {
    const scope = root || document.querySelector("main") || document.body;
    if (!scope) return false;
    if (
      scope.querySelector(
        '.tw-loading-spinner, .tw-placeholder, [data-test-selector*="loading"], [class*="placeholder" i], [class*="skeleton" i], [aria-busy="true"]'
      )
    ) {
      return true;
    }
    // Only treat role="progressbar" as a loading spinner when it has no aria-valuenow (drop bars have aria-valuenow)
    const progressBars = Array.from(scope.querySelectorAll('[role="progressbar"]'));
    return progressBars.some(
      (bar) => !bar.hasAttribute("aria-valuenow") && !/\\d{1,3}\\s*%/.test(bar.textContent || "")
    );
  }

  function handleDirectoryPage() {
    if (!isExtensionAlive()) return;
    if (!currentLock) return;
    if (!isDirectoryCategoryPage()) return;

    // Low-memory parked mode: stop preview video buffering and DOM observers until new drops appear or user clicks Start
    if (currentLock.status === "paused_complete") {
      disconnectDirectoryObserver();
      releaseIdleVideoBuffers();
      renderStatusBanner(
        currentLock.manualPaused
          ? \`DropGuard · \${currentLock.gameName} paused (manual) — click Resume to continue\`
          : \`DropGuard · \${currentLock.gameName} complete · Parked to save memory (hourly checkup active)\`,
        {
          actionLabel: currentLock.manualPaused ? "Resume" : "Start stream",
          onAction: () => triggerManualResume(),
        }
      );
      return;
    }

    // Prevent rapid relaunch attempts while navigation is underway
    if (Date.now() - lastPickAttemptAt < 6000) return;

    ensureDirectoryObserver();

    const onDropsFilteredUrl = /[?&]filter=drops\\b/i.test(location.search);
    const onLowViewerSortUrl = /[?&]sort=VIEWER_COUNT_ASC\\b/i.test(location.search);
    const wantLowViewerSort =
      currentConfig.prefer160pFewestViewers !== false ||
      currentConfig.affiliatesOnlyLowestViewers !== false;
    const verifyActive = currentConfig.verifyActiveDropsCampaigns !== false;
    const msSinceEnter = Date.now() - pageEnteredAt;
    const excluded = new Set((currentLock.excludedChannels || []).map((c) => c.toLowerCase()));

    // Anti-bait Layer 1: never select a stream from an unfiltered category URL when verification is enabled
    if (verifyActive && !onDropsFilteredUrl) {
      if (msSinceEnter > 1200) {
        const nextUrl = new URL(location.href);
        nextUrl.searchParams.set("filter", "drops");
        if (wantLowViewerSort) {
          nextUrl.searchParams.set("sort", "VIEWER_COUNT_ASC");
        }
        lastPickAttemptAt = Date.now();
        location.assign(nextUrl.toString());
        return;
      }
      renderStatusBanner(\`DropGuard · Switching \${currentLock.gameName} to Twitch's verified ?filter=drops view...\`);
      return;
    }

    // Ensure the directory uses Twitch's lowest-viewer sort once per category page when prioritizing 160p with fewest viewers
    const categoryPath = location.pathname.toLowerCase();
    if (
      wantLowViewerSort &&
      !onLowViewerSortUrl &&
      lowViewerSortAttemptedForPath !== categoryPath &&
      msSinceEnter > 1500
    ) {
      lowViewerSortAttemptedForPath = categoryPath;
      const nextUrl = new URL(location.href);
      nextUrl.searchParams.set("filter", "drops");
      nextUrl.searchParams.set("sort", "VIEWER_COUNT_ASC");
      lastPickAttemptAt = Date.now();
      location.assign(nextUrl.toString());
      return;
    }

    const candidates = findDirectoryStreamCandidates();
    if (candidates.length === 0) {
      const mainRoot = document.querySelector("main") || document.body;
      const isHydrating = document.readyState !== "complete" || hasTwitchLoadingPlaceholder(mainRoot);
      const mainText = (mainRoot?.textContent || "").slice(0, 1200);
      const emptyTextMatched =
        /(?:no channels found|no live channels|there are no live channels|no results found|inga kanaler hittades|inga livekanaler|keine kan[aä]le gefunden|aucune cha[iî]ne trouv[eé]e|ning[uú]n canal encontrado|nessun canale trovato|nenhum canal encontrado|kanal bulunamad[iı])/i.test(
          mainText
        );
      const previewLinksCount = mainRoot
        ? mainRoot.querySelectorAll(
            'a[data-a-target="preview-card-image-link"], a[data-a-target="preview-card-channel-link"], a[data-a-target="preview-card-title-link"]'
          ).length
        : 0;
      const emptyTextMinMs = document.hidden ? 18000 : 9000;
      const emptyGridMinMs = document.hidden ? 22000 : 14000;

      if (
        verifyActive &&
        onDropsFilteredUrl &&
        !isHydrating &&
        ((msSinceEnter >= emptyTextMinMs && emptyTextMatched) || (msSinceEnter >= emptyGridMinMs && previewLinksCount === 0))
      ) {
        if (noVerifiedDropsSentForPath !== location.pathname) {
          noVerifiedDropsSentForPath = location.pathname;
          disconnectDirectoryObserver();
          renderStatusBanner(
            \`DropGuard · No verified Drops streams active for \${currentLock.gameName} (fake tags ignored)\`
          );
          safeSendMessage({
            type: "DROPGUARD_NO_VERIFIED_DROPS",
            reason: \`No verified live Drops channels on Twitch ?filter=drops for \${currentLock.gameName} (fake #DropsEnabled tags ignored).\`,
          });
        }
        return;
      }

      renderStatusBanner(\`DropGuard · Waiting for \${currentLock.gameName} live streams to load...\`);
      return;
    }

    let pool = [];
    if (verifyActive) {
      // Because ?filter=drops is strictly enforced above, prefer explicit Drops tag matches but allow Twitch's verified directory results
      const eligibleTagged = candidates.filter((c) => Boolean(c.matchedDropsLabel));
      pool = eligibleTagged.length > 0 ? eligibleTagged : onDropsFilteredUrl ? candidates : [];
    } else {
      const eligibleTagged = candidates.filter((c) => Boolean(c.matchedDropsLabel));
      pool = eligibleTagged.length > 0 ? eligibleTagged : onDropsFilteredUrl ? candidates : [];
    }

    if (pool.length === 0) {
      // If user landed on the category without ?filter=drops (when verification is off), navigate to ?filter=drops
      if (!onDropsFilteredUrl && msSinceEnter > 3000) {
        const nextUrl = new URL(location.href);
        nextUrl.searchParams.set("filter", "drops");
        if (wantLowViewerSort) {
          nextUrl.searchParams.set("sort", "VIEWER_COUNT_ASC");
        }
        lastPickAttemptAt = Date.now();
        location.assign(nextUrl.toString());
        return;
      }
      renderStatusBanner(
        \`DropGuard · Found \${candidates.length} streams for \${currentLock.gameName}, waiting for DropsEnabled tags...\`
      );
      return;
    }

    const priorityList =
      Array.isArray(currentConfig.priorityDropsTags) && currentConfig.priorityDropsTags.length > 0
        ? currentConfig.priorityDropsTags
        : ["${DEFAULT_DROPS_TAG}"];

    const streamerRules = getStreamerRulesForGame(currentLock.gameName, currentLock.categorySlug);
    const blockedSet = new Set(streamerRules.blocked);
    const preferredOrder = new Map();
    streamerRules.preferred.forEach((ch, idx) => {
      if (!preferredOrder.has(ch)) preferredOrder.set(ch, idx);
    });
    const allowedSet = new Set(
      (Array.isArray(campaignAllowedChannels) ? campaignAllowedChannels : [])
        .map(normalizeChannelSlug)
        .filter(Boolean)
    );

    // Always exclude blocklisted channels even if excludedChannels resets
    const unblockedPool = pool.filter((c) => !blockedSet.has(String(c.channel || "").toLowerCase()));
    if (unblockedPool.length === 0) {
      renderStatusBanner(\`DropGuard · All live Drops streams for \${currentLock.gameName} are on your blocklist.\`);
      return;
    }

    let freshPool = unblockedPool.filter((c) => !excluded.has(c.channel));
    if (freshPool.length === 0) {
      // Reset exclusion list so we never get stuck on an empty list forever (blocklist stays enforced)
      freshPool = unblockedPool;
      currentLock.excludedChannels = [];
      currentLock.no160pAttempts = 0;
      currentLock.no160pFallback = false;
      currentLock.nonAffiliateAttempts = 0;
      currentLock.nonAffiliateFallback = false;
      safeSendMessage({ type: "DROPGUARD_CLEAR_EXCLUDED" });
    }

    // For channel-restricted campaigns, prioritize/restrict to participating creators if any are live
    if (allowedSet.size > 0) {
      const restrictedMatches = freshPool.filter((c) => {
        const ch = String(c.channel || "").toLowerCase();
        return allowedSet.has(ch) || preferredOrder.has(ch);
      });
      if (restrictedMatches.length > 0) {
        freshPool = restrictedMatches;
      }
    }

    // 1. Pinned preferred streamers for this game always come first (in user's exact order).
    // 2. For channel-restricted campaigns, eligible campaign creators come ahead of general channels.
    // 3. Next, if prioritizing 160p with fewest viewers, sort by viewer count ascending.
    // 4. Otherwise sort by preferred Drop-tag language priority (default: DropsEnabled).
    const rankedPool = freshPool
      .map((candidate, index) => {
        const ch = String(candidate.channel || "").toLowerCase();
        const prefRank = preferredOrder.has(ch) ? preferredOrder.get(ch) : Number.MAX_SAFE_INTEGER;
        const allowedRank = allowedSet.size === 0 || allowedSet.has(ch) ? 0 : 1;
        return {
          candidate,
          index,
          prefRank,
          allowedRank,
          viewers: Number.isFinite(candidate.viewers) ? candidate.viewers : Number.MAX_SAFE_INTEGER,
          priority: candidate.matchedDropsLabel
            ? matcher.getTagPriority(candidate.matchedDropsLabel, priorityList)
            : priorityList.length + 2,
        };
      })
      .sort((a, b) => {
        if (a.prefRank !== b.prefRank) return a.prefRank - b.prefRank;
        if (a.allowedRank !== b.allowedRank) return a.allowedRank - b.allowedRank;
        if (wantLowViewerSort && a.viewers !== b.viewers) return a.viewers - b.viewers;
        if (a.priority !== b.priority) return a.priority - b.priority;
        return a.index - b.index;
      });

    const pick = rankedPool[0].candidate;
    const pickCh = String(pick.channel || "").toLowerCase();
    const tagDisplay = preferredOrder.has(pickCh)
      ? \`★ Preferred · \${pick.matchedDropsLabel || "filter=drops"}\`
      : allowedSet.size > 0 && allowedSet.has(pickCh)
        ? \`★ Campaign creator · \${pick.matchedDropsLabel || "filter=drops"}\`
        : pick.matchedDropsLabel || "filter=drops";
    launchStreamCandidate(pick, tagDisplay, onDropsFilteredUrl);
  }

  function extractSlugFromCategoryLink(el) {
    const href = el?.getAttribute?.("href") || "";
    const match = href.match(/\\/directory\\/(?:category|game)\\/([^/?#]+)/i);
    return match ? decodeURIComponent(match[1]).toLowerCase() : "";
  }

  const CLAIMED_LABEL_RE = /^(claimed|hämtad|hämtade|abgeholt|réclamé|réclamés|reclamado|reclamados|riscattato|riscattati|resgatado|resgatados|odebrano|geclaimd|lunastettu|alındı|получено|забрано|수령함|획득 완료|受け取り済み|獲得済み|已領取|已领取)\\b/i;
  const CLAIM_BUTTON_LABEL_RE = /^(claim(?:\\s+(?:now|drop|reward|bonus|prize))?|collect(?:\\s+now)?|redeem|hämta(?:\\s+nu)?|hent(?:\\s+nu)?|abholen|jetzt\\s+abholen|einsammeln|réclamer|reclamar|riscatta|resgatar|odbierz|claimen|ophalen|lunasta|al|получить|забрать|받기|획득|受け取る|獲得|領取|领取)\\b/i;
  const NEGATIVE_CLAIM_LABEL_RE = /(connect|link|anslut|koppla|verknüpfen|lier|conectar|connetti|subscribe|gift|learn\\s+more|about|details|mer\\s+info|watch|titta|browse|bläddra|close|stäng|dismiss|cancel|avbryt)/i;
  const NON_CLAIMABLE_HEADING_RE = /^(claimed|hämtade|hämtad|abgeholt|réclamés|réclamé|reclamados|riscattati|resgatados|expired|utgången|utgångna|abgelaufen|expiré|expirado|scaduto|missed|missad|missade|verpasst|manqué|perdido|perso|ended|avslutad|avslutade|beendet|terminé|finalizado|terminato|encerrado|unavailable|ej tillgänglig|nicht verfügbar|indisponible|no disponible)$/i;
  const IN_PROGRESS_HEADING_RE = /^(in progress|pågår|in bearbeitung|en cours|en progreso|in corso|em andamento|w trakcie|bezig|käynnissä|devam ediyor)$/i;
  const OLD_OR_UNCLAIMABLE_TEXT_RE = /(expired|no longer available|missed drop|drop missed|claim window closed|not eligible|no longer claimable|utgången|utgånget|inte längre tillgänglig|ej tillgänglig|missad|missade|kan inte hämtas|abgelaufen|nicht mehr verfügbar|verpasst|expiré|plus disponible|expirado|no disponible|scaduto)/i;
  const LINK_REQUIRED_TEXT_RE = /(link account|link your account|account link|connect account|connect your|anslut konto|koppla konto|koppla ditt|verknüpfen|lier votre compte|conectar cuenta|connetti account)/i;
  const ERROR_TOAST_TEXT_RE = /(something went wrong|unable to claim|could not claim|error claiming|try again later|not eligible|expired|no longer available|något gick fel|kunde inte hämta|utgången|inte längre tillgänglig)/i;
  const PERMANENT_ERROR_TEXT_RE = /(expired|no longer available|not eligible|already claimed|utgången|inte längre tillgänglig|redan hämtad|link account|connect account|anslut|koppla)/i;
  const ALWAYS_PAID_CAMPAIGN_RE = /(support a streamer|gift a sub|gift sub|gifted sub|buy a sub|purchase a sub|new paid sub|recurring sub|paid subscription|stöd en streamare|gåvoprenumeration|ge bort en prenumeration|abo verschenken|sub verschenken|abonnements? offerts?|offrir un abonnement|regala una suscripci|regalar suscripci|regala un abbonamento|dar uma assinatura|presentear.*assinatura)/i;
  const SUB_ACTION_RE = /(subscribe to earn|purchase or gift|buy or gift|prenumerera för att|abonniere.*erhalten|suscríbete para|iscriviti per|assine para)/i;
  const PLAYER_ERROR_TEXT_RE = /(there was a network error|error\\s*#(?:1000|2000|3000|4000|5000)|something went wrong.*player|playback error|ett nätverksfel|nätverksfel|es ist ein netzwerkfehler|erreur réseau|error de red)/i;
  const PLAYER_RETRY_LABEL_RE = /(try again|reload|retry|försök igen|ladda om|erneut versuchen|réessayer|reintentar)/i;
  const STALL_THRESHOLD_MS = 45000;
  const STALL_ESCALATE_MS = 30000;

  function isPaidSubCampaignText(text) {
    const clean = String(text || "");
    if (!clean) return false;
    return ALWAYS_PAID_CAMPAIGN_RE.test(clean) || SUB_ACTION_RE.test(clean);
  }

  function resetStallTracking(channel) {
    stallChannel = channel || "";
    lastVideoTime = -1;
    lastVideoProgressAt = 0;
    stallSoftRetryAt = 0;
    playerErrorStreak = 0;
    playerErrorRetryClicked = false;
  }

  function checkPlayerErrorOrStall(channel) {
    if (!currentConfig.smartStallDetection) return { stalled: false, recovering: false, reason: "" };
    if (currentLock?.status !== "watching") return { stalled: false, recovering: false, reason: "" };
    if (stallChannel !== channel) {
      resetStallTracking(channel);
    }

    const now = Date.now();
    const msSinceEnter = now - pageEnteredAt;
    if (msSinceEnter < 20000) return { stalled: false, recovering: false, reason: "" };

    // 1. Check Twitch player error overlays (e.g. Error #2000/#3000/#4000 or network error)
    const errorOverlays = document.querySelectorAll(
      '[data-a-target="video-player__error"], [data-a-target="player-overlay-error"], [data-a-target="player-overlay-content-gate"], .player-error'
    );
    for (const overlay of errorOverlays) {
      const txt = (overlay.textContent || "").trim();
      if (!txt || !PLAYER_ERROR_TEXT_RE.test(txt)) continue;
      if (!playerErrorRetryClicked) {
        const retryBtn = Array.from(overlay.querySelectorAll("button")).find((b) =>
          PLAYER_RETRY_LABEL_RE.test((b.textContent || b.getAttribute("aria-label") || "").trim())
        );
        if (retryBtn) {
          playerErrorRetryClicked = true;
          try { retryBtn.click(); } catch {}
          return {
            stalled: false,
            recovering: true,
            reason: \`Player error detected on \${channel} — retrying playback...\`,
          };
        }
      }
      playerErrorStreak += 1;
      if (playerErrorStreak >= 2) {
        resetStallTracking(channel);
        return {
          stalled: true,
          recovering: false,
          reason: \`\${channel} hit a persistent Twitch player error. Switching to another \${currentLock.gameName} stream.\`,
        };
      }
      return {
        stalled: false,
        recovering: true,
        reason: \`Player error detected on \${channel} — verifying...\`,
      };
    }
    playerErrorStreak = 0;

    // 2. Check frozen <video> playback (currentTime not advancing for >= 45s)
    const video = document.querySelector("video");
    if (!video || video.ended) return { stalled: false, recovering: false, reason: "" };

    const cur = Number(video.currentTime) || 0;
    if (lastVideoTime < 0 || Math.abs(cur - lastVideoTime) > 0.25) {
      lastVideoTime = cur;
      lastVideoProgressAt = now;
      stallSoftRetryAt = 0;
      return { stalled: false, recovering: false, reason: "" };
    }

    if (now - lastVideoProgressAt < STALL_THRESHOLD_MS) {
      return { stalled: false, recovering: false, reason: "" };
    }

    // Step 1: gentle in-page play nudge before leaving the channel
    if (!stallSoftRetryAt) {
      stallSoftRetryAt = now;
      try {
        video.play().catch(() => {});
      } catch {}
      return {
        stalled: false,
        recovering: true,
        reason: \`Playback stalled on \${channel} — nudging player...\`,
      };
    }

    // Step 2: still frozen after grace period — switch channel via rate-limited recovery
    if (now - stallSoftRetryAt >= STALL_ESCALATE_MS) {
      resetStallTracking(channel);
      return {
        stalled: true,
        recovering: false,
        reason: \`\${channel} video playback stalled for over 75s. Switching to another \${currentLock.gameName} stream.\`,
      };
    }

    return {
      stalled: false,
      recovering: true,
      reason: \`Playback still stalled on \${channel} — preparing switch...\`,
    };
  }

  function normalizeDropKeyPart(value) {
    return String(value || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\\u0300-\\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 80);
  }

  function buildDropKey(gameName, dropName, campaignTitle = "", tileSlot = 0) {
    const gamePart = normalizeDropKeyPart(gameName) || "game";
    const campPart = normalizeDropKeyPart(campaignTitle);
    const dropPart = normalizeDropKeyPart(dropName) || "drop";
    const slotSuffix = tileSlot > 0 ? \`#\${tileSlot}\` : "";
    if (campPart && campPart !== gamePart) {
      return \`\${gamePart}::\${campPart}::\${dropPart}\${slotSuffix}\`;
    }
    return \`\${gamePart}::\${dropPart}\${slotSuffix}\`;
  }

  function getCleanButtonText(button) {
    return String(
      button?.innerText || button?.textContent || button?.getAttribute?.("aria-label") || ""
    )
      .replace(/\\s+/g, " ")
      .trim();
  }

  function isClaimButtonLabel(text, button = null) {
    const clean = String(text || "").replace(/\\s+/g, " ").trim();
    if (!clean) {
      if (button) {
        const attrHint = (
          (button.getAttribute?.("data-a-target") || "") +
          " " +
          (button.getAttribute?.("data-test-selector") || "")
        ).toLowerCase();
        return /claim/i.test(attrHint) && !/claimed/i.test(attrHint);
      }
      return false;
    }
    // Exclude past-tense already-claimed labels like "Claimed" / "Hämtad" / "Abgeholt"
    if (CLAIMED_LABEL_RE.test(clean)) return false;
    // Exclude account-linking, subscription, info, and navigation prompts
    if (NEGATIVE_CLAIM_LABEL_RE.test(clean)) return false;
    if (CLAIM_BUTTON_LABEL_RE.test(clean)) return true;
    if (button) {
      const attrHint = (
        (button.getAttribute?.("data-a-target") || "") +
        " " +
        (button.getAttribute?.("data-test-selector") || "")
      ).toLowerCase();
      if (/claim/i.test(attrHint) && !/claimed/i.test(attrHint) && clean.length <= 40) {
        return true;
      }
    }
    return false;
  }

  function isElementHiddenByStyle(el) {
    let cur = el;
    while (cur && cur.nodeType === 1) {
      if (cur.hasAttribute?.("hidden") || cur.getAttribute?.("aria-hidden") === "true") {
        return true;
      }
      try {
        const cs = window.getComputedStyle(cur);
        if (cs && (cs.display === "none" || cs.visibility === "hidden")) {
          return true;
        }
      } catch {
        // Ignore detached or cross-realm style errors
      }
      cur = cur.parentElement;
    }
    return false;
  }

  function countClaimLikeButtons(el) {
    if (!el || typeof el.querySelectorAll !== "function") return 0;
    let count = 0;
    const btns = el.querySelectorAll("button");
    for (const b of btns) {
      if (isClaimButtonLabel(getCleanButtonText(b), b)) count += 1;
    }
    return count;
  }

  function resolveCampaignContainerForElement(el) {
    const main = document.querySelector("main") || document.body;
    let cur = el?.parentElement || null;
    let bestWithLink = null;
    let depth = 0;

    while (cur && cur !== main && cur !== document.body && depth < 14) {
      const links = Array.from(
        cur.querySelectorAll('a[href*="/directory/category/"], a[href*="/directory/game/"]')
      );
      if (links.length > 0) {
        const slugs = new Set(
          links
            .map((l) => extractSlugFromCategoryLink(l) || (l.textContent || "").trim().toLowerCase())
            .filter(Boolean)
        );
        if (slugs.size > 1) {
          // Crossed into a multi-game list wrapper — keep previous single-game container
          break;
        }
        bestWithLink = cur;
        if ((cur.textContent || "").length <= 2400) {
          return cur;
        }
        break;
      }
      cur = cur.parentElement;
      depth += 1;
    }
    return bestWithLink;
  }

  function resolveDropCardForButton(button) {
    const main = document.querySelector("main") || document.body;
    let cur = button?.parentElement || null;
    let bestLeaf = null;
    let depth = 0;

    while (cur && cur !== main && cur !== document.body && depth < 8) {
      const text = (cur.innerText || cur.textContent || "").replace(/\\s+/g, " ").trim();
      if (text.length > 700) break;
      const claimBtnCount = countClaimLikeButtons(cur);
      if (claimBtnCount > 1) break;
      // Never climb out of a leaf reward tile into a multi-tile campaign grid
      if (cur.querySelectorAll('img').length > 1 || cur.querySelectorAll('[role="progressbar"]').length > 1) {
        break;
      }

      const btnText = getCleanButtonText(button);
      const hasDistinctLabel = Boolean(
        Array.from(cur.querySelectorAll("p, h3, h4, h5, strong, span, [title]")).find((node) => {
          if (button.contains(node)) return false;
          const t = (node.textContent || node.getAttribute?.("title") || "").replace(/\\s+/g, " ").trim();
          return t && t !== btnText && !/^\\d{1,3}\\s*%$/.test(t);
        }) || cur.querySelector("img[alt]")
      );

      if (hasDistinctLabel) {
        bestLeaf = cur;
        // Stop once we have a concise individual drop card with image + title
        if (cur.querySelector("img") && text.length >= btnText.length + 2) {
          return cur;
        }
      }
      cur = cur.parentElement;
      depth += 1;
    }
    return bestLeaf || button?.parentElement || null;
  }

  function extractDropNameForButton(button, rewardCard, campaignContainer, fallbackIndex = 0) {
    const btnText = getCleanButtonText(button);
    if (rewardCard) {
      const candidates = Array.from(
        rewardCard.querySelectorAll("p, h4, h3, h5, strong, span, [title]")
      );
      for (const node of candidates) {
        if (button && (node === button || button.contains(node))) continue;
        if (node.closest?.("a[href*='/directory/']")) continue;
        const txt = (node.textContent || node.getAttribute?.("title") || "")
          .replace(/\\s+/g, " ")
          .trim();
        if (!txt || txt === btnText || txt.length > 120) continue;
        if (/^\\d{1,3}\\s*%$/.test(txt)) continue;
        if (CLAIMED_LABEL_RE.test(txt) || isClaimButtonLabel(txt)) continue;
        if (/^(?:complete|watch|earned|hours?|minutes?|hrs?|mins?)$/i.test(txt)) continue;
        return txt;
      }

      const imgAlt = (rewardCard.querySelector("img[alt]")?.getAttribute("alt") || "")
        .replace(/\\s+/g, " ")
        .trim();
      if (imgAlt && imgAlt !== btnText && imgAlt.length <= 120) {
        return imgAlt;
      }
    }

    const ariaLabel = (button?.getAttribute?.("aria-label") || "").replace(/\\s+/g, " ").trim();
    if (ariaLabel && ariaLabel !== btnText && !CLAIM_BUTTON_LABEL_RE.test(ariaLabel)) {
      return ariaLabel;
    }

    if (campaignContainer) {
      const campTitle = (campaignContainer.querySelector("h2, h3, h4, strong, p")?.textContent || "")
        .replace(/\\s+/g, " ")
        .trim();
      if (campTitle && campTitle.length <= 80) {
        return \`\${campTitle} #\${fallbackIndex + 1}\`;
      }
    }

    return \`Reward #\${fallbackIndex + 1}\`;
  }

  function extractCampaignTitleForClaim(campaignContainer, gameName = "") {
    if (!campaignContainer) return "";
    const gameNorm = normalizeDropKeyPart(gameName);
    const headings = Array.from(campaignContainer.querySelectorAll("h2, h3, h4, strong, p, a"));
    for (const h of headings) {
      if (h.closest('a[href*="/directory/"]')) continue;
      if (h.closest('[role="progressbar"]')) continue;
      const txt = (h.textContent || "").replace(/\\s+/g, " ").trim();
      if (!txt || txt.length < 3 || txt.length > 90) continue;
      if (/^(?:ends?|expires?|slutdatum|om detta|about this|learn more|participating|deltagande|för att)/i.test(txt)) continue;
      if (/^\\d{1,3}\\s*%/.test(txt)) continue;
      if (isClaimButtonLabel(txt) || CLAIMED_LABEL_RE.test(txt)) continue;
      if (gameNorm && normalizeDropKeyPart(txt) === gameNorm) continue;
      return txt;
    }
    return "";
  }

  function getDuplicateAwareTileSlot(rewardCard, campaignContainer, baseDropName) {
    if (!rewardCard || !rewardCard.parentElement) return 0;
    const gridChildren = Array.from(rewardCard.parentElement.children);
    const idx = gridChildren.indexOf(rewardCard);
    if (idx < 0 || gridChildren.length <= 1) return 0;

    // Detect if any sibling tile in this campaign/grid shares the exact same reward title (e.g. "Common", "Rare", "Legendary")
    const targetNorm = normalizeDropKeyPart(baseDropName);
    const scope = campaignContainer || rewardCard.parentElement;
    let sameNameCount = 0;
    if (targetNorm && scope) {
      for (const child of gridChildren) {
        const childText = (child.innerText || child.textContent || "").replace(/\\s+/g, " ").trim();
        const titleNode = child.querySelector("p, h4, h3, h5, strong");
        const tileTitleNorm = normalizeDropKeyPart(titleNode?.textContent || childText.slice(0, 60));
        if (tileTitleNorm === targetNorm || (tileTitleNorm && tileTitleNorm.startsWith(targetNorm))) {
          sameNameCount += 1;
        }
      }
    }
    return sameNameCount > 1 || !targetNorm ? idx + 1 : 0;
  }

  function buildFullClaimIdentity(button, rewardCard, campaignContainer, fallbackIndex = 0) {
    const { gameName, categorySlug } = extractGameIdentityForClaim(button, rewardCard, campaignContainer);
    const baseDropName = extractDropNameForButton(button, rewardCard, campaignContainer, fallbackIndex);
    const campaignTitle = extractCampaignTitleForClaim(campaignContainer, gameName);
    const tileSlot = getDuplicateAwareTileSlot(rewardCard, campaignContainer, baseDropName);
    const dropKey = buildDropKey(gameName, baseDropName, campaignTitle, tileSlot);
    const displayDropName = tileSlot > 0 ? \`\${baseDropName} #\${tileSlot}\` : baseDropName;
    return {
      gameName,
      categorySlug,
      campaignTitle,
      tileSlot,
      dropName: displayDropName,
      dropKey,
    };
  }

  function extractGameIdentityForClaim(button, rewardCard, campaignContainer) {
    const scope = campaignContainer || resolveCampaignContainerForElement(button) || rewardCard;
    const gameLink =
      scope?.querySelector('a[href*="/directory/category/"], a[href*="/directory/game/"]') ||
      rewardCard?.querySelector('a[href*="/directory/category/"], a[href*="/directory/game/"]') ||
      rewardCard?.parentElement?.querySelector('a[href*="/directory/category/"], a[href*="/directory/game/"]');
    const categorySlug = extractSlugFromCategoryLink(gameLink);
    const linkName = (
      gameLink?.textContent ||
      gameLink?.querySelector("img[alt]")?.getAttribute("alt") ||
      ""
    )
      .replace(/\\s+/g, " ")
      .trim();
    if (linkName) return { gameName: linkName, categorySlug };
    if (categorySlug) return { gameName: categorySlug.replace(/-/g, " "), categorySlug };

    if (scope) {
      const heading = (scope.querySelector("h1, h2, h3, h4, a")?.textContent || "")
        .replace(/\\s+/g, " ")
        .trim();
      if (heading && heading.length <= 80) {
        return { gameName: heading, categorySlug: "" };
      }
    }
    return { gameName: "Twitch Drops", categorySlug: "" };
  }

  function isElementInsideNonClaimableSection(el) {
    if (!el) return false;
    const main = document.querySelector("main") || document.body;

    // 1. Check any enclosing section/container's own leading heading (ignore sibling card headings)
    let cur = el.parentElement;
    while (cur && cur !== main && cur !== document.body) {
      const directHeadings = Array.from(
        cur.querySelectorAll(
          ":scope > h1, :scope > h2, :scope > h3, :scope > h4, :scope > [role='heading'], :scope > div > h1, :scope > div > h2, :scope > div > h3, :scope > div > [role='heading']"
        )
      );
      for (const h of directHeadings) {
        if (h.contains(el)) continue;
        const pos = h.compareDocumentPosition(el);
        if (!(pos & Node.DOCUMENT_POSITION_FOLLOWING)) continue;
        const text = (h.textContent || "").replace(/\\s+/g, " ").trim();
        if (!text || text.length > 40) continue;
        if (IN_PROGRESS_HEADING_RE.test(text)) return false;
        if (NON_CLAIMABLE_HEADING_RE.test(text)) {
          // If this container only holds non-claimable/archive items (no active progress bars), block it
          if (!cur.querySelector('[role="progressbar"]')) {
            return true;
          }
        }
      }
      cur = cur.parentElement;
    }

    // 2. Fallback: only inspect top-level h1/h2 inventory section dividers (never per-card h3/h4 headings)
    const topHeadings = Array.from(main.querySelectorAll("h1, h2"));
    let latestTopKind = "";
    for (const heading of topHeadings) {
      if (heading.closest('a[href*="/directory/"]')) continue;
      const pos = heading.compareDocumentPosition(el);
      if (!(pos & Node.DOCUMENT_POSITION_FOLLOWING)) continue;
      const text = (heading.textContent || "").replace(/\\s+/g, " ").trim();
      if (!text || text.length > 40) continue;
      if (NON_CLAIMABLE_HEADING_RE.test(text)) {
        latestTopKind = "non_claimable";
      } else if (IN_PROGRESS_HEADING_RE.test(text)) {
        latestTopKind = "in_progress";
      }
    }
    return latestTopKind === "non_claimable";
  }

  function hasPastEndTimestamp(card) {
    if (!card) return false;
    const now = Date.now();
    const times = Array.from(card.querySelectorAll("time[datetime]"));
    for (const t of times) {
      const dt = Date.parse(t.getAttribute("datetime") || "");
      if (!Number.isFinite(dt) || dt >= now - 60000) continue;
      const ctx = ((t.parentElement?.textContent || "") + " " + (t.getAttribute("aria-label") || "")).toLowerCase();
      // Only treat as expired when the timestamp context refers to ending/expiration (not start/claimed time)
      if (/(end|ends|ended|expire|expires|expired|until|deadline|slutar|slutade|utgång|t\\.o\\.m|bis|fin|hasta|fino|até)/i.test(ctx)) {
        return true;
      }
    }
    return false;
  }

  function extractCampaignExpiration(container, sectionText) {
    const now = Date.now();
    const maxFutureMs = 60 * 24 * 60 * 60 * 1000;
    const endKeywordRe = /(end|ends|ending|expire|expires|until|deadline|slutar|slutade|utgång|t\\.o\\.m|bis|fin|hasta|fino|até)/i;

    const formatLabel = (ts) => {
      const msLeft = ts - now;
      const minsLeft = Math.max(1, Math.round(msLeft / 60000));
      if (minsLeft < 60) return minsLeft + "m left";
      const hrsLeft = Math.floor(minsLeft / 60);
      if (hrsLeft < 48) {
        const remMins = minsLeft % 60;
        return hrsLeft < 12 && remMins > 0 ? hrsLeft + "h " + remMins + "m" : hrsLeft + "h left";
      }
      const daysLeft = Math.floor(hrsLeft / 24);
      const remHrs = hrsLeft % 24;
      return remHrs > 0 ? daysLeft + "d " + remHrs + "h" : daysLeft + "d left";
    };

    let bestTs = Infinity;

    if (container && typeof container.querySelectorAll === "function") {
      const times = Array.from(container.querySelectorAll("time[datetime]"));
      for (const t of times) {
        const dt = Date.parse(t.getAttribute("datetime") || "");
        if (!Number.isFinite(dt) || dt <= now || dt > now + maxFutureMs) continue;
        const ctx = ((t.parentElement?.textContent || "") + " " + (t.getAttribute("aria-label") || "")).toLowerCase();
        if (endKeywordRe.test(ctx) || times.length === 1) {
          if (dt < bestTs) bestTs = dt;
        }
      }
    }

    if (bestTs === Infinity && sectionText) {
      const text = String(sectionText);
      const relMatch = text.match(
        /(?:ends?\\s+in|expires?\\s+in|slutar\\s+om|endet\\s+in|fin\\s+dans|termina\\s+en|in)\\s+(?:(\\d+)\\s*(?:d|days?|dagar|tage?)\\s*)?(?:(\\d+)\\s*(?:h|hr|hrs|hours?|tim|timmar|std|stunden?)\\s*)?(?:(\\d+)\\s*(?:m|min|mins|minutes?|minuter))?/i
      );
      if (relMatch && (relMatch[1] || relMatch[2] || relMatch[3])) {
        const days = Number(relMatch[1] || 0);
        const hrs = Number(relMatch[2] || 0);
        const mins = Number(relMatch[3] || 0);
        const deltaMs = ((days * 24 + hrs) * 60 + mins) * 60000;
        if (deltaMs > 0 && deltaMs <= maxFutureMs) {
          bestTs = now + deltaMs;
        }
      }

      if (bestTs === Infinity) {
        const dateClause = text.match(
          /(?:ends?|expires?|until|deadline|slutar|t\\.o\\.m|bis|fin|hasta|fino|até)[:\\s]+([A-Za-z0-9,./:\\-\\s]{6,34})/i
        );
        if (dateClause && dateClause[1]) {
          const parsed = Date.parse(dateClause[1].trim());
          if (Number.isFinite(parsed) && parsed > now && parsed <= now + maxFutureMs) {
            bestTs = parsed;
          }
        }
      }
    }

    if (bestTs < Infinity) {
      return { expiresAt: bestTs, expiresLabel: formatLabel(bestTs) };
    }
    return null;
  }

  function isOldUnclaimableOrMissedButton(button, rewardCard, campaignContainer = null) {
    if (!button || !button.isConnected) return true;
    if (statusBannerEl && statusBannerEl.contains(button)) return true;
    if (button.disabled || button.getAttribute("aria-disabled") === "true") return true;
    if (button.closest('[aria-disabled="true"]')) return true;
    if (isElementHiddenByStyle(button)) return true;

    const btnLabel = getCleanButtonText(button);
    if (!isClaimButtonLabel(btnLabel, button)) return true;

    if (isElementInsideNonClaimableSection(button)) return true;

    // Only inspect the isolated reward card so sibling rewards or campaign end notices never falsely block an active Claim button
    if (rewardCard && countClaimLikeButtons(rewardCard) <= 1) {
      const cardText = (rewardCard.innerText || rewardCard.textContent || "").trim();
      if (cardText.length <= 500) {
        if (OLD_OR_UNCLAIMABLE_TEXT_RE.test(cardText)) return true;
        if (LINK_REQUIRED_TEXT_RE.test(cardText)) return true;
        if (currentConfig.skipPaidSubCampaigns !== false && isPaidSubCampaignText(cardText)) return true;
        if (hasPastEndTimestamp(rewardCard)) return true;

        const bars = Array.from(rewardCard.querySelectorAll('[role="progressbar"]'));
        if (bars.length === 1) {
          const valNow = Number(bars[0].getAttribute("aria-valuenow"));
          const valMax = Number(bars[0].getAttribute("aria-valuemax")) || 100;
          if (Number.isFinite(valNow) && valNow >= 0 && valNow < valMax) return true;
        }
      }
    } else if (campaignContainer) {
      const campText = (campaignContainer.innerText || campaignContainer.textContent || "").trim();
      if (
        campText.length <= 1600 &&
        currentConfig.skipPaidSubCampaigns !== false &&
        isPaidSubCampaignText(campText)
      ) {
        return true;
      }
    }
    return false;
  }

  function sendMessageAsync(payload) {
    return new Promise((resolve) => {
      if (!isExtensionAlive()) {
        resolve(null);
        return;
      }
      try {
        chrome.runtime.sendMessage(payload, (res) => {
          try {
            if (chrome.runtime.lastError) {
              resolve(null);
              return;
            }
            resolve(res || null);
          } catch {
            teardownExtensionContext();
            resolve(null);
          }
        });
      } catch {
        teardownExtensionContext();
        resolve(null);
      }
    });
  }

  function findMatchingActiveClaimButton(dropKey) {
    const buttons = Array.from(document.querySelectorAll("button"));
    let idx = 0;
    for (const btn of buttons) {
      if (btn.disabled || btn.getAttribute("aria-disabled") === "true") continue;
      if (!isClaimButtonLabel(getCleanButtonText(btn), btn)) continue;
      const rewardCard = resolveDropCardForButton(btn);
      const campaignContainer = resolveCampaignContainerForElement(btn);
      const identity = buildFullClaimIdentity(btn, rewardCard, campaignContainer, idx);
      idx += 1;
      if (identity.dropKey === dropKey) return btn;
    }
    return null;
  }

  function detectTwitchClaimErrorToast() {
    const alerts = Array.from(
      document.querySelectorAll('[data-a-target*="toast"], [role="alert"], .tw-toast, [data-test-selector*="toast-error" i]')
    );
    for (const el of alerts) {
      if (statusBannerEl && statusBannerEl.contains(el)) continue;
      const text = (el.textContent || "").trim();
      if (!text || text.length > 220) continue;
      if (ERROR_TOAST_TEXT_RE.test(text)) {
        return {
          message: text,
          permanent: PERMANENT_ERROR_TEXT_RE.test(text),
        };
      }
    }
    return null;
  }

  async function verifyClaimUpdated(button, rewardCard, dropKey) {
    // Poll on wall-clock time up to 12s (resilient to Chrome background tab timer throttling)
    const deadline = Date.now() + 12000;
    while (Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 800));

      const toastErr = detectTwitchClaimErrorToast();
      if (toastErr) {
        return {
          confirmed: false,
          permanentFailure: toastErr.permanent,
          reason: toastErr.message,
        };
      }

      if (!button.isConnected) {
        if (rewardCard) {
          if (!rewardCard.isConnected) {
            return { confirmed: true, permanentFailure: false, reason: "card_and_button_removed" };
          }
          const cardHasActiveClaim = Array.from(rewardCard.querySelectorAll("button")).some(
            (b) => !b.disabled && b.getAttribute("aria-disabled") !== "true" && isClaimButtonLabel(getCleanButtonText(b), b)
          );
          if (!cardHasActiveClaim) {
            return { confirmed: true, permanentFailure: false, reason: "card_button_removed" };
          }
        }
        if (!findMatchingActiveClaimButton(dropKey)) {
          return { confirmed: true, permanentFailure: false, reason: "button_removed" };
        }
        continue;
      }

      const nextLabel = getCleanButtonText(button);
      if (CLAIMED_LABEL_RE.test(nextLabel)) {
        return { confirmed: true, permanentFailure: false, reason: "label_claimed" };
      }

      if (button.disabled || button.getAttribute("aria-disabled") === "true") {
        if (!isClaimButtonLabel(nextLabel, button)) {
          return { confirmed: true, permanentFailure: false, reason: "button_disabled_updated" };
        }
        // Still transitioning (spinner / disabled during GraphQL mutation) — keep waiting until deadline
        continue;
      }

      if (rewardCard && !rewardCard.isConnected && !findMatchingActiveClaimButton(dropKey)) {
        return { confirmed: true, permanentFailure: false, reason: "card_removed" };
      }

      if (rewardCard) {
        const cardText = (rewardCard.innerText || rewardCard.textContent || "").trim();
        const cardHasActiveClaim = Array.from(rewardCard.querySelectorAll("button")).some(
          (b) => !b.disabled && b.getAttribute("aria-disabled") !== "true" && isClaimButtonLabel(getCleanButtonText(b), b)
        );
        if (cardText.length <= 500 && CLAIMED_LABEL_RE.test(cardText) && !cardHasActiveClaim) {
          return { confirmed: true, permanentFailure: false, reason: "card_marked_claimed" };
        }
      }
    }

    return {
      confirmed: false,
      permanentFailure: false,
      reason: "confirmation_timeout",
    };
  }

  function extractInProgressSectionText() {
    const main = document.querySelector("main") || document.body;
    const raw = (main?.innerText || "").trim();
    if (!raw) return { parsed: false, text: "" };

    const inProgRe = /(^|\\n)\\s*(in progress|pågår|in bearbeitung|en cours|en progreso|in corso|em andamento)\\s*(\\n|$)/i;
    const claimedRe = /(^|\\n)\\s*(claimed|hämtade|hämtad|abgeholt|réclamés|réclamé|reclamados|riscattati|resgatados)\\s*(\\n|$)/i;

    const inProgMatch = raw.match(inProgRe);
    const claimedMatch = raw.match(claimedRe);

    if (inProgMatch && claimedMatch && claimedMatch.index > inProgMatch.index) {
      return {
        parsed: true,
        text: raw.slice(inProgMatch.index + inProgMatch[0].length, claimedMatch.index),
      };
    }
    if (inProgMatch) {
      return {
        parsed: true,
        text: raw.slice(inProgMatch.index + inProgMatch[0].length),
      };
    }
    if (claimedMatch && Date.now() - pageEnteredAt >= 9000 && !hasTwitchLoadingPlaceholder(main)) {
      // Only treat missing "In Progress" as truly empty once the page has finished hydrating
      return { parsed: true, text: "" };
    }
    return { parsed: false, text: "" };
  }

  async function attemptProtectedDropClaim(button, rewardCard, campaignContainer, gameName, dropName, explicitDropKey = "") {
    const dropKey = explicitDropKey || buildDropKey(gameName, dropName);
    const now = Date.now();

    // Local fast-path checks: already skipped, locked in this tab, or inside 30s cooldown
    if (localSkippedDropKeys.has(dropKey)) return false;
    if (localClaimLocks.has(dropKey)) return false;
    const cooldownUntil = localClaimCooldownUntil.get(dropKey) || 0;
    if (now < cooldownUntil) return false;

    // Cross-tab Claim Lock + 30s persistent Cooldown check in background.js
    const gate = await sendMessageAsync({
      type: "DROPGUARD_CLAIM_ATTEMPT_START",
      dropKey,
      gameName,
      dropName,
    });

    if (!gate || !gate.allowed) {
      if (gate?.reason === "already_claimed" || gate?.reason === "unclaimable") {
        localSkippedDropKeys.add(dropKey);
      } else if (gate?.reason === "cooldown" && gate.retryAfterMs > 0) {
        localClaimCooldownUntil.set(dropKey, Date.now() + gate.retryAfterMs);
      }
      return false;
    }

    localClaimLocks.add(dropKey);
    localClaimCooldownUntil.set(dropKey, Date.now() + (gate.cooldownMs || CLAIM_COOLDOWN_MS));

    try {
      // Re-verify right before clicking in case DOM shifted while awaiting the lock (do not permanently lock on transient DOM changes)
      if (isOldUnclaimableOrMissedButton(button, rewardCard, campaignContainer)) {
        await sendMessageAsync({
          type: "DROPGUARD_CLAIM_ATTEMPT_RESULT",
          dropKey,
          gameName,
          dropName,
          confirmed: false,
          permanentFailure: false,
          reason: "stale_before_click",
        });
        return false;
      }

      try {
        button.scrollIntoView({ block: "nearest", inline: "nearest" });
      } catch {
        // Ignore scroll errors in detached views
      }
      try {
        button.focus?.({ preventScroll: true });
      } catch {
        // Ignore focus errors in background tabs
      }
      button.click();

      // Confirm Twitch actually updated the reward's status before recording/notifying
      const verification = await verifyClaimUpdated(button, rewardCard, dropKey);
      if (verification.confirmed) {
        localSkippedDropKeys.add(dropKey);
        await sendMessageAsync({
          type: "DROPGUARD_DROP_CLAIMED",
          dropKey,
          dropName,
          gameName,
        });
        return true;
      }

      await sendMessageAsync({
        type: "DROPGUARD_CLAIM_ATTEMPT_RESULT",
        dropKey,
        gameName,
        dropName,
        confirmed: false,
        permanentFailure: verification.permanentFailure,
        reason: verification.reason,
      });
      if (verification.permanentFailure) {
        localSkippedDropKeys.add(dropKey);
      }
      return false;
    } catch (_err) {
      await sendMessageAsync({
        type: "DROPGUARD_CLAIM_ATTEMPT_RESULT",
        dropKey,
        gameName,
        dropName,
        confirmed: false,
        permanentFailure: false,
        reason: "click_exception",
      });
      return false;
    } finally {
      localClaimLocks.delete(dropKey);
    }
  }

  function disconnectInventoryObserver() {
    if (inventoryObserver) {
      inventoryObserver.disconnect();
      inventoryObserver = null;
    }
    if (inventoryMutationTimer) {
      clearTimeout(inventoryMutationTimer);
      inventoryMutationTimer = null;
    }
  }

  function ensureInventoryObserver() {
    if (!isExtensionAlive() || inventoryObserver || !document.body || !isInventoryPage()) return;
    inventoryObserver = new MutationObserver((mutations) => {
      if (!isExtensionAlive()) return;
      if (!isInventoryPage()) {
        disconnectInventoryObserver();
        return;
      }
      const hasRelevantMutation = mutations.some((m) => {
        const target = m.target;
        if (statusBannerEl && (target === statusBannerEl || statusBannerEl.contains(target))) {
          return false;
        }
        return true;
      });
      if (!hasRelevantMutation || inventoryMutationTimer) return;
      inventoryMutationTimer = window.setTimeout(() => {
        inventoryMutationTimer = null;
        if (!isExtensionAlive() || !isInventoryPage()) return;
        scanAndClaimInventory(true);
      }, 900);
    });
    inventoryObserver.observe(document.body, { childList: true, subtree: true });
  }

  async function scanAndClaimInventory(force = false, options = {}) {
    if (!isExtensionAlive()) return;
    if (!isInventoryPage()) return;
    ensureInventoryObserver();
    if (options?.manualScan) {
      allowManualClaimOnce = true;
    }
    if (isInventoryScanning) return;
    if (!force && Date.now() - lastInventoryScanAt < 15000) return;

    const mainRoot = document.querySelector("main") || document.body;
    // Do not send an empty/partial inventory report while a woken or freshly opened inventory tab is still hydrating
    if (
      (document.readyState !== "complete" || hasTwitchLoadingPlaceholder(mainRoot)) &&
      Date.now() - pageEnteredAt < 25000
    ) {
      if (!inventoryFollowUpTimer) {
        inventoryFollowUpTimer = window.setTimeout(() => {
          inventoryFollowUpTimer = null;
          if (!isExtensionAlive()) return;
          scanAndClaimInventory(true, options);
        }, 2500);
      }
      return;
    }

    lastInventoryScanAt = Date.now();
    isInventoryScanning = true;

    try {
      const claimCandidates = [];
      const allButtons = Array.from(document.querySelectorAll("button"));
      for (const btn of allButtons) {
        const rewardCard = resolveDropCardForButton(btn);
        const campaignContainer = resolveCampaignContainerForElement(btn);
        if (isOldUnclaimableOrMissedButton(btn, rewardCard, campaignContainer)) continue;
        claimCandidates.push({ btn, rewardCard, campaignContainer });
      }

      const shouldAutoClaim = currentConfig.autoClaimEnabled !== false || allowManualClaimOnce;
      allowManualClaimOnce = false;

      let confirmedAny = false;
      if (shouldAutoClaim) {
        for (let i = 0; i < claimCandidates.length; i += 1) {
          const { btn, rewardCard, campaignContainer } = claimCandidates[i];
          const identity = buildFullClaimIdentity(btn, rewardCard, campaignContainer, i);
          const confirmed = await attemptProtectedDropClaim(
            btn,
            rewardCard,
            campaignContainer,
            identity.gameName,
            identity.dropName,
            identity.dropKey
          );
          if (confirmed) confirmedAny = true;
        }
      }

      // Wait for Twitch to update the DOM after confirmed claims so the follow-up report sees the real remaining count
      if (confirmedAny && !inventoryFollowUpTimer) {
        inventoryFollowUpTimer = window.setTimeout(() => {
          inventoryFollowUpTimer = null;
          if (!isExtensionAlive()) return;
          scanAndClaimInventory(true);
        }, 2200);
      }

      const linkRequired = [];
      const byGameMap = new Map();
      let paidSubSkipped = 0;

      // Only inspect LEAF campaign containers (exactly 1 category link inside) so one game's % never leaks onto another!
      const allContainers = Array.from(
        document.querySelectorAll('[data-a-target*="campaign"], [data-test-selector*="campaign"], article, section, main div')
      );
      const leafCampaignContainers = allContainers.filter((el) => {
        const links = el.querySelectorAll('a[href*="/directory/category/"], a[href*="/directory/game/"]');
        if (links.length !== 1) return false;
        const txt = el.textContent || "";
        if (txt.length > 2200) return false;
        return (
          /\\d{1,3}\\s*%/.test(txt) ||
          Boolean(el.querySelector('[role="progressbar"]')) ||
          Boolean(el.querySelector("button")) ||
          isPaidSubCampaignText(txt)
        );
      });

      const seenElements = new Set();
      for (const container of leafCampaignContainers) {
        // Skip nested duplicates whose parent is already a leaf container for the same single link
        if (seenElements.has(container)) continue;
        let ancestor = container.parentElement;
        let hasParentLeaf = false;
        while (ancestor && ancestor !== document.body) {
          if (seenElements.has(ancestor)) {
            hasParentLeaf = true;
            break;
          }
          ancestor = ancestor.parentElement;
        }
        if (hasParentLeaf) continue;
        seenElements.add(container);

        const gameLink = container.querySelector('a[href*="/directory/category/"], a[href*="/directory/game/"]');
        if (!gameLink) continue;
        const categorySlug = extractSlugFromCategoryLink(gameLink);
        const gameName =
          gameLink.textContent.trim() ||
          (gameLink.querySelector("img[alt]")?.getAttribute("alt") || "").trim() ||
          categorySlug.replace(/-/g, " ");
        if (!gameName) continue;

        const key = categorySlug || gameName.toLowerCase();
        const entry = byGameMap.get(key) || {
          gameName,
          categorySlug,
          inProgressCount: 0,
          readyToClaimCount: 0,
          linkRequiredCount: 0,
          claimedCount: 0,
          paidSubOnlyCount: 0,
          expiresAt: null,
          expiresLabel: "",
        };

        const sectionText = container.textContent || "";
        const isPaidSubOnly =
          currentConfig.skipPaidSubCampaigns !== false && isPaidSubCampaignText(sectionText);

        if (isPaidSubOnly) {
          entry.paidSubOnlyCount += 1;
          paidSubSkipped += 1;
          byGameMap.set(key, entry);
          continue;
        }

        const activeClaimBtns = Array.from(container.querySelectorAll("button")).filter((btn, btnIdx) => {
          const rewardCard = resolveDropCardForButton(btn);
          if (isOldUnclaimableOrMissedButton(btn, rewardCard, container)) return false;
          const identity = buildFullClaimIdentity(btn, rewardCard, container, btnIdx);
          return !localSkippedDropKeys.has(identity.dropKey);
        });
        if (activeClaimBtns.length > 0) {
          entry.readyToClaimCount += activeClaimBtns.length;
        }

        const isExpiredOrMissedContainer =
          isElementInsideNonClaimableSection(container) ||
          OLD_OR_UNCLAIMABLE_TEXT_RE.test(sectionText) ||
          hasPastEndTimestamp(container);

        if (!isExpiredOrMissedContainer) {
          const expInfo = extractCampaignExpiration(container, sectionText);
          if (expInfo && (!entry.expiresAt || expInfo.expiresAt < entry.expiresAt)) {
            entry.expiresAt = expInfo.expiresAt;
            entry.expiresLabel = expInfo.expiresLabel;
          }
        }

        const percentMatches = Array.from(sectionText.matchAll(/(\\d{1,3})\\s*%/g));
        let inProgressPctCount = isExpiredOrMissedContainer
          ? 0
          : percentMatches.filter((m) => {
              const val = Number(m[1]);
              return val >= 0 && val < 100;
            }).length;
        const completePctCount = percentMatches.filter((m) => Number(m[1]) >= 100).length;

        if (!isExpiredOrMissedContainer && inProgressPctCount === 0) {
          const bars = Array.from(container.querySelectorAll('[role="progressbar"]'));
          for (const bar of bars) {
            const valNow = Number(bar.getAttribute("aria-valuenow"));
            const valMax = Number(bar.getAttribute("aria-valuemax")) || 100;
            if (Number.isFinite(valNow) && valNow >= 0 && valNow < valMax) {
              inProgressPctCount += 1;
            }
          }
        }

        const needsLink = LINK_REQUIRED_TEXT_RE.test(sectionText) || /(connect|anslut|koppla)/i.test(sectionText);
        const hasClaimedText = /(claimed|hämtad|abgeholt|réclamé|reclamado|riscattato|resgatado)/i.test(sectionText);

        if (inProgressPctCount > 0) {
          entry.inProgressCount += inProgressPctCount;
        }
        if (needsLink && completePctCount > 0 && activeClaimBtns.length === 0 && !isExpiredOrMissedContainer) {
          entry.linkRequiredCount += 1;
          let linkUrl = "";
          const anchors = Array.from(container.querySelectorAll("a[href]"));
          let fallbackTwitchConn = "";
          for (const a of anchors) {
            if (statusBannerEl && statusBannerEl.contains(a)) continue;
            const rawHref = (a.getAttribute("href") || "").trim();
            if (!rawHref || rawHref.startsWith("#")) continue;
            let resolved = "";
            try {
              resolved = new URL(rawHref, "https://www.twitch.tv").toString();
            } catch {
              resolved = "";
            }
            if (!/^https:\\/\\//i.test(resolved)) continue;
            if (/\\/settings\\/connections\\b/i.test(resolved)) {
              if (!fallbackTwitchConn) fallbackTwitchConn = resolved;
              continue;
            }
            if (!/^https:\\/\\/(?:www\\.)?twitch\\.tv\\/(?:directory|drops)\\b/i.test(resolved)) {
              linkUrl = resolved;
              break;
            }
          }
          if (!linkUrl) {
            linkUrl = fallbackTwitchConn || "https://www.twitch.tv/settings/connections";
          }
          const rewardLabelEl = container.querySelector("h4, h3, strong, p");
          const rewardText = (rewardLabelEl?.textContent || "").trim();
          const dropName =
            rewardText &&
            rewardText.length > 2 &&
            rewardText.length < 70 &&
            rewardText.toLowerCase() !== gameName.toLowerCase()
              ? rewardText
              : \`\${gameName} reward\`;
          if (!linkRequired.some((x) => x.gameName === gameName && x.dropName === dropName)) {
            linkRequired.push({ gameName, dropName, ...(linkUrl ? { linkUrl } : {}) });
          }
        }
        if (hasClaimedText && activeClaimBtns.length === 0) {
          entry.claimedCount += 1;
        }

        byGameMap.set(key, entry);
      }

      const inProgSection = extractInProgressSectionText();

      safeSendMessage({
        type: "DROPGUARD_INVENTORY_REPORT",
        report: {
          scannedAt: Date.now(),
          hasReadyClaimButtons: claimCandidates.length > 0,
          inProgressSectionParsed: inProgSection.parsed,
          inProgressSectionText: inProgSection.text,
          paidSubSkipped,
          linkRequired,
          byGame: Array.from(byGameMap.values()),
        },
      });
    } finally {
      isInventoryScanning = false;
    }
  }

  function isInventoryPage() {
    return /^\\/(?:[a-z]{2}(?:-[a-z]{2})?\\/)?drops\\/inventory\\b/i.test(location.pathname);
  }

  function isDropsCampaignsPage() {
    return /^\\/(?:[a-z]{2}(?:-[a-z]{2})?\\/)?drops\\/campaigns\\b/i.test(location.pathname);
  }

  function extractParticipatingChannelsFromCard(card) {
    if (!card || card === document.body || card.tagName === "MAIN") return [];
    const channels = new Set();
    const links = Array.from(card.querySelectorAll('a[href]'));
    for (const a of links) {
      if (statusBannerEl && statusBannerEl.contains(a)) continue;
      const slug = extractChannelFromHref(a.getAttribute("href"));
      if (slug) channels.add(slug);
      if (channels.size >= 100) break;
    }
    return Array.from(channels);
  }

  function scanOpenCampaignsPage(force) {
    if (!isExtensionAlive() || !isDropsCampaignsPage()) return;
    const now = Date.now();
    if (!force && now - lastCampaignsScanAt < 10000) return;

    const mainRoot = document.querySelector("main") || document.body;
    if (!mainRoot) return;
    if (hasTwitchLoadingPlaceholder(mainRoot) && now - pageEnteredAt < 20000) return;

    const isInsideClosedSection = (el) => {
      let node = el.parentElement;
      while (node && node !== mainRoot) {
        const heading = node.querySelector(":scope > h1, :scope > h2, :scope > h3, :scope > div > h2, :scope > div > h3");
        const headingText = (heading?.textContent || "").trim();
        if (
          headingText &&
          /^(?:closed campaigns?|ended campaigns?|expired|avslutade kampanjer|beendete kampagnen|campagnes termin[eé]es|campa[ñn]as finalizadas)/i.test(
            headingText
          )
        ) {
          return true;
        }
        node = node.parentElement;
      }
      return false;
    };

    const openMap = new Map();
    const mergeCampaignEntry = (key, incoming) => {
      const prev = openMap.get(key);
      if (!prev) {
        openMap.set(key, incoming);
        return;
      }
      // If any open campaign for the game is unrestricted, keep the game unrestricted overall
      let allowedChannels = prev.allowedChannels || [];
      let isRestricted = Boolean(prev.isRestricted);
      if (!prev.isRestricted || !incoming.isRestricted) {
        allowedChannels = [];
        isRestricted = false;
      } else {
        allowedChannels = Array.from(new Set([...prev.allowedChannels, ...incoming.allowedChannels])).slice(0, 100);
        isRestricted = allowedChannels.length > 0;
      }
      const prevExp = Number(prev.expiresAt || 0);
      const incExp = Number(incoming.expiresAt || 0);
      const useIncomingExp = incExp > 0 && (!prevExp || incExp < prevExp);
      openMap.set(key, {
        gameName: prev.gameName || incoming.gameName,
        categorySlug: prev.categorySlug || incoming.categorySlug,
        allowedChannels,
        isRestricted,
        expiresAt: useIncomingExp ? incExp : prev.expiresAt,
        expiresLabel: useIncomingExp ? incoming.expiresLabel : prev.expiresLabel,
      });
    };

    const candidates = Array.from(
      mainRoot.querySelectorAll('a[href*="/directory/category/"], a[href*="/directory/game/"]')
    );

    for (const link of candidates) {
      if (statusBannerEl && statusBannerEl.contains(link)) continue;
      if (isElementInsideNonClaimableSection(link)) continue;
      if (isInsideClosedSection(link)) continue;

      const card =
        link.closest('article, section, [data-a-target*="campaign"], [data-test-selector*="campaign"]') ||
        link.parentElement?.parentElement?.parentElement;
      const cardText = card ? card.textContent || "" : "";
      if (currentConfig.skipPaidSubCampaigns !== false && isPaidSubCampaignText(cardText)) continue;

      const gameName = (link.textContent || "").trim();
      const categorySlug = extractSlugFromCategoryLink(link);
      if (!gameName && !categorySlug) continue;
      const key = categorySlug || gameName.toLowerCase();
      const allowedChannels = extractParticipatingChannelsFromCard(card);
      const expInfo = card ? extractCampaignExpiration(card, cardText) : null;
      mergeCampaignEntry(key, {
        gameName: gameName || categorySlug,
        categorySlug,
        allowedChannels,
        isRestricted: allowedChannels.length > 0,
        expiresAt: expInfo?.expiresAt,
        expiresLabel: expInfo?.expiresLabel || "",
      });
    }

    // Also inspect collapsed campaign accordion headers so games without expanded category links are still recognized
    const accordionBtns = Array.from(mainRoot.querySelectorAll('button[aria-expanded]'));
    const hasCollapsedAccordions = accordionBtns.some(
      (btn) => btn.getAttribute("aria-expanded") === "false" && !isInsideClosedSection(btn)
    );
    for (const btn of accordionBtns) {
      if (statusBannerEl && statusBannerEl.contains(btn)) continue;
      if (isElementInsideNonClaimableSection(btn) || isInsideClosedSection(btn)) continue;
      const headerTitleEl =
        btn.querySelector("h1, h2, h3, h4, p") ||
        btn;
      const rawTitle = (headerTitleEl.textContent || btn.querySelector("img[alt]")?.getAttribute("alt") || "")
        .split(/\\n|\\r/)[0]
        .trim();
      if (!rawTitle || rawTitle.length > 90) continue;
      const slug = matcher.slugifyGameName ? matcher.slugifyGameName(rawTitle) : "";
      const key = slug || rawTitle.toLowerCase();
      const accCard =
        btn.closest('article, section, [data-a-target*="campaign"], [data-test-selector*="campaign"]') ||
        btn.parentElement?.parentElement;
      const accText = accCard ? accCard.textContent || "" : rawTitle;
      const allowedChannels = btn.getAttribute("aria-expanded") === "true" ? extractParticipatingChannelsFromCard(accCard) : [];
      const expInfo = accCard ? extractCampaignExpiration(accCard, accText) : null;
      if (key && !openMap.has(key)) {
        openMap.set(key, {
          gameName: rawTitle,
          categorySlug: slug,
          allowedChannels,
          isRestricted: allowedChannels.length > 0,
          expiresAt: expInfo?.expiresAt,
          expiresLabel: expInfo?.expiresLabel || "",
        });
      }
    }

    const openGames = Array.from(openMap.values());
    const isStillLoading = document.readyState !== "complete" || hasTwitchLoadingPlaceholder(mainRoot);
    const parsed = !isStillLoading;
    lastCampaignsScanAt = now;

    safeSendMessage({
      type: "DROPGUARD_CAMPAIGNS_REPORT",
      report: {
        scannedAt: now,
        parsed,
        hasCollapsedAccordions,
        openGames,
      },
    });
  }

  function detectOfficialChannelDropsSignal() {
    const scope = document.querySelector("main") || document.body;
    if (!scope) return false;
    const officialLinks = Array.from(
      scope.querySelectorAll('a[href*="/drops/campaigns"], a[href*="/drops/inventory"]')
    );
    if (officialLinks.some((el) => !statusBannerEl || !statusBannerEl.contains(el))) {
      return true;
    }
    const officialCalloutEls = Array.from(
      scope.querySelectorAll(
        '[data-a-target*="drops-callout"], [data-test-selector*="drops-callout"], [data-a-target*="drops-campaign"], [data-test-selector*="drops-campaign"], [data-a-target*="drops-badge"], [data-test-selector*="drops-badge"]'
      )
    );
    if (officialCalloutEls.some((el) => !statusBannerEl || !statusBannerEl.contains(el))) {
      return true;
    }
    const noticeEls = Array.from(
      document.querySelectorAll('[role="status"], [data-a-target*="callout"], [data-test-selector*="callout"], .chat-room__content')
    );
    for (const el of noticeEls) {
      if (statusBannerEl && (el === statusBannerEl || statusBannerEl.contains(el))) continue;
      const txt = (el.textContent || "").trim().slice(0, 500);
      if (
        /(?:watch to earn drops|earn twitch drops|drops are enabled on this channel|drops enabled for this stream|titta f[öo]r att tj[äa]na drops|schau zu,? um drops zu erhalten)/i.test(
          txt
        )
      ) {
        return true;
      }
    }
    return false;
  }

  function evaluateChannelPage() {
    if (!isExtensionAlive()) return;
    // Always run inventory/campaigns scanners even on unlocked tabs
    if (isInventoryPage()) {
      scanAndClaimInventory();
      return;
    }
    if (isDropsCampaignsPage()) {
      scanOpenCampaignsPage();
      return;
    }

    if (!currentLock) {
      // Still auto-claim Channel Points & watch chat @mentions on unlocked Twitch streams
      if (detectCurrentChannelSlug()) {
        autoClaimChannelPointsIfPresent();
        ensureChatMentionObserver();
      }
      return;
    }

    if (isDirectoryCategoryPage()) {
      failStreak = 0;
      disconnectChatObserver();
      handleDirectoryPage();
      return;
    }

    const channel = detectCurrentChannelSlug();
    if (!channel) return;

    autoClaimChannelPointsIfPresent();
    ensureChatMentionObserver();
    enforcePlayerAudioAndPauseState();
    syncLiteStreamMode();

    if (currentLock.status === "paused_complete") {
      renderStatusBanner(
        currentLock.manualPaused
          ? \`DropGuard · \${currentLock.gameName} paused (manual) — click Resume to continue\`
          : \`DropGuard · \${currentLock.gameName} complete · Paused (hourly checkup active)\`,
        { actionLabel: "Resume", onAction: () => triggerManualResume() }
      );
      return;
    }

    // Give Twitch's React player time to hydrate before judging a newly opened stream
    const msSinceEnter = Date.now() - pageEnteredAt;
    if (msSinceEnter < 14000) {
      renderStatusBanner(
        \`DropGuard · Loading \${channel} for \${currentLock.gameName} (Vol \${currentConfig.volumePercent}%)...\`,
        [
          { actionLabel: "Skip stream", onAction: () => triggerSkipStream(), variant: "secondary" },
          { actionLabel: "Pause", onAction: () => triggerManualPause() },
        ]
      );
      return;
    }

    const detectedGame = detectCurrentGameName();
    const isLive = detectStreamIsLive();
    const { hasDropsTag, label } = detectStreamDropsTag();
    const gameMatches = matcher.gameMatches(currentLock.gameName, detectedGame);

    // If Twitch is still rendering the game link or tags, wait one more cycle
    if (!detectedGame && msSinceEnter < 25000) {
      return;
    }

    const activeRules = getStreamerRulesForGame(currentLock.gameName, currentLock.categorySlug);
    const isBlockedChannel = activeRules.blocked.includes(String(channel || "").toLowerCase());
    const isPreferredChannel = activeRules.preferred.includes(String(channel || "").toLowerCase());

    let reason = "";
    if (isBlockedChannel) {
      reason = \`\${channel} is on your blocklist for \${currentLock.gameName}. Switching to another live stream.\`;
    } else if (!isLive) {
      reason = \`\${channel} went offline. Searching for another \${currentLock.gameName} stream.\`;
    } else if (!gameMatches && detectedGame) {
      reason = \`\${channel} switched or raided into \${detectedGame}. Returning to \${currentLock.gameName}.\`;
    } else if (!hasDropsTag) {
      reason = \`\${channel} no longer shows a DropsEnabled tag. Finding another live stream.\`;
    }

    if (!isBlockedChannel && isLive && gameMatches && hasDropsTag) {
      failStreak = 0;
      const stallState = checkPlayerErrorOrStall(channel);
      if (stallState.stalled) {
        safeSendMessage({
          type: "DROPGUARD_STREAM_STATUS",
          channel,
          detectedGame,
          isLive: false,
          gameMatches: true,
          hasDropsTag: true,
          stalled: true,
          reason: stallState.reason,
        });
        return;
      }
      if (stallState.recovering) {
        renderStatusBanner(\`DropGuard · \${stallState.reason}\`);
        return;
      }

      // Check Twitch Affiliate/Partner status directly from the hydrated channel page DOM (zero extra requests)
      let affRoleBadge = "";
      let verifiedAffiliateOrPartner = undefined;
      if (msSinceEnter >= 16000 && detectedGame) {
        const subHeaderRoot =
          document.querySelector('[data-target="channel-header-right"]') ||
          document.querySelector('.channel-info-content') ||
          document.querySelector('.channel-root__info') ||
          document.querySelector('main');
        const hasVerifiedPartner = Boolean(
          subHeaderRoot?.querySelector(
            '[aria-label*="Verified" i], [aria-label*="Verifierad" i], [aria-label*="Verifiziert" i], [aria-label*="Vérifié" i], [aria-label*="Verificado" i], [aria-label*="Verificato" i]'
          )
        );
        const hasSubButton = Boolean(
          document.querySelector(
            'button[data-a-target="subscribe-button"], button[data-a-target="gift-sub-button"], [data-a-target="subscribe-button"]'
          ) ||
            Array.from(subHeaderRoot?.querySelectorAll('button') || []).some((btn) => {
              const lbl = (btn.getAttribute("aria-label") || btn.textContent || "").trim();
              return /^(?:subscribe|resubscribe|gift a sub|prenumerera|ge bort en prenumeration|abonnieren|abo verschenken|s['’]abonner|suscribirse|iscriviti|inscrever-se|aboneer|subskrybuj|abone ol)\\b/i.test(
                lbl
              );
            })
        );
        const hasChannelPoints = Boolean(
          document.querySelector(
            '[data-test-selector="community-points-summary"], [data-test-selector="copo-balance-string"], [aria-label*="Channel Points" i]'
          )
        );
        const hasBitsButton = Boolean(
          document.querySelector(
            'button[data-a-target="bits-button"], [data-a-target="bits-button"], [aria-label*="Get Bits" i], [aria-label*="Cheer" i]'
          )
        );

        const isAffOrPartner = hasVerifiedPartner || hasSubButton || hasChannelPoints || hasBitsButton;
        verifiedAffiliateOrPartner = isAffOrPartner;
        detectedAffiliateRole = hasVerifiedPartner
          ? "partner"
          : isAffOrPartner
            ? "affiliate"
            : "non_affiliate";

        if (
          currentConfig.affiliatesOnlyLowestViewers !== false &&
          !isPreferredChannel &&
          !isAffOrPartner &&
          !currentLock?.nonAffiliateFallback
        ) {
          safeSendMessage(
            {
              type: "DROPGUARD_NOT_AFFILIATE",
              channel,
            },
            (res) => {
              if (!res) return;
              if (res.action === "FALLBACK_KEEP") {
                nonAffiliateWaitingForCooldown = false;
                if (currentLock) currentLock.nonAffiliateFallback = true;
              } else if (res.action === "COOLDOWN") {
                nonAffiliateWaitingForCooldown = true;
              } else {
                nonAffiliateWaitingForCooldown = false;
              }
            }
          );
          renderStatusBanner(
            nonAffiliateWaitingForCooldown
              ? \`DropGuard · \${channel} is non-affiliated — waiting for cooldown to find an Affiliate/Partner\`
              : \`DropGuard · \${channel} is non-affiliated — searching for an Affiliate/Partner with lowest viewers...\`,
            [
              { actionLabel: "Skip stream", onAction: () => triggerSkipStream(), variant: "secondary" },
              { actionLabel: "Pause", onAction: () => triggerManualPause() },
            ]
          );
          return;
        }

        if (isAffOrPartner) {
          nonAffiliateWaitingForCooldown = false;
          affRoleBadge = hasVerifiedPartner ? " · Partner" : " · Affiliate";
        } else if (currentConfig.affiliatesOnlyLowestViewers !== false && currentLock?.nonAffiliateFallback) {
          affRoleBadge = " · Non-affiliate (fallback)";
        }
      }

      ensureLowestVideoQuality(channel);
      if (
        qualityWaitingFor160pCooldown &&
        qualityCheckedForChannel === channel &&
        qualityHas160p === false &&
        currentConfig.prefer160pFewestViewers !== false &&
        !currentLock?.no160pFallback
      ) {
        safeSendMessage(
          {
            type: "DROPGUARD_NO_160P",
            channel,
            lowestHeight: qualityLowestHeight,
          },
          (res) => {
            if (!res) return;
            if (res.action === "FALLBACK_KEEP") {
              qualityWaitingFor160pCooldown = false;
              if (currentLock) currentLock.no160pFallback = true;
            }
          }
        );
      }

      const officialDropsSignal = detectOfficialChannelDropsSignal();
      if (
        currentConfig.verifyActiveDropsCampaigns !== false &&
        !currentLock.viaDropsFilter &&
        !currentLock.dropsFilterVerifyAttempted &&
        !confirmedCampaign &&
        !officialDropsSignal &&
        msSinceEnter >= 16000
      ) {
        currentLock.dropsFilterVerifyAttempted = true;
        renderStatusBanner(
          \`DropGuard · Verifying active Twitch Drops for \${currentLock.gameName} via ?filter=drops...\`
        );
        safeSendMessage({ type: "DROPGUARD_VERIFY_DROPS_FILTER" });
        return;
      }

      const activeVideo = document.querySelector("video");
      const currentPct = activeVideo
        ? Math.round(activeVideo.volume * 100)
        : currentConfig.volumePercent;
      const audioSummary = currentConfig.muteTabOnly
        ? \`Tab muted · Player \${currentPct}%\`
        : \`Vol \${currentPct}%\`;
      let qualitySummary = currentConfig.keepStreamQualityLowest ? " · 160p" : "";
      if (qualityCheckedForChannel === channel && qualityHas160p === true) {
        qualitySummary = " · 160p";
      } else if (qualityCheckedForChannel === channel && qualityHas160p === false && qualityLowestHeight > 0) {
        qualitySummary = currentLock?.no160pFallback
          ? \` · \${qualityLowestHeight}p (no 160p found)\`
          : qualityWaitingFor160pCooldown
            ? \` · \${qualityLowestHeight}p (searching 160p soon)\`
            : \` · \${qualityLowestHeight}p (no 160p)\`;
      }
      const preferredBadge = isPreferredChannel ? " · ★ Preferred" : "";
      const restrictedBadge =
        !isPreferredChannel &&
        Array.isArray(campaignAllowedChannels) &&
        campaignAllowedChannels.includes(channel.toLowerCase())
          ? " · ★ Campaign creator"
          : "";
      if (autoplayBlockedReported) {
        renderStatusBanner(
          \`DropGuard · Autoplay blocked by browser on \${channel} — click tab once to play\`,
          [
            {
              actionLabel: "Play",
              onAction: () => {
                clearAutoplayBlockOnGesture();
                enforcePlayerAudioAndPauseState();
              },
            },
            { actionLabel: "Skip stream", onAction: () => triggerSkipStream(), variant: "secondary" },
            { actionLabel: "Pause", onAction: () => triggerManualPause() },
          ]
        );
      } else {
        renderStatusBanner(
          \`DropGuard · Locked to \${currentLock.gameName} · \${label || "DropsEnabled"} · \${audioSummary}\${qualitySummary}\${affRoleBadge}\${preferredBadge}\${restrictedBadge}\${currentLock.manualUnpaused ? " · Manual play" : ""}\`,
          [
            { actionLabel: "Skip stream", onAction: () => triggerSkipStream(), variant: "secondary" },
            { actionLabel: "Pause", onAction: () => triggerManualPause() },
          ]
        );
      }
      safeSendMessage(
        {
          type: "DROPGUARD_STREAM_STATUS",
          channel,
          detectedGame,
          isLive: true,
          gameMatches: true,
          hasDropsTag: true,
          officialDropsSignal,
          has160p: qualityCheckedForChannel === channel ? qualityHas160p : undefined,
          lowestHeight: qualityCheckedForChannel === channel ? qualityLowestHeight : undefined,
          isAffiliateOrPartner: verifiedAffiliateOrPartner,
          reason: "",
        },
        (res) => {
          if (res && typeof res.confirmedCampaign === "boolean") {
            confirmedCampaign = res.confirmedCampaign;
          }
        }
      );
      return;
    }

    // Require 2 consecutive failed checks (or clear game mismatch) to avoid flicker redirects
    failStreak += 1;
    if (failStreak < 2 && !(detectedGame && !gameMatches)) {
      return;
    }
    failStreak = 0;

    safeSendMessage({
      type: "DROPGUARD_STREAM_STATUS",
      channel,
      detectedGame,
      isLive,
      gameMatches,
      hasDropsTag,
      reason,
    });
  }

  function getDropGuardIconUrl() {
    if (!isExtensionAlive()) return "";
    try {
      return chrome.runtime.getURL("icons/icon48.png");
    } catch {
      teardownExtensionContext();
      return "";
    }
  }

  function syncLockedTabFavicon() {
    const head = document.head || document.getElementsByTagName("head")[0];
    if (!head) return;

    const iconLinks = Array.from(
      head.querySelectorAll('link[rel~="icon"], link[rel="shortcut icon"], link[rel="apple-touch-icon"]')
    );

    if (currentLock) {
      const dgIconUrl = getDropGuardIconUrl();
      if (!dgIconUrl) return;

      if (iconLinks.length === 0) {
        const created = document.createElement("link");
        created.rel = "icon";
        created.type = "image/png";
        created.href = dgIconUrl;
        created.dataset.dgCreatedFavicon = "1";
        head.appendChild(created);
        return;
      }

      iconLinks.forEach((link) => {
        if (!link.dataset.dgCreatedFavicon && !link.dataset.dgOrigHref) {
          link.dataset.dgOrigHref = link.getAttribute("href") || "";
          link.dataset.dgOrigType = link.getAttribute("type") || "";
          link.dataset.dgOrigSizes = link.getAttribute("sizes") || "";
        }
        if (link.href !== dgIconUrl) {
          link.type = "image/png";
          link.removeAttribute("sizes");
          link.href = dgIconUrl;
        }
      });
    } else {
      // Tab is unlocked — restore Twitch's original favicon(s)
      iconLinks.forEach((link) => {
        if (link.dataset.dgCreatedFavicon === "1") {
          link.remove();
        } else if (link.dataset.dgOrigHref !== undefined && link.dataset.dgOrigHref !== "") {
          link.setAttribute("href", link.dataset.dgOrigHref);
          if (link.dataset.dgOrigType) link.setAttribute("type", link.dataset.dgOrigType);
          else link.removeAttribute("type");
          if (link.dataset.dgOrigSizes) link.setAttribute("sizes", link.dataset.dgOrigSizes);
          delete link.dataset.dgOrigHref;
          delete link.dataset.dgOrigType;
          delete link.dataset.dgOrigSizes;
        }
      });
    }
  }

  function handleUrlChangeIfNeeded() {
    if (location.href !== lastObservedUrl) {
      lastObservedUrl = location.href;
      pageEnteredAt = Date.now();
      lastPickAttemptAt = 0;
      failStreak = 0;
      noVerifiedDropsSentForPath = "";
      qualityAppliedForChannel = "";
      qualityCheckedForChannel = "";
      qualityHas160p = null;
      qualityLowestHeight = 0;
      qualityCheckAttempts = 0;
      qualityWaitingFor160pCooldown = false;
      qualityApplying = false;
      nonAffiliateWaitingForCooldown = false;
      detectedAffiliateRole = "";
      liteChatCollapseAttemptedForChannel = "";
      autoplayMutedFallback = false;
      autoplayBlockedReported = false;
      autoplayPausedStartAt = 0;
      autoplayPlayBtnAttempted = false;
      resetStallTracking("");
      disconnectChatObserver();
      disconnectInventoryObserver();
      syncLockedTabFavicon();
      syncLiteStreamMode();
      if (isInventoryPage()) {
        ensureInventoryObserver();
        window.setTimeout(() => scanAndClaimInventory(true), 800);
      } else if (isDropsCampaignsPage()) {
        window.setTimeout(() => scanOpenCampaignsPage(true), 1200);
      } else if (isDirectoryCategoryPage()) {
        window.setTimeout(handleDirectoryPage, 600);
      } else {
        window.setTimeout(enforcePlayerAudioAndPauseState, 800);
        window.setTimeout(ensureChatMentionObserver, 1500);
      }
    }
  }

  chrome.runtime.onMessage.addListener((message) => {
    if (message.type === "DROPGUARD_SCAN_INVENTORY") {
      scanAndClaimInventory(true, { manualScan: Boolean(message.manualScan) });
    } else if (message.type === "DROPGUARD_SCAN_CAMPAIGNS") {
      if (isDropsCampaignsPage()) {
        scanOpenCampaignsPage(true);
      }
    } else if (message.type === "DROPGUARD_RECHECK_NOW") {
      bootstrap();
    } else if (message.type === "DROPGUARD_SET_PAUSED") {
      currentLock = message.lock || currentLock;
      if (currentLock) {
        currentLock.status = message.paused ? "paused_complete" : "watching";
        if (typeof message.lock?.manualPaused === "boolean") {
          currentLock.manualPaused = message.lock.manualPaused;
        } else if (!message.paused) {
          currentLock.manualPaused = false;
        }
      }
      if (message.paused) {
        dgAutoPauseGuardUntil = Date.now() + 2000;
        disconnectDirectoryObserver();
        releaseIdleVideoBuffers();
      }
      syncLockedTabFavicon();
      if (isDirectoryCategoryPage()) {
        handleDirectoryPage();
      } else {
        enforcePlayerAudioAndPauseState();
        evaluateChannelPage();
      }
    }
  });

  function bootstrap() {
    safeSendMessage({ type: "DROPGUARD_GET_TAB_STATE" }, (res) => {
      if (!res) return;
      currentLock = res.lock;
      confirmedCampaign = Boolean(res.confirmedCampaign);
      campaignAllowedChannels = Array.isArray(res.campaignAllowedChannels)
        ? res.campaignAllowedChannels.map(normalizeChannelSlug).filter(Boolean)
        : [];
      currentConfig = { ...currentConfig, ...(res.config || {}) };
      syncLockedTabFavicon();
      if (!currentLock) {
        campaignAllowedChannels = [];
        renderStatusBanner("");
      }
      syncLiteStreamMode();
      seedTwitchVolumePreference(currentConfig.volumePercent);
      if (isDropsCampaignsPage()) {
        scanOpenCampaignsPage(true);
      } else if (isDirectoryCategoryPage()) {
        handleDirectoryPage();
      } else {
        enforcePlayerAudioAndPauseState();
        evaluateChannelPage();
      }
    });
  }

  bootstrap();
  document.addEventListener("visibilitychange", () => {
    if (!isExtensionAlive() || document.hidden) return;
    if (isInventoryPage()) {
      window.setTimeout(() => scanAndClaimInventory(true), 500);
    } else if (isDirectoryCategoryPage() && currentLock && currentLock.status !== "paused_complete") {
      noVerifiedDropsSentForPath = "";
      window.setTimeout(handleDirectoryPage, 500);
    } else if (isDropsCampaignsPage()) {
      window.setTimeout(() => scanOpenCampaignsPage(true), 500);
    }
  });
  intervalIds.push(
    setInterval(() => {
      if (!isExtensionAlive()) return;
      handleUrlChangeIfNeeded();
    }, 800)
  );
  intervalIds.push(
    setInterval(() => {
      if (!isExtensionAlive()) return;
      syncLockedTabFavicon();
    }, 2500)
  );
  intervalIds.push(
    setInterval(() => {
      if (!isExtensionAlive()) return;
      // Skip player polling while parked on a category page to minimize CPU & memory
      if (isDirectoryCategoryPage()) {
        if (currentLock?.status === "paused_complete") releaseIdleVideoBuffers();
        return;
      }
      enforcePlayerAudioAndPauseState();
    }, 3000)
  );
  intervalIds.push(
    setInterval(() => {
      if (!isExtensionAlive()) return;
      if (isDirectoryCategoryPage() || isInventoryPage() || isDropsCampaignsPage()) return;
      autoClaimChannelPointsIfPresent();
      ensureChatMentionObserver();
    }, 5000)
  );
  intervalIds.push(
    setInterval(() => {
      if (!isExtensionAlive()) return;
      if (isInventoryPage()) scanAndClaimInventory();
      else if (isDropsCampaignsPage()) scanOpenCampaignsPage();
      else if (isDirectoryCategoryPage()) {
        if (currentLock?.status !== "paused_complete") handleDirectoryPage();
      } else {
        evaluateChannelPage();
      }
    }, 15000)
  );
})();
`;

  const popupHtml = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>DropGuard</title>
    <link rel="stylesheet" href="popup.css" />
  </head>
  <body>
    <header class="header">
      <h1>DropGuard</h1>
      <div style="display:flex;gap:10px;align-items:center;">
        <a href="dashboard.html" target="_blank" class="link-btn">Dashboard</a>
        <a href="options.html" target="_blank" class="link-btn">Settings</a>
      </div>
    </header>

    <div id="update-banner" class="update-banner hidden"></div>

    <section class="section">
      <label for="game-input" class="label">Lock current tab to game</label>
      <div class="lock-row">
        <input id="game-input" type="text" placeholder="e.g. Rust, Valorant, Path of Exile" />
        <button id="lock-btn" class="primary-btn">Lock</button>
      </div>
      <p id="current-tab-note" class="note"></p>
    </section>

    <section class="section">
      <div class="section-head">
        <h2>Locked tabs</h2>
        <div style="display:flex;gap:10px;align-items:center;">
          <button id="pause-all-btn" class="ghost-btn hidden">Pause All</button>
          <button id="claim-now-btn" class="ghost-btn">Check inventory</button>
        </div>
      </div>
      <div id="tabs-list" class="list"></div>
    </section>

    <section class="section">
      <h2>Recent events</h2>
      <div id="history-list" class="history"></div>
    </section>

    <footer class="popup-footer">
      <a href="${safeDonationUrl}" target="_blank" rel="noopener noreferrer" class="link-btn">Support DropGuard</a>
      <a href="${safeRepoUrl}" target="_blank" rel="noopener noreferrer" class="link-btn">GitHub</a>
    </footer>

    <script src="popup.js"></script>
  </body>
</html>
`;

  const popupCss = `* {
  box-sizing: border-box;
  margin: 0;
  padding: 0;
}

body {
  width: 360px;
  min-height: 420px;
  background: #0b0e14;
  color: #f1f5f9;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  padding: 16px;
}

.header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding-bottom: 12px;
  border-bottom: 1px solid #232b3a;
  margin-bottom: 14px;
}

.header h1 {
  font-size: 16px;
  font-weight: 700;
}

.link-btn,
.ghost-btn {
  background: transparent;
  color: #94a3b8;
  border: none;
  cursor: pointer;
  font-size: 12px;
  text-decoration: none;
}

.link-btn:hover,
.ghost-btn:hover {
  color: #f1f5f9;
}

.section {
  margin-bottom: 16px;
}

.section-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 8px;
}

h2 {
  font-size: 12px;
  font-weight: 600;
  color: #94a3b8;
  margin-bottom: 6px;
}

.section-head h2 {
  margin-bottom: 0;
}

.label {
  display: block;
  font-size: 12px;
  color: #94a3b8;
  margin-bottom: 6px;
}

.lock-row {
  display: flex;
  gap: 8px;
}

input {
  flex: 1;
  background: #131822;
  border: 1px solid #232b3a;
  border-radius: 6px;
  color: #f1f5f9;
  padding: 8px 10px;
  font-size: 13px;
}

input:focus {
  outline: 1px solid #8b5cf6;
  border-color: #8b5cf6;
}

.primary-btn {
  background: #7c3aed;
  color: #ffffff;
  border: none;
  border-radius: 6px;
  padding: 8px 14px;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}

.primary-btn:hover {
  background: #6d28d9;
}

.note {
  font-size: 11px;
  color: #64748b;
  margin-top: 6px;
}

.list,
.history {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.row {
  background: #131822;
  border: 1px solid #232b3a;
  border-radius: 8px;
  padding: 10px 12px;
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
}

.row-title {
  font-size: 13px;
  font-weight: 600;
}

.row-meta {
  font-size: 11px;
  color: #94a3b8;
  margin-top: 2px;
}

.history-item {
  font-size: 12px;
  color: #cbd5e1;
  padding-bottom: 8px;
  border-bottom: 1px solid #1a2130;
}

.empty {
  font-size: 12px;
  color: #64748b;
  padding: 8px 0;
}

.update-banner {
  background: rgba(124, 58, 237, 0.14);
  border: 1px solid rgba(139, 92, 246, 0.45);
  border-radius: 8px;
  padding: 10px 12px;
  margin-bottom: 14px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.update-banner.hidden {
  display: none;
}

.update-banner-title {
  font-size: 12px;
  font-weight: 600;
  color: #f1f5f9;
}

.update-banner-actions {
  display: flex;
  gap: 10px;
  align-items: center;
}

.update-banner-link {
  font-size: 11px;
  font-weight: 600;
  color: #c4b5fd;
  text-decoration: none;
}

.update-banner-link:hover {
  color: #ffffff;
  text-decoration: underline;
}

.popup-footer {
  margin-top: 12px;
  padding-top: 10px;
  border-top: 1px solid #1a2130;
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 11px;
}
`;

  const popupJs = `const gameInput = document.getElementById("game-input");
const lockBtn = document.getElementById("lock-btn");
const tabsList = document.getElementById("tabs-list");
const historyList = document.getElementById("history-list");
const currentTabNote = document.getElementById("current-tab-note");
const claimNowBtn = document.getElementById("claim-now-btn");
const pauseAllBtn = document.getElementById("pause-all-btn");
const updateBanner = document.getElementById("update-banner");

function renderUpdateBanner(updateState) {
  if (!updateBanner) return;
  if (!updateState || updateState.status !== "update_available" || !updateState.latestVersion) {
    updateBanner.classList.add("hidden");
    updateBanner.innerHTML = "";
    return;
  }
  updateBanner.classList.remove("hidden");
  updateBanner.innerHTML = "";
  const title = document.createElement("div");
  title.className = "update-banner-title";
  title.textContent = "Update available: DropGuard v" + updateState.latestVersion;
  updateBanner.appendChild(title);

  const actions = document.createElement("div");
  actions.className = "update-banner-actions";
  const safeUrl = (u) => (typeof u === "string" && /^https:\\/\\//i.test(u) ? u : "");
  const dl = safeUrl(updateState.downloadUrl || updateState.releaseUrl);
  const rel = safeUrl(updateState.releaseUrl);
  if (dl) {
    const a = document.createElement("a");
    a.className = "update-banner-link";
    a.href = dl;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    a.textContent = "Download .zip";
    actions.appendChild(a);
  }
  if (rel) {
    const a = document.createElement("a");
    a.className = "update-banner-link";
    a.href = rel;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    a.textContent = "Release notes";
    actions.appendChild(a);
  }
  updateBanner.appendChild(actions);
}

async function render() {
  const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const data = await chrome.storage.local.get([
    "dropguard_locked_tabs",
    "dropguard_history",
    "dropguard_update_state",
  ]);
  const lockedTabs = data.dropguard_locked_tabs || {};
  const history = data.dropguard_history || [];
  renderUpdateBanner(data.dropguard_update_state);

  if (activeTab && activeTab.id && lockedTabs[activeTab.id]) {
    currentTabNote.textContent = \`This tab is locked to \${lockedTabs[activeTab.id].gameName}.\`;
  } else {
    currentTabNote.textContent = "Locks this tab to live DropsEnabled streams for the chosen game.";
    if (
      !gameInput.value.trim() &&
      activeTab?.url &&
      /^https:\\/\\/www\\.twitch\\.tv\\/directory\\/(category|game)\\//i.test(activeTab.url)
    ) {
      const u = new URL(activeTab.url);
      const parts = u.pathname.split("/").filter(Boolean);
      const slugFromUrl = parts[2] ? decodeURIComponent(parts[2]) : "";
      if (slugFromUrl) {
        gameInput.value = slugFromUrl.replace(/-/g, " ");
      }
    }
  }

  tabsList.innerHTML = "";
  const entries = Object.values(lockedTabs);
  if (pauseAllBtn) {
    if (entries.length === 0) {
      pauseAllBtn.classList.add("hidden");
    } else {
      const hasActive = entries.some((t) => t.status !== "paused_complete");
      pauseAllBtn.classList.remove("hidden");
      pauseAllBtn.textContent = hasActive ? "Pause All" : "Resume All";
      pauseAllBtn.dataset.mode = hasActive ? "pause" : "resume";
      pauseAllBtn.style.color = hasActive ? "" : "#c4b5fd";
    }
  }
  if (entries.length === 0) {
    tabsList.innerHTML = '<div class="empty">No locked Twitch tabs yet.</div>';
  } else {
    entries.forEach((lock) => {
      const row = document.createElement("div");
      row.className = "row";

      const info = document.createElement("div");
      const title = document.createElement("div");
      title.className = "row-title";
      title.textContent = lock.gameName;

      const meta = document.createElement("div");
      meta.className = "row-meta";
      meta.textContent =
        lock.status === "paused_complete"
          ? lock.manualPaused
            ? "Paused (manual) · waiting for Resume"
            : "Paused · hourly checkup"
          : \`\${lock.channel || "Scanning"} · vol \${lock.volumePercent || 1}%\`;

      info.appendChild(title);
      info.appendChild(meta);

      const actions = document.createElement("div");
      actions.style.cssText = "display:flex;gap:8px;align-items:center;flex-wrap:wrap;justify-content:flex-end;";

      const skipBtn = document.createElement("button");
      skipBtn.className = "ghost-btn";
      skipBtn.textContent = "Skip";
      skipBtn.title = "Skip this stream and pick the next live DropsEnabled channel";
      skipBtn.addEventListener("click", () => {
        chrome.runtime.sendMessage(
          { type: "DROPGUARD_SKIP_STREAM", tabId: lock.tabId, channel: lock.channel || "" },
          render
        );
      });

      const pauseToggleBtn = document.createElement("button");
      pauseToggleBtn.className = "ghost-btn";
      if (lock.status === "paused_complete") {
        pauseToggleBtn.textContent = "Resume";
        pauseToggleBtn.style.color = "#c4b5fd";
        pauseToggleBtn.addEventListener("click", () => {
          chrome.runtime.sendMessage(
            { type: "DROPGUARD_MANUAL_RESUME", tabId: lock.tabId },
            render
          );
        });
      } else {
        pauseToggleBtn.textContent = "Pause";
        pauseToggleBtn.addEventListener("click", () => {
          chrome.runtime.sendMessage(
            { type: "DROPGUARD_MANUAL_PAUSE", tabId: lock.tabId },
            render
          );
        });
      }

      const unlockBtn = document.createElement("button");
      unlockBtn.className = "ghost-btn";
      unlockBtn.textContent = "Unlock";
      unlockBtn.addEventListener("click", () => {
        chrome.runtime.sendMessage(
          { type: "DROPGUARD_UNLOCK_TAB", tabId: lock.tabId },
          render
        );
      });

      actions.appendChild(skipBtn);
      actions.appendChild(pauseToggleBtn);
      actions.appendChild(unlockBtn);
      row.appendChild(info);
      row.appendChild(actions);
      tabsList.appendChild(row);
    });
  }

  historyList.innerHTML = "";
  if (history.length === 0) {
    historyList.innerHTML = '<div class="empty">Claimed drops and redirects will appear here.</div>';
  } else {
    history.slice(0, 6).forEach((item) => {
      const el = document.createElement("div");
      el.className = "history-item";
      el.textContent = item.message;
      historyList.appendChild(el);
    });
  }
}

lockBtn.addEventListener("click", async () => {
  const gameName = gameInput.value.trim();
  if (!gameName) return;
  const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!activeTab?.id) return;

  let categorySlug = "";
  let stayOnCurrentUrl = false;
  if (activeTab.url && /^https:\\/\\/www\\.twitch\\.tv\\/directory\\/(category|game)\\//i.test(activeTab.url)) {
    const u = new URL(activeTab.url);
    const parts = u.pathname.split("/").filter(Boolean);
    const currentSlug = parts[2] ? decodeURIComponent(parts[2]).toLowerCase() : "";
    const typedSlug = gameName.toLowerCase().replace(/['’]/g, "").replace(/[^a-z0-9\\s-]+/g, " ").trim().replace(/\\s+/g, "-");
    if (currentSlug && (!typedSlug || currentSlug === typedSlug)) {
      categorySlug = currentSlug;
      stayOnCurrentUrl = /[?&]filter=drops\\b/i.test(u.search);
    }
  }

  chrome.runtime.sendMessage(
    {
      type: "DROPGUARD_LOCK_TAB",
      tabId: activeTab.id,
      gameName,
      categorySlug,
      stayOnCurrentUrl,
    },
    () => {
      gameInput.value = "";
      render();
    }
  );
});

claimNowBtn.addEventListener("click", () => {
  chrome.runtime.sendMessage({ type: "DROPGUARD_BRIDGE_SCAN_INVENTORY" });
});

if (pauseAllBtn) {
  pauseAllBtn.addEventListener("click", () => {
    const type = pauseAllBtn.dataset.mode === "resume" ? "DROPGUARD_RESUME_ALL" : "DROPGUARD_PAUSE_ALL";
    chrome.runtime.sendMessage({ type }, () => render());
  });
}

render();
`;

  const optionsHtml = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <title>DropGuard Settings</title>
    <link rel="stylesheet" href="popup.css" />
    <style>
      body { width: 100%; max-width: 620px; margin: 32px auto; min-height: auto; }
      .field { margin-bottom: 14px; }
      textarea { width: 100%; min-height: 76px; background: #131822; border: 1px solid #232b3a; color: #f1f5f9; border-radius: 6px; padding: 8px 10px; font-size: 13px; }
      .check { display: flex; align-items: center; gap: 8px; font-size: 13px; margin-bottom: 10px; }
      .check input { flex: 0; }
      .saved { font-size: 12px; color: #16a34a; margin-left: 12px; }
    </style>
  </head>
  <body>
    <header class="header">
      <h1>DropGuard Settings</h1>
    </header>
    <div class="field">
      <label class="label" for="volume">Target unmuted volume (%)</label>
      <input id="volume" type="number" min="1" max="100" />
    </div>
    <div class="field">
      <label class="label" for="refresh">Keep-alive refresh interval (minutes · locked min 20, can only raise)</label>
      <input id="refresh" type="number" min="20" max="120" />
    </div>
    <div class="field">
      <label class="label" for="checkup">Paused tab drop checkup interval (minutes · locked min 60, can only raise)</label>
      <input id="checkup" type="number" min="60" max="360" />
    </div>
    <div class="field">
      <label class="label" for="tags">Extra localized DropsEnabled tags (comma-separated)</label>
      <textarea id="tags"></textarea>
    </div>
    <div class="field">
      <label class="label" for="dropTagLang">Preferred Drop-tag language</label>
      <select id="dropTagLang" style="width:100%;padding:8px 10px;border-radius:8px;border:1px solid #232b3a;background:#0b0e14;color:#f1f5f9;font-size:13px;">
      ${dropTagOptionsHtml}
      <option value="__custom__">Custom tag</option>
      </select>
    </div>
    <div class="field">
      <label class="label" for="priorityTags">Priority tag order (picked first, comma-separated)</label>
      <input id="priorityTags" type="text" placeholder="DropsEnabled" />
    </div>
    <label class="check"><input id="muteTabOnly" type="checkbox" /> Mute Chrome tab instead of the Twitch player</label>
    <label class="check"><input id="preventTabSleep" type="checkbox" /> Prevent Chrome from sleeping active stream tabs</label>
    <label class="check"><input id="keepLowestQuality" type="checkbox" /> Prefer 160p resolution to save bandwidth</label>
    <label class="check"><input id="prefer160pFewest" type="checkbox" /> Prioritize 160p with fewest viewers (skip small streams lacking 160p)</label>
    <label class="check"><input id="affiliatesOnlyLowest" type="checkbox" /> Affiliates &amp; Partners only with lowest viewers (skips non-affiliated channels)</label>
    <label class="check"><input id="autoClaim" type="checkbox" /> Automatically claim completed drops</label>
    <label class="check"><input id="autoClaimPoints" type="checkbox" /> Auto-claim Channel Points bonus chests</label>
    <label class="check"><input id="notify" type="checkbox" /> Show Chrome desktop notifications</label>
    <label class="check"><input id="pauseComplete" type="checkbox" /> Pause stream when all claimable drops are collected</label>
    <label class="check"><input id="autoCloseFinishedTabs" type="checkbox" /> Auto-close finished tabs once all claimable drops are claimed (instead of parking)</label>
    <label class="check"><input id="notifyOnce" type="checkbox" /> Notify only once for unlinked-game drops</label>
    <label class="check"><input id="skipPaidSub" type="checkbox" /> Skip Subscription / Gift-Sub ("Support a Streamer") campaigns</label>
    <label class="check"><input id="smartStall" type="checkbox" /> Smart stall detection (recover frozen video or error overlays)</label>
    <label class="check"><input id="verifyActiveDrops" type="checkbox" /> Block fake #DropsEnabled bait streams (require verified Drops filter / active campaign)</label>
    <label class="check"><input id="unloadParkedTabs" type="checkbox" /> Unload (discard) parked background tabs to free RAM immediately</label>
    <label class="check"><input id="unloadIdleInventoryTab" type="checkbox" /> Unload idle Inventory tab between sweeps to save memory</label>
    <label class="check"><input id="liteStreamMode" type="checkbox" /> Lite Stream Mode on locked tabs (hide heavy panels/animations; collapses chat if Points &amp; @mentions are off)</label>
    <label class="check"><input id="autoResumeOnStartup" type="checkbox" /> Auto-resume locked tabs when restarting the browser (remaps restored tabs or reopens active streams)</label>
    <label class="check"><input id="backgroundAutoplayGuard" type="checkbox" /> Background Autoplay Guard (muted fallback &amp; one-time alert if Chrome blocks startup playback)</label>
    <div style="margin-top:16px;padding-top:14px;border-top:1px solid #232b3a;">
      <label class="check"><input id="expirationAlerts" type="checkbox" /> Alert once when open drops are ending soon</label>
      <label class="check"><input id="prioritizeExpiring" type="checkbox" /> Prioritize expiring campaigns in the rotation queue</label>
      <div class="field" style="margin-top:10px;">
        <label class="label" for="expirationHours">Ending soon threshold</label>
        <select id="expirationHours" style="width:100%;padding:8px 10px;border-radius:8px;border:1px solid #232b3a;background:#0b0e14;color:#f1f5f9;font-size:13px;">
          <option value="6">Under 6 hours left</option>
          <option value="12">Under 12 hours left</option>
          <option value="24">Under 24 hours left</option>
          <option value="48">Under 48 hours left</option>
        </select>
      </div>
    </div>
    <div style="margin-top:16px;padding-top:14px;border-top:1px solid #232b3a;">
      <label class="check"><input id="quietHoursEnabled" type="checkbox" /> Enable Quiet Hours / Sleep Schedule (local time)</label>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:10px;">
        <div class="field" style="margin-bottom:0;">
          <label class="label" for="quietHoursStart">Start</label>
          <input id="quietHoursStart" type="time" style="width:100%;padding:8px 10px;border-radius:8px;border:1px solid #232b3a;background:#0b0e14;color:#f1f5f9;font-size:13px;" />
        </div>
        <div class="field" style="margin-bottom:0;">
          <label class="label" for="quietHoursEnd">End</label>
          <input id="quietHoursEnd" type="time" style="width:100%;padding:8px 10px;border-radius:8px;border:1px solid #232b3a;background:#0b0e14;color:#f1f5f9;font-size:13px;" />
        </div>
      </div>
      <div class="field" style="margin-top:10px;">
        <label class="label" for="quietHoursMode">During Quiet Hours</label>
        <select id="quietHoursMode" style="width:100%;padding:8px 10px;border-radius:8px;border:1px solid #232b3a;background:#0b0e14;color:#f1f5f9;font-size:13px;">
          <option value="silence_only">Silence notifications only (keep farming)</option>
          <option value="park_tabs">Park locked tabs to sleep &amp; silence notifications</option>
        </select>
      </div>
    </div>
    <div style="margin-top:16px;padding-top:14px;border-top:1px solid #232b3a;">
      <label class="check"><input id="updateEnabled" type="checkbox" /> Check GitHub Releases daily for extension updates</label>
      <label class="check"><input id="updateNotify" type="checkbox" /> Desktop alert once per new release (respects Quiet Hours)</label>
      <div class="field" style="margin-top:10px;">
        <label class="label" for="updateRepo">GitHub repository (owner/repo)</label>
        <input id="updateRepo" type="text" placeholder="Amelek13/DropGuard" />
      </div>
      <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:4px;">
        <button type="button" id="checkUpdatesBtn" style="background:#131822;color:#f1f5f9;border:1px solid #323d52;border-radius:6px;padding:6px 12px;font-size:12px;cursor:pointer;">Check updates now</button>
        <span id="updateStatus" style="font-size:12px;color:#94a3b8;"></span>
      </div>
    </div>
    <div style="margin-top:16px;padding-top:14px;border-top:1px solid #232b3a;">
      <label class="check"><input id="rotationEnabled" type="checkbox" /> Enable automatic game rotation queue</label>
      <div class="field" style="margin-top:10px;">
        <label class="label" for="rotationMaxTabs">Max simultaneous active tabs (1–6)</label>
        <input id="rotationMaxTabs" type="number" min="1" max="6" />
      </div>
      <div class="field">
        <label class="label" for="rotationQueue">Game rotation queue (one game per line, top = highest priority)</label>
        <textarea id="rotationQueue" placeholder="Rust&#10;Path of Exile 2"></textarea>
      </div>
    </div>
    <div style="margin-top: 16px;">
      <button id="save-btn" class="primary-btn">Save settings</button>
      <span id="saved-msg" class="saved"></span>
      <p style="font-size:12px;color:#94a3b8;margin-top:8px;">Manually saved settings are preserved across updates (stored locally with a Chrome sync backup).</p>
    </div>
    <script src="options.js"></script>
  </body>
</html>
`;

  const optionsJs = `const DEFAULT_CONFIG = ${defaultConfigJson};

async function load() {
  const res = await chrome.storage.local.get(["dropguard_config", "dropguard_user_settings"]);
  const cfg = { ...DEFAULT_CONFIG, ...(res.dropguard_config || {}), ...(res.dropguard_user_settings || {}) };
  document.getElementById("volume").value = cfg.volumePercent;
  document.getElementById("refresh").value = Math.max(20, Number(cfg.refreshIntervalMin) || 20);
  document.getElementById("checkup").value = Math.max(60, Number(cfg.checkupIntervalMin) || 60);
  document.getElementById("tags").value = (cfg.customDropsTags || []).join(", ");
  const DROPS_TAG_PRESETS = ${dropTagPresetListJson};
  const DEFAULT_TAG = "${DEFAULT_DROPS_TAG}";
  const priorityTags = Array.isArray(cfg.priorityDropsTags) && cfg.priorityDropsTags.length > 0
    ? cfg.priorityDropsTags
    : [DEFAULT_TAG];
  document.getElementById("priorityTags").value = priorityTags.join(", ");
  const syncDropdownFromInput = () => {
    const first = String(document.getElementById("priorityTags").value || "").split(",")[0].trim();
    const match = DROPS_TAG_PRESETS.find((t) => t.toLowerCase() === first.toLowerCase());
    document.getElementById("dropTagLang").value = match || "__custom__";
  };
  syncDropdownFromInput();
  document.getElementById("dropTagLang").onchange = () => {
    const selected = document.getElementById("dropTagLang").value;
    if (selected === "__custom__") return;
    const existing = String(document.getElementById("priorityTags").value || "")
      .split(",")
      .map((s) => s.trim())
      .filter((s) => s && s.toLowerCase() !== selected.toLowerCase() && s.toLowerCase() !== DEFAULT_TAG.toLowerCase());
    const next = selected === DEFAULT_TAG ? [DEFAULT_TAG, ...existing] : [selected, ...existing, DEFAULT_TAG];
    document.getElementById("priorityTags").value = next.join(", ");
  };
  document.getElementById("priorityTags").oninput = syncDropdownFromInput;
  document.getElementById("muteTabOnly").checked = Boolean(cfg.muteTabOnly);
  document.getElementById("preventTabSleep").checked = Boolean(cfg.preventTabSleep);
  document.getElementById("keepLowestQuality").checked = Boolean(cfg.keepStreamQualityLowest);
  document.getElementById("autoClaim").checked = Boolean(cfg.autoClaimEnabled);
  document.getElementById("autoClaimPoints").checked = Boolean(cfg.autoClaimChannelPoints);
  document.getElementById("notify").checked = Boolean(cfg.notificationsEnabled);
  document.getElementById("pauseComplete").checked = Boolean(cfg.pauseWhenAllClaimableComplete);
  document.getElementById("autoCloseFinishedTabs").checked = Boolean(cfg.autoCloseFinishedTabs);
  document.getElementById("notifyOnce").checked = Boolean(cfg.notifyOnceForUnlinked);
  document.getElementById("skipPaidSub").checked = cfg.skipPaidSubCampaigns !== false;
  document.getElementById("smartStall").checked = cfg.smartStallDetection !== false;
  document.getElementById("verifyActiveDrops").checked = cfg.verifyActiveDropsCampaigns !== false;
  document.getElementById("unloadParkedTabs").checked = cfg.unloadParkedTabs !== false;
  document.getElementById("unloadIdleInventoryTab").checked = cfg.unloadIdleInventoryTab !== false;
  document.getElementById("liteStreamMode").checked = cfg.liteStreamMode !== false;
  document.getElementById("autoResumeOnStartup").checked = cfg.autoResumeOnStartup !== false;
  document.getElementById("backgroundAutoplayGuard").checked = cfg.backgroundAutoplayGuard !== false;
  document.getElementById("prefer160pFewest").checked = cfg.prefer160pFewestViewers !== false;
  document.getElementById("affiliatesOnlyLowest").checked = cfg.affiliatesOnlyLowestViewers !== false;
  document.getElementById("expirationAlerts").checked = cfg.expirationAlertsEnabled !== false;
  document.getElementById("prioritizeExpiring").checked = cfg.prioritizeExpiringCampaigns !== false;
  document.getElementById("expirationHours").value = String(cfg.expirationAlertHours || 12);
  document.getElementById("quietHoursEnabled").checked = Boolean(cfg.quietHoursEnabled);
  document.getElementById("quietHoursStart").value = cfg.quietHoursStart || "23:00";
  document.getElementById("quietHoursEnd").value = cfg.quietHoursEnd || "07:00";
  document.getElementById("quietHoursMode").value = cfg.quietHoursMode === "park_tabs" ? "park_tabs" : "silence_only";
  document.getElementById("updateEnabled").checked = cfg.updateCheckEnabled !== false;
  document.getElementById("updateNotify").checked = cfg.updateNotifyDesktop !== false;
  document.getElementById("updateRepo").value = cfg.updateCheckRepo || "Amelek13/DropGuard";
  const updRes = await chrome.storage.local.get("dropguard_update_state");
  renderOptionsUpdateStatus(updRes.dropguard_update_state);
  document.getElementById("rotationEnabled").checked = Boolean(cfg.rotationQueueEnabled);
  document.getElementById("rotationMaxTabs").value = Math.max(1, Math.min(6, Number(cfg.rotationMaxOpenTabs) || 2));
  document.getElementById("rotationQueue").value = (cfg.gameRotationQueue || []).join("\\n");
}

function renderOptionsUpdateStatus(st) {
  const el = document.getElementById("updateStatus");
  if (!el) return;
  el.textContent = "";
  if (!st || !st.status || st.status === "idle") {
    el.textContent = "Not checked yet.";
    return;
  }
  if (st.status === "error") {
    el.textContent = st.error || "Update check failed.";
    return;
  }
  if (st.status === "update_available" && st.latestVersion) {
    const txt = document.createTextNode("Update v" + st.latestVersion + " available · ");
    el.appendChild(txt);
    const url = typeof st.downloadUrl === "string" && /^https:\\/\\//i.test(st.downloadUrl)
      ? st.downloadUrl
      : typeof st.releaseUrl === "string" && /^https:\\/\\//i.test(st.releaseUrl)
      ? st.releaseUrl
      : "";
    if (url) {
      const a = document.createElement("a");
      a.href = url;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      a.textContent = "Download .zip";
      a.style.color = "#c4b5fd";
      el.appendChild(a);
    }
    return;
  }
  el.textContent = "Up to date (v" + (st.currentVersion || "1.6.5") + ").";
}

document.getElementById("save-btn").addEventListener("click", async () => {
  const existingRes = await chrome.storage.local.get("dropguard_config");
  const existingCfg = existingRes.dropguard_config || {};
  const clampedRefresh = Math.max(20, Math.min(120, Number(document.getElementById("refresh").value) || 20));
  const clampedCheckup = Math.max(60, Math.min(360, Number(document.getElementById("checkup").value) || 60));
  const clampedMaxTabs = Math.max(1, Math.min(6, Number(document.getElementById("rotationMaxTabs").value) || 2));
  document.getElementById("refresh").value = clampedRefresh;
  document.getElementById("checkup").value = clampedCheckup;
  document.getElementById("rotationMaxTabs").value = clampedMaxTabs;
  const parsedPriority = document
    .getElementById("priorityTags")
    .value.split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const parsedQueue = Array.from(
    new Set(
      document
        .getElementById("rotationQueue")
        .value.split("\\n")
        .map((s) => s.trim())
        .filter(Boolean)
    )
  );
  const cfg = {
    ...DEFAULT_CONFIG,
    ...existingCfg,
    volumePercent: Math.max(1, Math.min(100, Number(document.getElementById("volume").value) || 1)),
    refreshIntervalMin: clampedRefresh,
    checkupIntervalMin: clampedCheckup,
    customDropsTags: document
      .getElementById("tags")
      .value.split(",")
      .map((s) => s.trim())
      .filter(Boolean),
    priorityDropsTags: parsedPriority.length > 0 ? parsedPriority : ["${DEFAULT_DROPS_TAG}"],
    muteTabOnly: document.getElementById("muteTabOnly").checked,
    preventTabSleep: document.getElementById("preventTabSleep").checked,
    keepStreamQualityLowest: document.getElementById("keepLowestQuality").checked,
    autoClaimEnabled: document.getElementById("autoClaim").checked,
    autoClaimChannelPoints: document.getElementById("autoClaimPoints").checked,
    notificationsEnabled: document.getElementById("notify").checked,
    pauseWhenAllClaimableComplete: document.getElementById("pauseComplete").checked,
    autoCloseFinishedTabs: document.getElementById("autoCloseFinishedTabs").checked,
    notifyOnceForUnlinked: document.getElementById("notifyOnce").checked,
    skipPaidSubCampaigns: document.getElementById("skipPaidSub").checked,
    smartStallDetection: document.getElementById("smartStall").checked,
    verifyActiveDropsCampaigns: document.getElementById("verifyActiveDrops").checked,
    unloadParkedTabs: document.getElementById("unloadParkedTabs").checked,
    unloadIdleInventoryTab: document.getElementById("unloadIdleInventoryTab").checked,
    liteStreamMode: document.getElementById("liteStreamMode").checked,
    autoResumeOnStartup: document.getElementById("autoResumeOnStartup").checked,
    backgroundAutoplayGuard: document.getElementById("backgroundAutoplayGuard").checked,
    prefer160pFewestViewers: document.getElementById("prefer160pFewest").checked,
    affiliatesOnlyLowestViewers: document.getElementById("affiliatesOnlyLowest").checked,
    expirationAlertsEnabled: document.getElementById("expirationAlerts").checked,
    prioritizeExpiringCampaigns: document.getElementById("prioritizeExpiring").checked,
    expirationAlertHours: Math.max(1, Math.min(72, Number(document.getElementById("expirationHours").value) || 12)),
    quietHoursEnabled: document.getElementById("quietHoursEnabled").checked,
    quietHoursStart: document.getElementById("quietHoursStart").value || "23:00",
    quietHoursEnd: document.getElementById("quietHoursEnd").value || "07:00",
    quietHoursMode: document.getElementById("quietHoursMode").value === "park_tabs" ? "park_tabs" : "silence_only",
    updateCheckEnabled: document.getElementById("updateEnabled").checked,
    updateNotifyDesktop: document.getElementById("updateNotify").checked,
    updateCheckRepo: String(document.getElementById("updateRepo").value || "").trim(),
    rotationQueueEnabled: document.getElementById("rotationEnabled").checked,
    rotationMaxOpenTabs: clampedMaxTabs,
    gameRotationQueue: parsedQueue,
  };
  let savedViaBackground = false;
  try {
    const bgRes = await chrome.runtime.sendMessage({ type: "DROPGUARD_BRIDGE_UPDATE_CONFIG", config: cfg });
    savedViaBackground = Boolean(bgRes?.ok);
  } catch {
    savedViaBackground = false;
  }
  if (!savedViaBackground) {
    const ovRes = await chrome.storage.local.get("dropguard_user_settings");
    const nextOverrides = { ...(ovRes.dropguard_user_settings || {}), ...cfg };
    await chrome.storage.local.set({
      dropguard_config: cfg,
      dropguard_user_settings: nextOverrides,
    });
    try {
      const payload = { config: nextOverrides, updatedAt: Date.now() };
      if (chrome.storage?.sync && JSON.stringify(payload).length <= 7500) {
        await chrome.storage.sync.set({ dropguard_config_backup: payload });
      }
    } catch {
      // Ignore sync quota/policy errors
    }
  }
  const msg = document.getElementById("saved-msg");
  msg.textContent = "Saved (kept across updates)";
  setTimeout(() => {
    msg.textContent = "";
  }, 2000);
});

document.getElementById("checkUpdatesBtn").addEventListener("click", async () => {
  const statusEl = document.getElementById("updateStatus");
  if (statusEl) statusEl.textContent = "Checking GitHub...";
  try {
    const res = await chrome.runtime.sendMessage({ type: "DROPGUARD_BRIDGE_CHECK_UPDATES" });
    renderOptionsUpdateStatus(res?.updateState);
  } catch {
    if (statusEl) statusEl.textContent = "Extension worker unavailable.";
  }
});

load();
`;

  const readme = `# DropGuard for Twitch v1.6.5 (Chrome Extension MV3)

Automated multi-tab Twitch Drops extension generated by DropGuard Studio.

## Features
- **One-Click "Lock / Queue Discovered Campaigns"**: Lock tabs or toggle **+ Queue / Queued ✓** directly next to scanned Inventory & \`/drops/campaigns\` games in the dashboard and studio live view.
- **Channel-Restricted Campaign Support**: Reads participating creator links when \`/drops/campaigns\` is open, prioritizes eligible creators on the category grid, and marks \`★ Campaign creator\` on the stream banner.
- **Auto-Close Finished Tabs Option**: Choose between parking completed tabs on the category page (low RAM) or automatically closing finished tabs once all claimable drops are claimed.
- **Direct "Link Account" Shortcut**: Captures account-linking prompt URLs in Inventory and adds direct **Link account ↗** buttons in the dashboard and studio live view.
- **Extension Toolbar Badge & "Pause All / Resume All"**: Live toolbar badge showing active watching tabs, \`Zz\` during Quiet Hours, or \`!\` when drops or playback need attention, plus one-click **Pause All / Resume All** in the popup and dashboard.
- **Background Autoplay Guard**: Applies muted fallback & play-button recovery if Chrome blocks unmuted playback in background/reopened tabs, sends a one-time alert if still blocked, and clears once playback begins.
- **GitHub Update Watcher**: Checks public GitHub Releases daily (or manually on demand) against your configured repository (default \`Amelek13/DropGuard\`), shows an update banner with direct \`.zip\` download and release links in the popup and built-in dashboard, and notifies once per new release (respecting Quiet Hours).
- **Anti-Bait Active Drops Verification**: Prevents fake custom \`#DropsEnabled\` tags from luring DropGuard onto games with no active Drops campaign by enforcing \`?filter=drops\`, verifying against \`/drops/campaigns\` and official on-page Twitch Drops callouts, auto-parking or closing empty queue tabs and caching empty games, and running an 8-minute no-progress inventory watchdog (zero extra Twitch requests).
- **Per-Tab Game Locking**: Run multiple Twitch tabs simultaneously, each locked to a different game.
- **Low-Resource Optimizations**: Actively unloads background parked tabs and the idle Inventory tab between sweeps, runs Lite Stream Mode CSS on locked streams (collapses chat when Points & @mentions are off), and pauses dashboard polling while hidden.
- **Watch-Time & Drops Summary**: Local stats inside the built-in dashboard tracking estimated hours saved, drops claimed, Channel Points bonus chests grabbed, and redirects recovered per game.
- **Quiet Hours / Sleep Schedule**: Silence notifications overnight or park locked tabs to sleep during chosen local hours while respecting manual pauses.
- **Persistent Settings Across Updates**: Manually changed settings are saved in \`dropguard_user_settings\` and backed up via \`chrome.storage.sync\` so they carry over across updates and reinstalls.
- **Campaign Expiration Alerts**: Flags open drops ending soon from your scanned Twitch inventory and optionally prioritizes them in the rotation queue.
- **Automatic Game Rotation Queue & Preferred Streamers**: Rotate queued games automatically as active games finish, pin favorite streamers per game, and block channels to skip.
- **Affiliates & Partners Only (Lowest Viewers)**: Filters Drops searches to Twitch Affiliates and Partners sorted by lowest viewer count with 160p preference and safe fallback.
- **Raid, Category Change & Offline Recovery**: If a streamer switches games, goes offline, or raids another channel, DropGuard returns that tab to the locked game's Drops-filtered directory and selects another live matching stream.
- **Language-Agnostic DropsEnabled Detection**: Recognizes Twitch's canonical DropsEnabled tag ID as well as localized labels (\`DropsAktiverat\`, \`DropsAktiviert\`, \`DropsAktiveirt\`, \`DropsActivés\`, \`ドロップ有効\`, and custom entries).
- **Protected Auto-Claim & Desktop Notifications**: Claims finished drops from your Twitch Inventory automatically (Claim Lock, 30s cooldown, confirmation check, skips paid sub-only campaigns) and notifies you when each drop is collected.
- **Unlinked Game Awareness**: Drops completed for games you have not linked to Twitch are flagged as link-required, notified once, and do not stop the tab from pausing when all claimable drops are done.
- **Pause When Complete + Hourly Checkups**: Parks the tab on the category page once all claimable drops are claimed, then checks every ${config.checkupIntervalMin} minutes (locked min 60m) until you close the tab.
- **${config.refreshIntervalMin}-Minute Keep-Alive Refresh**: Refreshes active watching tabs every ${config.refreshIntervalMin} minutes (locked min 20m) while leaving paused tabs alone.
- **${config.volumePercent}% Unmuted Volume Guard**: Starts at ${config.volumePercent}% player volume while muting the Chrome tab itself so drops keep counting.

## How to Install in Chrome
1. Unzip this folder somewhere permanent on your computer.
2. Open Chrome and go to \`chrome://extensions\`.
3. Enable **Developer mode** (top-right toggle).
4. Click **Load unpacked** and select the unzipped folder.
5. Open Twitch in one or more tabs, click the **DropGuard** icon, and lock each tab to its target game.

## Support Development
DropGuard is free with zero ads or tracking. If it saves you time farming Twitch Drops, you can support development here: ${safeDonationUrl}
`;

  return [
    {
      path: 'manifest.json',
      language: 'json',
      description: 'Manifest V3 permissions, alarms, notifications, and content script setup',
      content: manifest,
    },
    {
      path: 'background.js',
      language: 'javascript',
      description: 'Per-tab game locks, raid recovery, 20m refresh, and hourly checkup alarms',
      content: background,
    },
    {
      path: 'content.js',
      language: 'javascript',
      description: '1% unmuted volume guard, tag scanner, auto-claimer, and directory picker',
      content: content,
    },
    {
      path: 'drops_matcher.js',
      language: 'javascript',
      description: 'Canonical Twitch UUID + multilingual DropsEnabled dictionary and fuzzy matcher',
      content: dropsMatcher,
    },
    {
      path: 'popup.html',
      language: 'html',
      description: 'Extension popup markup for locking tabs and viewing recent drop events',
      content: popupHtml,
    },
    {
      path: 'popup.css',
      language: 'css',
      description: 'Dark slate popup stylesheet matching the workbench',
      content: popupCss,
    },
    {
      path: 'popup.js',
      language: 'javascript',
      description: 'Interactive popup logic wired to chrome.storage.local and background worker',
      content: popupJs,
    },
    {
      path: 'options.html',
      language: 'html',
      description: 'Extension settings page markup',
      content: optionsHtml,
    },
    {
      path: 'options.js',
      language: 'javascript',
      description: 'Persists intervals, volume, notification rules, and custom localized tags',
      content: optionsJs,
    },
    {
      path: 'dashboard_bridge.js',
      language: 'javascript',
      description: 'Connects the DropGuard web dashboard directly to the live Chrome extension',
      content: `// DropGuard Dashboard Bridge (runs only on configured DropGuard dashboard origins)
(function () {
  if (globalThis.__dropGuardDashboardBridgeLoaded) return;
  globalThis.__dropGuardDashboardBridgeLoaded = true;

  const CHANNEL = "DROPGUARD_DASHBOARD_BRIDGE";
  let pushTimer = null;

  function postToPage(payload) {
    window.postMessage(
      { channel: CHANNEL, from: "extension", ...payload },
      location.origin
    );
  }

  function pushSnapshot() {
    try {
      chrome.runtime.sendMessage({ type: "DROPGUARD_BRIDGE_GET_SNAPSHOT" }, (res) => {
        if (chrome.runtime.lastError || !res?.ok) return;
        postToPage({ type: "SNAPSHOT", snapshot: res.snapshot });
      });
    } catch {
      // Extension context may have been reloaded
    }
  }

  function scheduleSnapshotPush() {
    if (pushTimer) clearTimeout(pushTimer);
    pushTimer = setTimeout(() => {
      pushTimer = null;
      pushSnapshot();
    }, 180);
  }

  window.addEventListener("message", (event) => {
    if (event.source !== window) return;
    if (event.origin !== location.origin) return;
    const data = event.data;
    if (!data || data.channel !== CHANNEL || data.from !== "dashboard") return;

    const { requestId, action, payload } = data;

    if (action === "PING") {
      let version = "1.6.5";
      try {
        version = chrome.runtime.getManifest().version || version;
      } catch {
        // Extension context may have been reloaded
      }
      postToPage({
        type: "PONG",
        requestId,
        version,
      });
      pushSnapshot();
      return;
    }

    const messageMap = {
      GET_SNAPSHOT: () => ({ type: "DROPGUARD_BRIDGE_GET_SNAPSHOT" }),
      LOCK_TAB: () => ({ type: "DROPGUARD_LOCK_TAB", ...(payload || {}) }),
      OPEN_LOCKED_TAB: () => ({ type: "DROPGUARD_BRIDGE_OPEN_LOCKED_TAB", ...(payload || {}) }),
      UNLOCK_TAB: () => ({ type: "DROPGUARD_UNLOCK_TAB", tabId: payload?.tabId }),
      CLOSE_TAB: () => ({ type: "DROPGUARD_BRIDGE_CLOSE_TAB", tabId: payload?.tabId }),
      RESUME_TAB: () => ({ type: "DROPGUARD_MANUAL_RESUME", tabId: payload?.tabId }),
      PAUSE_TAB: () => ({ type: "DROPGUARD_MANUAL_PAUSE", tabId: payload?.tabId }),
      PAUSE_ALL: () => ({ type: "DROPGUARD_PAUSE_ALL" }),
      RESUME_ALL: () => ({ type: "DROPGUARD_RESUME_ALL" }),
      SKIP_STREAM: () => ({ type: "DROPGUARD_SKIP_STREAM", tabId: payload?.tabId, channel: payload?.channel }),
      REFRESH_TAB: () => ({ type: "DROPGUARD_BRIDGE_REFRESH_TAB", tabId: payload?.tabId }),
      FOCUS_TAB: () => ({ type: "DROPGUARD_BRIDGE_FOCUS_TAB", tabId: payload?.tabId }),
      CHECKUP_TAB: () => ({ type: "DROPGUARD_BRIDGE_CHECKUP_TAB", tabId: payload?.tabId }),
      SCAN_INVENTORY: () => ({ type: "DROPGUARD_BRIDGE_SCAN_INVENTORY" }),
      SCAN_CAMPAIGNS: () => ({ type: "DROPGUARD_BRIDGE_SCAN_CAMPAIGNS", ...(payload || {}) }),
      ADD_TO_QUEUE: () => ({ type: "DROPGUARD_BRIDGE_ADD_TO_QUEUE", ...(payload || {}) }),
      UPDATE_CONFIG: () => ({ type: "DROPGUARD_BRIDGE_UPDATE_CONFIG", config: payload?.config || {} }),
      CLEAR_HISTORY: () => ({ type: "DROPGUARD_BRIDGE_CLEAR_HISTORY" }),
      RUN_ROTATION: () => ({ type: "DROPGUARD_BRIDGE_RUN_ROTATION" }),
      CHECK_UPDATES: () => ({ type: "DROPGUARD_BRIDGE_CHECK_UPDATES" }),
    };

    const builder = messageMap[action];
    if (!builder) {
      postToPage({ type: "RESPONSE", requestId, ok: false, error: "Unsupported action" });
      return;
    }

    try {
      chrome.runtime.sendMessage(builder(), (res) => {
        if (chrome.runtime.lastError) {
          postToPage({
            type: "RESPONSE",
            requestId,
            ok: false,
            error: chrome.runtime.lastError.message,
          });
          return;
        }
        postToPage({ type: "RESPONSE", requestId, ...(res || { ok: true }) });
        if (res?.snapshot) {
          postToPage({ type: "SNAPSHOT", snapshot: res.snapshot });
        } else {
          scheduleSnapshotPush();
        }
      });
    } catch (err) {
      postToPage({
        type: "RESPONSE",
        requestId,
        ok: false,
        error: err instanceof Error ? err.message : "Extension bridge error",
      });
    }
  });

  // Live push whenever locked tabs, history, inventory, claim ledger, or config change
  chrome.storage.onChanged.addListener(() => {
    scheduleSnapshotPush();
  });

  // Announce presence immediately on page load
  postToPage({
    type: "READY",
    version: chrome.runtime.getManifest().version || "1.6.5",
  });
})();
`,
    },
    {
      path: 'dashboard.html',
      language: 'html',
      description: 'Built-in live DropGuard dashboard page (runs locally inside Chrome with zero hosting needed)',
      content: `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>DropGuard Dashboard</title>
    <link rel="stylesheet" href="dashboard.css" />
  </head>
  <body>
    <div class="app">
      <aside class="sidebar">
        <div class="brand">
          <span class="brand-name">DropGuard</span>
          <span id="ext-version" class="brand-ver">v1.6.5</span>
        </div>

        <nav class="nav" aria-label="Dashboard navigation">
          <button type="button" class="nav-btn active" data-view="tabs">Active Tabs</button>
          <button type="button" class="nav-btn" data-view="drops">Drops &amp; Claims</button>
          <button type="button" class="nav-btn" data-view="settings">Settings</button>
        </nav>

        <div class="sidebar-footer">
          <div class="live-row">
            <span class="dot"></span>
            <span class="live-label">Built-in · Local Chrome</span>
          </div>
          <div id="preset-summary" class="preset-summary"></div>
        </div>
      </aside>

      <div class="main-wrap">
        <header class="topbar">
          <div class="breadcrumb">
            <span class="crumb-root">DropGuard</span>
            <span class="crumb-sep">/</span>
            <h1 id="page-title" class="crumb-current">Active Tabs</h1>
          </div>

          <div class="topbar-actions">
            <button type="button" id="check-updates-btn" class="btn btn-ghost">Check updates</button>
            <button type="button" id="scan-inv-btn" class="btn btn-secondary">Scan Inventory</button>
            <button type="button" id="refresh-ui-btn" class="btn btn-ghost">Sync</button>
          </div>
        </header>

        <div id="toast" class="toast hidden" role="status"></div>

        <main class="content">
          <div id="update-banner" class="update-banner hidden"></div>
          <!-- Active Tabs View -->
          <section id="view-tabs" class="view">
            <div class="stats-grid">
              <div class="stat-cell">
                <div class="stat-label">Watching tabs</div>
                <div id="stat-watching" class="stat-value">0</div>
                <div class="stat-sub">Live in Chrome</div>
              </div>
              <div class="stat-cell">
                <div class="stat-label">Paused tabs</div>
                <div id="stat-paused" class="stat-value">0</div>
                <div class="stat-sub">Hourly checkup active</div>
              </div>
              <div class="stat-cell">
                <div class="stat-label">Confirmed claims</div>
                <div id="stat-claimed" class="stat-value green">0</div>
                <div class="stat-sub">Verified on Twitch</div>
              </div>
              <div class="stat-cell">
                <div class="stat-label">Skipped unclaimable</div>
                <div id="stat-skipped" class="stat-value amber">0</div>
                <div class="stat-sub">Old, missed, or unlinked</div>
              </div>
            </div>

            <div class="section-bar">
              <div>
                <h2 class="section-title">Live Chrome tabs</h2>
                <p class="section-desc">Control locked Twitch streams, pause/resume manually, or lock open tabs directly from Chrome.</p>
              </div>

              <form id="open-tab-form" class="inline-form">
                <input id="new-game-input" type="text" class="input" placeholder="Game name (e.g. Sea of Thieves)" />
                <button type="submit" class="btn btn-primary">Open locked tab</button>
              </form>
            </div>

            <div class="two-col">
              <div class="col-main">
                <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:10px;">
                  <h3 class="subhead no-mb">Locked game tabs <span id="locked-count" class="muted mono">(0)</span></h3>
                  <button type="button" id="pause-all-btn" class="btn sm btn-secondary hidden">Pause All</button>
                </div>
                <div id="locked-tabs-list" class="stack"></div>

                <h3 class="subhead mt-lg">Other open Twitch tabs <span id="unlocked-count" class="muted mono">(0)</span></h3>
                <div id="unlocked-tabs-list" class="panel divide-y"></div>
              </div>

              <aside class="panel activity-panel">
                <div class="panel-head">
                  <h3 class="panel-title">Live activity</h3>
                  <button type="button" id="clear-history-btn" class="link-btn">Clear</button>
                </div>
                <div id="history-list" class="history-list"></div>
              </aside>
            </div>
          </section>

          <!-- Drops & Claims View -->
          <section id="view-drops" class="view hidden">
            <div class="section-bar">
              <div>
                <h2 class="section-title">Twitch Drops inventory</h2>
                <p id="last-scan-label" class="section-desc mono">Last scan: Not scanned yet</p>
              </div>
              <button type="button" id="drops-scan-btn" class="btn btn-primary">Scan Twitch inventory</button>
            </div>

            <div class="block">
              <h3 class="subhead">Watch-Time &amp; Drops Summary</h3>
              <div class="stats-grid" style="margin-bottom:12px;">
                <div class="stat-cell">
                  <div class="stat-label">Est. hours saved</div>
                  <div id="sum-hours" class="stat-value">0m</div>
                  <div class="stat-sub">Active Drops time</div>
                </div>
                <div class="stat-cell">
                  <div class="stat-label">Drops claimed</div>
                  <div id="sum-drops" class="stat-value green">0</div>
                  <div class="stat-sub">Total collected</div>
                </div>
                <div class="stat-cell">
                  <div class="stat-label">Channel Points</div>
                  <div id="sum-points" class="stat-value">0</div>
                  <div class="stat-sub">Bonus chests grabbed</div>
                </div>
                <div class="stat-cell">
                  <div class="stat-label">Redirects recovered</div>
                  <div id="sum-redirects" class="stat-value amber">0</div>
                  <div class="stat-sub">Raids &amp; offline streams</div>
                </div>
              </div>
              <div id="stats-games-wrap" class="panel table-wrap hidden">
                <table class="table">
                  <thead>
                    <tr>
                      <th>Game</th>
                      <th class="right">Watch time</th>
                      <th class="right">Drops</th>
                      <th class="right">Points</th>
                      <th class="right">Redirects</th>
                    </tr>
                  </thead>
                  <tbody id="stats-games-tbody"></tbody>
                </table>
              </div>
              <div class="support-card">
                <span id="support-milestone-text" class="support-text">DropGuard is 100% free &amp; runs locally in Chrome.</span>
                <a href="${safeDonationUrl}" target="_blank" rel="noopener noreferrer" class="link-btn">Support development ↗</a>
              </div>
            </div>

            <div class="block">
              <h3 class="subhead">Detected game campaigns</h3>
              <div class="panel table-wrap">
                <table class="table">
                  <thead>
                    <tr>
                      <th>Game</th>
                      <th class="right">In progress</th>
                      <th class="right">Ready</th>
                      <th class="right">Link required</th>
                      <th class="right">Claimed</th>
                      <th class="right">Sub-only skipped</th>
                      <th class="right">Ends</th>
                      <th class="right">Action</th>
                    </tr>
                  </thead>
                  <tbody id="campaigns-tbody"></tbody>
                </table>
              </div>
            </div>

            <div class="block">
              <div class="section-bar compact">
                <div>
                  <h3 class="subhead no-mb">Discovered open campaigns</h3>
                  <p id="campaigns-scan-label" class="section-desc mono">Scanned from twitch.tv/drops/campaigns</p>
                </div>
                <button type="button" id="dash-scan-campaigns-btn" class="btn btn-sm">Scan /drops/campaigns</button>
              </div>
              <div class="panel table-wrap">
                <table class="table">
                  <thead>
                    <tr>
                      <th>Game</th>
                      <th>Eligible creators</th>
                      <th class="right">Ends</th>
                      <th class="right">Action</th>
                    </tr>
                  </thead>
                  <tbody id="discovered-campaigns-tbody"></tbody>
                </table>
              </div>
            </div>

            <div id="expiring-soon-block" class="block hidden">
              <h3 id="expiring-soon-title" class="subhead">Ending soon</h3>
              <div id="expiring-soon-list" class="panel amber-border divide-y"></div>
            </div>

            <div id="link-required-block" class="block hidden">
              <h3 class="subhead">Account linking needed</h3>
              <div id="link-required-list" class="panel amber-border divide-y"></div>
            </div>

            <div class="block">
              <div class="section-bar compact">
                <div>
                  <h3 class="subhead no-mb">Claim protection log</h3>
                  <p class="section-desc">Claim Lock, 30s cooldowns, Twitch confirmations, and skipped expired/missed rewards.</p>
                </div>
                <div class="segmented" id="ledger-filters">
                  <button type="button" class="seg-btn active" data-filter="all">All</button>
                  <button type="button" class="seg-btn" data-filter="claimed">Confirmed</button>
                  <button type="button" class="seg-btn" data-filter="cooldown">Locked / Cooldown</button>
                  <button type="button" class="seg-btn" data-filter="unclaimable">Skipped</button>
                </div>
              </div>

              <div class="panel table-wrap">
                <table class="table">
                  <thead>
                    <tr>
                      <th>Reward</th>
                      <th>Game</th>
                      <th>Status</th>
                      <th class="right">Attempts</th>
                      <th class="right">Updated</th>
                    </tr>
                  </thead>
                  <tbody id="ledger-tbody"></tbody>
                </table>
              </div>
            </div>
          </section>

          <!-- Settings View -->
          <section id="view-settings" class="view hidden">
            <div class="section-bar">
              <div>
                <h2 class="section-title">Extension settings</h2>
                <p class="section-desc">Changes save straight to Chrome, stay preserved across updates (with sync backup), and apply immediately to Twitch tabs.</p>
              </div>
              <button type="button" id="save-settings-btn" class="btn btn-primary">Save settings</button>
            </div>

            <form id="settings-form" class="panel settings-grid">
              <div class="field">
                <label for="cfg-volume">Minimum player volume (%)</label>
                <input id="cfg-volume" type="number" min="1" max="100" class="input mono" />
                <span class="hint">Starts at this level without locking manual volume raises.</span>
              </div>

              <div class="field">
                <label for="cfg-refresh">Keep-alive refresh (minutes)</label>
                <input id="cfg-refresh" type="number" min="20" max="120" class="input mono" />
                <span class="hint">Locked min 20m — can only raise to avoid extra requests.</span>
              </div>

              <div class="field">
                <label for="cfg-checkup">Completed game checkup (minutes)</label>
                <input id="cfg-checkup" type="number" min="60" max="360" class="input mono" />
                <span class="hint">Locked min 60m — can only raise to avoid extra requests.</span>
              </div>

              <div class="field">
                <label for="cfg-sweep">Inventory claim sweep (minutes)</label>
                <input id="cfg-sweep" type="number" min="5" max="60" class="input mono" />
                <span class="hint">Locked min 5m — can only raise to avoid extra requests.</span>
              </div>

              <div class="field span-2">
                <label for="cfg-drop-tag-lang">Preferred Drop-tag language</label>
                <select id="cfg-drop-tag-lang" class="input">
                  ${dropTagOptionsHtml}
                  <option value="__custom__">Custom tag</option>
                </select>
                <span class="hint">Defaults to DropsEnabled. Choosing another language puts it first with DropsEnabled as fallback.</span>
              </div>

              <div class="field span-2">
                <label for="cfg-priority">Priority Drops tags (comma-separated)</label>
                <input id="cfg-priority" type="text" class="input mono" />
                <span class="hint">Streams matching earlier tags are preferred when viewer counts tie.</span>
              </div>

              <div class="field span-2">
                <label for="cfg-custom">Additional localized Drops tags (comma-separated)</label>
                <input id="cfg-custom" type="text" class="input mono" />
              </div>

              <div class="field span-2">
                <label for="cfg-username">Twitch username for chat @mention alerts (optional)</label>
                <input id="cfg-username" type="text" class="input mono" placeholder="Auto-detected from Twitch" />
                <span id="detected-user-hint" class="hint">Leave empty to auto-detect your logged-in Twitch account.</span>
              </div>

              <div class="checks span-2">
                <label class="check"><input id="cfg-autoclaim" type="checkbox" /> <span>Auto-claim finished drops (Claim Lock + 30s cooldown + confirmation)</span></label>
                <label class="check"><input id="cfg-auto-open-inv" type="checkbox" /> <span>Auto-open Inventory tab if closed (leave OFF to prevent new tabs)</span></label>
                <label class="check"><input id="cfg-points" type="checkbox" /> <span>Auto-claim Channel Points on locked &amp; unlocked Twitch streams</span></label>
                <label class="check"><input id="cfg-mentions" type="checkbox" /> <span>Browser alert when someone @tags me in Twitch chat</span></label>
                <label class="check"><input id="cfg-mutetab" type="checkbox" /> <span>Mute Chrome tab only (keep Twitch player unmuted)</span></label>
                <label class="check"><input id="cfg-160p" type="checkbox" /> <span>Prefer 160p video quality to save bandwidth</span></label>
                <label class="check"><input id="cfg-160p-fewest" type="checkbox" /> <span>Prioritize 160p with fewest viewers (skip small streams lacking 160p)</span></label>
                <label class="check"><input id="cfg-affiliates-lowest" type="checkbox" /> <span>Affiliates &amp; Partners only with lowest viewers (skips non-affiliated channels)</span></label>
                <label class="check"><input id="cfg-nosleep" type="checkbox" /> <span>Prevent Chrome from putting active stream tabs to sleep</span></label>
                <label class="check"><input id="cfg-pause" type="checkbox" /> <span>Auto-pause locked streams when all claimable drops are claimed</span></label>
                <label class="check"><input id="cfg-auto-close" type="checkbox" /> <span>Auto-close finished tabs once all claimable drops are claimed (instead of parking)</span></label>
                <label class="check"><input id="cfg-notify" type="checkbox" /> <span>Show desktop notifications</span></label>
                <label class="check"><input id="cfg-notify-once" type="checkbox" /> <span>Notify only once per unlinked game reward</span></label>
                <label class="check"><input id="cfg-skip-paid-sub" type="checkbox" /> <span>Skip Subscription / Gift-Sub ("Support a Streamer") campaigns</span></label>
                <label class="check"><input id="cfg-smart-stall" type="checkbox" /> <span>Smart stall detection (recover frozen video or error overlays)</span></label>
                <label class="check"><input id="cfg-verify-drops" type="checkbox" /> <span>Block fake #DropsEnabled bait streams (require verified Drops filter / active campaign)</span></label>
                <label class="check"><input id="cfg-unload-parked" type="checkbox" /> <span>Unload (discard) parked background tabs to free RAM immediately</span></label>
                <label class="check"><input id="cfg-unload-inventory" type="checkbox" /> <span>Unload idle Inventory tab between sweeps to save memory</span></label>
                <label class="check"><input id="cfg-lite-mode" type="checkbox" /> <span>Lite Stream Mode on locked tabs (hide heavy panels/animations; collapses chat if Points &amp; @mentions are off)</span></label>
                <label class="check"><input id="cfg-auto-resume" type="checkbox" /> <span>Auto-resume locked tabs when restarting the browser (remaps restored tabs or reopens active streams)</span></label>
                <label class="check"><input id="cfg-autoplay-guard" type="checkbox" /> <span>Background Autoplay Guard (fallback &amp; alert if Chrome blocks startup playback)</span></label>
              </div>
            </form>

            <div class="block panel" style="padding:20px;margin-top:16px;">
              <h3 class="subhead" style="margin-bottom:4px;">Campaign Expiration Alerts</h3>
              <p class="section-desc" style="margin-bottom:12px;">Reads campaign end times from your already-scanned Twitch inventory (zero extra requests) and flags drops ending soon.</p>
              <div class="settings-grid" style="padding:0;">
                <div class="checks span-2">
                  <label class="check"><input id="cfg-expiration-enabled" type="checkbox" /> <span>Notify once when open drops are ending soon</span></label>
                  <label class="check"><input id="cfg-prioritize-expiring" type="checkbox" /> <span>Prioritize expiring campaigns in the rotation queue</span></label>
                </div>
                <div class="field span-2">
                  <label for="cfg-expiration-hours">Ending soon threshold</label>
                  <select id="cfg-expiration-hours" class="input">
                    <option value="6">Under 6 hours left</option>
                    <option value="12">Under 12 hours left</option>
                    <option value="24">Under 24 hours left</option>
                    <option value="48">Under 48 hours left</option>
                  </select>
                </div>
              </div>
            </div>

            <div class="block panel" style="padding:20px;margin-top:16px;">
              <h3 class="subhead" style="margin-bottom:4px;">Quiet Hours / Sleep Schedule</h3>
              <p class="section-desc" style="margin-bottom:12px;">Silence notifications overnight or automatically park locked tabs during chosen local hours (zero extra requests).</p>
              <div class="settings-grid" style="padding:0;">
                <div class="checks span-2">
                  <label class="check"><input id="cfg-quiet-enabled" type="checkbox" /> <span>Enable Quiet Hours schedule</span></label>
                </div>
                <div class="field">
                  <label for="cfg-quiet-start">Start time (local)</label>
                  <input id="cfg-quiet-start" type="time" class="input mono" />
                </div>
                <div class="field">
                  <label for="cfg-quiet-end">End time (local)</label>
                  <input id="cfg-quiet-end" type="time" class="input mono" />
                </div>
                <div class="field span-2">
                  <label for="cfg-quiet-mode">Behavior during Quiet Hours</label>
                  <select id="cfg-quiet-mode" class="input">
                    <option value="silence_only">Silence notifications only (keep farming)</option>
                    <option value="park_tabs">Park locked tabs to sleep &amp; silence notifications</option>
                  </select>
                </div>
              </div>
            </div>

            <div class="block panel" style="padding:20px;margin-top:16px;">
              <div class="section-bar compact">
                <div>
                  <h3 class="subhead no-mb">GitHub Update Watcher</h3>
                  <p class="section-desc">Checks public GitHub Releases daily for a newer .zip release and links straight to it (Chrome blocks silent unpacked self-overwrites).</p>
                </div>
                <button type="button" id="dash-check-updates-btn" class="btn btn-sm">Check updates</button>
              </div>
              <div class="settings-grid" style="padding:0;">
                <div class="checks span-2">
                  <label class="check"><input id="cfg-update-enabled" type="checkbox" /> <span>Check GitHub Releases automatically every 24h</span></label>
                  <label class="check"><input id="cfg-update-notify" type="checkbox" /> <span>Desktop notification once per new release (respects Quiet Hours)</span></label>
                </div>
                <div class="field span-2">
                  <label for="cfg-update-repo">GitHub repository (owner/repo)</label>
                  <input id="cfg-update-repo" type="text" class="input mono" placeholder="Amelek13/DropGuard" />
                  <span id="dash-update-status" class="hint">Not checked yet.</span>
                </div>
              </div>
            </div>

            <div class="block panel" style="padding:20px;margin-top:16px;">
              <div class="section-bar compact">
                <div>
                  <h3 class="subhead no-mb">Automatic Game Rotation Queue</h3>
                  <p class="section-desc">When an active game finishes and parks, DropGuard opens or resumes the next queued game automatically (respects manual pauses and 60s launch cooldown).</p>
                </div>
                <button type="button" id="run-rotation-btn" class="btn btn-sm">Check queue now</button>
              </div>
              <div class="settings-grid" style="padding:0;">
                <div class="checks span-2">
                  <label class="check"><input id="cfg-rotation-enabled" type="checkbox" /> <span>Enable automatic game rotation queue</span></label>
                </div>
                <div class="field">
                  <label for="cfg-rotation-max">Max simultaneous active tabs</label>
                  <input id="cfg-rotation-max" type="number" min="1" max="6" class="input mono" />
                  <span class="hint">1 to 6 active watching tabs.</span>
                </div>
                <div class="field">
                  <label for="cfg-rotation-queue">Queue order (one game per line)</label>
                  <textarea id="cfg-rotation-queue" rows="3" class="input mono" placeholder="Rust&#10;Path of Exile 2"></textarea>
                  <span class="hint">Top line has highest priority.</span>
                </div>
              </div>
            </div>

            <div class="block panel" style="padding:20px;margin-top:16px;">
              <h3 class="subhead" style="margin-bottom:4px;">Preferred Streamers &amp; Blocklist (Per Game)</h3>
              <p class="section-desc" style="margin-bottom:12px;">Pin favorite channels to try first when live with Drops, and block channels to always skip.</p>
              <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin-bottom:10px;">
                <input id="rule-game" type="text" class="input" placeholder="Game name (e.g. Rust)" />
                <input id="rule-preferred" type="text" class="input mono" placeholder="Preferred (comma-separated)" />
                <input id="rule-blocked" type="text" class="input mono" placeholder="Blocked (comma-separated)" />
              </div>
              <div style="display:flex;justify-content:flex-end;margin-bottom:12px;">
                <button type="button" id="save-rule-btn" class="btn btn-sm">Save game rule</button>
              </div>
              <div id="streamer-rules-list" class="divide-y"></div>
            </div>
          </section>
        </main>
      </div>
    </div>

    <script src="dashboard.js"></script>
  </body>
</html>`,
    },
    {
      path: 'dashboard.css',
      language: 'css',
      description: 'Broadcast Dark Slate stylesheet for the built-in DropGuard dashboard page',
      content: `* { box-sizing: border-box; margin: 0; padding: 0; }
:root {
  --bg: #0b0e14;
  --sidebar: #0f131b;
  --card: #131822;
  --hover: #1a2130;
  --border: #232b3a;
  --text: #f1f5f9;
  --muted: #94a3b8;
  --dim: #64748b;
  --accent: #7c3aed;
  --accent-hover: #6d28d9;
  --accent-text: #c4b5fd;
  --green: #16a34a;
  --amber: #d97706;
  --red: #dc2626;
  --blue: #38bdf8;
}
html, body {
  min-height: 100%;
  background: var(--bg);
  color: var(--text);
  font: 14px/1.45 system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
}
.mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-variant-numeric: tabular-nums; }
.hidden { display: none !important; }
.muted { color: var(--dim); font-weight: 400; }
.green { color: var(--green); }
.amber { color: var(--amber); }
.red { color: var(--red); }
.blue { color: var(--blue); }
.violet { color: #a78bfa; }
.right { text-align: right; }
.mt-lg { margin-top: 22px; }
.no-mb { margin-bottom: 0 !important; }

.app { display: flex; min-height: 100vh; }

.sidebar {
  width: 232px;
  flex-shrink: 0;
  background: var(--sidebar);
  border-right: 1px solid var(--border);
  display: flex;
  flex-direction: column;
  position: sticky;
  top: 0;
  height: 100vh;
}
.brand {
  height: 60px;
  padding: 0 20px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  border-bottom: 1px solid var(--border);
}
.brand-name { font-size: 17px; font-weight: 700; letter-spacing: -0.02em; }
.brand-ver { font: 500 11px/1 ui-monospace, monospace; color: var(--dim); }

.nav { flex: 1; padding: 12px; display: flex; flex-direction: column; gap: 4px; }
.nav-btn {
  width: 100%;
  text-align: left;
  background: transparent;
  color: var(--muted);
  border: none;
  border-radius: 8px;
  padding: 10px 12px;
  font: 500 13.5px/1.2 system-ui, sans-serif;
  cursor: pointer;
}
.nav-btn:hover { background: var(--card); color: var(--text); }
.nav-btn.active { background: var(--hover); color: var(--text); }

.sidebar-footer {
  padding: 16px 20px;
  border-top: 1px solid var(--border);
  font-size: 12px;
  color: var(--dim);
}
.live-row { display: flex; align-items: center; gap: 8px; margin-bottom: 6px; }
.dot { width: 8px; height: 8px; border-radius: 50%; background: var(--green); flex-shrink: 0; }
.live-label { color: var(--green); font-weight: 600; font-size: 12px; }
.preset-summary { font: 11px/1.5 ui-monospace, monospace; color: var(--dim); }

.main-wrap { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.topbar {
  height: 60px;
  padding: 0 28px;
  border-bottom: 1px solid var(--border);
  background: rgba(11, 14, 20, 0.94);
  display: flex;
  align-items: center;
  justify-content: space-between;
  position: sticky;
  top: 0;
  z-index: 20;
}
.breadcrumb { display: flex; align-items: center; gap: 8px; font-size: 14px; }
.crumb-root { color: var(--dim); }
.crumb-sep { color: #323d52; }
.crumb-current { font-size: 14px; font-weight: 600; color: var(--text); }
.topbar-actions { display: flex; align-items: center; gap: 8px; }

.toast {
  margin: 14px 28px 0;
  padding: 10px 14px;
  border-radius: 8px;
  background: rgba(22, 163, 74, 0.12);
  border: 1px solid rgba(22, 163, 74, 0.35);
  color: #bbf7d0;
  font-size: 13px;
}
.toast.error {
  background: rgba(220, 38, 38, 0.12);
  border-color: rgba(220, 38, 38, 0.35);
  color: #fecaca;
}

.update-banner {
  margin-bottom: 20px;
  padding: 14px 18px;
  border-radius: 12px;
  border: 1px solid rgba(139, 92, 246, 0.45);
  background: rgba(124, 58, 237, 0.12);
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.update-banner-text { font-size: 13px; color: var(--text); }
.update-banner-sub { font-size: 12px; color: var(--muted); margin-top: 2px; }
.update-banner-actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }

.content {
  padding: 26px 28px 40px;
  max-width: 1320px;
  width: 100%;
  margin: 0 auto;
}

.stats-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  border: 1px solid var(--border);
  border-radius: 12px;
  background: var(--card);
  margin-bottom: 24px;
  overflow: hidden;
}
.stat-cell { padding: 18px 20px; border-right: 1px solid var(--border); }
.stat-cell:last-child { border-right: none; }
.stat-label { font-size: 12px; color: var(--muted); }
.stat-value { margin-top: 6px; font: 600 24px/1.1 ui-monospace, monospace; font-variant-numeric: tabular-nums; }
.stat-sub { margin-top: 4px; font-size: 12px; color: var(--dim); }
.support-card {
  margin-top: 12px;
  padding: 12px 16px;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--card);
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}
.support-text { font-size: 12.5px; color: var(--muted); }

.section-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  padding-bottom: 14px;
  border-bottom: 1px solid var(--border);
  margin-bottom: 20px;
}
.section-bar.compact { border-bottom: none; padding-bottom: 0; margin-bottom: 12px; }
.section-title { font-size: 17px; font-weight: 600; }
.section-desc { font-size: 13px; color: var(--muted); margin-top: 2px; }
.inline-form { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }

.input {
  background: var(--card);
  border: 1px solid var(--border);
  color: var(--text);
  border-radius: 8px;
  padding: 8px 12px;
  font-size: 13px;
  min-width: 220px;
}
.input.sm { padding: 6px 9px; font-size: 12px; min-width: 140px; background: var(--bg); }
.input:focus { outline: none; border-color: #8b5cf6; }

.btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  border-radius: 8px;
  padding: 8px 14px;
  font: 500 13px/1.2 system-ui, sans-serif;
  cursor: pointer;
  border: 1px solid transparent;
  white-space: nowrap;
}
.btn.sm { padding: 6px 10px; font-size: 12px; border-radius: 6px; }
.btn-primary { background: var(--accent); color: #fff; }
.btn-primary:hover { background: var(--accent-hover); }
.btn-secondary { background: transparent; border-color: var(--border); color: var(--text); }
.btn-secondary:hover { background: var(--hover); }
.btn-ghost { background: transparent; color: var(--muted); }
.btn-ghost:hover { color: var(--text); background: var(--card); }
.btn-danger { background: transparent; border-color: rgba(220, 38, 38, 0.35); color: #fca5a5; }
.btn-danger:hover { background: rgba(220, 38, 38, 0.12); }
.link-btn { background: none; border: none; color: var(--accent-text); font-size: 12px; font-weight: 500; cursor: pointer; }
.link-btn:hover { color: #fff; }

.two-col { display: grid; grid-template-columns: minmax(0, 2fr) minmax(280px, 1fr); gap: 20px; align-items: start; }
.subhead { font-size: 13.5px; font-weight: 600; margin-bottom: 10px; }
.stack { display: flex; flex-direction: column; gap: 12px; }
.block { margin-bottom: 26px; }

.panel {
  border: 1px solid var(--border);
  border-radius: 12px;
  background: var(--card);
  overflow: hidden;
}
.amber-border { border-color: rgba(217, 119, 6, 0.4); }
.divide-y > * + * { border-top: 1px solid var(--border); }

.tab-card {
  border: 1px solid var(--border);
  border-radius: 12px;
  background: var(--card);
  padding: 16px 18px;
}
.tab-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; }
.tab-meta { font-size: 12px; color: var(--dim); display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
.tab-game { font-size: 16px; font-weight: 600; margin-top: 4px; }
.tab-channel { font-size: 13px; color: var(--muted); margin-top: 2px; }
.tab-reason { font-size: 12px; color: var(--muted); margin-top: 10px; }
.tab-foot {
  margin-top: 12px;
  padding-top: 12px;
  border-top: 1px solid var(--border);
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
}
.tab-stats { display: flex; flex-wrap: wrap; gap: 12px; font-size: 11.5px; color: var(--dim); }
.tab-actions { display: flex; flex-wrap: wrap; gap: 6px; }

.row-item {
  padding: 12px 16px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}
.row-title { font-size: 13px; font-weight: 500; }
.row-sub { font-size: 11.5px; color: var(--dim); margin-top: 2px; }
.row-actions { display: flex; align-items: center; gap: 6px; }

.activity-panel { display: flex; flex-direction: column; max-height: 680px; }
.panel-head {
  padding: 13px 16px;
  border-bottom: 1px solid var(--border);
  display: flex;
  justify-content: space-between;
  align-items: center;
}
.panel-title { font-size: 13.5px; font-weight: 600; }
.history-list { overflow-y: auto; }
.history-item { padding: 11px 16px; border-bottom: 1px solid var(--border); }
.history-item:last-child { border-bottom: none; }
.history-top { display: flex; justify-content: space-between; gap: 8px; font-size: 12px; }
.history-game { font-weight: 600; color: #e2e8f0; }
.history-time { color: var(--dim); }
.history-msg { font-size: 12px; color: var(--muted); margin-top: 3px; line-height: 1.4; }
.empty { padding: 24px 16px; text-align: center; font-size: 12.5px; color: var(--dim); }

.table-wrap { overflow-x: auto; }
.table { width: 100%; border-collapse: collapse; font-size: 13px; }
.table th, .table td { padding: 11px 16px; border-bottom: 1px solid var(--border); text-align: left; }
.table tr:last-child td { border-bottom: none; }
.table th { font-size: 12px; font-weight: 500; color: var(--muted); }
.table tr:hover td { background: rgba(26, 33, 48, 0.45); }

.segmented {
  display: inline-flex;
  gap: 4px;
  padding: 4px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--card);
}
.seg-btn {
  border: none;
  background: transparent;
  color: var(--muted);
  font-size: 12px;
  font-weight: 500;
  padding: 6px 10px;
  border-radius: 6px;
  cursor: pointer;
}
.seg-btn.active { background: var(--accent); color: #fff; }

.settings-grid {
  padding: 20px;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 18px;
}
.field { display: flex; flex-direction: column; gap: 6px; }
.field label { font-size: 12.5px; font-weight: 500; color: #e2e8f0; }
.field .hint { font-size: 11.5px; color: var(--dim); }
.span-2 { grid-column: span 2; }
.checks { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px 18px; padding-top: 8px; border-top: 1px solid var(--border); }
.check { display: flex; align-items: center; gap: 9px; font-size: 13px; color: #e2e8f0; cursor: pointer; }
.check input { width: 15px; height: 15px; accent-color: var(--accent); }

@media (max-width: 980px) {
  .two-col { grid-template-columns: 1fr; }
  .stats-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .stat-cell { border-bottom: 1px solid var(--border); }
  .settings-grid, .checks { grid-template-columns: 1fr; }
  .span-2 { grid-column: span 1; }
}
@media (max-width: 720px) {
  .app { flex-direction: column; }
  .sidebar { width: 100%; height: auto; position: static; border-right: none; border-bottom: 1px solid var(--border); }
  .nav { flex-direction: row; flex-wrap: wrap; }
  .nav-btn { width: auto; }
  .content { padding: 18px 16px 32px; }
  .topbar { padding: 0 16px; }
}`,
    },
    {
      path: 'dashboard.js',
      language: 'javascript',
      description: 'Interactive live dashboard script talking directly to DropGuard background worker via chrome.runtime',
      content: `// Built-in DropGuard Dashboard — runs locally inside Chrome (zero external server required)
(function () {
  let snapshot = null;
  let activeView = "tabs";
  let ledgerFilter = "all";
  let toastTimer = null;
  let settingsDirty = false;

  const VIEW_TITLES = {
    tabs: "Active Tabs",
    drops: "Drops & Claims",
    settings: "Settings",
  };

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function showToast(message, isError) {
    const toast = document.getElementById("toast");
    toast.textContent = message;
    toast.className = isError ? "toast error" : "toast";
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toast.classList.add("hidden");
    }, 3200);
  }

  function formatRelative(ts) {
    if (!ts) return "—";
    const ms = typeof ts === "string" ? Date.parse(ts) : Number(ts);
    if (!Number.isFinite(ms)) return "—";
    const sec = Math.max(0, Math.round((Date.now() - ms) / 1000));
    if (sec < 60) return sec + "s ago";
    const min = Math.floor(sec / 60);
    if (min < 60) return min + "m ago";
    const hr = Math.floor(min / 60);
    if (hr < 24) return hr + "h ago";
    return new Date(ms).toLocaleDateString();
  }

  function send(msg) {
    return new Promise((resolve) => {
      chrome.runtime.sendMessage(msg, (res) => {
        if (chrome.runtime.lastError) {
          resolve({ ok: false, error: chrome.runtime.lastError.message });
          return;
        }
        if (res && res.snapshot) {
          snapshot = res.snapshot;
          render();
        }
        resolve(res || { ok: true });
      });
    });
  }

  async function refreshSnapshot() {
    const res = await send({ type: "DROPGUARD_BRIDGE_GET_SNAPSHOT" });
    if (!res.ok) {
      showToast(res.error || "Unable to read extension state.", true);
    }
  }

  function switchView(nextView) {
    activeView = nextView;
    document.getElementById("page-title").textContent = VIEW_TITLES[nextView] || "Dashboard";
    document.querySelectorAll(".nav-btn").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.view === nextView);
    });
    document.querySelectorAll(".view").forEach((sec) => {
      sec.classList.toggle("hidden", sec.id !== "view-" + nextView);
    });
  }

  function populateSettings(cfg) {
    if (!cfg || settingsDirty) return;
    document.getElementById("cfg-volume").value = cfg.volumePercent ?? 1;
    document.getElementById("cfg-refresh").value = Math.max(20, Number(cfg.refreshIntervalMin) || 20);
    document.getElementById("cfg-checkup").value = Math.max(60, Number(cfg.checkupIntervalMin) || 60);
    document.getElementById("cfg-sweep").value = Math.max(5, Number(cfg.claimSweepIntervalMin) || 5);
    const priorityTags =
      Array.isArray(cfg.priorityDropsTags) && cfg.priorityDropsTags.length > 0
        ? cfg.priorityDropsTags
        : ["${DEFAULT_DROPS_TAG}"];
    document.getElementById("cfg-priority").value = priorityTags.join(", ");
    syncDashDropTagSelect();
    document.getElementById("cfg-custom").value = (cfg.customDropsTags || []).join(", ");
    document.getElementById("cfg-username").value = cfg.twitchUsernameOverride || "";
    const detected = snapshot?.detectedUsername || "";
    document.getElementById("detected-user-hint").textContent = detected
      ? "Auto-detected Twitch user: @" + detected + " (leave blank to keep using it)"
      : "Leave empty to auto-detect your logged-in Twitch account.";
    document.getElementById("cfg-autoclaim").checked = Boolean(cfg.autoClaimEnabled);
    document.getElementById("cfg-auto-open-inv").checked = Boolean(cfg.autoOpenInventoryTab);
    document.getElementById("cfg-points").checked = Boolean(cfg.autoClaimChannelPoints);
    document.getElementById("cfg-mentions").checked = cfg.chatMentionAlertsEnabled !== false;
    document.getElementById("cfg-mutetab").checked = Boolean(cfg.muteTabOnly);
    document.getElementById("cfg-160p").checked = Boolean(cfg.keepStreamQualityLowest);
    document.getElementById("cfg-160p-fewest").checked = cfg.prefer160pFewestViewers !== false;
    document.getElementById("cfg-affiliates-lowest").checked = cfg.affiliatesOnlyLowestViewers !== false;
    document.getElementById("cfg-nosleep").checked = Boolean(cfg.preventTabSleep);
    document.getElementById("cfg-pause").checked = Boolean(cfg.pauseWhenAllClaimableComplete);
    document.getElementById("cfg-auto-close").checked = Boolean(cfg.autoCloseFinishedTabs);
    document.getElementById("cfg-notify").checked = Boolean(cfg.notificationsEnabled);
    document.getElementById("cfg-notify-once").checked = Boolean(cfg.notifyOnceForUnlinked);
    document.getElementById("cfg-skip-paid-sub").checked = cfg.skipPaidSubCampaigns !== false;
    document.getElementById("cfg-smart-stall").checked = cfg.smartStallDetection !== false;
    document.getElementById("cfg-verify-drops").checked = cfg.verifyActiveDropsCampaigns !== false;
    document.getElementById("cfg-unload-parked").checked = cfg.unloadParkedTabs !== false;
    document.getElementById("cfg-unload-inventory").checked = cfg.unloadIdleInventoryTab !== false;
    document.getElementById("cfg-lite-mode").checked = cfg.liteStreamMode !== false;
    document.getElementById("cfg-auto-resume").checked = cfg.autoResumeOnStartup !== false;
    document.getElementById("cfg-autoplay-guard").checked = cfg.backgroundAutoplayGuard !== false;
    document.getElementById("cfg-expiration-enabled").checked = cfg.expirationAlertsEnabled !== false;
    document.getElementById("cfg-prioritize-expiring").checked = cfg.prioritizeExpiringCampaigns !== false;
    document.getElementById("cfg-expiration-hours").value = String(cfg.expirationAlertHours || 12);
    document.getElementById("cfg-quiet-enabled").checked = Boolean(cfg.quietHoursEnabled);
    document.getElementById("cfg-quiet-start").value = cfg.quietHoursStart || "23:00";
    document.getElementById("cfg-quiet-end").value = cfg.quietHoursEnd || "07:00";
    document.getElementById("cfg-quiet-mode").value = cfg.quietHoursMode === "park_tabs" ? "park_tabs" : "silence_only";
    document.getElementById("cfg-update-enabled").checked = cfg.updateCheckEnabled !== false;
    document.getElementById("cfg-update-notify").checked = cfg.updateNotifyDesktop !== false;
    document.getElementById("cfg-update-repo").value = cfg.updateCheckRepo || "Amelek13/DropGuard";
    document.getElementById("cfg-rotation-enabled").checked = Boolean(cfg.rotationQueueEnabled);
    document.getElementById("cfg-rotation-max").value = Math.max(1, Math.min(6, Number(cfg.rotationMaxOpenTabs) || 2));
    document.getElementById("cfg-rotation-queue").value = (cfg.gameRotationQueue || []).join("\\n");
    draftStreamerRules = JSON.parse(JSON.stringify(cfg.gameStreamerRules || {}));
    renderStreamerRules();
  }

  let draftStreamerRules = {};

  function parseChannelList(raw) {
    return Array.from(
      new Set(
        String(raw || "")
          .split(",")
          .map((s) =>
            s
              .trim()
              .replace(/^https?:\\/\\/(?:www\\.)?twitch\\.tv\\//i, "")
              .replace(/[/?#].*$/, "")
              .replace(/^@+/, "")
              .toLowerCase()
          )
          .filter(Boolean)
      )
    );
  }

  function renderStreamerRules() {
    const list = document.getElementById("streamer-rules-list");
    if (!list) return;
    list.innerHTML = "";
    const entries = Object.entries(draftStreamerRules || {});
    if (entries.length === 0) {
      list.innerHTML = '<div class="empty">No per-game streamer rules configured yet.</div>';
      return;
    }
    entries.forEach(([gameKey, rule]) => {
      const row = document.createElement("div");
      row.className = "row-item";
      const left = document.createElement("div");
      const title = document.createElement("div");
      title.className = "row-title";
      title.textContent = gameKey;
      left.appendChild(title);
      if (rule?.preferred?.length) {
        const p = document.createElement("div");
        p.className = "row-sub mono";
        p.textContent = "★ " + rule.preferred.join(", ");
        left.appendChild(p);
      }
      if (rule?.blocked?.length) {
        const b = document.createElement("div");
        b.className = "row-sub mono";
        b.style.color = "#fca5a5";
        b.textContent = "Skip: " + rule.blocked.join(", ");
        left.appendChild(b);
      }
      const actions = document.createElement("div");
      actions.className = "row-actions";
      const editBtn = document.createElement("button");
      editBtn.type = "button";
      editBtn.className = "btn btn-sm";
      editBtn.textContent = "Edit";
      editBtn.onclick = () => {
        document.getElementById("rule-game").value = gameKey;
        document.getElementById("rule-preferred").value = (rule?.preferred || []).join(", ");
        document.getElementById("rule-blocked").value = (rule?.blocked || []).join(", ");
      };
      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "btn btn-sm btn-danger";
      delBtn.textContent = "Remove";
      delBtn.onclick = () => {
        delete draftStreamerRules[gameKey];
        settingsDirty = true;
        renderStreamerRules();
      };
      actions.appendChild(editBtn);
      actions.appendChild(delBtn);
      row.appendChild(left);
      row.appendChild(actions);
      list.appendChild(row);
    });
  }

  function renderTabsView() {
    const locked = Object.values(snapshot.lockedTabs || {});
    const openTabs = snapshot.openTwitchTabs || [];
    const unlocked = openTabs.filter((t) => !t.isLocked);
    const ledgerVals = Object.values(snapshot.claimLedger || {});

    const watching = locked.filter((t) => t.status !== "paused_complete").length;
    const paused = locked.filter((t) => t.status === "paused_complete").length;
    const claimed = ledgerVals.filter((e) => e.status === "claimed").length;
    const skipped = ledgerVals.filter((e) => e.status === "unclaimable").length;

    document.getElementById("stat-watching").textContent = watching;
    document.getElementById("stat-paused").textContent = paused;
    document.getElementById("stat-claimed").textContent = claimed;
    document.getElementById("stat-skipped").textContent = skipped;
    document.getElementById("locked-count").textContent = "(" + locked.length + ")";
    document.getElementById("unlocked-count").textContent = "(" + unlocked.length + ")";
    const pauseAllBtn = document.getElementById("pause-all-btn");
    if (pauseAllBtn) {
      if (locked.length === 0) {
        pauseAllBtn.classList.add("hidden");
      } else {
        const hasActive = locked.some((t) => t.status !== "paused_complete");
        pauseAllBtn.classList.remove("hidden");
        pauseAllBtn.textContent = hasActive ? "Pause All" : "Resume All";
        pauseAllBtn.dataset.mode = hasActive ? "pause" : "resume";
        pauseAllBtn.className = hasActive ? "btn sm btn-secondary" : "btn sm btn-primary";
      }
    }

    const lockedWrap = document.getElementById("locked-tabs-list");
    lockedWrap.innerHTML = "";
    if (locked.length === 0) {
      const emptyBox = el("div", "panel empty", "No locked Twitch tabs right now. Enter a game above or lock an open tab below.");
      lockedWrap.appendChild(emptyBox);
    } else {
      locked.forEach((tab) => {
        const isPaused = tab.status === "paused_complete";
        const isManualPaused = isPaused && Boolean(tab.manualPaused);
        const openInfo = openTabs.find((o) => o.tabId === tab.tabId);
        const card = el("article", "tab-card");

        const head = el("div", "tab-head");
        const info = el("div");
        const meta = el("div", "tab-meta");
        meta.appendChild(
          el(
            "span",
            isPaused ? "amber" : "green",
            isManualPaused ? "Paused (manual)" : isPaused ? "Paused" : tab.manualUnpaused ? "Manual play" : "Watching"
          )
        );
        meta.appendChild(el("span", "", "·"));
        meta.appendChild(el("span", "mono", "Tab " + tab.tabId));
        if (openInfo?.muted) {
          meta.appendChild(el("span", "", "·"));
          meta.appendChild(el("span", "", "Tab muted"));
        }
        if (openInfo && !openInfo.autoDiscardable) {
          meta.appendChild(el("span", "", "·"));
          meta.appendChild(el("span", "", "Awake"));
        }
        if (!isPaused && tab.autoplayBlocked) {
          meta.appendChild(el("span", "", "·"));
          meta.appendChild(el("span", "amber", "Autoplay blocked"));
        }
        info.appendChild(meta);
        info.appendChild(el("div", "tab-game", tab.gameName));
        info.appendChild(el("div", "tab-channel", tab.channel ? "twitch.tv/" + tab.channel : "Searching Drops directory..."));
        head.appendChild(info);

        const topBtns = el("div", "row-actions");
        const skipBtn = el("button", "btn sm btn-secondary", "Skip stream");
        skipBtn.type = "button";
        skipBtn.addEventListener("click", async () => {
          await send({ type: "DROPGUARD_SKIP_STREAM", tabId: tab.tabId, channel: tab.channel || "" });
          await refreshSnapshot();
          showToast("Skipping to next live " + tab.gameName + " stream");
        });
        const toggleBtn = el("button", isPaused ? "btn sm btn-primary" : "btn sm btn-secondary", isPaused ? "Resume" : "Pause");
        toggleBtn.type = "button";
        toggleBtn.addEventListener("click", async () => {
          await send({ type: isPaused ? "DROPGUARD_MANUAL_RESUME" : "DROPGUARD_MANUAL_PAUSE", tabId: tab.tabId });
          await refreshSnapshot();
          showToast(isPaused ? "Resumed " + tab.gameName : "Paused " + tab.gameName + " (manual)");
        });
        const focusBtn = el("button", "btn sm btn-secondary", "Focus");
        focusBtn.type = "button";
        focusBtn.addEventListener("click", () => send({ type: "DROPGUARD_BRIDGE_FOCUS_TAB", tabId: tab.tabId }));
        topBtns.appendChild(skipBtn);
        topBtns.appendChild(toggleBtn);
        topBtns.appendChild(focusBtn);
        head.appendChild(topBtns);
        card.appendChild(head);

        card.appendChild(el("div", "tab-reason", tab.lastReason || "Active"));

        const foot = el("div", "tab-foot");
        const stats = el("div", "tab-stats mono");
        stats.appendChild(el("span", "", "Refresh " + formatRelative(tab.lastRefreshAt)));
        stats.appendChild(el("span", "", "Checkup " + formatRelative(tab.lastCheckupAt)));
        stats.appendChild(el("span", "", "Redirects " + (tab.redirectCount || 0)));
        stats.appendChild(el("span", "", "Vol min " + (tab.volumePercent || 1) + "%"));
        foot.appendChild(stats);

        const actions = el("div", "tab-actions");
        const refBtn = el("button", "btn sm btn-secondary", "Refresh");
        refBtn.type = "button";
        refBtn.addEventListener("click", () => send({ type: "DROPGUARD_BRIDGE_REFRESH_TAB", tabId: tab.tabId }));

        const chkBtn = el("button", "btn sm btn-secondary", "Check drops");
        chkBtn.type = "button";
        chkBtn.addEventListener("click", async () => {
          await send({ type: "DROPGUARD_BRIDGE_CHECKUP_TAB", tabId: tab.tabId });
          showToast("Checking Twitch inventory for " + tab.gameName);
        });

        const unlBtn = el("button", "btn sm btn-secondary", "Unlock");
        unlBtn.type = "button";
        unlBtn.addEventListener("click", async () => {
          await send({ type: "DROPGUARD_UNLOCK_TAB", tabId: tab.tabId });
          await refreshSnapshot();
          showToast("Unlocked " + tab.gameName);
        });

        const clsBtn = el("button", "btn sm btn-danger", "Close");
        clsBtn.type = "button";
        clsBtn.addEventListener("click", () => send({ type: "DROPGUARD_BRIDGE_CLOSE_TAB", tabId: tab.tabId }));

        actions.appendChild(refBtn);
        actions.appendChild(chkBtn);
        actions.appendChild(unlBtn);
        actions.appendChild(clsBtn);
        foot.appendChild(actions);
        card.appendChild(foot);
        lockedWrap.appendChild(card);
      });
    }

    const unlockedWrap = document.getElementById("unlocked-tabs-list");
    unlockedWrap.innerHTML = "";
    if (unlocked.length === 0) {
      unlockedWrap.appendChild(el("div", "empty", "No unlocked Twitch tabs detected."));
    } else {
      unlocked.forEach((tab) => {
        const row = el("div", "row-item");
        const left = el("div");
        left.appendChild(el("div", "row-title", tab.title || "Twitch"));
        const isInv = (tab.url || "").includes("/drops/inventory");
        left.appendChild(el("div", "row-sub mono", (isInv ? "Inventory scanner · " : "Points auto-claim active · ") + (tab.url || "").replace("https://www.twitch.tv", "")));
        row.appendChild(left);

        const right = el("div", "row-actions");
        if (!isInv) {
          const input = el("input", "input sm");
          input.type = "text";
          input.placeholder = "Game name";
          const lockBtn = el("button", "btn sm btn-primary", "Lock");
          lockBtn.type = "button";
          lockBtn.addEventListener("click", async () => {
            const gameName = input.value.trim();
            if (!gameName) return;
            await send({ type: "DROPGUARD_LOCK_TAB", tabId: tab.tabId, gameName, stayOnCurrentUrl: false });
            await refreshSnapshot();
            showToast("Locked tab to " + gameName);
          });
          right.appendChild(input);
          right.appendChild(lockBtn);
        }
        const focBtn = el("button", "btn sm btn-secondary", "Focus");
        focBtn.type = "button";
        focBtn.addEventListener("click", () => send({ type: "DROPGUARD_BRIDGE_FOCUS_TAB", tabId: tab.tabId }));
        right.appendChild(focBtn);
        row.appendChild(right);
        unlockedWrap.appendChild(row);
      });
    }

    const histWrap = document.getElementById("history-list");
    histWrap.innerHTML = "";
    const history = snapshot.history || [];
    if (history.length === 0) {
      histWrap.appendChild(el("div", "empty", "Extension events will appear here in real time."));
    } else {
      history.forEach((h) => {
        const item = el("div", "history-item");
        const top = el("div", "history-top");
        top.appendChild(el("span", "history-game", h.gameName || h.kind));
        top.appendChild(el("span", "history-time mono", formatRelative(h.at)));
        item.appendChild(top);
        item.appendChild(el("div", "history-msg", h.message));
        histWrap.appendChild(item);
      });
    }
  }

  function formatDashTimeLeft(expiresAt, fallback) {
    if (!expiresAt || !Number.isFinite(Number(expiresAt))) return fallback || "—";
    const msLeft = Number(expiresAt) - Date.now();
    if (msLeft <= 0) return "Ended";
    const minsLeft = Math.round(msLeft / 60000);
    if (minsLeft < 60) return Math.max(1, minsLeft) + "m left";
    const hrsLeft = Math.floor(minsLeft / 60);
    if (hrsLeft < 48) {
      const remMins = minsLeft % 60;
      return hrsLeft < 12 && remMins > 0 ? hrsLeft + "h " + remMins + "m" : hrsLeft + "h left";
    }
    const daysLeft = Math.floor(hrsLeft / 24);
    const remHrs = hrsLeft % 24;
    return remHrs > 0 ? daysLeft + "d " + remHrs + "h" : daysLeft + "d left";
  }

  function formatWatchMins(minutes) {
    const m = Math.max(0, Number(minutes) || 0);
    if (m < 1) return "0m";
    if (m < 60) return Math.round(m) + "m";
    const hrs = m / 60;
    return hrs >= 10 ? Math.round(hrs) + "h" : hrs.toFixed(1) + "h";
  }

  function renderDropsView() {
    const inv = snapshot.inventory || { scannedAt: 0, byGame: [], linkRequired: [], expiringSoon: [] };
    const cfg = snapshot.config || {};
    const stats = snapshot.stats || { dropsClaimed: 0, channelPointsClaimed: 0, redirectsRecovered: 0, totalWatchMinutes: 0, byGame: {} };
    document.getElementById("sum-hours").textContent = formatWatchMins(stats.totalWatchMinutes);
    document.getElementById("sum-drops").textContent = String(stats.dropsClaimed || 0);
    document.getElementById("sum-points").textContent = String(stats.channelPointsClaimed || 0);
    document.getElementById("sum-redirects").textContent = String(stats.redirectsRecovered || 0);
    const statsGameRows = Object.entries(stats.byGame || {})
      .map(([gameName, entry]) => ({ gameName, ...entry }))
      .sort((a, b) => (b.watchMinutes || 0) - (a.watchMinutes || 0) || (b.dropsClaimed || 0) - (a.dropsClaimed || 0));
    const statsWrap = document.getElementById("stats-games-wrap");
    const statsTbody = document.getElementById("stats-games-tbody");
    statsWrap.classList.toggle("hidden", statsGameRows.length === 0);
    statsTbody.innerHTML = "";
    statsGameRows.forEach((row) => {
      const tr = el("tr");
      tr.appendChild(el("td", "", row.gameName));
      tr.appendChild(el("td", "right mono", formatWatchMins(row.watchMinutes)));
      tr.appendChild(el("td", "right mono green", row.dropsClaimed || 0));
      tr.appendChild(el("td", "right mono violet", row.channelPointsClaimed || 0));
      tr.appendChild(el("td", "right mono amber", row.redirectsRecovered || 0));
      statsTbody.appendChild(tr);
    });
    const supportEl = document.getElementById("support-milestone-text");
    if (supportEl) {
      const dCount = Number(stats.dropsClaimed || 0);
      const minsSaved = Number(stats.totalWatchMinutes || 0);
      supportEl.textContent =
        dCount > 0 || minsSaved >= 60
          ? "DropGuard has claimed " +
            dCount +
            " drop" +
            (dCount === 1 ? "" : "s") +
            " and saved " +
            formatWatchMins(minsSaved) +
            " so far."
          : "DropGuard is 100% free & runs locally in Chrome — consider supporting if it helps you!";
    }

    const thresholdHours = Math.max(1, Math.min(72, Number(cfg.expirationAlertHours) || 12));
    const thresholdMs = thresholdHours * 3600000;
    document.getElementById("last-scan-label").textContent =
      "Last scan: " + (inv.scannedAt ? formatRelative(inv.scannedAt) : "Not scanned yet");

    const queueList = Array.isArray(cfg.gameRotationQueue) ? cfg.gameRotationQueue : [];
    const normGameKey = (v) =>
      String(v || "")
        .toLowerCase()
        .replace(/['’]/g, "")
        .replace(/[^a-z0-9]+/g, " ")
        .trim();
    const isGameQueued = (name) => {
      const k = normGameKey(name);
      return Boolean(k && queueList.some((q) => normGameKey(q) === k));
    };
    const makeQueueBtn = (gameName) => {
      const queued = isGameQueued(gameName);
      const qBtn = el("button", "link-btn", queued ? "Queued ✓" : "+ Queue");
      qBtn.type = "button";
      if (queued) qBtn.style.color = "#4ade80";
      qBtn.style.marginRight = "10px";
      qBtn.addEventListener("click", async () => {
        await send({ type: "DROPGUARD_BRIDGE_ADD_TO_QUEUE", gameName, remove: queued });
        await refreshSnapshot();
        showToast(queued ? "Removed " + gameName + " from queue" : "Queued " + gameName + " for rotation");
      });
      return qBtn;
    };

    const tbody = document.getElementById("campaigns-tbody");
    tbody.innerHTML = "";
    const games = inv.byGame || [];
    if (games.length === 0) {
      const tr = el("tr");
      const td = el("td", "empty", "No inventory data scanned yet. Click Scan Twitch inventory above.");
      td.colSpan = 8;
      tr.appendChild(td);
      tbody.appendChild(tr);
    } else {
      games.forEach((g) => {
        const hasOpen = (g.inProgressCount || 0) > 0 || (g.readyToClaimCount || 0) > 0;
        const msLeft = g.expiresAt ? Number(g.expiresAt) - Date.now() : Infinity;
        const isExpiring = hasOpen && g.expiresAt && msLeft > 0 && msLeft <= thresholdMs;
        const tr = el("tr");
        const nameTd = el("td", "", g.gameName + (isExpiring ? " · Ending soon" : ""));
        if (isExpiring) nameTd.className = "amber";
        tr.appendChild(nameTd);
        tr.appendChild(el("td", "right mono", g.inProgressCount || 0));
        tr.appendChild(el("td", "right mono violet", g.readyToClaimCount || 0));
        tr.appendChild(el("td", "right mono amber", g.linkRequiredCount || 0));
        tr.appendChild(el("td", "right mono green", g.claimedCount || 0));
        tr.appendChild(el("td", "right mono muted", g.paidSubOnlyCount || 0));
        tr.appendChild(el("td", isExpiring ? "right mono amber" : "right mono muted", formatDashTimeLeft(g.expiresAt, g.expiresLabel)));
        const actTd = el("td", "right");
        actTd.appendChild(makeQueueBtn(g.gameName));
        const lockBtn = el("button", "link-btn", "+ Lock tab");
        lockBtn.type = "button";
        lockBtn.addEventListener("click", async () => {
          await send({ type: "DROPGUARD_BRIDGE_OPEN_LOCKED_TAB", gameName: g.gameName, focus: false });
          switchView("tabs");
          showToast("Opened locked tab for " + g.gameName);
        });
        actTd.appendChild(lockBtn);
        tr.appendChild(actTd);
        tbody.appendChild(tr);
      });
    }

    const campaignsData = snapshot.campaigns || { scannedAt: 0, parsed: false, openGames: [] };
    const campScanLabel = document.getElementById("campaigns-scan-label");
    if (campScanLabel) {
      campScanLabel.textContent = campaignsData.scannedAt
        ? "Last /drops/campaigns scan: " + formatRelative(campaignsData.scannedAt) + " (" + (campaignsData.openGames || []).length + " open)"
        : "Not scanned yet — open twitch.tv/drops/campaigns or click Scan /drops/campaigns.";
    }
    const discBody = document.getElementById("discovered-campaigns-tbody");
    if (discBody) {
      discBody.innerHTML = "";
      const openGames = campaignsData.openGames || [];
      if (openGames.length === 0) {
        const tr = el("tr");
        const td = el("td", "empty", "No open campaigns scanned yet. Click Scan /drops/campaigns to discover eligible games.");
        td.colSpan = 4;
        tr.appendChild(td);
        discBody.appendChild(tr);
      } else {
        openGames.forEach((c) => {
          const tr = el("tr");
          tr.appendChild(el("td", "", c.gameName || c.categorySlug));
          const allowed = Array.isArray(c.allowedChannels) ? c.allowedChannels : [];
          if (c.isRestricted && allowed.length > 0) {
            const preview = allowed.slice(0, 3).join(", ") + (allowed.length > 3 ? " +" + (allowed.length - 3) + " more" : "");
            tr.appendChild(el("td", "amber mono", "Restricted (" + allowed.length + "): " + preview));
          } else {
            tr.appendChild(el("td", "muted", "All Drops streams"));
          }
          tr.appendChild(el("td", "right mono muted", formatDashTimeLeft(c.expiresAt, c.expiresLabel)));
          const actTd = el("td", "right");
          actTd.appendChild(makeQueueBtn(c.gameName || c.categorySlug));
          const lockBtn = el("button", "link-btn", "+ Lock tab");
          lockBtn.type = "button";
          lockBtn.addEventListener("click", async () => {
            await send({ type: "DROPGUARD_BRIDGE_OPEN_LOCKED_TAB", gameName: c.gameName || c.categorySlug, focus: false });
            switchView("tabs");
            showToast("Opened locked tab for " + (c.gameName || c.categorySlug));
          });
          actTd.appendChild(lockBtn);
          tr.appendChild(actTd);
          discBody.appendChild(tr);
        });
      }
    }

    const expBlock = document.getElementById("expiring-soon-block");
    const expList = document.getElementById("expiring-soon-list");
    const expTitle = document.getElementById("expiring-soon-title");
    expTitle.textContent = "Ending soon (under " + thresholdHours + "h)";
    const nowExp = Date.now();
    const expItems = games
      .filter((g) => {
        const hasOpen = (g.inProgressCount || 0) > 0 || (g.readyToClaimCount || 0) > 0;
        return hasOpen && g.expiresAt && Number(g.expiresAt) > nowExp && Number(g.expiresAt) - nowExp <= thresholdMs;
      })
      .sort((a, b) => Number(a.expiresAt) - Number(b.expiresAt));
    expBlock.classList.toggle("hidden", expItems.length === 0);
    expList.innerHTML = "";
    expItems.forEach((item) => {
      const row = el("div", "row-item");
      row.appendChild(
        el(
          "div",
          "row-title amber",
          item.gameName + " — " + formatDashTimeLeft(item.expiresAt, item.expiresLabel) + " before campaign ends"
        )
      );
      const lockBtn = el("button", "link-btn", "+ Lock tab");
      lockBtn.type = "button";
      lockBtn.addEventListener("click", async () => {
        await send({ type: "DROPGUARD_BRIDGE_OPEN_LOCKED_TAB", gameName: item.gameName, focus: false });
        switchView("tabs");
        showToast("Opened locked tab for " + item.gameName);
      });
      row.appendChild(lockBtn);
      expList.appendChild(row);
    });

    const linkBlock = document.getElementById("link-required-block");
    const linkList = document.getElementById("link-required-list");
    const links = inv.linkRequired || [];
    linkBlock.classList.toggle("hidden", links.length === 0);
    linkList.innerHTML = "";
    links.forEach((item) => {
      const row = el("div", "row-item");
      row.appendChild(el("div", "row-title amber", item.gameName + " — " + item.dropName + " (account link required)"));
      const rawUrl = typeof item.linkUrl === "string" && /^https:\\/\\//i.test(item.linkUrl)
        ? item.linkUrl
        : "https://www.twitch.tv/settings/connections";
      const hasDirect = typeof item.linkUrl === "string" && /^https:\\/\\//i.test(item.linkUrl) && !/\\/settings\\/connections\\b/i.test(item.linkUrl);
      const linkBtn = el("a", "link-btn", hasDirect ? "Link account ↗" : "Connections ↗");
      linkBtn.href = rawUrl;
      linkBtn.target = "_blank";
      linkBtn.rel = "noopener noreferrer";
      row.appendChild(linkBtn);
      linkList.appendChild(row);
    });

    const lbody = document.getElementById("ledger-tbody");
    lbody.innerHTML = "";
    let rows = Object.entries(snapshot.claimLedger || {}).map(([key, entry]) => ({ key, ...entry }));
    rows.sort((a, b) => (b.lastAttemptAt || 0) - (a.lastAttemptAt || 0));
    if (ledgerFilter !== "all") {
      rows = rows.filter((r) =>
        ledgerFilter === "cooldown" ? r.status === "cooldown" || r.status === "pending" : r.status === ledgerFilter
      );
    }

    if (rows.length === 0) {
      const tr = el("tr");
      const td = el("td", "empty", "No rewards recorded under this filter yet.");
      td.colSpan = 5;
      tr.appendChild(td);
      lbody.appendChild(tr);
    } else {
      rows.forEach((r) => {
        const tr = el("tr");
        tr.appendChild(el("td", "", r.dropName || r.key));
        tr.appendChild(el("td", "muted", r.gameName || "—"));
        const label =
          r.status === "claimed"
            ? { t: "Confirmed", c: "green" }
            : r.status === "pending"
            ? { t: "Claim Lock active", c: "violet" }
            : r.status === "cooldown"
            ? { t: "30s Cooldown", c: "blue" }
            : { t: "Skipped", c: "amber" };
        tr.appendChild(el("td", label.c, label.t));
        tr.appendChild(el("td", "right mono", r.attempts || 1));
        tr.appendChild(el("td", "right mono muted", formatRelative(r.confirmedAt || r.lastAttemptAt)));
        lbody.appendChild(tr);
      });
    }
  }

  function renderUpdateState(updateState) {
    const banner = document.getElementById("update-banner");
    const statusHint = document.getElementById("dash-update-status");
    const safeUrl = (u) => (typeof u === "string" && /^https:\\/\\//i.test(u) ? u : "");

    if (statusHint) {
      if (!updateState || updateState.status === "idle") {
        statusHint.textContent = "Not checked yet.";
      } else if (updateState.status === "error") {
        statusHint.textContent = updateState.error || "Could not check GitHub Releases.";
      } else if (updateState.status === "update_available" && updateState.latestVersion) {
        statusHint.textContent =
          "Update available: v" +
          updateState.latestVersion +
          " (installed v" +
          (updateState.currentVersion || "1.6.5") +
          ") — checked " +
          formatRelative(updateState.checkedAt);
      } else {
        statusHint.textContent =
          "Up to date (v" +
          (updateState.currentVersion || "1.6.5") +
          ") · checked " +
          formatRelative(updateState.checkedAt);
      }
    }

    if (!banner) return;
    if (!updateState || updateState.status !== "update_available" || !updateState.latestVersion) {
      banner.classList.add("hidden");
      banner.innerHTML = "";
      return;
    }
    banner.classList.remove("hidden");
    banner.innerHTML = "";

    const info = document.createElement("div");
    info.appendChild(
      el(
        "div",
        "update-banner-text",
        "DropGuard v" +
          updateState.latestVersion +
          " is available on GitHub (installed: v" +
          (updateState.currentVersion || "1.6.5") +
          ")"
      )
    );
    info.appendChild(
      el(
        "div",
        "update-banner-sub",
        "Download the .zip release, extract over your unpacked folder, and click reload in chrome://extensions."
      )
    );
    banner.appendChild(info);

    const actions = el("div", "update-banner-actions");
    const dl = safeUrl(updateState.downloadUrl || updateState.releaseUrl);
    const rel = safeUrl(updateState.releaseUrl);
    if (dl) {
      const a = el("a", "btn btn-sm btn-primary", "Download .zip");
      a.href = dl;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      a.style.textDecoration = "none";
      actions.appendChild(a);
    }
    if (rel) {
      const a = el("a", "btn btn-sm btn-secondary", "Release notes");
      a.href = rel;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      a.style.textDecoration = "none";
      actions.appendChild(a);
    }
    banner.appendChild(actions);
  }

  function render() {
    if (!snapshot) return;
    document.getElementById("ext-version").textContent = "v" + (snapshot.version || "1.6.5");
    const cfg = snapshot.config || {};
    const quietText = cfg.quietHoursEnabled
      ? " · Quiet " + (cfg.quietHoursStart || "23:00") + "–" + (cfg.quietHoursEnd || "07:00")
      : "";
    document.getElementById("preset-summary").textContent =
      "Vol " + (cfg.volumePercent ?? 1) + "% · Refresh " + (cfg.refreshIntervalMin ?? 20) + "m · Checkup " + (cfg.checkupIntervalMin ?? 60) + "m" + quietText;
    renderUpdateState(snapshot.updateState);
    renderTabsView();
    renderDropsView();
    populateSettings(cfg);
  }

  // Event bindings
  document.querySelectorAll(".nav-btn").forEach((btn) => {
    btn.addEventListener("click", () => switchView(btn.dataset.view));
  });

  document.getElementById("open-tab-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const input = document.getElementById("new-game-input");
    const name = input.value.trim();
    if (!name) return;
    input.value = "";
    await send({ type: "DROPGUARD_BRIDGE_OPEN_LOCKED_TAB", gameName: name, focus: false });
    showToast("Opened & locked tab for " + name);
  });

  async function triggerScan() {
    await send({ type: "DROPGUARD_BRIDGE_SCAN_INVENTORY" });
    showToast("Scanning Twitch Drops inventory...");
  }
  async function triggerCampaignsScan() {
    await send({ type: "DROPGUARD_BRIDGE_SCAN_CAMPAIGNS", focus: false });
    showToast("Scanning Twitch /drops/campaigns...");
  }
  async function triggerUpdateCheck() {
    showToast("Checking GitHub Releases...");
    const res = await send({ type: "DROPGUARD_BRIDGE_CHECK_UPDATES" });
    const st = res?.updateState;
    if (!st) {
      showToast(res?.error || "Unable to check updates.", true);
    } else if (st.status === "error") {
      showToast(st.error || "Update check failed.", true);
    } else if (st.status === "update_available") {
      showToast("DropGuard v" + st.latestVersion + " is available!");
    } else {
      showToast("DropGuard v" + (st.currentVersion || "1.6.5") + " is up to date.");
    }
  }
  document.getElementById("check-updates-btn").addEventListener("click", triggerUpdateCheck);
  document.getElementById("dash-check-updates-btn").addEventListener("click", triggerUpdateCheck);
  document.getElementById("scan-inv-btn").addEventListener("click", triggerScan);
  document.getElementById("drops-scan-btn").addEventListener("click", triggerScan);
  const dashCampScanBtn = document.getElementById("dash-scan-campaigns-btn");
  if (dashCampScanBtn) {
    dashCampScanBtn.addEventListener("click", triggerCampaignsScan);
  }
  document.getElementById("refresh-ui-btn").addEventListener("click", async () => {
    await refreshSnapshot();
    showToast("Synced with Chrome");
  });
  const dashPauseAllBtn = document.getElementById("pause-all-btn");
  if (dashPauseAllBtn) {
    dashPauseAllBtn.addEventListener("click", async () => {
      const isResume = dashPauseAllBtn.dataset.mode === "resume";
      await send({ type: isResume ? "DROPGUARD_RESUME_ALL" : "DROPGUARD_PAUSE_ALL" });
      await refreshSnapshot();
      showToast(isResume ? "Resumed paused locked tabs" : "Paused all locked tabs");
    });
  }

  document.getElementById("clear-history-btn").addEventListener("click", async () => {
    await send({ type: "DROPGUARD_BRIDGE_CLEAR_HISTORY" });
    showToast("Cleared activity history");
  });

  document.getElementById("run-rotation-btn").addEventListener("click", async () => {
    const res = await send({ type: "DROPGUARD_BRIDGE_RUN_ROTATION" });
    if (res.ok && res.result?.rotated) {
      showToast("Rotated to " + res.result.gameName + " (" + res.result.action + ").");
    } else if (res.ok) {
      showToast(res.result?.reason || "No queued game needed right now.");
    } else {
      showToast(res.error || "Failed to run queue check.", true);
    }
    refreshSnapshot();
  });

  document.getElementById("save-rule-btn").addEventListener("click", () => {
    const game = String(document.getElementById("rule-game").value || "").trim();
    if (!game) {
      showToast("Enter a game name first.", true);
      return;
    }
    const preferred = parseChannelList(document.getElementById("rule-preferred").value);
    const blocked = parseChannelList(document.getElementById("rule-blocked").value);
    if (preferred.length === 0 && blocked.length === 0) {
      delete draftStreamerRules[game];
    } else {
      draftStreamerRules[game] = { preferred, blocked };
    }
    document.getElementById("rule-game").value = "";
    document.getElementById("rule-preferred").value = "";
    document.getElementById("rule-blocked").value = "";
    settingsDirty = true;
    renderStreamerRules();
    showToast("Rule staged — click Save settings to apply.");
  });

  ["cfg-expiration-enabled", "cfg-prioritize-expiring", "cfg-expiration-hours", "cfg-quiet-enabled", "cfg-quiet-start", "cfg-quiet-end", "cfg-quiet-mode", "cfg-update-enabled", "cfg-update-notify", "cfg-update-repo", "cfg-rotation-enabled", "cfg-rotation-max", "cfg-rotation-queue"].forEach((id) => {
    document.getElementById(id).addEventListener("input", () => {
      settingsDirty = true;
    });
    document.getElementById(id).addEventListener("change", () => {
      settingsDirty = true;
    });
  });

  document.querySelectorAll("#ledger-filters .seg-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      ledgerFilter = btn.dataset.filter;
      document.querySelectorAll("#ledger-filters .seg-btn").forEach((b) =>
        b.classList.toggle("active", b === btn)
      );
      renderDropsView();
    });
  });

  const DROPS_TAG_PRESETS = ${dropTagPresetListJson};
  const DEFAULT_TAG = "${DEFAULT_DROPS_TAG}";
  function syncDashDropTagSelect() {
    const first = String(document.getElementById("cfg-priority").value || "").split(",")[0].trim();
    const match = DROPS_TAG_PRESETS.find((t) => t.toLowerCase() === first.toLowerCase());
    document.getElementById("cfg-drop-tag-lang").value = match || "__custom__";
  }
  document.getElementById("cfg-drop-tag-lang").addEventListener("change", () => {
    const selected = document.getElementById("cfg-drop-tag-lang").value;
    if (selected === "__custom__") return;
    const existing = String(document.getElementById("cfg-priority").value || "")
      .split(",")
      .map((s) => s.trim())
      .filter((s) => s && s.toLowerCase() !== selected.toLowerCase() && s.toLowerCase() !== DEFAULT_TAG.toLowerCase());
    const next = selected === DEFAULT_TAG ? [DEFAULT_TAG, ...existing] : [selected, ...existing, DEFAULT_TAG];
    document.getElementById("cfg-priority").value = next.join(", ");
    settingsDirty = true;
  });
  document.getElementById("cfg-priority").addEventListener("input", () => {
    syncDashDropTagSelect();
  });

  document.getElementById("settings-form").addEventListener("input", () => {
    settingsDirty = true;
  });

  document.getElementById("save-settings-btn").addEventListener("click", async () => {
    const parseTags = (raw) =>
      String(raw || "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);

    const parsedPriority = parseTags(document.getElementById("cfg-priority").value);
    const config = {
      volumePercent: Math.max(1, Math.min(100, Number(document.getElementById("cfg-volume").value) || 1)),
      refreshIntervalMin: Math.max(20, Math.min(120, Number(document.getElementById("cfg-refresh").value) || 20)),
      checkupIntervalMin: Math.max(60, Math.min(360, Number(document.getElementById("cfg-checkup").value) || 60)),
      claimSweepIntervalMin: Math.max(5, Math.min(60, Number(document.getElementById("cfg-sweep").value) || 5)),
      priorityDropsTags: parsedPriority.length > 0 ? parsedPriority : [DEFAULT_TAG],
      customDropsTags: parseTags(document.getElementById("cfg-custom").value),
      twitchUsernameOverride: String(document.getElementById("cfg-username").value || "").trim().replace(/^@+/, ""),
      autoClaimEnabled: document.getElementById("cfg-autoclaim").checked,
      autoOpenInventoryTab: document.getElementById("cfg-auto-open-inv").checked,
      autoClaimChannelPoints: document.getElementById("cfg-points").checked,
      chatMentionAlertsEnabled: document.getElementById("cfg-mentions").checked,
      muteTabOnly: document.getElementById("cfg-mutetab").checked,
      keepStreamQualityLowest: document.getElementById("cfg-160p").checked,
      prefer160pFewestViewers: document.getElementById("cfg-160p-fewest").checked,
      affiliatesOnlyLowestViewers: document.getElementById("cfg-affiliates-lowest").checked,
      preventTabSleep: document.getElementById("cfg-nosleep").checked,
      pauseWhenAllClaimableComplete: document.getElementById("cfg-pause").checked,
      autoCloseFinishedTabs: document.getElementById("cfg-auto-close").checked,
      notificationsEnabled: document.getElementById("cfg-notify").checked,
      notifyOnceForUnlinked: document.getElementById("cfg-notify-once").checked,
      skipPaidSubCampaigns: document.getElementById("cfg-skip-paid-sub").checked,
      smartStallDetection: document.getElementById("cfg-smart-stall").checked,
      verifyActiveDropsCampaigns: document.getElementById("cfg-verify-drops").checked,
      unloadParkedTabs: document.getElementById("cfg-unload-parked").checked,
      unloadIdleInventoryTab: document.getElementById("cfg-unload-inventory").checked,
      liteStreamMode: document.getElementById("cfg-lite-mode").checked,
      autoResumeOnStartup: document.getElementById("cfg-auto-resume").checked,
      backgroundAutoplayGuard: document.getElementById("cfg-autoplay-guard").checked,
      expirationAlertsEnabled: document.getElementById("cfg-expiration-enabled").checked,
      prioritizeExpiringCampaigns: document.getElementById("cfg-prioritize-expiring").checked,
      expirationAlertHours: Math.max(1, Math.min(72, Number(document.getElementById("cfg-expiration-hours").value) || 12)),
      quietHoursEnabled: document.getElementById("cfg-quiet-enabled").checked,
      quietHoursStart: document.getElementById("cfg-quiet-start").value || "23:00",
      quietHoursEnd: document.getElementById("cfg-quiet-end").value || "07:00",
      quietHoursMode: document.getElementById("cfg-quiet-mode").value === "park_tabs" ? "park_tabs" : "silence_only",
      updateCheckEnabled: document.getElementById("cfg-update-enabled").checked,
      updateNotifyDesktop: document.getElementById("cfg-update-notify").checked,
      updateCheckRepo: String(document.getElementById("cfg-update-repo").value || "").trim(),
      rotationQueueEnabled: document.getElementById("cfg-rotation-enabled").checked,
      rotationMaxOpenTabs: Math.max(1, Math.min(6, Number(document.getElementById("cfg-rotation-max").value) || 2)),
      gameRotationQueue: Array.from(
        new Set(
          String(document.getElementById("cfg-rotation-queue").value || "")
            .split("\\n")
            .map((s) => s.trim())
            .filter(Boolean)
        )
      ),
      gameStreamerRules: draftStreamerRules,
    };

    const res = await send({ type: "DROPGUARD_BRIDGE_UPDATE_CONFIG", config });
    if (res.ok) {
      settingsDirty = false;
      populateSettings(res.snapshot?.config || config);
      showToast("Settings saved & applied to active Twitch tabs.");
    } else {
      showToast(res.error || "Failed to save settings.", true);
    }
  });

  chrome.storage.onChanged.addListener(() => {
    refreshSnapshot();
  });

  refreshSnapshot();
  setInterval(() => {
    if (!document.hidden) refreshSnapshot();
  }, 5000);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) refreshSnapshot();
  });
})();`,
    },
    {
      path: 'README.md',
      language: 'markdown',
      description: 'Chrome unpacked installation steps and feature reference',
      content: readme,
    },
  ];
}
