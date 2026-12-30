# Changelog

All notable changes to **DropGuard for Twitch** are documented here.

## v1.6.5

- **Fixed Ready Drops Being Skipped in Multi-Day & Same-Name Campaigns (e.g., Escape from Tarkov "Common / Rare / Legendary" drops)**:
  - **Campaign + tile-slot reward keys**: `buildDropKey` now scopes reward keys by campaign title (e.g., `Winter Drops 26/27 day 3` vs `day 4`) and appends the grid tile slot when multiple rewards in a campaign share the same name (`"Common"`, `"Rare"`, `"Legendary"`), preventing earlier claimed drops from permanently blocking subsequent identical drops.
  - **Scoped claim verification & grid guard**: `verifyClaimUpdated` checks the specific clicked tile's card before searching document-wide so sibling ready buttons never trigger false confirmation timeouts, and `resolveDropCardForButton` stops before climbing into multi-tile grids.
  - **Image-only game link fallback**: Uses `img[alt]` / category slug fallback when a campaign's category link wraps only box art with empty text.
  - **Immediate claiming with active progress bars**: `hasTwitchLoadingPlaceholder` no longer mistakes determinate drop progress bars (`[role="progressbar"][aria-valuenow]`) for loading spinners, eliminating spurious 25-second inventory claim delays when other drops are in progress.
  - **Stale claim ledger recovery**: Bumps `CLAIM_LEDGER_SCHEMA_VERSION` to `3` to clear stale transient blocks, and allows active enabled Claim buttons on Twitch Inventory to claim cleanly if more than 2 minutes have passed since an earlier claim on that key.

## v1.6.4

- **One-Click "Lock / Queue Discovered Campaigns"**:
  - **Discovered open campaigns panel**: Exposes `/drops/campaigns` open campaigns (with creator eligibility badges and end timers) in the live snapshot and renders them directly inside **Drops & Claims** in both `dashboard.html` and the studio live view alongside a **Scan /drops/campaigns** button.
  - **+ Queue / + Lock tab buttons**: Added instant **+ Queue / Queued ✓** (`DROPGUARD_BRIDGE_ADD_TO_QUEUE`) and **+ Lock tab** actions next to both Inventory and Discovered campaigns.
- **Channel-Restricted Campaign Support**:
  - **Participating creator extraction**: Parses creator channel links from `/drops/campaigns` campaign cards (`allowedChannels`), preserves unrestricted games accurately when multiple campaigns exist, and passes eligible creators to locked tabs.
  - **Eligible streamer prioritization**: `handleDirectoryPage` prioritizes live eligible campaign creators ahead of general channels and displays `· ★ Campaign creator` on the in-page status banner.
- **Auto-Close Finished Tabs Option (`autoCloseFinishedTabs`)**:
  - **Park or close choice**: Added an opt-in setting in Studio Settings, Extension Options, and Dashboard Settings to automatically close finished tabs (and advance the rotation queue immediately) once all claimable drops are claimed instead of parking on the category page.
- **Direct "Link Account" Shortcut**:
  - **Clickable unlinked reward shortcut**: Captures validated `https://` account-linking URLs (preferring direct publisher links, falling back to `twitch.tv/settings/connections`) from unlinked Inventory cards and displays **Link account ↗** / **Connections ↗** buttons in both dashboards.

## v1.6.0

- **Fixed Queue Opening Games Without Active Drops (e.g., War Thunder)**:
  - **Queue eligibility & no-drops cache**: `advanceGameRotationQueue` now checks `dropguard_no_drops_cache` (TTL matching at least the checkup interval, minimum 60m) and allows verified `/drops/campaigns` accordion parsing (`openGames.length >= 5`) to skip queued games that have no active campaign before launching a tab.
  - **Auto-close empty queue-opened tabs**: Tracks queue-opened tabs (`openedByQueue`) and automatically closes them if `?filter=drops`, `/drops/campaigns`, or the 8-minute no-progress watchdog confirms no active drops exist, immediately advancing the queue to the next eligible game.
  - **Faster directory verification & offline filtering**: Excludes explicit offline channel cards from directory candidates and tightens empty-grid verification wait times (`22s` hidden / `14s` visible) so empty categories don't linger idle.
- **Extension Toolbar Badge & "Pause All / Resume All"**:
  - **Live toolbar badge**: Displays the active watching tab count (`#7c3aed`), `Zz` during Quiet Hours (`#475569`), or `!` / `<n>!` (`#d97706`) when unlinked accounts, expiring campaigns, or autoplay-blocked tabs need attention.
  - **One-click Pause All / Resume All**: Added `Pause All` / `Resume All` controls across the extension popup, built-in `dashboard.html`, and the studio live view (`DROPGUARD_PAUSE_ALL` / `DROPGUARD_RESUME_ALL`), respecting manual pause states and updating the badge immediately.
- **Background Autoplay Guard**:
  - **Safe playback fallback & alerts**: Detects when Chrome blocks unmuted (`1%` volume) `<video>` autoplay in background or startup tabs, switches cleanly to muted playback + a single-shot Twitch play-button fallback (`[data-a-target="player-play-pause-button"]`), sends one clickable browser notification (`Autoplay blocked`) + sets the toolbar badge `!` if still paused, and clears automatically once playback starts or you click the tab.
  - **Configurable setting**: Added the `Background Autoplay Guard` toggle (enabled by default) in Settings, Options, and the built-in dashboard.

## v1.5.3

- **Fixed Ready Drops Staying Unclicked on Inventory**:
  - **Unique reward-card & game identity resolution**: Walks cleanly from each Claim button to its leaf reward tile and enclosing game category link so unrelated rewards no longer collide on `"unknown-game::twitch-drop"` and permanently lock future drops after a single claim or timeout.
  - **Scoped section & card checks**: `isElementInsideNonClaimableSection()` now scopes to true enclosing/top-level section headings instead of letting an earlier campaign's `"Claimed"` or `"Ended"` heading block Claim buttons below it, and stops sibling `< 100%` progress text or campaign-end notices from rejecting active Claim buttons.
  - **Background-safe visibility & broadened Claim matching**: Replaces `offsetParent === null` checks with CSS visibility inspection (`display: none` / `visibility: hidden` / `hidden`), expands Claim button label matching across Twitch languages and `data-a-target` / `data-test-selector` Claim attributes, and supports localized `/[lang]/drops/inventory` URLs and SPA route transitions.
  - **Sleeping Inventory tab wake-up & live DOM observer**: Tracks woken or discarded `/drops/inventory` tabs through `tabs.onUpdated`, attaches a debounced `MutationObserver` for newly rendered Claim buttons, prevents premature tab discarding during hydration or active claims, and keeps automatic new-tab creation opt-in.
  - **Wall-clock confirmation & self-healing Claim Ledger**: Polls claim confirmation on real elapsed wall-clock time (`~12s`) for background-throttled tabs, automatically recovers transient confirmation timeouts after 15 minutes, and performs a one-time v1.5.3 ledger cleanup of legacy generic fallback keys and stale prior unclaimable blocks.

## v1.5.2

- **Fixed False "No Active Drops" & Premature Completion Pauses**:
  - **Only auto-pause when confirmed**: `DROPGUARD_INVENTORY_REPORT` no longer pauses a newly locked or active game just because it has not appeared in Twitch's **In Progress** section yet—a watching tab now auto-pauses only when its Inventory card reports `0` open/claimable drops, right after a confirmed claim, or after it was previously seen in Inventory and later moved out.
  - **Hydration & skeleton awareness**: Both `/drops/inventory` and `?filter=drops` category directories now detect Twitch loading skeletons/placeholders and wait longer in throttled background tabs (`~40s` vs `18s`) before concluding a directory has no live Drops streams or sending an Inventory report.
  - **Safe `/drops/campaigns` accordion parsing**: Collapsed campaign accordion headers are now read directly, partial scans with unexpanded accordions no longer falsely flag active games as missing campaigns, and active `?filter=drops`-verified streams are never aborted by partial campaign scans.
  - **Progress bar fallback**: Inventory scanning now also reads `<div role="progressbar" aria-valuenow>` elements in case Twitch displays minutes instead of `%` text.

## v1.5.1

- **Fixed Locked Tabs Not Auto-Resuming on Browser Restart**:
  - Preserves active locked tabs across browser restarts via a startup lock snapshot (`dropguard_startup_locks`) when closing Chrome (`isWindowClosing`) or restarting abruptly, while still permanently deleting locks when you unlock or close an individual tab.
  - On Chrome startup (`chrome.runtime.onStartup`), remaps Chrome's restored/discarded Twitch tabs to their new `tabId`s, wakes/reloads them so stream playback and Drops checks resume immediately, or reopens missing active locked tabs in the background and restores keep-alive alarms and tab-mute/anti-sleep guards.
  - Respects manual pauses (`manualPaused`) and active Quiet Hours (`park_tabs` mode), and cleans up stale pre-restart alarms and `tabs.onReplaced` ID swaps.
  - Added the optional **Auto-resume locked tabs when restarting the browser** toggle (enabled by default) in the studio Settings, extension Options page, and built-in `dashboard.html`.

## v1.5.0

- **GitHub Update Watcher**: Added configurable public GitHub Releases checking (`https://api.github.com/repos/<owner>/<repo>/releases/latest`, default `Amelek13/DropGuard`) every 24 hours and on demand via **Check updates**. Displays an update banner with direct `.zip` download and release-notes links across the extension popup, built-in `dashboard.html`, and studio live view, sends one desktop notification per new release (respecting Quiet Hours), and preserves all saved settings when you replace the unpacked folder and reload in `chrome://extensions`.
- **Anti-Bait Active Drops Verification (No Fake `#DropsEnabled` Streams)**: Stops streamers using custom `DropsEnabled` tags on games with no active Twitch Drops campaign from tricking DropGuard into watching bait streams (zero extra Twitch requests):
  - Enforces Twitch's server-side `?filter=drops` directory filter before picking streams, scopes candidate matching strictly to `<main>`, and automatically parks tabs when `?filter=drops` shows zero live Drops channels.
  - Parses open campaigns whenever `/drops/campaigns` is visited and skips or parks games that have no active open campaign (and aren't active in Inventory).
  - Detects official Twitch Drops UI callouts on channel pages, verifies raw locked streams once through `?filter=drops` when needed, and includes an 8-minute watch-time no-progress watchdog that skips bait channels or parks games with zero campaign progress.
- **Timeless Support Links**: Added `.github/FUNDING.yml` and a brand-neutral `SUPPORT.md` hub (plus an optional `/docs/support` GitHub Pages redirect) linked quietly from the extension popup, built-in `dashboard.html` (with claimed drops & hours saved), studio app, and `README.md` so payment tools can be changed anytime without breaking past releases.

## v1.4.1

- **Active Tab Unloading (`chrome.tabs.discard`)**: Background parked tabs (completed, manually paused, or Quiet Hours) and the idle `/drops/inventory` tab between sweeps are now actively discarded to free renderer RAM and CPU immediately instead of waiting for Chrome's Memory Saver. Never discards focused/active tabs or waits during post-claim follow-up scans. Both toggles default on in Settings.
- **Lite Stream Mode**: Injects lightweight CSS on locked active stream tabs only to pause CSS animations and hide heavy below-the-player panels and overlays without touching `<video>` or Drops tracking. Automatically collapses Twitch's chat column when both Channel Points auto-claiming and chat `@mention` alerts are turned off.
- **Hidden-Tab Dashboard Pause**: Pauses the built-in dashboard's 5-second live polling loop whenever the dashboard tab is hidden, and syncs immediately when you return to it.

## v1.4.0

- **Watch-Time & Drops Summary**: Tracks local automation stats (`dropguard_stats`) with zero extra requests: drops claimed, Channel Points bonus chests grabbed, redirects recovered, and estimated watch-time hours saved overall and per game, displayed in both the built-in dashboard (`dashboard.html`) and the studio live view.
- **Quiet Hours / Sleep Schedule**: Added configurable local Quiet Hours (start/end time with overnight wrap-around support) across the studio, Options page, and built-in dashboard. Choose between **Silence notifications only** (keep farming silently) or **Park locked tabs to sleep & silence notifications** (automatically parks active unlocked tabs and resumes them when Quiet Hours end while never overriding manual pauses).

## v1.3.3

- **Preserve manually changed settings across updates**: Saves user-modified settings into a dedicated `dropguard_user_settings` override store in `chrome.storage.local` plus a best-effort `chrome.storage.sync` backup (`dropguard_config_backup`). On extension updates (`onInstalled` reason `update`), existing saved settings are promoted and preserved without letting new defaults overwrite them (only brand-new keys get defaults). On fresh reinstalls, saved settings restore automatically from Chrome sync backup when available. Options page saves now route through the background service worker so overrides, sync backup, alarms, and open Twitch tabs all update together.

## v1.3.2

- **Affiliates & Partners only (lowest viewers)**: Added a new **Affiliates & Partners only with lowest viewers** option (on by default) across the studio, Options page, and built-in dashboard. Sorts Drops-filtered category directories from lowest to highest viewers (`sort=VIEWER_COUNT_ASC`) and checks opened channel pages directly from the DOM (Subscribe button, Channel Points, Bits, or Verified Partner badge — zero extra Twitch requests). Non-affiliated channels are skipped through the normal rate-limited cooldown (up to 8 attempts before falling back so tiny games never loop forever), while pinned Preferred streamers are never skipped.

## v1.3.1

- **Campaign Expiration Alerts**: Parses campaign end timestamps directly from your already-scanned `/drops/inventory` page (zero extra Twitch requests), displays an **Ends** column and **Ending soon** alert banner in the Drops views, sends one desktop notification per expiring campaign with open drops (configurable under **6, 12, 24, or 48 hours**), and optionally prioritizes expiring games ahead of other queued games in the Automatic Game Rotation Queue.

## v1.3.0

- **Automatic Game Rotation Queue**: Added an opt-in priority queue of games and max simultaneous active tabs (1–6, default 2) across the studio, Options page, and built-in dashboard. When an active game finishes and parks, DropGuard resumes or opens the next queued game automatically (respecting manual pauses and a 60-second launch cooldown).
- **Preferred Streamers List (Per Game) & Blocklist**: Pin favorite Twitch channels per game to try first in your exact order when live with Drops, plus an optional per-game blocklist to skip unwanted channels automatically. Shows `· ★ Preferred` on the in-page banner when watching a pinned streamer.

## v1.2.3

- **Selectable Drop-tag language (default `DropsEnabled`)**: Added a **Preferred Drop-tag language** dropdown in the studio Settings, extension Options page, and built-in dashboard. Defaults to English **`DropsEnabled`** instead of `DropsAktiverat`; picking another language puts it first in `priorityDropsTags` while keeping `DropsEnabled` as fallback.
- **Updated default extra Drop-tags**: Changed the default `customDropsTags` list from `DropsAktiverat, DropsAktiviert, DropsAktiveirt` to **`DropsEnabled, DropsAktiverat, DropsAktiviert`**, and automatically migrates existing saved profiles that still hold the old default. (The `DropsAktiveirt` typo still matches automatically via built-in fuzzy detection.)

## v1.2.2

- **Prioritize 160p with fewest viewers**: Sorts Drops-filtered category directories from lowest to highest viewer count (`sort=VIEWER_COUNT_ASC` plus client-side viewer count parsing) and verifies whether each opened stream actually offers **160p** in Twitch's quality menu. If a low-viewer stream only offers higher resolutions (e.g., 720p/1080p Source), DropGuard excludes it and searches for another low-viewer stream with 160p (up to 6 attempts per cycle, respecting redirect cooldowns before falling back). Toggleable in Settings (on by default).
- **Locked timer minimums**: All intervals are now locked to their current safe values as hard minimums (**20m** active refresh, **60m** completed game checkup, **5m** inventory claim sweep) across the studio, Options page, built-in dashboard, and background service worker. You can raise them higher anytime, but they cannot be lowered.

## v1.2.1

- **Fixed manual pause auto-restarting**: Manually paused locked tabs now set `manualPaused` so inventory scans and hourly checkup alarms never auto-restart them—they stay parked until you click **Resume**.
- **Skip to next stream**: Added a **Skip stream** button to the Twitch in-page banner, extension popup, built-in dashboard, and studio live view. Skipped channels are added to `excludedChannels` (up to 25) and switching bypasses the automatic redirect cooldown so you can jump past broken streams immediately.

## v1.2.0

- **Auto-Skip Subscription-Only / Gift-Sub Campaigns**: Detects paid "Support a Streamer" (sub / gift-sub) campaigns across multiple languages, skips claiming or counting them as open free watch-time drops, and reports skipped counts in a new **Sub-only skipped** column in the dashboard. Toggleable in Settings (on by default).
- **Smart Stall Detection**: Monitors active locked streams for player error overlays and frozen `<video>` playback (`currentTime` stuck ≥ 45s). Attempts a gentle in-page retry/play nudge first, then switches channels through the rate-limited recovery cooldown only if playback stays stuck. Toggleable in Settings (on by default).
- **Roadmap**: Added bulleted [ROADMAP.md](./ROADMAP.md) tracking completed and upcoming features.
- **Settings floor alignment**: Matched minimum interval limits (`10m` refresh, `15m` checkup, `5m` inventory sweep) across the Options page and built-in dashboard.

## v1.1.1

- **Rate-limit & anti-block protection**: Removed unused `https://gql.twitch.tv/*` host permission (zero direct API/GQL fetches), added a 60-second per-tab redirect cooldown with 5-minute backoff after 6 redirects in 10 minutes, enforced safe minimum alarm floors (10m refresh with random tab jitter, 15m checkup, 5m inventory sweep), stopped heartbeats from resetting active refresh alarms, and slowed DOM polling intervals (15s main check, 8s Channel Points cooldown, 6s directory launch cooldown).
- **Autoplay & stability fixes**: Fixed Chrome autoplay unmute warnings on newly opened streams (`navigator.userActivation` check + muted fallback until first click) and added clean teardown for reloaded extension contexts.

## v1.1.0

- **Single reusable Inventory tab**: Tracks and reuses one `/drops/inventory` tab instead of repeatedly opening new tabs. Defaults **Auto-open Inventory tab if closed** to off, with a 30-minute cooldown when enabled.
- **Chat `@mention` alerts**: Watches live chat on open Twitch channel tabs (locked and unlocked) for `@mentions` of your logged-in Twitch username, with automatic detection and an optional manual override in Settings. Clicking a notification focuses that tab.
- **Public release cleanup**: Removed private preview host URLs from the extension manifest and background bridge so only `twitch.tv`, `gql.twitch.tv`, and local studio addresses (`localhost:3000` / `127.0.0.1:3000`) are matched.

## v1.0.9

- **Low-memory parked mode**: Completed or manually paused locked tabs navigate off the heavy stream player to `/directory/category/<game>?filter=drops`, stop preview video buffering and DOM observers, pause polling, and allow Chrome idle tab discarding until new drops appear or you resume manually.

## v1.0.8

- **Built-in local dashboard**: Bundled `dashboard.html`, `dashboard.css`, and `dashboard.js` directly inside the Chrome extension for zero-hosting, live tab control, campaign inspection, Claim Protection Log, and settings sync.
- **Locked tab icon**: Replaces the favicon on locked Twitch tabs with the DropGuard icon and restores Twitch's original icon on unlock.

## v1.0.6

- **Claim protections**: Added cross-tab **Claim Lock**, persistent **30-second Cooldown** per reward, and **Confirmation** status polling before recording or notifying.
- **Skip unclaimable drops**: Avoids expired, ended, missed, disabled, and link-required drops, and stops retrying after 3 unconfirmed attempts.

## v1.0.5

- Improved unlocked-tab injection for automatic Channel Points claiming on already-open Twitch tabs.
- Refined campaign parsing (`In Progress` vs `Claimed`) for reliable auto-pause when all claimable drops are complete.

## v1.0.3

- Updated audio handling to use a 1% minimum floor while muting the Chrome tab itself, so manually raising player volume is never overridden.

## v1.0.1

- Added async directory stream launching, `?filter=drops` fallback matching, and a player hydration grace period.

## v1.0.0

- Initial release with multi-tab game locking, raid/category/offline recovery, language-agnostic `DropsEnabled` matching (`DropsAktiverat` prioritized), 160p quality preference, Chrome tab muting, and Channel Points auto-claiming.
