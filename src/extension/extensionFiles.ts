import type { ExtensionConfig, ExtensionFileSpec } from '../types';
import { BUILT_IN_DROPS_LABELS, CANONICAL_DROPS_TAG_ID } from './dropsMatcherLogic';

export function generateExtensionFiles(config: ExtensionConfig): ExtensionFileSpec[] {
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
    },
    null,
    2
  );

  const manifest = `{
  "manifest_version": 3,
  "name": "DropGuard for Twitch",
  "version": "1.1.1",
  "description": "Locks Twitch tabs to chosen games with active Drops (DropsAktiverat then DropsEnabled), includes a built-in live Dashboard page, auto-claims Drops with Claim Lock/30s cooldown/confirmation, reuses one Inventory tab (no tab spam), auto-claims Channel Points, alerts on chat @mentions, parks completed tabs to save memory, and replaces locked tab favicons.",
  "permissions": [
    "tabs",
    "storage",
    "alarms",
    "notifications",
    "scripting"
  ],
  "host_permissions": [
    "https://www.twitch.tv/*",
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

  function getTagPriority(label, priorityTags = ["DropsAktiverat", "DropsEnabled"]) {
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
  TABS: "dropguard_locked_tabs",
  INVENTORY: "dropguard_inventory_state",
  NOTIFIED_UNLINKED: "dropguard_notified_unlinked",
  HISTORY: "dropguard_history",
  CLAIM_LEDGER: "dropguard_claim_ledger",
  INVENTORY_TAB_ID: "dropguard_inventory_tab_id",
  DETECTED_USERNAME: "dropguard_detected_username",
};

const CLAIM_LOCK_TTL_MS = 45000;
const CLAIM_COOLDOWN_MS = 30000;
const MAX_CLAIM_ATTEMPTS = 3;
const MAX_LEDGER_ENTRIES = 300;
const CLAIM_LEDGER_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;
const AUTO_OPEN_INVENTORY_COOLDOWN_MS = 30 * 60 * 1000;
const INVENTORY_SWEEP_COOLDOWN_MS = 60 * 1000;
const REDIRECT_COOLDOWN_MS = 60 * 1000;
const REDIRECT_BURST_LIMIT = 6;
const REDIRECT_BURST_WINDOW_MS = 10 * 60 * 1000;
const REDIRECT_BACKOFF_MS = 5 * 60 * 1000;
const MIN_REFRESH_INTERVAL_MIN = 10;
const MIN_CHECKUP_INTERVAL_MIN = 15;
const MIN_INVENTORY_SWEEP_MIN = 5;

// In-memory guards prevent duplicate claim attempts, duplicate inventory tabs, and rapid Twitch reloads
const inFlightClaimLocks = new Map();
const notificationTabMap = new Map();
const tabRedirectHistory = new Map();
let isOpeningInventoryTab = false;
let lastInventoryAutoOpenAt = 0;
let lastInventorySweepAt = 0;

const REFRESH_ALARM_PREFIX = "dg-refresh-";
const CHECKUP_ALARM_PREFIX = "dg-checkup-";
const INVENTORY_SWEEP_ALARM = "dg-inventory-sweep";

async function getConfig() {
  const res = await chrome.storage.local.get(STORAGE_KEYS.CONFIG);
  return { ...DEFAULT_CONFIG, ...(res[STORAGE_KEYS.CONFIG] || {}) };
}

async function getLockedTabs() {
  const res = await chrome.storage.local.get(STORAGE_KEYS.TABS);
  return res[STORAGE_KEYS.TABS] || {};
}

async function saveLockedTabs(tabs) {
  await chrome.storage.local.set({ [STORAGE_KEYS.TABS]: tabs });
}

async function getNotifiedUnlinked() {
  const res = await chrome.storage.local.get(STORAGE_KEYS.NOTIFIED_UNLINKED);
  return res[STORAGE_KEYS.NOTIFIED_UNLINKED] || {};
}

async function getClaimLedger() {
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

async function notifyUser(title, message) {
  const config = await getConfig();
  if (!config.notificationsEnabled) return;
  chrome.notifications.create({
    type: "basic",
    iconUrl: "icons/icon128.png",
    title,
    message,
    priority: 1,
  });
}

function slugifyGame(gameName) {
  return String(gameName || "")
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9\\s-]+/g, " ")
    .trim()
    .replace(/\\s+/g, "-");
}

function directoryUrlForGame(gameName, explicitSlug) {
  const slug = encodeURIComponent((explicitSlug || slugifyGame(gameName)).toLowerCase());
  return \`https://www.twitch.tv/directory/category/\${slug}?filter=drops\`;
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
        : lock.status === "paused_complete"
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
  } else if (lock.status === "paused_complete") {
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

async function redirectTabToGameDirectory(tabId, lock, reason) {
  const tabs = await getLockedTabs();
  if (!tabs[tabId]) return;

  const now = Date.now();
  const current = tabs[tabId];
  const recentRedirects = (tabRedirectHistory.get(tabId) || []).filter(
    (ts) => now - ts < REDIRECT_BURST_WINDOW_MS
  );
  const minCooldown =
    recentRedirects.length >= REDIRECT_BURST_LIMIT ? REDIRECT_BACKOFF_MS : REDIRECT_COOLDOWN_MS;
  const lastRedirectAt = Math.max(current.lastRedirectAt || 0, recentRedirects[recentRedirects.length - 1] || 0);

  if (lastRedirectAt && now - lastRedirectAt < minCooldown) {
    return;
  }

  recentRedirects.push(now);
  tabRedirectHistory.set(tabId, recentRedirects);

  const updated = {
    ...current,
    status: "recovering",
    lastReason: reason,
    lastRedirectAt: now,
    redirectCount: (current.redirectCount || 0) + 1,
  };
  tabs[tabId] = updated;
  await saveLockedTabs(tabs);

  await pushHistory({
    kind: "redirect",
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
    url: directoryUrlForGame(lock.gameName, lock.categorySlug),
  });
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

async function ensureInventoryTabSweep(options = {}) {
  const { forceOpen = false } = options;
  const config = await getConfig();
  if (!config.autoClaimEnabled && !forceOpen) return;

  if (!forceOpen) {
    const lockedTabs = await getLockedTabs();
    if (Object.keys(lockedTabs).length === 0) return;
  }

  if (!forceOpen && Date.now() - lastInventorySweepAt < INVENTORY_SWEEP_COOLDOWN_MS) {
    return;
  }

  const existingTab = await findExistingInventoryTab();
  if (existingTab && existingTab.id) {
    lastInventorySweepAt = Date.now();
    await chrome.storage.local.set({ [STORAGE_KEYS.INVENTORY_TAB_ID]: existingTab.id });
    if (existingTab.discarded) {
      // Wake the single existing inventory tab instead of opening a new one
      await chrome.tabs.reload(existingTab.id).catch(() => {});
    } else {
      chrome.tabs
        .sendMessage(existingTab.id, { type: "DROPGUARD_SCAN_INVENTORY" })
        .catch(() => {});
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
      chrome.tabs
        .sendMessage(doubleCheck.id, { type: "DROPGUARD_SCAN_INVENTORY" })
        .catch(() => {});
      return;
    }
    lastInventoryAutoOpenAt = Date.now();
    const created = await chrome.tabs.create({
      url: "https://www.twitch.tv/drops/inventory",
      active: false,
    });
    if (created?.id) {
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
  const [config, lockedTabs, invRes, histRes, ledger, userRes, twitchTabs] = await Promise.all([
    getConfig(),
    getLockedTabs(),
    chrome.storage.local.get(STORAGE_KEYS.INVENTORY),
    chrome.storage.local.get(STORAGE_KEYS.HISTORY),
    getClaimLedger(),
    chrome.storage.local.get(STORAGE_KEYS.DETECTED_USERNAME),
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

  return {
    version: chrome.runtime.getManifest().version || "1.1.1",
    syncedAt: Date.now(),
    detectedUsername: userRes[STORAGE_KEYS.DETECTED_USERNAME] || "",
    config,
    lockedTabs,
    openTwitchTabs,
    inventory: invRes[STORAGE_KEYS.INVENTORY] || {
      scannedAt: 0,
      linkRequired: [],
      byGame: [],
    },
    claimLedger: ledger || {},
    history: Array.isArray(histRes[STORAGE_KEYS.HISTORY]) ? histRes[STORAGE_KEYS.HISTORY] : [],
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

chrome.runtime.onInstalled.addListener(async () => {
  const config = await getConfig();
  await chrome.storage.local.set({ [STORAGE_KEYS.CONFIG]: config });
  chrome.alarms.create(INVENTORY_SWEEP_ALARM, {
    periodInMinutes: Math.max(MIN_INVENTORY_SWEEP_MIN, Number(config.claimSweepIntervalMin) || 5),
  });
  await enforceGuardsOnAllLockedTabs();
  await injectIntoExistingTwitchTabs();
  await injectIntoExistingDashboardTabs();
});

chrome.runtime.onStartup.addListener(async () => {
  await enforceGuardsOnAllLockedTabs();
  await injectIntoExistingTwitchTabs();
  await injectIntoExistingDashboardTabs();
});

chrome.tabs.onRemoved.addListener(async (tabId) => {
  const tabs = await getLockedTabs();
  tabRedirectHistory.delete(tabId);
  if (tabs[tabId]) {
    delete tabs[tabId];
    await saveLockedTabs(tabs);
    await clearAlarmsForTab(tabId);
  }
});

// Immediately apply tab mute + anti-sleep and poke content.js when a locked tab finishes loading
chrome.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
  if (!tab?.url?.startsWith("https://www.twitch.tv/")) return;
  const tabs = await getLockedTabs();
  const lock = tabs[tabId];
  if (!lock) return;

  if (changeInfo.status === "loading" || changeInfo.status === "complete") {
    await applyTabGuardFlags(tabId, lock);
  }

  if (changeInfo.status !== "complete") return;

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
  if (alarm.name === INVENTORY_SWEEP_ALARM) {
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
    if (!lock || lock.status !== "paused_complete") {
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
      const lock = {
        tabId: targetTabId,
        gameName: message.gameName,
        categorySlug: message.categorySlug || slugifyGame(message.gameName),
        channel: message.channel || "",
        status: "watching",
        lastReason: "Locked by user",
        lastRefreshAt: Date.now(),
        lastCheckupAt: null,
        redirectCount: 0,
        excludedChannels: [],
        volumePercent: config.volumePercent,
      };
      tabs[targetTabId] = lock;
      await saveLockedTabs(tabs);
      await scheduleAlarmsForTab(targetTabId, lock);
      await applyTabGuardFlags(targetTabId, lock);

      if (!message.stayOnCurrentUrl) {
        await chrome.tabs.update(targetTabId, {
          url: directoryUrlForGame(lock.gameName, lock.categorySlug),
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
      const tabs = await getLockedTabs();
      delete tabs[targetTabId];
      await saveLockedTabs(tabs);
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
      sendResponse({ lock: tabs[targetTabId] || null, config });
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
        lock.status = "watching";
        lock.channel = channel || lock.channel;
        lock.lastReason = \`Watching \${channel} (\${detectedGame})\`;
        tabs[tabId] = lock;
        await saveLockedTabs(tabs);
        await scheduleAlarmsForTab(tabId, lock, { onlyIfChanged: prevStatus === "watching" });
        await applyTabGuardFlags(tabId, lock);
        sendResponse({ ok: true, managed: true, action: "KEEP_WATCHING" });
        return;
      }

      // Streamer went offline, raided another channel, changed game, or lost DropsEnabled tag
      if (channel && !lock.excludedChannels.includes(channel)) {
        lock.excludedChannels = [...lock.excludedChannels.slice(-15), channel];
      }
      tabs[tabId] = lock;
      await saveLockedTabs(tabs);

      await redirectTabToGameDirectory(
        tabId,
        lock,
        reason || \`Channel switched away from \${lock.gameName} or dropped the DropsEnabled tag.\`
      );
      sendResponse({ ok: true, managed: true, action: "REDIRECTED" });
      return;
    }

    if (message.type === "DROPGUARD_CLEAR_EXCLUDED" && tabId) {
      const tabs = await getLockedTabs();
      const lock = tabs[tabId];
      if (lock) {
        lock.excludedChannels = [];
        tabs[tabId] = lock;
        await saveLockedTabs(tabs);
      }
      sendResponse({ ok: true });
      return;
    }

    if (message.type === "DROPGUARD_LAUNCHING_STREAM" && tabId) {
      const tabs = await getLockedTabs();
      const lock = tabs[tabId];
      if (lock) {
        lock.channel = message.channel || lock.channel;
        lock.status = "watching";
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
      const entry = ledger[dropKey];

      // 2. Skip already-confirmed or permanently unclaimable/expired/missed drops
      if (entry?.status === "claimed") {
        sendResponse({ allowed: false, reason: "already_claimed" });
        return;
      }
      if (entry?.status === "unclaimable") {
        sendResponse({ allowed: false, reason: "unclaimable" });
        return;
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
            confirmedAt: now,
            lastAttemptAt: prev.lastAttemptAt || now,
            reason: "confirmed",
          };
        } else if (permanentFailure || (prev.attempts || 0) >= MAX_CLAIM_ATTEMPTS) {
          ledger[dropKey] = {
            ...prev,
            status: "unclaimable",
            lastAttemptAt: now,
            reason: reason || "unconfirmed_max_attempts",
          };
          await pushHistory({
            kind: "skipped",
            gameName: message.gameName || prev.gameName || "Drops",
            message: \`Skipped "\${message.dropName || prev.dropName || "reward"}" — \${permanentFailure ? "expired/unclaimable" : "Twitch did not confirm claim"}.\`,
          });
        } else {
          // Keep 30s cooldown active after unconfirmed attempt
          ledger[dropKey] = {
            ...prev,
            status: "cooldown",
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
      chrome.notifications.create(notifId, {
        type: "basic",
        iconUrl: "icons/icon128.png",
        title: \`\${sender} tagged you in #\${channel}\`,
        message: snippet || \`@\${mentionedUser} was mentioned in chat.\`,
        priority: 2,
        requireInteraction: true,
      });

      sendResponse({ ok: true });
      return;
    }

    if (message.type === "DROPGUARD_POINTS_CLAIMED") {
      const channel = message.channel || "stream";
      await pushHistory({
        kind: "points",
        gameName: channel,
        message: \`Auto-claimed Channel Points bonus on \${channel}.\`,
      });
      sendResponse({ ok: true });
      return;
    }

    async function parkTabOnCategoryPage(targetTabId, lock) {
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
        }
      } catch {
        // Tab may have been closed
      }
    }

    async function resumeTabOnCategoryPage(targetTabId, lock) {
      const targetUrl = directoryUrlForGame(lock.gameName, lock.categorySlug);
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

    if (message.type === "DROPGUARD_MANUAL_RESUME") {
      const targetTabId = message.tabId ?? tabId;
      const tabs = await getLockedTabs();
      const lock = tabs[targetTabId];
      if (lock) {
        lock.status = "watching";
        lock.manualUnpaused = true;
        lock.lastReason = "Manually resumed by user";
        tabs[targetTabId] = lock;
        await saveLockedTabs(tabs);
        await scheduleAlarmsForTab(targetTabId, lock);
        await applyTabGuardFlags(targetTabId, lock);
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
      const tabs = await getLockedTabs();
      const lock = tabs[targetTabId];
      if (lock) {
        lock.status = "paused_complete";
        lock.manualUnpaused = false;
        lock.channel = "";
        lock.lastReason = "Paused & parked on category page to save memory";
        tabs[targetTabId] = lock;
        await saveLockedTabs(tabs);
        await scheduleAlarmsForTab(targetTabId, lock);
        await applyTabGuardFlags(targetTabId, lock);
        await parkTabOnCategoryPage(targetTabId, lock);
      }
      sendResponse({ ok: true });
      return;
    }

    if (message.type === "DROPGUARD_INVENTORY_REPORT") {
      const config = await getConfig();
      const report = message.report || {};
      await chrome.storage.local.set({ [STORAGE_KEYS.INVENTORY]: report });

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

      // Pause tabs where all claimable drops are finished; resume paused tabs if new drops appeared
      const tabs = await getLockedTabs();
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

        // If the inventory page finished loading cleanly and this game has NO open drops left
        // (either its card shows 0 open drops, it just had a drop claimed, OR it moved completely out of "In Progress"), pause it!
        const missingFromCleanInProgress =
          Boolean(report.inProgressSectionParsed) && !mentionedInInProgress;

        const shouldPause =
          !hasOpenClaimable &&
          !lock.manualUnpaused &&
          config.pauseWhenAllClaimableComplete &&
          lock.status === "watching" &&
          (matchingGames.length > 0 || justClaimedRecently || missingFromCleanInProgress);

        if (shouldPause) {
          lock.status = "paused_complete";
          lock.channel = "";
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
            }
          } catch {
            // Tab may already be closed
          }
          await notifyUser(
            \`All drops claimed — \${lock.gameName}\`,
            \`Parked on the category page to save memory. DropGuard will check again in \${config.checkupIntervalMin} minutes.\`
          );
        } else if (hasOpenClaimable && lock.status === "paused_complete") {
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
      sendResponse({ ok: true });
      return;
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
      const categorySlug = message.categorySlug || slugifyGame(gameName);
      const created = await chrome.tabs.create({
        url: directoryUrlForGame(gameName, categorySlug),
        active: Boolean(message.focus),
      });
      if (created?.id) {
        const config = await getConfig();
        const tabs = await getLockedTabs();
        const lock = {
          tabId: created.id,
          gameName,
          categorySlug,
          channel: "",
          status: "watching",
          lastReason: "Opened & locked from dashboard",
          lastRefreshAt: Date.now(),
          lastCheckupAt: null,
          redirectCount: 0,
          excludedChannels: [],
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
        try {
          await chrome.tabs.remove(targetTabId);
        } catch {
          // Tab may already be closed
        }
        const tabs = await getLockedTabs();
        if (tabs[targetTabId]) {
          delete tabs[targetTabId];
          await saveLockedTabs(tabs);
          await clearAlarmsForTab(targetTabId);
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

    if (message.type === "DROPGUARD_BRIDGE_UPDATE_CONFIG") {
      const current = await getConfig();
      const next = { ...current, ...(message.config || {}) };
      await chrome.storage.local.set({ [STORAGE_KEYS.CONFIG]: next });
      chrome.alarms.create(INVENTORY_SWEEP_ALARM, {
        periodInMinutes: Math.max(MIN_INVENTORY_SWEEP_MIN, Number(next.claimSweepIntervalMin) || 5),
      });
      await enforceGuardsOnAllLockedTabs();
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
  };
  let statusBannerEl = null;
  let lastObservedUrl = location.href;
  let pageEnteredAt = Date.now();
  let lastPickAttemptAt = 0;
  let failStreak = 0;
  let dirObserver = null;
  let dirRetryTimer = null;
  let chatObserver = null;
  let chatObservedChannel = "";
  let seenChatNodes = new WeakSet();
  const recentMentionDedup = new Map();
  let detectedTwitchLogin = "";
  let qualityAppliedForChannel = "";
  let qualityApplying = false;
  let lastPointsClaimAt = 0;
  let inventoryFollowUpTimer = null;
  let isInventoryScanning = false;
  let lastInventoryScanAt = 0;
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
    if (chatObserver) {
      chatObserver.disconnect();
      chatObserver = null;
    }
    if (inventoryFollowUpTimer) {
      clearTimeout(inventoryFollowUpTimer);
      inventoryFollowUpTimer = null;
    }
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

  // Actively select 160p (or lowest available resolution) in Twitch's player quality menu
  function ensureLowestVideoQuality(channel) {
    if (!currentConfig.keepStreamQualityLowest || !channel) return;
    if (qualityAppliedForChannel === channel || qualityApplying) return;

    const settingsBtn = document.querySelector('[data-a-target="player-settings-button"]');
    if (!settingsBtn) return;

    qualityApplying = true;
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

        for (const opt of options) {
          const container = opt.closest('[data-a-target="player-settings-submenu-quality-option"]') || opt;
          const label = (container.textContent || opt.getAttribute("aria-label") || "").trim();
          const resMatch = label.match(/(\\d{3,4})p/i);
          if (!resMatch) continue;
          const height = Number(resMatch[1]);
          if (height === 160) {
            targetOpt = opt;
            lowestHeight = 160;
            break;
          }
          if (height < lowestHeight) {
            lowestHeight = height;
            targetOpt = opt;
          }
        }

        if (targetOpt) {
          try {
            targetOpt.click();
          } catch {}
          qualityAppliedForChannel = channel;
        }

        // Close the settings popover cleanly
        window.setTimeout(() => {
          try { settingsBtn.click(); } catch {}
          qualityApplying = false;
        }, 120);
      }, 180);
    }, 180);
  }

  let autoplayUnmuteBlocked = false;

  function canUnmuteNow() {
    if (autoplayUnmuteBlocked) return false;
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
    if (!currentLock || currentLock.status === "paused_complete") return;
    const minVolume = Math.max(0.01, Math.min(1, Number(currentConfig.volumePercent || 1) / 100));
    document.querySelectorAll("video").forEach((video) => {
      if (video.volume < minVolume - 0.001) video.volume = minVolume;
      if (video.muted) video.muted = false;
    });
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
          // If the user manually clicked Play after DropGuard paused the stream, honor it!
          if (currentLock?.status === "paused_complete") {
            if (Date.now() < dgAutoPauseGuardUntil) {
              video.pause();
            } else {
              currentLock.status = "watching";
              currentLock.manualUnpaused = true;
              safeSendMessage({ type: "DROPGUARD_MANUAL_RESUME" });
              renderStatusBanner(
                \`DropGuard · \${currentLock.gameName} manually resumed (all drops claimed)\`,
                { actionLabel: "Pause", onAction: () => triggerManualPause() }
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
        if (!video.dataset.dgInitialized || video.volume < minVolume - 0.001) {
          video.volume = minVolume;
          video.dataset.dgInitialized = "1";
        }
        const allowUnmute = canUnmuteNow();
        video.muted = !allowUnmute;
        const p = video.play();
        if (p && typeof p.catch === "function") {
          p.catch(() => {
            // If Chrome blocks unmuted autoplay before user interaction, stay muted without throwing errors
            autoplayUnmuteBlocked = true;
            video.muted = true;
            video.play().catch(() => {});
          });
        }
      } else {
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

  function triggerManualResume() {
    if (!currentLock) return;
    currentLock.status = "watching";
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
      { actionLabel: "Pause", onAction: () => triggerManualPause() }
    );
  }

  function triggerManualPause() {
    if (!currentLock) return;
    dgAutoPauseGuardUntil = Date.now() + 2000;
    currentLock.status = "paused_complete";
    currentLock.manualUnpaused = false;
    disconnectDirectoryObserver();
    releaseIdleVideoBuffers();
    safeSendMessage({ type: "DROPGUARD_MANUAL_PAUSE" });
    renderStatusBanner(
      \`DropGuard · \${currentLock.gameName} paused · parking on category page...\`,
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

  function renderStatusBanner(text, action) {
    if (!currentLock) {
      if (statusBannerEl) {
        statusBannerEl.remove();
        statusBannerEl = null;
      }
      lastBannerSignature = "";
      return;
    }

    const sig = \`\${text}|\${action?.actionLabel || ""}\`;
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
        "box-shadow:0 8px 24px rgba(0,0,0,0.45);max-width:360px;display:flex;align-items:center;gap:10px;";
      document.body.appendChild(statusBannerEl);
    }

    statusBannerEl.innerHTML = "";
    const span = document.createElement("span");
    span.textContent = text;
    span.style.flex = "1";
    statusBannerEl.appendChild(span);

    if (action && action.actionLabel && typeof action.onAction === "function") {
      const btn = document.createElement("button");
      btn.textContent = action.actionLabel;
      btn.style.cssText =
        "background:#7c3aed;color:#fff;border:none;border-radius:6px;padding:5px 10px;" +
        "font:600 11px/1 system-ui,sans-serif;cursor:pointer;white-space:nowrap;flex-shrink:0;";
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        action.onAction();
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

  function findDirectoryStreamCandidates() {
    const seen = new Set();
    const results = [];

    // 1. Primary strategy: inspect every directory stream card container
    const cards = Array.from(
      document.querySelectorAll(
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

      // Ignore clips/videos cards without a live thumbnail link if we can tell
      const hasLiveBadge = Boolean(
        root.querySelector('[data-a-target="live-channel-card-thumbnail"], .tw-channel-status-text-indicator, .ScFigure-sc-wkgzod-0')
      );
      const isVideoHref = /\\/videos\\/|\\/clip\\//i.test(chosenLink.getAttribute("href") || "");
      if (isVideoHref) return;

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

      seen.add(channel);
      results.push({
        channel,
        linkEl: chosenLink,
        href: \`https://www.twitch.tv/\${channel}\`,
        matchedDropsLabel,
        hasLiveBadge,
      });
    };

    cards.forEach(processContainer);

    // 2. Fallback strategy: scan preview image/title/channel links directly if cards weren't wrapped in <article>
    if (results.length === 0) {
      const directLinks = Array.from(
        document.querySelectorAll(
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
        });
      }
    }

    return results;
  }

  function launchStreamCandidate(candidate, tagLabel) {
    lastPickAttemptAt = Date.now();
    // Disconnect BEFORE mutating the status banner so our own DOM write cannot re-trigger the observer
    disconnectDirectoryObserver();
    renderStatusBanner(\`DropGuard · Starting \${candidate.channel} for \${currentLock.gameName} (\${tagLabel})\`);

    safeSendMessage({
      type: "DROPGUARD_LAUNCHING_STREAM",
      channel: candidate.channel,
      tagLabel,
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

  function handleDirectoryPage() {
    if (!isExtensionAlive()) return;
    if (!currentLock) return;
    if (!isDirectoryCategoryPage()) return;

    // Low-memory parked mode: stop preview video buffering and DOM observers until new drops appear or user clicks Start
    if (currentLock.status === "paused_complete") {
      disconnectDirectoryObserver();
      releaseIdleVideoBuffers();
      renderStatusBanner(
        \`DropGuard · \${currentLock.gameName} complete · Parked to save memory (hourly checkup active)\`,
        { actionLabel: "Start stream", onAction: () => triggerManualResume() }
      );
      return;
    }

    // Prevent rapid relaunch attempts while navigation is underway
    if (Date.now() - lastPickAttemptAt < 6000) return;

    ensureDirectoryObserver();

    const candidates = findDirectoryStreamCandidates();
    if (candidates.length === 0) {
      renderStatusBanner(\`DropGuard · Waiting for \${currentLock.gameName} live streams to load...\`);
      return;
    }

    const onDropsFilteredUrl = /[?&]filter=drops\\b/i.test(location.search);
    const excluded = new Set((currentLock.excludedChannels || []).map((c) => c.toLowerCase()));

    // Prefer explicit DropsEnabled-tag match first, then trust Twitch's ?filter=drops server filter
    const eligibleTagged = candidates.filter((c) => Boolean(c.matchedDropsLabel));
    let pool = eligibleTagged.length > 0 ? eligibleTagged : onDropsFilteredUrl ? candidates : [];

    if (pool.length === 0) {
      // If user landed on the category without ?filter=drops, navigate to ?filter=drops
      if (!onDropsFilteredUrl && Date.now() - pageEnteredAt > 3000) {
        const nextUrl = new URL(location.href);
        nextUrl.searchParams.set("filter", "drops");
        lastPickAttemptAt = Date.now();
        location.assign(nextUrl.toString());
        return;
      }
      renderStatusBanner(
        \`DropGuard · Found \${candidates.length} streams for \${currentLock.gameName}, waiting for DropsEnabled tags...\`
      );
      return;
    }

    const priorityList = Array.isArray(currentConfig.priorityDropsTags)
      ? currentConfig.priorityDropsTags
      : ["DropsAktiverat", "DropsEnabled"];

    let freshPool = pool.filter((c) => !excluded.has(c.channel));
    if (freshPool.length === 0) {
      // Reset exclusion list so we never get stuck on an empty list forever
      freshPool = pool;
      currentLock.excludedChannels = [];
      safeSendMessage({ type: "DROPGUARD_CLEAR_EXCLUDED" });
    }

    // Sort by preferred tag priority first: DropsAktiverat -> DropsEnabled -> other localized tags -> filter=drops
    const rankedPool = freshPool
      .map((candidate, index) => ({
        candidate,
        index,
        priority: candidate.matchedDropsLabel
          ? matcher.getTagPriority(candidate.matchedDropsLabel, priorityList)
          : priorityList.length + 2,
      }))
      .sort((a, b) => {
        if (a.priority !== b.priority) return a.priority - b.priority;
        return a.index - b.index;
      });

    const pick = rankedPool[0].candidate;
    launchStreamCandidate(pick, pick.matchedDropsLabel || "filter=drops");
  }

  function extractSlugFromCategoryLink(el) {
    const href = el?.getAttribute?.("href") || "";
    const match = href.match(/\\/directory\\/(?:category|game)\\/([^/?#]+)/i);
    return match ? decodeURIComponent(match[1]).toLowerCase() : "";
  }

  const CLAIMED_LABEL_RE = /^(claimed|hämtad|hämtade|abgeholt|réclamé|réclamés|reclamado|reclamados|riscattato|riscattati|resgatado|resgatados)\\b/i;
  const NON_CLAIMABLE_HEADING_RE = /^(claimed|hämtade|hämtad|abgeholt|réclamés|réclamé|reclamados|riscattati|resgatados|expired|utgången|utgångna|abgelaufen|expiré|expirado|scaduto|missed|missad|missade|verpasst|manqué|perdido|perso|ended|avslutad|avslutade|beendet|terminé|finalizado|terminato|encerrado|unavailable|ej tillgänglig|nicht verfügbar|indisponible|no disponible)$/i;
  const IN_PROGRESS_HEADING_RE = /^(in progress|pågår|in bearbeitung|en cours|en progreso|in corso|em andamento)$/i;
  const OLD_OR_UNCLAIMABLE_TEXT_RE = /(expired|no longer available|campaign has ended|campaign ended|has ended|missed drop|drop missed|claim window closed|not eligible|no longer claimable|utgången|utgånget|avslutad|inte längre tillgänglig|ej tillgänglig|missad|missade|kan inte hämtas|abgelaufen|nicht mehr verfügbar|beendet|verpasst|expiré|plus disponible|terminé|expirado|no disponible|scaduto)/i;
  const LINK_REQUIRED_TEXT_RE = /(link account|link your account|account link|connect account|connect your|anslut konto|koppla konto|koppla ditt|verknüpfen|lier votre compte|conectar cuenta|connetti account)/i;
  const ERROR_TOAST_TEXT_RE = /(something went wrong|unable to claim|could not claim|error claiming|try again later|not eligible|expired|no longer available|has ended|något gick fel|kunde inte hämta|utgången|inte längre tillgänglig)/i;
  const PERMANENT_ERROR_TEXT_RE = /(expired|no longer available|has ended|not eligible|already claimed|utgången|inte längre tillgänglig|avslutad|redan hämtad|link account|connect account|anslut|koppla)/i;

  function normalizeDropKeyPart(value) {
    return String(value || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\\u0300-\\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 80);
  }

  function buildDropKey(gameName, dropName) {
    return \`\${normalizeDropKeyPart(gameName) || "game"}::\${normalizeDropKeyPart(dropName) || "drop"}\`;
  }

  function isClaimButtonLabel(text) {
    const clean = String(text || "").trim();
    if (!clean) return false;
    // Exclude past-tense already-claimed labels like "Claimed" / "Hämtad" / "Abgeholt"
    if (CLAIMED_LABEL_RE.test(clean)) return false;
    // Exclude account-linking prompts
    if (/(connect|link|anslut|koppla|verknüpfen|lier|conectar|connetti)/i.test(clean)) return false;
    return /^(claim now|claim|hämta nu|hämta|abholen|réclamer|reclamar|riscatta|resgatar|jetzt abholen)/i.test(
      clean
    );
  }

  function isElementInsideNonClaimableSection(el) {
    const main = document.querySelector("main") || document.body;
    const headings = Array.from(main.querySelectorAll('h1, h2, h3, h4, h5, [role="heading"]'));
    let latestSectionKind = "";

    for (const heading of headings) {
      const pos = heading.compareDocumentPosition(el);
      if (!(pos & Node.DOCUMENT_POSITION_FOLLOWING)) continue;
      const text = (heading.textContent || "").trim();
      if (!text || text.length > 40) continue;
      if (NON_CLAIMABLE_HEADING_RE.test(text)) {
        latestSectionKind = "non_claimable";
      } else if (IN_PROGRESS_HEADING_RE.test(text)) {
        latestSectionKind = "in_progress";
      }
    }
    return latestSectionKind === "non_claimable";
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

  function isOldUnclaimableOrMissedButton(button, card) {
    if (!button || !button.isConnected) return true;
    if (button.disabled || button.getAttribute("aria-disabled") === "true") return true;
    if (button.closest('[aria-disabled="true"]')) return true;
    if (button.offsetParent === null) return true;

    const btnLabel = (button.textContent || button.getAttribute("aria-label") || "").trim();
    if (!isClaimButtonLabel(btnLabel)) return true;

    if (isElementInsideNonClaimableSection(button)) return true;

    if (card) {
      const cardText = (card.innerText || card.textContent || "").trim();
      // Ignore huge wrapper nodes so unrelated cards cannot poison this reward
      if (cardText.length <= 1200) {
        if (OLD_OR_UNCLAIMABLE_TEXT_RE.test(cardText)) return true;
        if (LINK_REQUIRED_TEXT_RE.test(cardText)) return true;
        if (hasPastEndTimestamp(card)) return true;

        // If the card explicitly shows a single incomplete percentage (<100%), it isn't ready to claim
        const pctMatches = Array.from(cardText.matchAll(/(\\d{1,3})\\s*%/g)).map((m) => Number(m[1]));
        if (pctMatches.length > 0 && pctMatches.every((v) => v < 100)) return true;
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
    for (const btn of buttons) {
      if (btn.disabled || btn.getAttribute("aria-disabled") === "true") continue;
      if (!isClaimButtonLabel(btn.textContent || btn.getAttribute("aria-label") || "")) continue;
      const card =
        btn.closest('[data-test-selector], [class*="drop"], article, section') || btn.parentElement;
      const dropName = (card?.querySelector("p, h4, h3, strong")?.textContent || "Twitch Drop").trim();
      const gameLink =
        card?.querySelector('a[href*="/directory/category/"], a[href*="/directory/game/"]') ||
        card?.parentElement?.querySelector('a[href*="/directory/category/"], a[href*="/directory/game/"]');
      const gameName = (gameLink?.textContent || "Unknown Game").trim();
      if (buildDropKey(gameName, dropName) === dropKey) return btn;
    }
    return null;
  }

  function detectTwitchClaimErrorToast() {
    const alerts = Array.from(
      document.querySelectorAll('[role="alert"], [data-a-target*="toast"], [class*="toast"], [data-test-selector*="error"]')
    );
    for (const el of alerts) {
      const text = (el.textContent || "").trim();
      if (!text || text.length > 260) continue;
      if (ERROR_TOAST_TEXT_RE.test(text)) {
        return {
          message: text,
          permanent: PERMANENT_ERROR_TEXT_RE.test(text),
        };
      }
    }
    return null;
  }

  async function verifyClaimUpdated(button, card, dropKey) {
    // Poll up to 8s to confirm Twitch actually transitioned the reward out of claimable state
    const maxChecks = 10;
    for (let i = 0; i < maxChecks; i += 1) {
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
        // Confirm no duplicate active claim button with the exact same reward key remained
        if (!findMatchingActiveClaimButton(dropKey)) {
          return { confirmed: true, permanentFailure: false, reason: "button_removed" };
        }
        continue;
      }

      const nextLabel = (button.textContent || button.getAttribute("aria-label") || "").trim();
      if (CLAIMED_LABEL_RE.test(nextLabel)) {
        return { confirmed: true, permanentFailure: false, reason: "label_claimed" };
      }

      if (button.disabled || button.getAttribute("aria-disabled") === "true") {
        // If button disabled and no longer says "Claim", treat as confirmed
        if (!isClaimButtonLabel(nextLabel)) {
          return { confirmed: true, permanentFailure: false, reason: "button_disabled_updated" };
        }
        // Still transitioning (spinner / disabled during API call) — keep waiting unless last check
        continue;
      }

      if (card && !card.isConnected && !findMatchingActiveClaimButton(dropKey)) {
        return { confirmed: true, permanentFailure: false, reason: "card_removed" };
      }

      if (card) {
        const cardText = (card.innerText || card.textContent || "").trim();
        if (cardText.length <= 1200 && CLAIMED_LABEL_RE.test(cardText) && !findMatchingActiveClaimButton(dropKey)) {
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
    if (claimedMatch) {
      // Only a "Claimed" section is present -> nothing in progress at all!
      return { parsed: true, text: "" };
    }
    return { parsed: false, text: "" };
  }

  async function attemptProtectedDropClaim(button, card, gameName, dropName) {
    const dropKey = buildDropKey(gameName, dropName);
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
      // Re-verify right before clicking in case DOM changed while awaiting the lock
      if (isOldUnclaimableOrMissedButton(button, card)) {
        await sendMessageAsync({
          type: "DROPGUARD_CLAIM_ATTEMPT_RESULT",
          dropKey,
          gameName,
          dropName,
          confirmed: false,
          permanentFailure: true,
          reason: "stale_or_unclaimable",
        });
        localSkippedDropKeys.add(dropKey);
        return false;
      }

      button.click();

      // Bekräftelse: verify Twitch actually updated the reward's status before recording/notifying
      const verification = await verifyClaimUpdated(button, card, dropKey);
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

  async function scanAndClaimInventory(force = false) {
    if (!isExtensionAlive()) return;
    if (!location.pathname.startsWith("/drops/inventory")) return;
    if (isInventoryScanning) return;
    if (!force && Date.now() - lastInventoryScanAt < 15000) return;
    lastInventoryScanAt = Date.now();
    isInventoryScanning = true;

    try {
      const claimButtons = Array.from(document.querySelectorAll("button")).filter((btn) => {
        const card =
          btn.closest('[data-test-selector], [class*="drop"], article, section') ||
          btn.parentElement;
        return !isOldUnclaimableOrMissedButton(btn, card);
      });

      let confirmedAny = false;
      for (const button of claimButtons) {
        const card =
          button.closest('[data-test-selector], [class*="drop"], article, section') ||
          button.parentElement;
        const dropName = (card?.querySelector("p, h4, h3, strong")?.textContent || "Twitch Drop").trim();
        const gameLink =
          card?.querySelector('a[href*="/directory/category/"], a[href*="/directory/game/"]') ||
          card?.parentElement?.querySelector('a[href*="/directory/category/"], a[href*="/directory/game/"]');
        const gameName = (gameLink?.textContent || "Unknown Game").trim();

        const confirmed = await attemptProtectedDropClaim(button, card, gameName, dropName);
        if (confirmed) confirmedAny = true;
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
          Boolean(el.querySelector("button"))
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
        const gameName = gameLink.textContent.trim();
        const categorySlug = extractSlugFromCategoryLink(gameLink);
        if (!gameName) continue;

        const key = categorySlug || gameName.toLowerCase();
        const entry = byGameMap.get(key) || {
          gameName,
          categorySlug,
          inProgressCount: 0,
          readyToClaimCount: 0,
          linkRequiredCount: 0,
          claimedCount: 0,
        };

        const activeClaimBtns = Array.from(container.querySelectorAll("button")).filter((btn) => {
          const dropCard =
            btn.closest('[data-test-selector], [class*="drop"], article, section') || container;
          if (isOldUnclaimableOrMissedButton(btn, dropCard)) return false;
          const dropName = (dropCard?.querySelector("p, h4, h3, strong")?.textContent || "Twitch Drop").trim();
          const dropKey = buildDropKey(gameName, dropName);
          return !localSkippedDropKeys.has(dropKey);
        });
        if (activeClaimBtns.length > 0) {
          entry.readyToClaimCount += activeClaimBtns.length;
        }

        const sectionText = container.textContent || "";
        const isExpiredOrMissedContainer =
          isElementInsideNonClaimableSection(container) ||
          OLD_OR_UNCLAIMABLE_TEXT_RE.test(sectionText) ||
          hasPastEndTimestamp(container);

        const percentMatches = Array.from(sectionText.matchAll(/(\\d{1,3})\\s*%/g));
        const inProgressPctCount = isExpiredOrMissedContainer
          ? 0
          : percentMatches.filter((m) => {
              const val = Number(m[1]);
              return val >= 0 && val < 100;
            }).length;
        const completePctCount = percentMatches.filter((m) => Number(m[1]) >= 100).length;

        const needsLink = LINK_REQUIRED_TEXT_RE.test(sectionText) || /(connect|anslut|koppla)/i.test(sectionText);
        const hasClaimedText = /(claimed|hämtad|abgeholt|réclamé|reclamado|riscattato|resgatado)/i.test(sectionText);

        if (inProgressPctCount > 0) {
          entry.inProgressCount += inProgressPctCount;
        }
        if (needsLink && completePctCount > 0 && activeClaimBtns.length === 0 && !isExpiredOrMissedContainer) {
          entry.linkRequiredCount += 1;
          linkRequired.push({ gameName, dropName: \`\${gameName} reward\` });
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
          inProgressSectionParsed: inProgSection.parsed,
          inProgressSectionText: inProgSection.text,
          linkRequired,
          byGame: Array.from(byGameMap.values()),
        },
      });
    } finally {
      isInventoryScanning = false;
    }
  }

  function evaluateChannelPage() {
    if (!isExtensionAlive()) return;
    // Always run inventory claim + pause reporting on /drops/inventory, even on the unlocked background tab!
    if (location.pathname.startsWith("/drops/inventory")) {
      scanAndClaimInventory();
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

    if (currentLock.status === "paused_complete") {
      renderStatusBanner(
        \`DropGuard · \${currentLock.gameName} complete · Paused (hourly checkup active)\`,
        { actionLabel: "Resume", onAction: () => triggerManualResume() }
      );
      return;
    }

    // Give Twitch's React player time to hydrate before judging a newly opened stream
    const msSinceEnter = Date.now() - pageEnteredAt;
    if (msSinceEnter < 14000) {
      renderStatusBanner(
        \`DropGuard · Loading \${channel} for \${currentLock.gameName} (Vol \${currentConfig.volumePercent}%)...\`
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

    let reason = "";
    if (!isLive) {
      reason = \`\${channel} went offline. Searching for another \${currentLock.gameName} stream.\`;
    } else if (!gameMatches && detectedGame) {
      reason = \`\${channel} switched or raided into \${detectedGame}. Returning to \${currentLock.gameName}.\`;
    } else if (!hasDropsTag) {
      reason = \`\${channel} no longer shows a DropsEnabled tag. Finding another live stream.\`;
    }

    if (isLive && gameMatches && hasDropsTag) {
      failStreak = 0;
      ensureLowestVideoQuality(channel);
      const activeVideo = document.querySelector("video");
      const currentPct = activeVideo
        ? Math.round(activeVideo.volume * 100)
        : currentConfig.volumePercent;
      const audioSummary = currentConfig.muteTabOnly
        ? \`Tab muted · Player \${currentPct}%\`
        : \`Vol \${currentPct}%\`;
      const qualitySummary = currentConfig.keepStreamQualityLowest ? " · 160p" : "";
      renderStatusBanner(
        \`DropGuard · Locked to \${currentLock.gameName} · \${label || "DropsEnabled"} · \${audioSummary}\${qualitySummary}\${currentLock.manualUnpaused ? " · Manual play" : ""}\`,
        currentLock.manualUnpaused
          ? { actionLabel: "Pause", onAction: () => triggerManualPause() }
          : undefined
      );
      safeSendMessage({
        type: "DROPGUARD_STREAM_STATUS",
        channel,
        detectedGame,
        isLive: true,
        gameMatches: true,
        hasDropsTag: true,
        reason: "",
      });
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
      qualityAppliedForChannel = "";
      qualityApplying = false;
      disconnectChatObserver();
      syncLockedTabFavicon();
      if (isDirectoryCategoryPage()) {
        window.setTimeout(handleDirectoryPage, 600);
      } else {
        window.setTimeout(enforcePlayerAudioAndPauseState, 800);
        window.setTimeout(ensureChatMentionObserver, 1500);
      }
    }
  }

  chrome.runtime.onMessage.addListener((message) => {
    if (message.type === "DROPGUARD_SCAN_INVENTORY") {
      scanAndClaimInventory(true);
    } else if (message.type === "DROPGUARD_RECHECK_NOW") {
      bootstrap();
    } else if (message.type === "DROPGUARD_SET_PAUSED") {
      currentLock = message.lock || currentLock;
      if (currentLock) currentLock.status = message.paused ? "paused_complete" : "watching";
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
      currentConfig = { ...currentConfig, ...(res.config || {}) };
      syncLockedTabFavicon();
      if (!currentLock) {
        renderStatusBanner("");
      }
      seedTwitchVolumePreference(currentConfig.volumePercent);
      if (isDirectoryCategoryPage()) {
        handleDirectoryPage();
      } else {
        enforcePlayerAudioAndPauseState();
        evaluateChannelPage();
      }
    });
  }

  bootstrap();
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
      if (isDirectoryCategoryPage() || location.pathname.startsWith("/drops/inventory")) return;
      autoClaimChannelPointsIfPresent();
      ensureChatMentionObserver();
    }, 5000)
  );
  intervalIds.push(
    setInterval(() => {
      if (!isExtensionAlive()) return;
      if (location.pathname.startsWith("/drops/inventory")) scanAndClaimInventory();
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
        <button id="claim-now-btn" class="ghost-btn">Check inventory</button>
      </div>
      <div id="tabs-list" class="list"></div>
    </section>

    <section class="section">
      <h2>Recent events</h2>
      <div id="history-list" class="history"></div>
    </section>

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
`;

  const popupJs = `const gameInput = document.getElementById("game-input");
const lockBtn = document.getElementById("lock-btn");
const tabsList = document.getElementById("tabs-list");
const historyList = document.getElementById("history-list");
const currentTabNote = document.getElementById("current-tab-note");
const claimNowBtn = document.getElementById("claim-now-btn");

async function render() {
  const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const data = await chrome.storage.local.get(["dropguard_locked_tabs", "dropguard_history"]);
  const lockedTabs = data.dropguard_locked_tabs || {};
  const history = data.dropguard_history || [];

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
          ? "Paused · hourly checkup"
          : \`\${lock.channel || "Scanning"} · vol \${lock.volumePercent || 1}%\`;

      info.appendChild(title);
      info.appendChild(meta);

      const actions = document.createElement("div");
      actions.style.cssText = "display:flex;gap:10px;align-items:center;";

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
      <label class="label" for="refresh">Keep-alive refresh interval (minutes)</label>
      <input id="refresh" type="number" min="5" max="120" />
    </div>
    <div class="field">
      <label class="label" for="checkup">Paused tab drop checkup interval (minutes)</label>
      <input id="checkup" type="number" min="15" max="360" />
    </div>
    <div class="field">
      <label class="label" for="tags">Extra localized DropsEnabled tags (comma-separated)</label>
      <textarea id="tags"></textarea>
    </div>
    <div class="field">
      <label class="label" for="priorityTags">Priority tag order (picked first, comma-separated)</label>
      <input id="priorityTags" type="text" placeholder="DropsAktiverat, DropsEnabled" />
    </div>
    <label class="check"><input id="muteTabOnly" type="checkbox" /> Mute Chrome tab instead of the Twitch player</label>
    <label class="check"><input id="preventTabSleep" type="checkbox" /> Prevent Chrome from sleeping active stream tabs</label>
    <label class="check"><input id="keepLowestQuality" type="checkbox" /> Prefer 160p resolution to save bandwidth</label>
    <label class="check"><input id="autoClaim" type="checkbox" /> Automatically claim completed drops</label>
    <label class="check"><input id="autoClaimPoints" type="checkbox" /> Auto-claim Channel Points bonus chests</label>
    <label class="check"><input id="notify" type="checkbox" /> Show Chrome desktop notifications</label>
    <label class="check"><input id="pauseComplete" type="checkbox" /> Pause stream when all claimable drops are collected</label>
    <label class="check"><input id="notifyOnce" type="checkbox" /> Notify only once for unlinked-game drops</label>
    <div style="margin-top: 16px;">
      <button id="save-btn" class="primary-btn">Save settings</button>
      <span id="saved-msg" class="saved"></span>
    </div>
    <script src="options.js"></script>
  </body>
</html>
`;

  const optionsJs = `const DEFAULT_CONFIG = ${defaultConfigJson};

async function load() {
  const res = await chrome.storage.local.get("dropguard_config");
  const cfg = { ...DEFAULT_CONFIG, ...(res.dropguard_config || {}) };
  document.getElementById("volume").value = cfg.volumePercent;
  document.getElementById("refresh").value = cfg.refreshIntervalMin;
  document.getElementById("checkup").value = cfg.checkupIntervalMin;
  document.getElementById("tags").value = (cfg.customDropsTags || []).join(", ");
  document.getElementById("priorityTags").value = (cfg.priorityDropsTags || ["DropsAktiverat", "DropsEnabled"]).join(", ");
  document.getElementById("muteTabOnly").checked = Boolean(cfg.muteTabOnly);
  document.getElementById("preventTabSleep").checked = Boolean(cfg.preventTabSleep);
  document.getElementById("keepLowestQuality").checked = Boolean(cfg.keepStreamQualityLowest);
  document.getElementById("autoClaim").checked = Boolean(cfg.autoClaimEnabled);
  document.getElementById("autoClaimPoints").checked = Boolean(cfg.autoClaimChannelPoints);
  document.getElementById("notify").checked = Boolean(cfg.notificationsEnabled);
  document.getElementById("pauseComplete").checked = Boolean(cfg.pauseWhenAllClaimableComplete);
  document.getElementById("notifyOnce").checked = Boolean(cfg.notifyOnceForUnlinked);
}

document.getElementById("save-btn").addEventListener("click", async () => {
  const cfg = {
    ...DEFAULT_CONFIG,
    volumePercent: Math.max(1, Math.min(100, Number(document.getElementById("volume").value) || 1)),
    refreshIntervalMin: Math.max(5, Number(document.getElementById("refresh").value) || 20),
    checkupIntervalMin: Math.max(15, Number(document.getElementById("checkup").value) || 60),
    customDropsTags: document
      .getElementById("tags")
      .value.split(",")
      .map((s) => s.trim())
      .filter(Boolean),
    priorityDropsTags: document
      .getElementById("priorityTags")
      .value.split(",")
      .map((s) => s.trim())
      .filter(Boolean),
    muteTabOnly: document.getElementById("muteTabOnly").checked,
    preventTabSleep: document.getElementById("preventTabSleep").checked,
    keepStreamQualityLowest: document.getElementById("keepLowestQuality").checked,
    autoClaimEnabled: document.getElementById("autoClaim").checked,
    autoClaimChannelPoints: document.getElementById("autoClaimPoints").checked,
    notificationsEnabled: document.getElementById("notify").checked,
    pauseWhenAllClaimableComplete: document.getElementById("pauseComplete").checked,
    notifyOnceForUnlinked: document.getElementById("notifyOnce").checked,
  };
  await chrome.storage.local.set({ dropguard_config: cfg });
  const msg = document.getElementById("saved-msg");
  msg.textContent = "Saved";
  setTimeout(() => {
    msg.textContent = "";
  }, 2000);
});

load();
`;

  const readme = `# DropGuard for Twitch (Chrome Extension MV3)

Automated multi-tab Twitch Drops extension generated by DropGuard Studio.

## Features
- **Per-Tab Game Locking**: Run multiple Twitch tabs simultaneously, each locked to a different game.
- **Raid, Category Change & Offline Recovery**: If a streamer switches games, goes offline, or raids another channel, DropGuard returns that tab to the locked game's Drops-filtered directory and selects another live matching stream.
- **Language-Agnostic DropsEnabled Detection**: Recognizes Twitch's canonical DropsEnabled tag ID as well as localized labels (\`DropsAktiverat\`, \`DropsAktiviert\`, \`DropsAktiveirt\`, \`DropsActivés\`, \`ドロップ有効\`, and custom entries).
- **Auto-Claim & Desktop Notifications**: Claims finished drops from your Twitch Inventory automatically and notifies you when each drop is collected.
- **Unlinked Game Awareness**: Drops completed for games you have not linked to Twitch are flagged as link-required, notified once, and do not stop the tab from pausing when all claimable drops are done.
- **Pause When Complete + Hourly Checkups**: Pauses the stream once all claimable drops are claimed, then checks every ${config.checkupIntervalMin} minutes until you close the tab. Resumes automatically if a new campaign appears.
- **${config.refreshIntervalMin}-Minute Keep-Alive Refresh**: Refreshes active watching tabs every ${config.refreshIntervalMin} minutes while leaving paused tabs alone.
- **${config.volumePercent}% Unmuted Volume Guard**: Enforces unmuted playback at ${config.volumePercent}% volume across player resets and page reloads.

## How to Install in Chrome
1. Unzip this folder somewhere permanent on your computer.
2. Open Chrome and go to \`chrome://extensions\`.
3. Enable **Developer mode** (top-right toggle).
4. Click **Load unpacked** and select the unzipped folder.
5. Open Twitch in one or more tabs, click the **DropGuard** icon, and lock each tab to its target game.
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
      let version = "1.1.1";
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
      REFRESH_TAB: () => ({ type: "DROPGUARD_BRIDGE_REFRESH_TAB", tabId: payload?.tabId }),
      FOCUS_TAB: () => ({ type: "DROPGUARD_BRIDGE_FOCUS_TAB", tabId: payload?.tabId }),
      CHECKUP_TAB: () => ({ type: "DROPGUARD_BRIDGE_CHECKUP_TAB", tabId: payload?.tabId }),
      SCAN_INVENTORY: () => ({ type: "DROPGUARD_BRIDGE_SCAN_INVENTORY" }),
      UPDATE_CONFIG: () => ({ type: "DROPGUARD_BRIDGE_UPDATE_CONFIG", config: payload?.config || {} }),
      CLEAR_HISTORY: () => ({ type: "DROPGUARD_BRIDGE_CLEAR_HISTORY" }),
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
    version: chrome.runtime.getManifest().version || "1.1.1",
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
          <span id="ext-version" class="brand-ver">v1.1.1</span>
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
            <button type="button" id="scan-inv-btn" class="btn btn-secondary">Scan Inventory</button>
            <button type="button" id="refresh-ui-btn" class="btn btn-ghost">Sync</button>
          </div>
        </header>

        <div id="toast" class="toast hidden" role="status"></div>

        <main class="content">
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
                <h3 class="subhead">Locked game tabs <span id="locked-count" class="muted mono">(0)</span></h3>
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
                      <th class="right">Action</th>
                    </tr>
                  </thead>
                  <tbody id="campaigns-tbody"></tbody>
                </table>
              </div>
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
                <p class="section-desc">Changes save straight to Chrome and apply immediately to all locked and unlocked Twitch tabs.</p>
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
                <input id="cfg-refresh" type="number" min="1" max="120" class="input mono" />
                <span class="hint">Refreshes active watching tabs periodically.</span>
              </div>

              <div class="field">
                <label for="cfg-checkup">Completed game checkup (minutes)</label>
                <input id="cfg-checkup" type="number" min="5" max="240" class="input mono" />
                <span class="hint">How often paused games check for new drops.</span>
              </div>

              <div class="field">
                <label for="cfg-sweep">Inventory claim sweep (minutes)</label>
                <input id="cfg-sweep" type="number" min="1" max="30" class="input mono" />
                <span class="hint">Background check interval for finished drops.</span>
              </div>

              <div class="field span-2">
                <label for="cfg-priority">Priority Drops tags (comma-separated)</label>
                <input id="cfg-priority" type="text" class="input mono" />
                <span class="hint">Streams matching earlier tags are picked first.</span>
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
                <label class="check"><input id="cfg-nosleep" type="checkbox" /> <span>Prevent Chrome from putting active stream tabs to sleep</span></label>
                <label class="check"><input id="cfg-pause" type="checkbox" /> <span>Auto-pause locked streams when all claimable drops are claimed</span></label>
                <label class="check"><input id="cfg-notify" type="checkbox" /> <span>Show desktop notifications</span></label>
                <label class="check"><input id="cfg-notify-once" type="checkbox" /> <span>Notify only once per unlinked game reward</span></label>
              </div>
            </form>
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
    document.getElementById("cfg-refresh").value = cfg.refreshIntervalMin ?? 20;
    document.getElementById("cfg-checkup").value = cfg.checkupIntervalMin ?? 60;
    document.getElementById("cfg-sweep").value = cfg.claimSweepIntervalMin ?? 1;
    document.getElementById("cfg-priority").value = (cfg.priorityDropsTags || ["DropsAktiverat", "DropsEnabled"]).join(", ");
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
    document.getElementById("cfg-nosleep").checked = Boolean(cfg.preventTabSleep);
    document.getElementById("cfg-pause").checked = Boolean(cfg.pauseWhenAllClaimableComplete);
    document.getElementById("cfg-notify").checked = Boolean(cfg.notificationsEnabled);
    document.getElementById("cfg-notify-once").checked = Boolean(cfg.notifyOnceForUnlinked);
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

    const lockedWrap = document.getElementById("locked-tabs-list");
    lockedWrap.innerHTML = "";
    if (locked.length === 0) {
      const emptyBox = el("div", "panel empty", "No locked Twitch tabs right now. Enter a game above or lock an open tab below.");
      lockedWrap.appendChild(emptyBox);
    } else {
      locked.forEach((tab) => {
        const isPaused = tab.status === "paused_complete";
        const openInfo = openTabs.find((o) => o.tabId === tab.tabId);
        const card = el("article", "tab-card");

        const head = el("div", "tab-head");
        const info = el("div");
        const meta = el("div", "tab-meta");
        meta.appendChild(el("span", isPaused ? "amber" : "green", isPaused ? "Paused" : tab.manualUnpaused ? "Manual play" : "Watching"));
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
        info.appendChild(meta);
        info.appendChild(el("div", "tab-game", tab.gameName));
        info.appendChild(el("div", "tab-channel", tab.channel ? "twitch.tv/" + tab.channel : "Searching Drops directory..."));
        head.appendChild(info);

        const topBtns = el("div", "row-actions");
        const toggleBtn = el("button", isPaused ? "btn sm btn-primary" : "btn sm btn-secondary", isPaused ? "Resume" : "Pause");
        toggleBtn.type = "button";
        toggleBtn.addEventListener("click", async () => {
          await send({ type: isPaused ? "DROPGUARD_MANUAL_RESUME" : "DROPGUARD_MANUAL_PAUSE", tabId: tab.tabId });
          await refreshSnapshot();
          showToast(isPaused ? "Resumed " + tab.gameName : "Paused " + tab.gameName);
        });
        const focusBtn = el("button", "btn sm btn-secondary", "Focus");
        focusBtn.type = "button";
        focusBtn.addEventListener("click", () => send({ type: "DROPGUARD_BRIDGE_FOCUS_TAB", tabId: tab.tabId }));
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

  function renderDropsView() {
    const inv = snapshot.inventory || { scannedAt: 0, byGame: [], linkRequired: [] };
    document.getElementById("last-scan-label").textContent =
      "Last scan: " + (inv.scannedAt ? formatRelative(inv.scannedAt) : "Not scanned yet");

    const tbody = document.getElementById("campaigns-tbody");
    tbody.innerHTML = "";
    const games = inv.byGame || [];
    if (games.length === 0) {
      const tr = el("tr");
      const td = el("td", "empty", "No inventory data scanned yet. Click Scan Twitch inventory above.");
      td.colSpan = 6;
      tr.appendChild(td);
      tbody.appendChild(tr);
    } else {
      games.forEach((g) => {
        const tr = el("tr");
        tr.appendChild(el("td", "", g.gameName));
        tr.appendChild(el("td", "right mono", g.inProgressCount || 0));
        tr.appendChild(el("td", "right mono violet", g.readyToClaimCount || 0));
        tr.appendChild(el("td", "right mono amber", g.linkRequiredCount || 0));
        tr.appendChild(el("td", "right mono green", g.claimedCount || 0));
        const actTd = el("td", "right");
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

    const linkBlock = document.getElementById("link-required-block");
    const linkList = document.getElementById("link-required-list");
    const links = inv.linkRequired || [];
    linkBlock.classList.toggle("hidden", links.length === 0);
    linkList.innerHTML = "";
    links.forEach((item) => {
      const row = el("div", "row-item");
      row.appendChild(el("div", "row-title amber", item.gameName + " — " + item.dropName + " (account link required)"));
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

  function render() {
    if (!snapshot) return;
    document.getElementById("ext-version").textContent = "v" + (snapshot.version || "1.1.1");
    const cfg = snapshot.config || {};
    document.getElementById("preset-summary").textContent =
      "Vol " + (cfg.volumePercent ?? 1) + "% · Refresh " + (cfg.refreshIntervalMin ?? 20) + "m · Checkup " + (cfg.checkupIntervalMin ?? 60) + "m";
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
  document.getElementById("scan-inv-btn").addEventListener("click", triggerScan);
  document.getElementById("drops-scan-btn").addEventListener("click", triggerScan);
  document.getElementById("refresh-ui-btn").addEventListener("click", async () => {
    await refreshSnapshot();
    showToast("Synced with Chrome");
  });

  document.getElementById("clear-history-btn").addEventListener("click", async () => {
    await send({ type: "DROPGUARD_BRIDGE_CLEAR_HISTORY" });
    showToast("Cleared activity history");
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

  document.getElementById("settings-form").addEventListener("input", () => {
    settingsDirty = true;
  });

  document.getElementById("save-settings-btn").addEventListener("click", async () => {
    const parseTags = (raw) =>
      String(raw || "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);

    const config = {
      volumePercent: Math.max(1, Math.min(100, Number(document.getElementById("cfg-volume").value) || 1)),
      refreshIntervalMin: Math.max(1, Number(document.getElementById("cfg-refresh").value) || 20),
      checkupIntervalMin: Math.max(5, Number(document.getElementById("cfg-checkup").value) || 60),
      claimSweepIntervalMin: Math.max(1, Number(document.getElementById("cfg-sweep").value) || 1),
      priorityDropsTags: parseTags(document.getElementById("cfg-priority").value),
      customDropsTags: parseTags(document.getElementById("cfg-custom").value),
      twitchUsernameOverride: String(document.getElementById("cfg-username").value || "").trim().replace(/^@+/, ""),
      autoClaimEnabled: document.getElementById("cfg-autoclaim").checked,
      autoOpenInventoryTab: document.getElementById("cfg-auto-open-inv").checked,
      autoClaimChannelPoints: document.getElementById("cfg-points").checked,
      chatMentionAlertsEnabled: document.getElementById("cfg-mentions").checked,
      muteTabOnly: document.getElementById("cfg-mutetab").checked,
      keepStreamQualityLowest: document.getElementById("cfg-160p").checked,
      preventTabSleep: document.getElementById("cfg-nosleep").checked,
      pauseWhenAllClaimableComplete: document.getElementById("cfg-pause").checked,
      notificationsEnabled: document.getElementById("cfg-notify").checked,
      notifyOnceForUnlinked: document.getElementById("cfg-notify-once").checked,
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
  setInterval(refreshSnapshot, 5000);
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
